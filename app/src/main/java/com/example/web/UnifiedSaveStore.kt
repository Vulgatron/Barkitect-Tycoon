package com.example.web

import android.content.Context
import java.io.File
import java.io.IOException

enum class SaveLoadStatus {
    LOADED_PRIMARY,
    RECOVERED_BACKUP_1,
    RECOVERED_BACKUP_2,
    RECOVERED_TEMP,
    MIGRATED_LEGACY,
    MIGRATED_LEGACY_BACKUP,
    UNSUPPORTED_FUTURE_SCHEMA,
    CORRUPT_UNRECOVERABLE,
    NO_SAVE
}

data class UnifiedLoadResult(
    val json: String?,
    val migratedFromLegacy: Boolean = false,
    val recoveredFromBackup: Boolean = false,
    val status: SaveLoadStatus = if (json != null) SaveLoadStatus.LOADED_PRIMARY else SaveLoadStatus.NO_SAVE,
    val unsupportedFutureSchema: Boolean = false
)

/**
 * Crash-safe, thread-safe atomic disk persistence for the unified Barkitect Tycoon engine
 * (`barkitect_unified_save.json`).
 *
 * Guarantees & Architecture:
 * - Structured validation (envelope, schema version, payload fields, bounded collections, finite numbers)
 * - Companion SHA-256 sidecar verification (`<slot>.sha256`) keeping save JSON byte-for-byte unchanged for JS
 * - Crash-safe JSON/sidecar pair commit protocol preserving at least one valid generation across every step
 * - Strict unsupported-future-schema preservation (never downgraded on load; never overwritten even with `force = true`)
 * - Two validated backup generations (`.bak` and `.bak.1`) rotated via staged, verified copies
 * - Deterministic interrupted-write recovery from leftover temp/parked candidates with idempotent cleanup
 * - API 26+ `Files.move(ATOMIC_MOVE, REPLACE_EXISTING)` and API 24–25 non-destructive `.prev` fallback
 */
object UnifiedSaveStore {
    const val CANONICAL_FORMAT = SaveValidation.CANONICAL_FORMAT
    const val MAX_SUPPORTED_SCHEMA_VERSION = SaveValidation.MAX_SUPPORTED_SCHEMA_VERSION

    const val UNIFIED_SAVE_FILE = "barkitect_unified_save.json"
    const val UNIFIED_BACKUP_FILE = "barkitect_unified_save.json.bak"
    const val UNIFIED_BACKUP_2_FILE = "barkitect_unified_save.json.bak.1"

    const val UNIFIED_PRIMARY_CHECKSUM_FILE = "barkitect_unified_save.json.sha256"
    const val UNIFIED_BACKUP_CHECKSUM_FILE = "barkitect_unified_save.json.bak.sha256"
    const val UNIFIED_BACKUP_2_CHECKSUM_FILE = "barkitect_unified_save.json.bak.1.sha256"

    internal const val UNIFIED_TEMP_FILE = "barkitect_unified_save.json.tmp"
    internal const val UNIFIED_TEMP_CHECKSUM_FILE = "barkitect_unified_save.json.sha256.tmp"
    internal const val UNIFIED_BACKUP_TEMP_FILE = "barkitect_unified_save.json.bak.tmp"
    internal const val UNIFIED_BACKUP_TEMP_CHECKSUM_FILE = "barkitect_unified_save.json.bak.sha256.tmp"
    internal const val UNIFIED_BACKUP_2_TEMP_FILE = "barkitect_unified_save.json.bak.1.tmp"
    internal const val UNIFIED_BACKUP_2_TEMP_CHECKSUM_FILE = "barkitect_unified_save.json.bak.1.sha256.tmp"
    internal const val UNIFIED_RECOVER_TEMP_FILE = "barkitect_unified_save.json.recover.tmp"
    internal const val UNIFIED_RECOVER_TEMP_CHECKSUM_FILE = "barkitect_unified_save.json.recover.sha256.tmp"

    const val LEGACY_SAVE_FILE = "barkitect_franchise_save.json"
    const val LEGACY_BACKUP_FILE = "barkitect_franchise_save.json.bak"

    private val ioLock = Any()
    private val defaultFileOps: SaveFileOps = PlatformSaveFileOps()

    fun loadOrMigrate(context: Context): UnifiedLoadResult =
        loadOrMigrateFromDirectory(context.filesDir)

    fun save(context: Context, rawJson: String, force: Boolean = false): Boolean =
        saveToDirectory(context.filesDir, rawJson, force)

    fun resetToCleanSave(context: Context, freshJson: String): Boolean =
        resetDirectoryToCleanSave(context.filesDir, freshJson)

    fun loadOrMigrateFromDirectory(dir: File): UnifiedLoadResult =
        loadOrMigrateFromDirectory(dir, defaultFileOps)

