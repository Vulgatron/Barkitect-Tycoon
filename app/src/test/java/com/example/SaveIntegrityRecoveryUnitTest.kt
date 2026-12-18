package com.example

import com.example.web.JsonObj
import com.example.web.LegacyAndroidSaveMigrator
import com.example.web.PlatformSaveFileOps
import com.example.web.SaveIntegrity
import com.example.web.SaveJson
import com.example.web.SaveLoadStatus
import com.example.web.SaveValidation
import com.example.web.SaveValidationResult
import com.example.web.UnifiedSaveStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.file.Files

/**
 * Phase 1, Step 5 pure-JVM test suite covering:
 * 1. Structured validation, parser bounds, non-finite number rejection, and SHA-256 sidecars
 * 2. Strict unsupported-future-schema preservation (never bypassed by `force = true` or startup fallback)
 * 3. Crash-safe JSON/SHA-256 pair commits & failure injection across every write/sync/read-back/rotation/commit stage
 * 4. Both API 26+ NIO atomic move and API 24–25 non-destructive `.prev` fallback + rollback mechanics
 * 5. Two-generation backup rotation (`.bak` and `.bak.1`) and deterministic multi-temp recovery
 * 6. Clean reset commit-before-cleanup semantics and cleanup-failure isolation
 * 7. Byte-for-byte JS v2 envelope and legacy v1/Android migration compatibility
 */
class SaveIntegrityRecoveryUnitTest {

    private fun withTempDir(prefix: String, block: (File) -> Unit) {
        val dir = Files.createTempDirectory(prefix).toFile()
        try {
            block(dir)
        } finally {
            dir.deleteRecursively()
        }
    }

    private fun v2Save(
        seq: Long = 1L,
        cash: Int = 500,
        day: Int = 3,
        schemaVersion: Int = 2,
        savedAt: String = "2026-12-18T12:00:00.000Z",
        format: String = UnifiedSaveStore.CANONICAL_FORMAT
    ): String = """
        {
          "format": "$format",
          "schemaVersion": $schemaVersion,
          "saveSeq": $seq,
          "savedAt": "$savedAt",
          "data": {
            "cash": $cash,
            "dayNumber": $day,
            "simSpeed": 1,
            "tutorialStep": 4,
            "parks": {
              "NEIGHBORHOOD_MEADOW": {
                "parkId": "NEIGHBORHOOD_MEADOW",
                "unlocked": true,
                "admissionFee": 15,
                "rating": 4.2,
                "structures": [],
                "staff": [],
                "fences": {},
                "pathTiles": {}
              }
            }
          }
        }
    """.trimIndent()

    private fun v1FlatSave(cash: Int = 250, day: Int = 2): String = """
        {
          "cash": $cash,
          "dayNumber": $day,
          "parks": {
            "NEIGHBORHOOD_MEADOW": {
              "parkId": "NEIGHBORHOOD_MEADOW",
              "unlocked": true,
              "structures": [],
              "staff": [],
              "fences": {},
              "pathTiles": {}
            }
          }
        }
    """.trimIndent()

    private fun extractCash(json: String): Int {
        val root = SaveJson.parseObject(json)
        val data = root.optJSONObject("data") ?: root
        return data.optInt("cash", -1)
    }

    // -------------------------------------------------------------------------
    // 1. Validation, Parser Bounds, Non-Finite Numbers & SHA-256 Integrity
    // -------------------------------------------------------------------------

