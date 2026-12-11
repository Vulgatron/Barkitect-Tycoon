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
 * Crash-safe atomic disk persistence for the unified Barkitect Tycoon engine (`barkitect_unified_save.json`).
 * On first launch after upgrading from the legacy native engine, automatically reads and migrates
 * `barkitect_franchise_save.json` (or `.bak`) without deleting or modifying the legacy backup file.
 */
object UnifiedSaveStore {
    const val UNIFIED_SAVE_FILE = "barkitect_unified_save.json"
    const val UNIFIED_BACKUP_FILE = "barkitect_unified_save.json.bak"
    private const val UNIFIED_TEMP_FILE = "barkitect_unified_save.json.tmp"
    private const val UNIFIED_BACKUP_TEMP_FILE = "barkitect_unified_save.json.bak.tmp"

    const val LEGACY_SAVE_FILE = "barkitect_franchise_save.json"
    const val LEGACY_BACKUP_FILE = "barkitect_franchise_save.json.bak"

    fun loadOrMigrate(context: Context): UnifiedLoadResult =
        loadOrMigrateFromDirectory(context.filesDir)

    fun save(context: Context, rawJson: String): Boolean =
        saveToDirectory(context.filesDir, rawJson)

    fun loadOrMigrateFromDirectory(dir: File): UnifiedLoadResult {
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
                saveToDirectory(dir, migrated)
                return UnifiedLoadResult(json = migrated, migratedFromLegacy = true, recoveredFromBackup = false)
            }
        }

        val legacyBackup = File(dir, LEGACY_BACKUP_FILE)
        if (legacyBackup.exists()) {
            val rawLegacyBak = runCatching { legacyBackup.readText(Charsets.UTF_8) }.getOrNull()
            val migrated = rawLegacyBak?.let { LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(it) }
            if (migrated != null) {
                saveToDirectory(dir, migrated)
                return UnifiedLoadResult(json = migrated, migratedFromLegacy = true, recoveredFromBackup = true)
            }
        }

        return UnifiedLoadResult(json = null)
    }

    fun saveToDirectory(dir: File, rawJson: String): Boolean = runCatching {
        if (!isValidUnifiedJson(rawJson)) return false
        if (!dir.exists()) dir.mkdirs()

        val primary = File(dir, UNIFIED_SAVE_FILE)
        val temp = File(dir, UNIFIED_TEMP_FILE)
        val backup = File(dir, UNIFIED_BACKUP_FILE)
        val backupTemp = File(dir, UNIFIED_BACKUP_TEMP_FILE)

        // 1. Write new payload to temp and fsync
        writeAtomicFile(temp, rawJson)

        // 2. Rotate verified existing primary into backup before replacing primary
        if (primary.exists() && primary.length() > 0L) {
            val existingRaw = runCatching { primary.readText(Charsets.UTF_8) }.getOrNull()
            if (existingRaw != null && isValidUnifiedJson(existingRaw)) {
                writeAtomicFile(backupTemp, existingRaw)
                replaceFile(backupTemp, backup)
            }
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

    internal fun isValidUnifiedJson(raw: String): Boolean {
        val trimmed = raw.trim()
        if (trimmed.length < 16) return false
        return runCatching {
            val root = SaveJson.parseObject(trimmed)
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