    internal fun loadOrMigrateFromDirectory(dir: File, fileOps: SaveFileOps): UnifiedLoadResult =
        synchronized(ioLock) {
            var sawCorruption = false

            val primary = File(dir, UNIFIED_SAVE_FILE)
            val primarySha = File(dir, UNIFIED_PRIMARY_CHECKSUM_FILE)
            val primaryShaTmp = File(dir, UNIFIED_TEMP_CHECKSUM_FILE)

            val backup1 = File(dir, UNIFIED_BACKUP_FILE)
            val backup1Sha = File(dir, UNIFIED_BACKUP_CHECKSUM_FILE)
            val backup1ShaTmp = File(dir, UNIFIED_BACKUP_TEMP_CHECKSUM_FILE)

            val backup2 = File(dir, UNIFIED_BACKUP_2_FILE)
            val backup2Sha = File(dir, UNIFIED_BACKUP_2_CHECKSUM_FILE)
            val backup2ShaTmp = File(dir, UNIFIED_BACKUP_2_TEMP_CHECKSUM_FILE)

            // 1. Inspect primary save slot
            when (val primaryState = inspectSlot(primary, primarySha, primaryShaTmp, fileOps)) {
                is SlotState.Valid -> {
                    cleanupAllTempFiles(dir, fileOps)
                    return UnifiedLoadResult(
                        json = primaryState.json,
                        migratedFromLegacy = false,
                        recoveredFromBackup = false,
                        status = SaveLoadStatus.LOADED_PRIMARY
                    )
                }
                is SlotState.ValidPendingSidecar -> {
                    completePendingSidecarBestEffort(primaryState, dir, fileOps)
                    cleanupAllTempFiles(dir, fileOps)
                    SaveDiagnosticsLog.info("load_primary_completed_pending_sidecar")
                    return UnifiedLoadResult(
                        json = primaryState.json,
                        migratedFromLegacy = false,
                        recoveredFromBackup = false,
                        status = SaveLoadStatus.LOADED_PRIMARY
                    )
                }
                is SlotState.UnsupportedFuture -> {
                    SaveDiagnosticsLog.warn("load_blocked_future_schema_primary:v${primaryState.result.foundVersion}")
                    return UnifiedLoadResult(
                        json = null,
                        migratedFromLegacy = false,
                        recoveredFromBackup = false,
                        status = SaveLoadStatus.UNSUPPORTED_FUTURE_SCHEMA,
                        unsupportedFutureSchema = true
                    )
                }
                is SlotState.Invalid -> {
                    sawCorruption = true
                    SaveDiagnosticsLog.warn("load_primary_invalid:${primaryState.result::class.simpleName}")
                }
                SlotState.Missing -> Unit
            }

            // 2. Inspect Backup Generation 1 (.bak)
            when (val bak1State = inspectSlot(backup1, backup1Sha, backup1ShaTmp, fileOps)) {
                is SlotState.Valid -> {
                    cleanupAllTempFiles(dir, fileOps)
                    SaveDiagnosticsLog.warn("load_recovered_backup_1")
                    return UnifiedLoadResult(
                        json = bak1State.json,
                        migratedFromLegacy = false,
                        recoveredFromBackup = true,
                        status = SaveLoadStatus.RECOVERED_BACKUP_1
                    )
                }
                is SlotState.ValidPendingSidecar -> {
                    completePendingSidecarBestEffort(bak1State, dir, fileOps)
                    cleanupAllTempFiles(dir, fileOps)
                    SaveDiagnosticsLog.warn("load_recovered_backup_1_pending_sidecar")
                    return UnifiedLoadResult(
                        json = bak1State.json,
                        migratedFromLegacy = false,
                        recoveredFromBackup = true,
                        status = SaveLoadStatus.RECOVERED_BACKUP_1
                    )
                }
                is SlotState.UnsupportedFuture -> {
                    SaveDiagnosticsLog.warn("load_blocked_future_schema_backup1:v${bak1State.result.foundVersion}")
                    return UnifiedLoadResult(
                        json = null,
                        migratedFromLegacy = false,
                        recoveredFromBackup = false,
                        status = SaveLoadStatus.UNSUPPORTED_FUTURE_SCHEMA,
                        unsupportedFutureSchema = true
                    )
                }
                is SlotState.Invalid -> {
                    sawCorruption = true
                    SaveDiagnosticsLog.warn("load_backup1_invalid:${bak1State.result::class.simpleName}")
                }
                SlotState.Missing -> Unit
            }

            // 3. Inspect Backup Generation 2 (.bak.1)
            when (val bak2State = inspectSlot(backup2, backup2Sha, backup2ShaTmp, fileOps)) {
                is SlotState.Valid -> {
                    cleanupAllTempFiles(dir, fileOps)
                    SaveDiagnosticsLog.warn("load_recovered_backup_2")
                    return UnifiedLoadResult(
                        json = bak2State.json,
                        migratedFromLegacy = false,
                        recoveredFromBackup = true,
                        status = SaveLoadStatus.RECOVERED_BACKUP_2
                    )
                }
                is SlotState.ValidPendingSidecar -> {
                    completePendingSidecarBestEffort(bak2State, dir, fileOps)
                    cleanupAllTempFiles(dir, fileOps)
                    SaveDiagnosticsLog.warn("load_recovered_backup_2_pending_sidecar")
                    return UnifiedLoadResult(
                        json = bak2State.json,
                        migratedFromLegacy = false,
                        recoveredFromBackup = true,
                        status = SaveLoadStatus.RECOVERED_BACKUP_2
                    )
                }
                is SlotState.UnsupportedFuture -> {
                    SaveDiagnosticsLog.warn("load_blocked_future_schema_backup2:v${bak2State.result.foundVersion}")
                    return UnifiedLoadResult(
                        json = null,
                        migratedFromLegacy = false,
                        recoveredFromBackup = false,
                        status = SaveLoadStatus.UNSUPPORTED_FUTURE_SCHEMA,
                        unsupportedFutureSchema = true
                    )
                }
                is SlotState.Invalid -> {
                    sawCorruption = true
                    SaveDiagnosticsLog.warn("load_backup2_invalid:${bak2State.result::class.simpleName}")
                }
                SlotState.Missing -> Unit
            }

            // 4. Inspect leftover temporary and parked files deterministically
            val tempOutcome = inspectTemporaryCandidates(dir, fileOps)
            when (tempOutcome) {
                is TempInspectionOutcome.BlockedByFutureSchema -> {
                    SaveDiagnosticsLog.warn("load_blocked_future_schema_temp:v${tempOutcome.foundVersion}")
                    return UnifiedLoadResult(
                        json = null,
                        migratedFromLegacy = false,
                        recoveredFromBackup = false,
                        status = SaveLoadStatus.UNSUPPORTED_FUTURE_SCHEMA,
                        unsupportedFutureSchema = true
                    )
                }
                is TempInspectionOutcome.Recovered -> {
                    val winner = tempOutcome.winner
                    val promoted = promoteRecoveredCandidateToPrimary(dir, winner, fileOps)
                    if (promoted) {
                        cleanupAllTempFiles(dir, fileOps)
                    }
                    SaveDiagnosticsLog.warn("load_recovered_temp:slot=${winner.slotPriority}")
                    return UnifiedLoadResult(
                        json = winner.json,
                        migratedFromLegacy = false,
                        recoveredFromBackup = true,
                        status = SaveLoadStatus.RECOVERED_TEMP
                    )
                }
                is TempInspectionOutcome.NoneValid -> {
                    if (tempOutcome.sawInvalidTemp) {
                        sawCorruption = true
                    }
                    cleanupAllTempFiles(dir, fileOps)
                }
            }

            // 5. Automatic first-launch migration from legacy native Android save (keep legacy files untouched)
            val legacyPrimary = File(dir, LEGACY_SAVE_FILE)
            if (fileOps.exists(legacyPrimary) && fileOps.isFile(legacyPrimary)) {
                val rawLegacy = runCatching { fileOps.readBytes(legacyPrimary).toString(Charsets.UTF_8) }.getOrNull()
                val migrated = rawLegacy?.let { LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(it) }
                if (migrated != null) {
                    saveToDirectoryInternal(dir, migrated, force = true, fileOps = fileOps)
                    SaveDiagnosticsLog.info("load_migrated_legacy_primary")
                    return UnifiedLoadResult(
                        json = migrated,
                        migratedFromLegacy = true,
                        recoveredFromBackup = false,
                        status = SaveLoadStatus.MIGRATED_LEGACY
                    )
                }
            }

            val legacyBackup = File(dir, LEGACY_BACKUP_FILE)
            if (fileOps.exists(legacyBackup) && fileOps.isFile(legacyBackup)) {
                val rawLegacyBak = runCatching { fileOps.readBytes(legacyBackup).toString(Charsets.UTF_8) }.getOrNull()
                val migrated = rawLegacyBak?.let { LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(it) }
                if (migrated != null) {
                    saveToDirectoryInternal(dir, migrated, force = true, fileOps = fileOps)
                    SaveDiagnosticsLog.warn("load_migrated_legacy_backup")
                    return UnifiedLoadResult(
                        json = migrated,
                        migratedFromLegacy = true,
                        recoveredFromBackup = true,
                        status = SaveLoadStatus.MIGRATED_LEGACY_BACKUP
                    )
                }
            }

            return UnifiedLoadResult(
                json = null,
                migratedFromLegacy = false,
                recoveredFromBackup = false,
                status = if (sawCorruption) SaveLoadStatus.CORRUPT_UNRECOVERABLE else SaveLoadStatus.NO_SAVE
            )
        }