    @Test
    fun `validates canonical v2 and legacy v1 saves and rejects malformed categories distinctly`() {
        val validV2 = SaveValidation.validateJson(v2Save(seq = 7, cash = 1200))
        assertTrue(validV2 is SaveValidationResult.Valid)
        validV2 as SaveValidationResult.Valid
        assertEquals(2, validV2.schemaVersion)
        assertEquals(7L, validV2.saveSeq)
        assertEquals(64, validV2.sha256.length)

        val validV1 = SaveValidation.validateJson(v1FlatSave(cash = 350))
        assertTrue(validV1 is SaveValidationResult.Valid)
        assertEquals(1, (validV1 as SaveValidationResult.Valid).schemaVersion)
        assertNull(validV1.saveSeq)

        // Truncated / corrupt JSON / non-UTF-8
        assertTrue(SaveValidation.validateJson("") is SaveValidationResult.CorruptedOrTruncated)
        assertTrue(SaveValidation.validateJson("{\"format\":\"barkitect") is SaveValidationResult.CorruptedOrTruncated)
        assertTrue(SaveValidation.validateBytes(byteArrayOf(0xFF.toByte(), 0xFE.toByte(), 0x00, 0x01)) is SaveValidationResult.CorruptedOrTruncated)

        // Unsupported future schema (even with completely new v3 layout)
        val futureRes = SaveValidation.validateJson("""{"schemaVersion":99,"futureWorld":{"ok":true}}""")
        assertTrue(futureRes is SaveValidationResult.UnsupportedSchemaVersion)
        assertEquals(99, (futureRes as SaveValidationResult.UnsupportedSchemaVersion).foundVersion)

        // Invalid envelope cases
        assertTrue(SaveValidation.validateJson(v2Save(schemaVersion = 0)) is SaveValidationResult.InvalidEnvelope)
        assertTrue(SaveValidation.validateJson(v2Save(format = "other-game")) is SaveValidationResult.InvalidEnvelope)
        assertTrue(
            SaveValidation.validateJson("""{"format":"barkitect-tycoon-save","schemaVersion":2,"saveSeq":-5,"data":{"parks":{"NEIGHBORHOOD_MEADOW":{}}}}""")
                is SaveValidationResult.InvalidEnvelope
        )
        assertTrue(
            SaveValidation.validateJson("""{"format":"barkitect-tycoon-save","schemaVersion":2,"savedAt":"","data":{"parks":{"NEIGHBORHOOD_MEADOW":{}}}}""")
                is SaveValidationResult.InvalidEnvelope
        )
        assertTrue(
            SaveValidation.validateJson("""{"format":"barkitect-tycoon-save","schemaVersion":2,"data":[]}""")
                is SaveValidationResult.InvalidEnvelope
        )

        // Invalid payload cases (missing park, wrong types, negative dayNumber)
        assertTrue(
            SaveValidation.validateJson("""{"format":"barkitect-tycoon-save","schemaVersion":2,"data":{"cash":100,"parks":{}}}""")
                is SaveValidationResult.InvalidPayload
        )
        assertTrue(
            SaveValidation.validateJson("""{"format":"barkitect-tycoon-save","schemaVersion":2,"data":{"cash":"not-a-number","parks":{"NEIGHBORHOOD_MEADOW":{}}}}""")
                is SaveValidationResult.InvalidPayload
        )
        assertTrue(
            SaveValidation.validateJson("""{"format":"barkitect-tycoon-save","schemaVersion":2,"data":{"dayNumber":-2,"parks":{"NEIGHBORHOOD_MEADOW":{}}}}""")
                is SaveValidationResult.InvalidPayload
        )
        assertTrue(
            SaveValidation.validateJson("""{"format":"barkitect-tycoon-save","schemaVersion":2,"data":{"parks":{"NEIGHBORHOOD_MEADOW":{"structures":{}}}}}""")
                is SaveValidationResult.InvalidPayload
        )
    }

