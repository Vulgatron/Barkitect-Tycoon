package com.example.web

import android.content.Context
import java.io.File
import java.io.FileOutputStream

data class UnifiedLoadResult(
    val json: String?,
    val migratedFromLegacy: Boolean = false,
    val recoveredFromBackup: Boolean = false
)

/**
 * Crash-safe, thread-safe atomic disk persistence for the unified Barkitect Tycoon engine
 * (`barkitect_unified_save.json`).
 *
 * Supports:
 * - Canonical Schema v2 envelope (`format: "barkitect-tycoon-save"`, `schemaVersion: 2`, `saveSeq`, `savedAt`, `data`)
 * - Legacy Schema v1 flat unified saves (`parks.NEIGHBORHOOD_MEADOW`)
 * - Automatic first-launch migration from legacy native Android saves (`barkitect_franchise_save.json`)
 * - Monotonic `saveSeq` protection preventing stale async writes from overwriting newer saves
 * - Atomic temp + fsync + `.bak` rotation and clean reset clearing old backups
 */
object UnifiedSaveStore {
    const val CANONICAL_FORMAT = "barkitect-tycoon-save"
    const val MAX_SUPPORTED_SCHEMA_VERSION = 2

    const val UNIFIED_SAVE_FILE = "barkitect_unified_save.json"
    const val UNIFIED_BACKUP_FILE = "barkitect_unified_save.json.bak"
    private const val UNIFIED_TEMP_FILE = "barkitect_unified_save.json.tmp"
    private const val UNIFIED_BACKUP_TEMP_FILE = "barkitect_unified_save.json.bak.tmp"

    const val LEGACY_SAVE_FILE = "barkitect_franchise_save.json"
    const val LEGACY_BACKUP_FILE = "barkitect_franchise_save.json.bak"

    private val ioLock = Any()

    fun loadOrMigrate(context: Context): UnifiedLoadResult =
        loadOrMigrateFromDirectory(context.filesDir)

    fun save(context: Context, rawJson: String, force: Boolean = false): Boolean =
        saveToDirectory(context.filesDir, rawJson, force)

    fun resetToCleanSave(context: Context, freshJson: String): Boolean =
        resetDirectoryToCleanSave(context.filesDir, freshJson)

    fun loadOrMigrateFromDirectory(dir: File): UnifiedLoadResult = synchronized(ioLock) {
        // 1. Primary unified save
        val primary = File(dir, UNIFIED_SAVE_FILE)
        readValidUnifiedJson(primary)?.let { valid ->
            return UnifiedLoadResult(json = valid, migratedFromLegacy = false, recoveredFromBackup = false)
        }

        // 2. Backup unified save
        val backup = File(dir, UNIFIED_BACKUP_FILE)
        readValidUnifiedJson(backup)?.let { valid ->
            return UnifiedLoadResult(json = valid, migratedFromLegacy = false, recoveredFromBackup = true)
        }

        // 3. Automatic first-launch migration from legacy native Android save (keep legacy files untouched!)
        val legacyPrimary = File(dir, LEGACY_SAVE_FILE)
        if (legacyPrimary.exists()) {
            val rawLegacy = runCatching { legacyPrimary.readText(Charsets.UTF_8) }.getOrNull()
            val migrated = rawLegacy?.let { LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(it) }
            if (migrated != null) {
                saveToDirectoryInternal(dir, migrated, force = true)
                return UnifiedLoadResult(json = migrated, migratedFromLegacy = true, recoveredFromBackup = false)
            }
        }

        val legacyBackup = File(dir, LEGACY_BACKUP_FILE)
        if (legacyBackup.exists()) {
            val rawLegacyBak = runCatching { legacyBackup.readText(Charsets.UTF_8) }.getOrNull()
            val migrated = rawLegacyBak?.let { LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(it) }
            if (migrated != null) {
                saveToDirectoryInternal(dir, migrated, force = true)
                return UnifiedLoadResult(json = migrated, migratedFromLegacy = true, recoveredFromBackup = true)
            }
        }

        return UnifiedLoadResult(json = null)
    }

    fun saveToDirectory(dir: File, rawJson: String, force: Boolean = false): Boolean = synchronized(ioLock) {
        saveToDirectoryInternal(dir, rawJson, force)
    }