    fun saveToDirectory(dir: File, rawJson: String, force: Boolean = false): Boolean =
        saveToDirectory(dir, rawJson, force, defaultFileOps)

    internal fun saveToDirectory(
        dir: File,
        rawJson: String,
        force: Boolean = false,
        fileOps: SaveFileOps
    ): Boolean = synchronized(ioLock) {
        saveToDirectoryInternal(dir, rawJson, force, fileOps)
    }

    /**
     * Atomically commits and verifies the clean fresh primary save + SHA-256 sidecar FIRST,
     * and only afterwards deletes previous unified backups and temp files so pre-reset progress
     * cannot be resurrected on restart.
     *
     * A post-commit cleanup failure is logged and never invalidates the successfully committed
     * fresh save.
     */
    fun resetDirectoryToCleanSave(dir: File, freshJson: String): Boolean =
        resetDirectoryToCleanSave(dir, freshJson, defaultFileOps)

    internal fun resetDirectoryToCleanSave(
        dir: File,
        freshJson: String,
        fileOps: SaveFileOps
    ): Boolean = synchronized(ioLock) {
        val incomingValidation = SaveValidation.validateJson(freshJson)
        if (incomingValidation !is SaveValidationResult.Valid) {
            SaveDiagnosticsLog.warn("reset_rejected_invalid_payload:${incomingValidation::class.simpleName}")
            return false
        }

        val primary = File(dir, UNIFIED_SAVE_FILE)
        val primarySha = File(dir, UNIFIED_PRIMARY_CHECKSUM_FILE)
        val temp = File(dir, UNIFIED_TEMP_FILE)
        val tempSha = File(dir, UNIFIED_TEMP_CHECKSUM_FILE)

        var primaryReplaced = false
        var sidecarReplaced = false

        val commitOk = runCatching {
            fileOps.ensureDirectory(dir)
            val freshBytes = freshJson.toByteArray(Charsets.UTF_8)

            // 1. Stage, sync, and read-back verify fresh primary + sidecar before touching existing files
            writeVerifiedStagedPair(temp, tempSha, freshBytes, incomingValidation.sha256, fileOps)

            // 2. Commit fresh primary pair
            fileOps.replaceAtomically(temp, primary)
            primaryReplaced = true
            fileOps.replaceAtomically(tempSha, primarySha)
            sidecarReplaced = true
            fileOps.syncDirectory(dir)

            // 3. Verify committed primary pair on disk before removing old backups
            val committedState = inspectSlot(primary, primarySha, tempSha, fileOps)
            if (committedState !is SlotState.Valid || committedState.validation.sha256 != incomingValidation.sha256) {
                throw IOException("Committed clean reset save failed verification")
            }
            true
        }.getOrElse {
            SaveDiagnosticsLog.error("reset_commit_failed")
            if (!primaryReplaced) {
                deleteBestEffort(temp, fileOps)
                deleteBestEffort(tempSha, fileOps)
            } else if (!sidecarReplaced) {
                // Keep tempSha so startup can detect the incomplete pair commit cleanly
                deleteBestEffort(temp, fileOps)
            }
            false
        }

        if (!commitOk) return false

        // 4. Only after fresh primary + sidecar are committed and verified, delete old backups and temps.
        //    Cleanup failures must NOT invalidate the successfully committed fresh save.
        val cleanupTargets = listOf(
            File(dir, UNIFIED_BACKUP_FILE),
            File(dir, UNIFIED_BACKUP_CHECKSUM_FILE),
            File(dir, UNIFIED_BACKUP_2_FILE),
            File(dir, UNIFIED_BACKUP_2_CHECKSUM_FILE),
            File(dir, UNIFIED_BACKUP_TEMP_FILE),
            File(dir, UNIFIED_BACKUP_TEMP_CHECKSUM_FILE),
            File(dir, UNIFIED_BACKUP_2_TEMP_FILE),
            File(dir, UNIFIED_BACKUP_2_TEMP_CHECKSUM_FILE),
            File(dir, UNIFIED_RECOVER_TEMP_FILE),
            File(dir, UNIFIED_RECOVER_TEMP_CHECKSUM_FILE)
        )
        for (target in cleanupTargets) {
            if (!deleteBestEffort(target, fileOps)) {
                SaveDiagnosticsLog.warn("reset_cleanup_incomplete")
            }
        }
        cleanupParkedFilesBestEffort(dir, fileOps)
        return true
    }