    @Test
    fun `enforces parser nesting depth, collection size, payload byte limit, and non-finite rejection`() {
        // Excessive nesting depth (> 32) rejected during parsing before stack overflow
        val deepObjJson = "{\"a\":".repeat(40) + "1" + "}".repeat(40)
        val deepObjRes = SaveValidation.validateJson(deepObjJson)
        assertTrue("Deeply nested JSON object must fail as InvalidPayload, got $deepObjRes", deepObjRes is SaveValidationResult.InvalidPayload)

        val deepArrJson = "{\"a\":" + "[".repeat(35) + "1" + "]".repeat(35) + "}"
        val deepArrRes = SaveValidation.validateJson(deepArrJson)
        assertTrue("Deeply nested JSON array must fail as InvalidPayload, got $deepArrRes", deepArrRes is SaveValidationResult.InvalidPayload)

        // Collection bound check on park structures (> MAX_STRUCTURES = 2000)
        val tooManyStructures = buildString {
            append("""{"format":"barkitect-tycoon-save","schemaVersion":2,"data":{"parks":{"NEIGHBORHOOD_MEADOW":{"structures":[""")
            for (i in 0 until SaveValidation.MAX_STRUCTURES + 1) {
                if (i > 0) append(',')
                append("1")
            }
            append("]}}}}")
        }
        assertTrue(SaveValidation.validateJson(tooManyStructures) is SaveValidationResult.InvalidPayload)

        // Parser hard collection cap enforced directly during parsing
        val tinyLimitErr = runCatching {
            SaveJson.parseObject("""{"a":[1,2,3,4,5]}""", maxCollectionEntries = 3)
        }.exceptionOrNull()
        assertNotNull("Expected collection limit exception", tinyLimitErr)

        // Parser hard byte limit enforced directly before parsing
        val byteLimitErr = runCatching {
            SaveJson.parseObject("""{"parks":{"NEIGHBORHOOD_MEADOW":{}}}""", maxBytes = 10)
        }.exceptionOrNull()
        assertNotNull("Expected byte limit exception", byteLimitErr)

        // Non-finite numeric overflow (1e9999 -> Infinity) rejected during parsing
        val overflowJson = """{"format":"barkitect-tycoon-save","schemaVersion":2,"data":{"cash":1e9999,"parks":{"NEIGHBORHOOD_MEADOW":{}}}}"""
        assertTrue(SaveValidation.validateJson(overflowJson) is SaveValidationResult.CorruptedOrTruncated)

        // Non-finite Double/Float rejected during serialization
        for (bad in listOf(Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY, Float.NaN, Float.POSITIVE_INFINITY)) {
            val obj = JsonObj().put("v", bad)
            try {
                obj.toString()
                fail("Expected non-finite value $bad to fail JSON serialization")
            } catch (_: IllegalArgumentException) {
                // Expected
            }
        }
    }