    /**
     * Atomically replaces primary save with [freshJson] and deletes any previous unified `.bak`
     * or temp files so pre-reset progress cannot be resurrected on restart.
     */
    fun resetDirectoryToCleanSave(dir: File, freshJson: String): Boolean = synchronized(ioLock) {
        runCatching {
            if (!isValidUnifiedJson(freshJson)) return false
            if (!dir.exists()) dir.mkdirs()

            val primary = File(dir, UNIFIED_SAVE_FILE)
            val temp = File(dir, UNIFIED_TEMP_FILE)
            val backup = File(dir, UNIFIED_BACKUP_FILE)
            val backupTemp = File(dir, UNIFIED_BACKUP_TEMP_FILE)

            // 1. Write and atomically install clean fresh state FIRST so a write/IO failure
            //    never destroys the player's existing backup file.
            writeAtomicFile(temp, freshJson)
            replaceFile(temp, primary)

            // 2. Only after fresh primary is safely on disk, clear old backups so recovery
            //    cannot resurrect pre-reset progress on next launch.
            if (backup.exists()) backup.delete()
            if (backupTemp.exists()) backupTemp.delete()
            true
        }.getOrDefault(false)
    }

    private fun saveToDirectoryInternal(dir: File, rawJson: String, force: Boolean): Boolean = runCatching {
        if (!isValidUnifiedJson(rawJson)) return false
        if (!dir.exists()) dir.mkdirs()

        val primary = File(dir, UNIFIED_SAVE_FILE)
        val temp = File(dir, UNIFIED_TEMP_FILE)
        val backup = File(dir, UNIFIED_BACKUP_FILE)
        val backupTemp = File(dir, UNIFIED_BACKUP_TEMP_FILE)

        val existingRaw = if (primary.exists() && primary.length() > 0L) {
            runCatching { primary.readText(Charsets.UTF_8) }.getOrNull()
        } else {
            null
        }

        // Guard against stale/out-of-order writes when both payloads carry a monotonic saveSeq
        if (!force && existingRaw != null && isValidUnifiedJson(existingRaw)) {
            val existingSeq = extractSaveSeq(existingRaw)
            val incomingSeq = extractSaveSeq(rawJson)
            if (existingSeq != null && incomingSeq != null && incomingSeq < existingSeq) {
                return false
            }
        }

        // 1. Write new payload to temp and fsync
        writeAtomicFile(temp, rawJson)

        // 2. Rotate verified existing primary into backup before replacing primary
        if (existingRaw != null && isValidUnifiedJson(existingRaw)) {
            writeAtomicFile(backupTemp, existingRaw)
            replaceFile(backupTemp, backup)
        }

        // 3. Atomically replace primary save
        replaceFile(temp, primary)
        true
    }.getOrDefault(false)

    private fun readValidUnifiedJson(file: File): String? {
        if (!file.exists() || file.length() == 0L) return null
        val raw = runCatching { file.readText(Charsets.UTF_8) }.getOrNull() ?: return null
        return if (isValidUnifiedJson(raw)) raw else null
    }

    internal fun extractSaveSeq(raw: String): Long? = runCatching {
        val root = SaveJson.parseObject(raw.trim())
        if (!root.has("saveSeq") || root.isNull("saveSeq")) return null
        val seq = root.optLong("saveSeq", -1L)
        if (seq >= 0L) seq else null
    }.getOrNull()

    internal fun isValidUnifiedJson(raw: String): Boolean {
        val trimmed = raw.trim()
        if (trimmed.length < 16) return false
        return runCatching {
            val root = SaveJson.parseObject(trimmed)

            // Reject unsupported future schema versions explicitly
            if (root.has("schemaVersion")) {
                val ver = root.optInt("schemaVersion", -1)
                if (ver < 1 || ver > MAX_SUPPORTED_SCHEMA_VERSION) return false
            }

            // Canonical v2 envelope: { format, schemaVersion, saveSeq, savedAt, data: { parks: { NEIGHBORHOOD_MEADOW: ... } } }
            val dataObj = root.optJSONObject("data")
            if (dataObj != null) {
                val format = root.optString("format", "")
                if (format.isNotEmpty() && format != CANONICAL_FORMAT) return false
                val dataParks = dataObj.optJSONObject("parks")
                return dataParks != null && dataParks.has("NEIGHBORHOOD_MEADOW")
            }

            // Legacy v1 flat unified save: { parks: { NEIGHBORHOOD_MEADOW: ... } }
            val parks = root.optJSONObject("parks")
            parks != null && parks.has("NEIGHBORHOOD_MEADOW")
        }.getOrDefault(false)
    }

    private fun writeAtomicFile(target: File, content: String) {
        FileOutputStream(target).use { fos ->
            fos.write(content.toByteArray(Charsets.UTF_8))
            fos.flush()
            runCatching { fos.fd.sync() }
        }
    }

    private fun replaceFile(source: File, destination: File) {
        if (source.renameTo(destination)) return
        if (destination.exists()) {
            destination.delete()
        }
        if (!source.renameTo(destination)) {
            source.copyTo(destination, overwrite = true)
            source.delete()
        }
    }
}