    private fun saveToDirectoryInternal(
        dir: File,
        rawJson: String,
        force: Boolean,
        fileOps: SaveFileOps
    ): Boolean {
        val incomingValidation = SaveValidation.validateJson(rawJson)
        if (incomingValidation !is SaveValidationResult.Valid) {
            SaveDiagnosticsLog.warn("save_rejected_invalid:${incomingValidation::class.simpleName}")
            return false
        }

        val primary = File(dir, UNIFIED_SAVE_FILE)
        val primarySha = File(dir, UNIFIED_PRIMARY_CHECKSUM_FILE)
        val temp = File(dir, UNIFIED_TEMP_FILE)
        val tempSha = File(dir, UNIFIED_TEMP_CHECKSUM_FILE)

        val backup1 = File(dir, UNIFIED_BACKUP_FILE)
        val backup1Sha = File(dir, UNIFIED_BACKUP_CHECKSUM_FILE)
        val backup1Tmp = File(dir, UNIFIED_BACKUP_TEMP_FILE)
        val backup1ShaTmp = File(dir, UNIFIED_BACKUP_TEMP_CHECKSUM_FILE)

        val backup2 = File(dir, UNIFIED_BACKUP_2_FILE)
        val backup2Sha = File(dir, UNIFIED_BACKUP_2_CHECKSUM_FILE)
        val backup2Tmp = File(dir, UNIFIED_BACKUP_2_TEMP_FILE)
        val backup2ShaTmp = File(dir, UNIFIED_BACKUP_2_TEMP_CHECKSUM_FILE)

        var primaryReplaced = false
        var sidecarReplaced = false

        return runCatching {
            fileOps.ensureDirectory(dir)

            // Inspect existing primary FIRST. Unsupported future schema MUST NEVER be overwritten,
            // not even when force = true (import, migration, or fallback promotion).
            val primaryState = inspectSlot(primary, primarySha, tempSha, fileOps)
            if (primaryState is SlotState.UnsupportedFuture) {
                SaveDiagnosticsLog.warn("save_blocked_future_schema_primary:v${primaryState.result.foundVersion}")
                return false
            }

            val existingPrimaryValid: ValidSlotData? = when (primaryState) {
                is SlotState.Valid -> ValidSlotData(primaryState.bytes, primaryState.validation)
                is SlotState.ValidPendingSidecar -> ValidSlotData(primaryState.bytes, primaryState.validation)
                else -> null
            }

            val bak1State = inspectSlot(backup1, backup1Sha, backup1ShaTmp, fileOps)
            if (existingPrimaryValid == null && bak1State is SlotState.UnsupportedFuture) {
                SaveDiagnosticsLog.warn("save_blocked_future_schema_backup1:v${bak1State.result.foundVersion}")
                return false
            }

            val bak2State = inspectSlot(backup2, backup2Sha, backup2ShaTmp, fileOps)
            if (existingPrimaryValid == null && bak2State is SlotState.UnsupportedFuture) {
                SaveDiagnosticsLog.warn("save_blocked_future_schema_backup2:v${bak2State.result.foundVersion}")
                return false
            }

            // Guard against stale/out-of-order writes when both payloads carry a monotonic saveSeq.
            // `force = true` bypasses ordinary saveSeq ordering ONLY (never future-schema protection).
            if (!force && existingPrimaryValid != null) {
                val existingSeq = existingPrimaryValid.validation.saveSeq
                val incomingSeq = incomingValidation.saveSeq
                if (existingSeq != null && incomingSeq != null && incomingSeq < existingSeq) {
                    SaveDiagnosticsLog.warn("save_rejected_stale_seq")
                    return false
                }
            }

            val incomingBytes = rawJson.toByteArray(Charsets.UTF_8)

            // Stage 1: Stage, sync, and read-back verify incoming candidate BEFORE touching backups or primary
            writeVerifiedStagedPair(temp, tempSha, incomingBytes, incomingValidation.sha256, fileOps)

            // Stage 2: Crash-safe two-generation backup rotation (only when existing primary is valid)
            if (existingPrimaryValid != null) {
                val existingBak1Valid: ValidSlotData? = when (bak1State) {
                    is SlotState.Valid -> ValidSlotData(bak1State.bytes, bak1State.validation)
                    is SlotState.ValidPendingSidecar -> ValidSlotData(bak1State.bytes, bak1State.validation)
                    else -> null
                }

                // 2a. Promote validated .bak -> .bak.1 first so Gen 0 survives even if 2b crashes mid-pair
                if (existingBak1Valid != null) {
                    writeVerifiedStagedPair(
                        backup2Tmp,
                        backup2ShaTmp,
                        existingBak1Valid.bytes,
                        existingBak1Valid.validation.sha256,
                        fileOps
                    )
                    fileOps.replaceAtomically(backup2Tmp, backup2)
                    fileOps.replaceAtomically(backup2ShaTmp, backup2Sha)
                    fileOps.syncDirectory(dir)
                }

                // 2b. Copy validated primary -> .bak before replacing primary
                writeVerifiedStagedPair(
                    backup1Tmp,
                    backup1ShaTmp,
                    existingPrimaryValid.bytes,
                    existingPrimaryValid.validation.sha256,
                    fileOps
                )
                fileOps.replaceAtomically(backup1Tmp, backup1)
                fileOps.replaceAtomically(backup1ShaTmp, backup1Sha)
                fileOps.syncDirectory(dir)
            }

            // Stage 3: Commit primary pair (.bak now holds a complete verified copy of previous primary)
            fileOps.replaceAtomically(temp, primary)
            primaryReplaced = true
            fileOps.replaceAtomically(tempSha, primarySha)
            sidecarReplaced = true
            fileOps.syncDirectory(dir)

            // Best-effort cleanup of any leftover parked files
            cleanupParkedFilesBestEffort(dir, fileOps)
            true
        }.getOrElse {
            SaveDiagnosticsLog.error("save_failed")
            deleteBestEffort(backup1Tmp, fileOps)
            deleteBestEffort(backup2Tmp, fileOps)
            if (!primaryReplaced) {
                deleteBestEffort(temp, fileOps)
                deleteBestEffort(tempSha, fileOps)
                // Keep backup sidecar temps only if a backup replacement was already interrupted mid-pair
                deleteBestEffort(backup1ShaTmp, fileOps)
                deleteBestEffort(backup2ShaTmp, fileOps)
            } else if (!sidecarReplaced) {
                // Keep tempSha so startup detects the incomplete primary pair update deterministically
                deleteBestEffort(temp, fileOps)
            }
            false
        }
    }