    @Test
    fun `verifies SHA-256 sidecar integrity and maintains backward compatibility for sidecar-less saves`() =
        withTempDir("barkitect_sha_test") { dir ->
            val payload = v2Save(seq = 1, cash = 880)
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, payload))

            val primaryFile = File(dir, UnifiedSaveStore.UNIFIED_SAVE_FILE)
            val sidecarFile = File(dir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE)
            assertTrue(sidecarFile.exists())
            assertEquals(SaveIntegrity.sha256Hex(payload), SaveIntegrity.parseSidecarDigest(sidecarFile.readText(Charsets.UTF_8)))
            // JSON payload on disk is byte-for-byte identical to JS payload (sidecar does not mutate JSON)
            assertEquals(payload, primaryFile.readText(Charsets.UTF_8))

            // Tampering with JSON without updating sidecar triggers IntegrityCheckFailed
            val tampered = payload.replace("\"cash\": 880", "\"cash\": 999")
            primaryFile.writeText(tampered, Charsets.UTF_8)
            val failedCheck = SaveValidation.validateBytes(
                primaryFile.readBytes(),
                expectedSha256 = sidecarFile.readText(Charsets.UTF_8)
            )
            assertTrue(failedCheck is SaveValidationResult.IntegrityCheckFailed)

            // Malformed sidecar also triggers IntegrityCheckFailed
            sidecarFile.writeText("not-a-valid-sha256", Charsets.UTF_8)
            val loadBadSidecar = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertNull(loadBadSidecar.json)
            assertEquals(SaveLoadStatus.CORRUPT_UNRECOVERABLE, loadBadSidecar.status)

            // Pre-upgrade save without sidecar remains loadable if structurally valid
            sidecarFile.delete()
            primaryFile.writeText(payload, Charsets.UTF_8)
            val legacyNoSidecar = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertEquals(SaveLoadStatus.LOADED_PRIMARY, legacyNoSidecar.status)
            assertEquals(payload, legacyNoSidecar.json)
        }

    // -------------------------------------------------------------------------
    // 2. Strict Future-Schema Protection (Never Bypassed by force = true)
    // -------------------------------------------------------------------------

    @Test
    fun `preserves unsupported future-schema primary untouched on startup and blocks normal AND forced overwrites`() =
        withTempDir("barkitect_future_schema") { dir ->
            // Seed valid v2 backup first
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 1, cash = 400)))
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 2, cash = 600)))

            // Replace primary with a valid v99 future-schema save + matching sidecar
            val futurePayload = v2Save(seq = 50, cash = 99999, schemaVersion = 99)
            val primaryFile = File(dir, UnifiedSaveStore.UNIFIED_SAVE_FILE)
            val primarySha = File(dir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE)
            primaryFile.writeText(futurePayload, Charsets.UTF_8)
            primarySha.writeBytes(SaveIntegrity.formatSidecarBytes(SaveIntegrity.sha256Hex(futurePayload)))

            // Startup MUST NOT silently downgrade to older .bak or .bak.1
            val loaded = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertNull("Future-schema primary must return no loadable save", loaded.json)
            assertTrue(loaded.unsupportedFutureSchema)
            assertFalse(loaded.recoveredFromBackup)
            assertEquals(SaveLoadStatus.UNSUPPORTED_FUTURE_SCHEMA, loaded.status)
            assertEquals(futurePayload, primaryFile.readText(Charsets.UTF_8))

            // Normal save MUST fail and preserve future-schema primary
            assertFalse(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 100, cash = 10), force = false))
            // Forced save (import / browser localStorage promotion / migration) MUST ALSO fail!
            assertFalse(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 100, cash = 10), force = true))
            assertEquals(futurePayload, primaryFile.readText(Charsets.UTF_8))
        }

    // -------------------------------------------------------------------------
    // 3. Crash-Safe Pair Commit & Failure Injection at Every Stage
    // -------------------------------------------------------------------------

    private open class FaultInjectingFileOps(
        useNioAtomicMove: Boolean = true,
        private val onWrite: ((File) -> Unit)? = null,
        private val onSync: ((File) -> Unit)? = null,
        private val onRead: ((File, ByteArray) -> ByteArray)? = null,
        private val onReplace: ((File, File) -> Unit)? = null,
        private val onDelete: ((File) -> Boolean?)? = null
    ) : PlatformSaveFileOps(useNioAtomicMove = useNioAtomicMove) {

        override fun writePayloadToStream(fos: FileOutputStream, file: File, bytes: ByteArray) {
            onWrite?.invoke(file)
            super.writePayloadToStream(fos, file, bytes)
        }

        override fun syncFileDescriptor(fos: FileOutputStream, file: File) {
            onSync?.invoke(file)
            super.syncFileDescriptor(fos, file)
        }

        override fun readBytes(file: File): ByteArray {
            val bytes = super.readBytes(file)
            return onRead?.invoke(file, bytes) ?: bytes
        }

        override fun replaceAtomically(source: File, destination: File) {
            onReplace?.invoke(source, destination)
            super.replaceAtomically(source, destination)
        }

        override fun deleteFile(file: File): Boolean {
            val overrideResult = onDelete?.invoke(file)
            return overrideResult ?: super.deleteFile(file)
        }
    }

    @Test
    fun `failure injection across every write, sync, read-back, backup rotation, and sidecar stage preserves a valid save`() {
        val failureStages = listOf(
            "temp_write",
            "temp_sync",
            "temp_readback_corrupt",
            "temp_sidecar_write",
            "bak2_write",
            "bak2_replace_payload",
            "bak2_replace_sidecar",
            "bak1_write",
            "bak1_replace_payload",
            "bak1_replace_sidecar",
            "primary_replace_payload",
            "primary_replace_sidecar"
        )

        for (stage in failureStages) {
            withTempDir("barkitect_fault_$stage") { dir ->
                // Seed three generations: .bak.1 = cash 100, .bak = cash 200, primary = cash 300
                assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 1, cash = 100)))
                assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 2, cash = 200)))
                assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 3, cash = 300)))

                val faultOps = FaultInjectingFileOps(
                    onWrite = { file ->
                        if (stage == "temp_write" && file.name == UnifiedSaveStore.UNIFIED_TEMP_FILE) {
                            throw IOException("Injected temp write failure")
                        }
                        if (stage == "temp_sidecar_write" && file.name == UnifiedSaveStore.UNIFIED_TEMP_CHECKSUM_FILE) {
                            throw IOException("Injected temp sidecar write failure")
                        }
                        if (stage == "bak2_write" && file.name == UnifiedSaveStore.UNIFIED_BACKUP_2_TEMP_FILE) {
                            throw IOException("Injected bak2 write failure")
                        }
                        if (stage == "bak1_write" && file.name == UnifiedSaveStore.UNIFIED_BACKUP_TEMP_FILE) {
                            throw IOException("Injected bak1 write failure")
                        }
                    },
                    onSync = { file ->
                        if (stage == "temp_sync" && file.name == UnifiedSaveStore.UNIFIED_TEMP_FILE) {
                            throw IOException("Injected fd.sync failure")
                        }
                    },
                    onRead = { file, bytes ->
                        if (stage == "temp_readback_corrupt" && file.name == UnifiedSaveStore.UNIFIED_TEMP_FILE) {
                            // Simulate bit-flip on read-back verification before replacing primary
                            bytes.copyOf().also { it[it.lastIndex] = 'X'.code.toByte() }
                        } else {
                            bytes
                        }
                    },
                    onReplace = { _, dst ->
                        if (stage == "bak2_replace_payload" && dst.name == UnifiedSaveStore.UNIFIED_BACKUP_2_FILE) {
                            throw IOException("Injected bak2 replace failure")
                        }
                        if (stage == "bak2_replace_sidecar" && dst.name == UnifiedSaveStore.UNIFIED_BACKUP_2_CHECKSUM_FILE) {
                            throw IOException("Injected bak2 sidecar replace failure")
                        }
                        if (stage == "bak1_replace_payload" && dst.name == UnifiedSaveStore.UNIFIED_BACKUP_FILE) {
                            throw IOException("Injected bak1 replace failure")
                        }
                        if (stage == "bak1_replace_sidecar" && dst.name == UnifiedSaveStore.UNIFIED_BACKUP_CHECKSUM_FILE) {
                            throw IOException("Injected bak1 sidecar replace failure")
                        }
                        if (stage == "primary_replace_payload" && dst.name == UnifiedSaveStore.UNIFIED_SAVE_FILE) {
                            throw IOException("Injected primary replace failure")
                        }
                        if (stage == "primary_replace_sidecar" && dst.name == UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE) {
                            throw IOException("Injected primary sidecar replace failure (split pair)")
                        }
                    }
                )

                val saved = UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 4, cash = 400), force = false, fileOps = faultOps)
                assertFalse("Save must report false when stage '$stage' fails", saved)

                // Verify startup recovers a known-good committed save (cash 300) cleanly!
                val recovered = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
                assertNotNull("Must recover a valid save after failure at stage '$stage'", recovered.json)
                assertEquals(
                    "Previous committed generation (cash=300) must be recovered after failure at stage '$stage'",
                    300,
                    extractCash(recovered.json!!)
                )
                if (stage == "primary_replace_sidecar") {
                    assertTrue(
                        "Split primary/sidecar pair must be detected and recovered from .bak",
                        recovered.recoveredFromBackup
                    )
                    assertEquals(SaveLoadStatus.RECOVERED_BACKUP_1, recovered.status)
                }
            }
        }
    }

    @Test
    fun `first-ever save interrupted between primary move and sidecar move detects incomplete pair and completes cleanly`() =
        withTempDir("barkitect_first_save_split") { dir ->
            val firstPayload = v2Save(seq = 1, cash = 555)
            val splitOps = FaultInjectingFileOps(
                onReplace = { _, dst ->
                    if (dst.name == UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE) {
                        throw IOException("Simulated crash before first-save sidecar rename")
                    }
                }
            )

            assertFalse(UnifiedSaveStore.saveToDirectory(dir, firstPayload, fileOps = splitOps))
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_SAVE_FILE).exists())
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE).exists())
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_TEMP_CHECKSUM_FILE).exists())

            // Case A: Primary bytes match pending sidecar -> startup completes sidecar commit safely
            val loaded = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertEquals(SaveLoadStatus.LOADED_PRIMARY, loaded.status)
            assertEquals(555, extractCash(loaded.json!!))
            assertTrue("Pending sidecar must be finalized to primary.sha256", File(dir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE).exists())
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_TEMP_CHECKSUM_FILE).exists())

            // Case B: If primary bytes were tampered while pending sidecar existed, must reject as IntegrityCheckFailed
            File(dir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE).delete()
            File(dir, UnifiedSaveStore.UNIFIED_TEMP_CHECKSUM_FILE)
                .writeBytes(SaveIntegrity.formatSidecarBytes(SaveIntegrity.sha256Hex(firstPayload)))
            File(dir, UnifiedSaveStore.UNIFIED_SAVE_FILE)
                .writeText(firstPayload.replace("555", "999"), Charsets.UTF_8)

            val rejected = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertNull("Mismatched pending sidecar must NOT be accepted as pre-upgrade save", rejected.json)
            assertEquals(SaveLoadStatus.CORRUPT_UNRECOVERABLE, rejected.status)
        }

    // -------------------------------------------------------------------------
    // 4. Android API 24–25 Non-Destructive Fallback & Rollback Mechanics
    // -------------------------------------------------------------------------

    @Test
    fun `API 24-25 non-destructive replacement fallback succeeds without deleting destination first and rolls back on write error`() =
        withTempDir("barkitect_api24_fallback") { dir ->
            val api24Ops = PlatformSaveFileOps(useNioAtomicMove = false)
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 1, cash = 100), fileOps = api24Ops))
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 2, cash = 200), fileOps = api24Ops))
            assertEquals(200, extractCash(UnifiedSaveStore.loadOrMigrateFromDirectory(dir, api24Ops).json!!))

            // Simulate rawRename returning false for source->destination (forcing .prev park + copy + verify),
            // AND injecting a write failure during the fallback copy so rollback MUST restore primary!
            val rollbackOps = object : PlatformSaveFileOps(useNioAtomicMove = false) {
                override fun rawRename(source: File, destination: File): Boolean {
                    // Fail direct rename from primary.tmp -> primary, allow parking & rollback of .prev
                    if (source.name == UnifiedSaveStore.UNIFIED_TEMP_FILE && destination.name == UnifiedSaveStore.UNIFIED_SAVE_FILE) {
                        return false
                    }
                    return super.rawRename(source, destination)
                }

                override fun writePayloadToStream(fos: FileOutputStream, file: File, bytes: ByteArray) {
                    if (file.name == UnifiedSaveStore.UNIFIED_SAVE_FILE) {
                        // Partial write before crash
                        fos.write(bytes, 0, minOf(10, bytes.size))
                        throw IOException("Simulated disk full during API 24-25 fallback copy")
                    }
                    super.writePayloadToStream(fos, file, bytes)
                }
            }

            assertFalse(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 3, cash = 300), fileOps = rollbackOps))
            // Primary itself MUST have been rolled back from .prev to intact cash=200!
            val reloaded = UnifiedSaveStore.loadOrMigrateFromDirectory(dir, api24Ops)
            assertEquals(SaveLoadStatus.LOADED_PRIMARY, reloaded.status)
            assertFalse(reloaded.recoveredFromBackup)
            assertEquals(200, extractCash(reloaded.json!!))
        }

    // -------------------------------------------------------------------------
    // 5. Two-Generation Backup Rotation & Deterministic Temp Recovery
    // -------------------------------------------------------------------------

    @Test
    fun `rotates two validated backup generations and recovers from bak1 then bak2 without corrupting valid primary`() =
        withTempDir("barkitect_two_gen_bak") { dir ->
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 1, cash = 100)))
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 2, cash = 200)))
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 3, cash = 300)))

            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_SAVE_FILE).exists())
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_FILE).exists())
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_2_FILE).exists())
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE).exists())
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_CHECKSUM_FILE).exists())
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_2_CHECKSUM_FILE).exists())

            // Corrupt backup must never interfere with valid primary
            File(dir, UnifiedSaveStore.UNIFIED_BACKUP_FILE).writeText("{corrupt-bak1", Charsets.UTF_8)
            val intactPrimary = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertEquals(SaveLoadStatus.LOADED_PRIMARY, intactPrimary.status)
            assertEquals(300, extractCash(intactPrimary.json!!))

            // Now corrupt primary too -> must recover from .bak.1 (Gen 2 = cash 100)!
            File(dir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText("{corrupt-primary", Charsets.UTF_8)
            val fromBak2 = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertTrue(fromBak2.recoveredFromBackup)
            assertEquals(SaveLoadStatus.RECOVERED_BACKUP_2, fromBak2.status)
            assertEquals(100, extractCash(fromBak2.json!!))
        }

    @Test
    fun `deterministic temporary recovery prefers highest valid saveSeq, handles legacy ties, cleans invalid temps idempotently, and blocks on future-schema temp`() {
        // Case A: Multiple valid temps -> highest saveSeq wins and promotes cleanly
        withTempDir("barkitect_temp_seq") { dir ->
            File(dir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText("{corrupt", Charsets.UTF_8)
            File(dir, UnifiedSaveStore.UNIFIED_TEMP_FILE).writeText(v2Save(seq = 5, cash = 500), Charsets.UTF_8)
            File(dir, UnifiedSaveStore.UNIFIED_BACKUP_TEMP_FILE).writeText(v2Save(seq = 9, cash = 900), Charsets.UTF_8)
            File(dir, UnifiedSaveStore.UNIFIED_BACKUP_2_TEMP_FILE).writeText(v1FlatSave(cash = 100), Charsets.UTF_8)

            val recovered = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertTrue(recovered.recoveredFromBackup)
            assertEquals(SaveLoadStatus.RECOVERED_TEMP, recovered.status)
            assertEquals(900, extractCash(recovered.json!!))
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE).exists())
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_TEMP_FILE).exists())
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_TEMP_FILE).exists())
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_2_TEMP_FILE).exists())
        }

        // Case B: Multiple legacy v1 temps without saveSeq -> deterministic slot priority (primary.tmp > bak.tmp)
        withTempDir("barkitect_temp_legacy_tie") { dir ->
            File(dir, UnifiedSaveStore.UNIFIED_TEMP_FILE).writeText(v1FlatSave(cash = 710), Charsets.UTF_8)
            File(dir, UnifiedSaveStore.UNIFIED_BACKUP_TEMP_FILE).writeText(v1FlatSave(cash = 310), Charsets.UTF_8)

            val recovered = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertEquals(SaveLoadStatus.RECOVERED_TEMP, recovered.status)
            assertEquals(710, extractCash(recovered.json!!))
        }

        // Case C: Future-schema temp present alongside older valid temp -> MUST block without promoting older save
        withTempDir("barkitect_temp_future_block") { dir ->
            File(dir, UnifiedSaveStore.UNIFIED_TEMP_FILE).writeText(v2Save(seq = 12, cash = 9999, schemaVersion = 99), Charsets.UTF_8)
            File(dir, UnifiedSaveStore.UNIFIED_BACKUP_TEMP_FILE).writeText(v2Save(seq = 11, cash = 450, schemaVersion = 2), Charsets.UTF_8)

            val blocked = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertNull(blocked.json)
            assertTrue(blocked.unsupportedFutureSchema)
            assertEquals(SaveLoadStatus.UNSUPPORTED_FUTURE_SCHEMA, blocked.status)
            assertTrue("Future-schema temp must remain untouched", File(dir, UnifiedSaveStore.UNIFIED_TEMP_FILE).exists())
        }

        // Case D: Truncated/abandoned temp files cleaned up idempotently on repeated startups
        withTempDir("barkitect_temp_cleanup_idempotent") { dir ->
            File(dir, UnifiedSaveStore.UNIFIED_TEMP_FILE).writeText("{truncated-temp", Charsets.UTF_8)
            File(dir, UnifiedSaveStore.UNIFIED_BACKUP_TEMP_FILE).writeText("", Charsets.UTF_8)

            val first = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertNull(first.json)
            assertEquals(SaveLoadStatus.CORRUPT_UNRECOVERABLE, first.status)
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_TEMP_FILE).exists())
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_TEMP_FILE).exists())

            val second = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertNull(second.json)
            assertEquals(SaveLoadStatus.NO_SAVE, second.status)
        }
    }

    // -------------------------------------------------------------------------
    // 6. Clean Reset Commit-Before-Cleanup & Cleanup-Failure Isolation
    // -------------------------------------------------------------------------

    @Test
    fun `clean reset commits and verifies fresh primary before deleting backups and tolerates post-commit cleanup failure`() =
        withTempDir("barkitect_reset_cleanup") { dir ->
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 1, cash = 1000)))
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 2, cash = 2000)))
            assertTrue(UnifiedSaveStore.saveToDirectory(dir, v2Save(seq = 3, cash = 3000)))

            // Inject cleanup delete failure on .bak AFTER fresh primary commits
            val cleanupFailOps = FaultInjectingFileOps(
                onDelete = { file ->
                    if (file.name == UnifiedSaveStore.UNIFIED_BACKUP_FILE) false else null
                }
            )
            val fresh = v2Save(seq = 1, cash = 0, day = 1)
            val resetOk = UnifiedSaveStore.resetDirectoryToCleanSave(dir, fresh, fileOps = cleanupFailOps)
            assertTrue("Post-commit cleanup failure must not invalidate committed fresh reset save", resetOk)

            val reloaded = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertEquals(SaveLoadStatus.LOADED_PRIMARY, reloaded.status)
            assertEquals(0, extractCash(reloaded.json!!))
            assertEquals(fresh, reloaded.json)
            // .bak.1 and its sidecar were cleaned up
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_2_FILE).exists())
            assertFalse(File(dir, UnifiedSaveStore.UNIFIED_BACKUP_2_CHECKSUM_FILE).exists())
        }

    // -------------------------------------------------------------------------
    // 7. Legacy Android Migration Generates Verified Sidecar & Preserves Legacy File
    // -------------------------------------------------------------------------

    @Test
    fun `legacy Android migration commits verified primary and sidecar without mutating legacy file`() =
        withTempDir("barkitect_legacy_sha") { dir ->
            val legacyJson = """
                {
                  "version": 2,
                  "cash": 1350,
                  "activeParkId": "meadow",
                  "dayNumber": 15,
                  "onboardingStep": 7,
                  "parks": [
                    {
                      "parkId": "meadow",
                      "unlocked": true,
                      "structures": []
                    }
                  ]
                }
            """.trimIndent()
            val legacyFile = File(dir, UnifiedSaveStore.LEGACY_SAVE_FILE)
            legacyFile.writeText(legacyJson, Charsets.UTF_8)

            val loaded = UnifiedSaveStore.loadOrMigrateFromDirectory(dir)
            assertTrue(loaded.migratedFromLegacy)
            assertEquals(SaveLoadStatus.MIGRATED_LEGACY, loaded.status)
            assertEquals(1350, extractCash(loaded.json!!))
            assertTrue(File(dir, UnifiedSaveStore.UNIFIED_PRIMARY_CHECKSUM_FILE).exists())
            assertEquals(legacyJson, legacyFile.readText(Charsets.UTF_8))

            // Migrated output validates cleanly under strict SaveValidation
            assertTrue(
                LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(legacyJson)
                    ?.let { SaveValidation.validateJson(it) is SaveValidationResult.Valid } == true
            )
        }
}