    internal fun validateSavePayload(raw: String): SaveValidationResult =
        SaveValidation.validateJson(raw)

    internal fun extractSaveSeq(raw: String): Long? =
        (SaveValidation.validateJson(raw) as? SaveValidationResult.Valid)?.saveSeq

    internal fun isValidUnifiedJson(raw: String): Boolean =
        SaveValidation.validateJson(raw) is SaveValidationResult.Valid

    private fun writeVerifiedStagedPair(
        payloadTemp: File,
        sidecarTemp: File,
        payloadBytes: ByteArray,
        expectedSha256: String,
        fileOps: SaveFileOps
    ) {
        // 1. Write payload temp + fsync
        fileOps.writeAndSync(payloadTemp, payloadBytes)

        // 2. Read back payload temp from disk and verify exact SHA-256 + full structural validation
        val readBackBytes = fileOps.readBytes(payloadTemp)
        val readBackResult = SaveValidation.validateBytes(readBackBytes, expectedSha256 = expectedSha256)
        if (readBackResult !is SaveValidationResult.Valid || readBackResult.sha256 != expectedSha256) {
            throw IOException("Staged payload read-back verification failed")
        }

        // 3. Write sidecar temp + fsync + read-back verify
        val sidecarBytes = SaveIntegrity.formatSidecarBytes(expectedSha256)
        fileOps.writeAndSync(sidecarTemp, sidecarBytes)
        val readBackSidecar = fileOps.readBytes(sidecarTemp).toString(Charsets.UTF_8)
        val parsedDigest = SaveIntegrity.parseSidecarDigest(readBackSidecar)
        if (parsedDigest != expectedSha256) {
            throw IOException("Staged SHA-256 sidecar read-back verification failed")
        }
    }

    private fun inspectSlot(
        payloadFile: File,
        checksumFile: File,
        stagedChecksumFile: File,
        fileOps: SaveFileOps
    ): SlotState {
        if (!fileOps.exists(payloadFile) || !fileOps.isFile(payloadFile)) {
            return SlotState.Missing
        }
        val bytes = runCatching { fileOps.readBytes(payloadFile) }.getOrNull()
            ?: return SlotState.Invalid(SaveValidationResult.CorruptedOrTruncated("Failed to read save file"))
        if (bytes.isEmpty()) {
            return SlotState.Invalid(SaveValidationResult.CorruptedOrTruncated("Save file is empty"))
        }

        val hasCommittedSidecar = fileOps.exists(checksumFile)
        val hasStagedSidecar = fileOps.exists(stagedChecksumFile)

        if (hasCommittedSidecar) {
            if (!fileOps.isFile(checksumFile)) {
                return SlotState.Invalid(SaveValidationResult.IntegrityCheckFailed("Sidecar path is not a file"))
            }
            val rawSidecar = runCatching { fileOps.readBytes(checksumFile).toString(Charsets.UTF_8) }.getOrNull()
                ?: return SlotState.Invalid(SaveValidationResult.IntegrityCheckFailed("Failed to read SHA-256 sidecar"))
            val result = SaveValidation.validateBytes(bytes, expectedSha256 = rawSidecar)
            return toSlotState(bytes, result)
        }

        if (hasStagedSidecar) {
            // Incomplete pair update on a slot without a prior committed sidecar (e.g. first-ever save
            // crashed between payload rename and sidecar rename). Never misclassify as pre-upgrade save!
            if (!fileOps.isFile(stagedChecksumFile)) {
                return SlotState.Invalid(SaveValidationResult.IntegrityCheckFailed("Pending sidecar path is not a file"))
            }
            val rawPendingSidecar = runCatching {
                fileOps.readBytes(stagedChecksumFile).toString(Charsets.UTF_8)
            }.getOrNull()
                ?: return SlotState.Invalid(SaveValidationResult.IntegrityCheckFailed("Failed to read pending SHA-256 sidecar"))
            val result = SaveValidation.validateBytes(bytes, expectedSha256 = rawPendingSidecar)
            return when (result) {
                is SaveValidationResult.Valid -> SlotState.ValidPendingSidecar(
                    json = bytes.toString(Charsets.UTF_8),
                    bytes = bytes,
                    validation = result,
                    pendingSidecarFile = stagedChecksumFile,
                    committedSidecarFile = checksumFile
                )
                is SaveValidationResult.UnsupportedSchemaVersion -> SlotState.UnsupportedFuture(result)
                else -> SlotState.Invalid(result)
            }
        }

        // Backward-compatible pre-upgrade save without a sidecar file: still requires full structural validation
        val result = SaveValidation.validateBytes(bytes, expectedSha256 = null)
        return toSlotState(bytes, result)
    }

    private fun toSlotState(bytes: ByteArray, result: SaveValidationResult): SlotState = when (result) {
        is SaveValidationResult.Valid -> SlotState.Valid(
            json = bytes.toString(Charsets.UTF_8),
            bytes = bytes,
            validation = result
        )
        is SaveValidationResult.UnsupportedSchemaVersion -> SlotState.UnsupportedFuture(result)
        else -> SlotState.Invalid(result)
    }

    private fun inspectTemporaryCandidates(dir: File, fileOps: SaveFileOps): TempInspectionOutcome {
        // Deterministic candidate list: temp files + any API 24-25 parked `.prev` files
        val specs = listOf(
            TempCandidateSpec(0, File(dir, UNIFIED_TEMP_FILE), File(dir, UNIFIED_TEMP_CHECKSUM_FILE)),
            TempCandidateSpec(1, File(dir, "$UNIFIED_SAVE_FILE${PlatformSaveFileOps.LEGACY_PARK_SUFFIX}"), null),
            TempCandidateSpec(2, File(dir, UNIFIED_BACKUP_TEMP_FILE), File(dir, UNIFIED_BACKUP_TEMP_CHECKSUM_FILE)),
            TempCandidateSpec(3, File(dir, "$UNIFIED_BACKUP_FILE${PlatformSaveFileOps.LEGACY_PARK_SUFFIX}"), null),
            TempCandidateSpec(4, File(dir, UNIFIED_BACKUP_2_TEMP_FILE), File(dir, UNIFIED_BACKUP_2_TEMP_CHECKSUM_FILE)),
            TempCandidateSpec(5, File(dir, "$UNIFIED_BACKUP_2_FILE${PlatformSaveFileOps.LEGACY_PARK_SUFFIX}"), null),
            TempCandidateSpec(6, File(dir, UNIFIED_RECOVER_TEMP_FILE), File(dir, UNIFIED_RECOVER_TEMP_CHECKSUM_FILE))
        )

        val validCandidates = mutableListOf<RecoveredTempCandidate>()
        var sawInvalidTemp = false

        for (spec in specs) {
            if (!fileOps.exists(spec.payloadFile) || !fileOps.isFile(spec.payloadFile)) continue
            val bytes = runCatching { fileOps.readBytes(spec.payloadFile) }.getOrNull()
            if (bytes == null || bytes.isEmpty()) {
                sawInvalidTemp = true
                continue
            }

            val expectedSha: String? = if (spec.sidecarFile != null && fileOps.exists(spec.sidecarFile)) {
                if (!fileOps.isFile(spec.sidecarFile)) {
                    sawInvalidTemp = true
                    continue
                }
                runCatching { fileOps.readBytes(spec.sidecarFile).toString(Charsets.UTF_8) }.getOrNull() ?: ""
            } else {
                null
            }

            when (val res = SaveValidation.validateBytes(bytes, expectedSha256 = expectedSha)) {
                is SaveValidationResult.UnsupportedSchemaVersion -> {
                    // Never promote an older temp candidate if a future-schema candidate exists
                    return TempInspectionOutcome.BlockedByFutureSchema(res.foundVersion)
                }
                is SaveValidationResult.Valid -> {
                    validCandidates.add(
                        RecoveredTempCandidate(
                            slotPriority = spec.priority,
                            json = bytes.toString(Charsets.UTF_8),
                            bytes = bytes,
                            validation = res
                        )
                    )
                }
                else -> {
                    sawInvalidTemp = true
                }
            }
        }

        if (validCandidates.isEmpty()) {
            return TempInspectionOutcome.NoneValid(sawInvalidTemp)
        }

        val winner = validCandidates.minWithOrNull(TEMP_CANDIDATE_ORDER)!!
        return TempInspectionOutcome.Recovered(winner)
    }

    private fun promoteRecoveredCandidateToPrimary(
        dir: File,
        candidate: RecoveredTempCandidate,
        fileOps: SaveFileOps
    ): Boolean {
        val primary = File(dir, UNIFIED_SAVE_FILE)
        val primarySha = File(dir, UNIFIED_PRIMARY_CHECKSUM_FILE)
        val recoverTmp = File(dir, UNIFIED_RECOVER_TEMP_FILE)
        val recoverShaTmp = File(dir, UNIFIED_RECOVER_TEMP_CHECKSUM_FILE)

        return runCatching {
            writeVerifiedStagedPair(
                recoverTmp,
                recoverShaTmp,
                candidate.bytes,
                candidate.validation.sha256,
                fileOps
            )
            fileOps.replaceAtomically(recoverTmp, primary)
            fileOps.replaceAtomically(recoverShaTmp, primarySha)
            fileOps.syncDirectory(dir)
            true
        }.getOrElse {
            deleteBestEffort(recoverTmp, fileOps)
            deleteBestEffort(recoverShaTmp, fileOps)
            false
        }
    }

    private fun completePendingSidecarBestEffort(
        state: SlotState.ValidPendingSidecar,
        dir: File,
        fileOps: SaveFileOps
    ) {
        runCatching {
            fileOps.replaceAtomically(state.pendingSidecarFile, state.committedSidecarFile)
            fileOps.syncDirectory(dir)
        }
    }

    private fun cleanupAllTempFiles(dir: File, fileOps: SaveFileOps) {
        val tempNames = listOf(
            UNIFIED_TEMP_FILE,
            UNIFIED_TEMP_CHECKSUM_FILE,
            UNIFIED_BACKUP_TEMP_FILE,
            UNIFIED_BACKUP_TEMP_CHECKSUM_FILE,
            UNIFIED_BACKUP_2_TEMP_FILE,
            UNIFIED_BACKUP_2_TEMP_CHECKSUM_FILE,
            UNIFIED_RECOVER_TEMP_FILE,
            UNIFIED_RECOVER_TEMP_CHECKSUM_FILE
        )
        for (name in tempNames) {
            deleteBestEffort(File(dir, name), fileOps)
        }
        cleanupParkedFilesBestEffort(dir, fileOps)
    }

    private fun cleanupParkedFilesBestEffort(dir: File, fileOps: SaveFileOps) {
        val suffix = PlatformSaveFileOps.LEGACY_PARK_SUFFIX
        val parkedNames = listOf(
            "$UNIFIED_SAVE_FILE$suffix",
            "$UNIFIED_PRIMARY_CHECKSUM_FILE$suffix",
            "$UNIFIED_BACKUP_FILE$suffix",
            "$UNIFIED_BACKUP_CHECKSUM_FILE$suffix",
            "$UNIFIED_BACKUP_2_FILE$suffix",
            "$UNIFIED_BACKUP_2_CHECKSUM_FILE$suffix"
        )
        for (name in parkedNames) {
            deleteBestEffort(File(dir, name), fileOps)
        }
    }

    private fun deleteBestEffort(file: File, fileOps: SaveFileOps): Boolean = runCatching {
        if (!fileOps.exists(file)) return true
        // Never recursively delete directories (preserves non-destructive behavior when blocked by dir)
        if (!fileOps.isFile(file)) return false
        fileOps.deleteFile(file)
    }.getOrDefault(false)

    private data class ValidSlotData(
        val bytes: ByteArray,
        val validation: SaveValidationResult.Valid
    )

    private sealed class SlotState {
        object Missing : SlotState()
        data class Valid(
            val json: String,
            val bytes: ByteArray,
            val validation: SaveValidationResult.Valid
        ) : SlotState()

        data class ValidPendingSidecar(
            val json: String,
            val bytes: ByteArray,
            val validation: SaveValidationResult.Valid,
            val pendingSidecarFile: File,
            val committedSidecarFile: File
        ) : SlotState()

        data class UnsupportedFuture(
            val result: SaveValidationResult.UnsupportedSchemaVersion
        ) : SlotState()

        data class Invalid(
            val result: SaveValidationResult
        ) : SlotState()
    }

    private data class TempCandidateSpec(
        val priority: Int,
        val payloadFile: File,
        val sidecarFile: File?
    )

    private data class RecoveredTempCandidate(
        val slotPriority: Int,
        val json: String,
        val bytes: ByteArray,
        val validation: SaveValidationResult.Valid
    )

    private sealed class TempInspectionOutcome {
        data class Recovered(val winner: RecoveredTempCandidate) : TempInspectionOutcome()
        data class BlockedByFutureSchema(val foundVersion: Int) : TempInspectionOutcome()
        data class NoneValid(val sawInvalidTemp: Boolean) : TempInspectionOutcome()
    }

    /**
     * Deterministic ordering for multiple valid temporary candidates (best candidate sorts first):
     * 1. Candidates carrying a numeric `saveSeq` take precedence over legacy v1 saves without `saveSeq`.
     * 2. Higher `saveSeq` wins.
     * 3. Higher `schemaVersion` (v2 over v1) wins.
     * 4. Newer non-null `savedAt` ISO-8601 string wins (non-null beats null).
     * 5. Deterministic slot priority (`primary.tmp` > `primary.prev` > `.bak.tmp` > ...).
     */
    private val TEMP_CANDIDATE_ORDER = Comparator<RecoveredTempCandidate> { a, b ->
        val seqA = a.validation.saveSeq
        val seqB = b.validation.saveSeq
        if (seqA != null && seqB == null) return@Comparator -1
        if (seqA == null && seqB != null) return@Comparator 1
        if (seqA != null && seqB != null && seqA != seqB) {
            return@Comparator seqB.compareTo(seqA)
        }
        if (a.validation.schemaVersion != b.validation.schemaVersion) {
            return@Comparator b.validation.schemaVersion.compareTo(a.validation.schemaVersion)
        }
        val atA = a.validation.savedAt
        val atB = b.validation.savedAt
        if (atA != null && atB == null) return@Comparator -1
        if (atA == null && atB != null) return@Comparator 1
        if (atA != null && atB != null && atA != atB) {
            return@Comparator atB.compareTo(atA)
        }
        a.slotPriority.compareTo(b.slotPriority)
    }
}
