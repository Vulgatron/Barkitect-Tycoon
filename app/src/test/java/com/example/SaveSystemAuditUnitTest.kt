package com.example

import com.example.web.BarkitectNativeBridge
import com.example.web.LegacyAndroidSaveMigrator
import com.example.web.SaveJson
import com.example.web.UnifiedSaveStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

/**
 * Stage 1 QA Audit JVM unit tests for Android native save persistence, atomic write safety,
 * corruption recovery, legacy migration compatibility with live CATALOG.STRUCTURES, and
 * native bridge filename handling.
 */
class SaveSystemAuditUnitTest {

    private val liveCatalogStructureTypes = setOf(
        "WATER_BOWL",
        "BENCH",
        "WASTE_STATION",
        "TREAT_STAND",
        "COFFEE_CART",
        "DOG_WASH",
        "AGILITY_RAMP",
        "WEAVE_POLES",
        "BALL_LAUNCHER",
        "SPLASH_PAD",
        "PUPPY_SLIDE",
        "BARK_CAROUSEL",
        "SPLASH_FLUME",
        "PAW_COASTER"
    )

    private fun v2Envelope(seq: Int, cash: Int, day: Int = 5, schemaVersion: Int = 2): String = """
        {
          "format": "barkitect-tycoon-save",
          "schemaVersion": $schemaVersion,
          "saveSeq": $seq,
          "savedAt": "2026-12-15T12:00:00.000Z",
          "data": {
            "cash": $cash,
            "dayNumber": $day,
            "simSpeed": 1,
            "tutorialStep": 12,
            "tutorialV2": true,
            "tutorialIntroConfirmed": true,
            "claimedTutorialRewards": ["gate_income","camera_3d","paths","fences","amenities","attractions","concessions","rides","staff","pricing","repairs","land"],
            "parks": {
              "NEIGHBORHOOD_MEADOW": {
                "parkId": "NEIGHBORHOOD_MEADOW",
                "unlocked": true,
                "admissionFee": 18,
                "structures": [],
                "staff": [],
                "fences": {},
                "pathTiles": {}
              }
            }
          }
        }
    """.trimIndent()

    @Test
    fun `A35 UnifiedSaveStore atomic round-trip, monotonic sequence guard, and zero leftover tmp files`() {
        val tempDir = Files.createTempDirectory("barkitect_audit_a35").toFile()
        try {
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 1, cash = 100)))
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 2, cash = 250)))
            assertFalse("Leftover .tmp file must not remain after atomic write", File(tempDir, "barkitect_unified_save.json.tmp").exists())

            // Reject stale sequence write (seq 1 < 2)
            assertFalse(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 1, cash = 50)))
            val loaded = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertNotNull(loaded.json)
            assertEquals(250, SaveJson.parseObject(loaded.json!!).getJSONObject("data").optInt("cash"))

            // Force import with lower seq succeeds
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 1, cash = 777), force = true))
            val reloaded = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertEquals(777, SaveJson.parseObject(reloaded.json!!).getJSONObject("data").optInt("cash"))
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `A36 UnifiedSaveStore recovers from corrupted primary and handles dual corruption safely`() {
        val tempDir = Files.createTempDirectory("barkitect_audit_a36").toFile()
        try {
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 1, cash = 400)))
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 2, cash = 900)))

            // Corrupt primary save
            File(tempDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText("{truncated-write", Charsets.UTF_8)
            val recovered = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertTrue(recovered.recoveredFromBackup)
            assertEquals(400, SaveJson.parseObject(recovered.json!!).getJSONObject("data").optInt("cash"))

            // Corrupt BOTH primary and backup
            File(tempDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText("{bad1", Charsets.UTF_8)
            File(tempDir, UnifiedSaveStore.UNIFIED_BACKUP_FILE).writeText("{bad2", Charsets.UTF_8)
            val bothBroken = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertNull("When both primary and backup are corrupt, store should return null cleanly", bothBroken.json)
            assertFalse(bothBroken.recoveredFromBackup)
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `A37 UnifiedSaveStore rejects malformed, incomplete, and future-schema writes without damaging existing save`() {
        val tempDir = Files.createTempDirectory("barkitect_audit_a37").toFile()
        try {
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 3, cash = 1500)))

            assertFalse(UnifiedSaveStore.saveToDirectory(tempDir, ""))
            assertFalse(UnifiedSaveStore.saveToDirectory(tempDir, "{broken"))
            assertFalse(UnifiedSaveStore.saveToDirectory(tempDir, """{"format":"barkitect-tycoon-save","schemaVersion":2,"data":{"parks":{}}}"""))
            assertFalse(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 4, cash = 9999, schemaVersion = 99)))

            val intact = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertEquals(1500, SaveJson.parseObject(intact.json!!).getJSONObject("data").optInt("cash"))
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `A38 UnifiedSaveStore resetDirectoryToCleanSave must not destroy backup if writing fresh temp file fails`() {
        val tempDir = Files.createTempDirectory("barkitect_audit_a38").toFile()
        try {
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 1, cash = 1200)))
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Envelope(seq = 2, cash = 1800)))
            val backupFile = File(tempDir, UnifiedSaveStore.UNIFIED_BACKUP_FILE)
            assertTrue("Backup file should exist before reset attempt", backupFile.exists())

            // Simulate temp-file I/O failure by blocking the .tmp path with a non-empty directory
            val blockingTempDir = File(tempDir, "barkitect_unified_save.json.tmp")
            assertTrue(blockingTempDir.mkdir())
            File(blockingTempDir, "lock.txt").writeText("locked", Charsets.UTF_8)

            val resetOk = UnifiedSaveStore.resetDirectoryToCleanSave(tempDir, v2Envelope(seq = 1, cash = 0, day = 1))
            assertFalse("Reset must fail when temp write fails", resetOk)
            assertTrue(
                "Existing .bak file MUST NOT be deleted before fresh temp write succeeds",
                backupFile.exists()
            )
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `A39 LegacyAndroidSaveMigrator maps EVERY legacy structure type to a valid live CATALOG_STRUCTURES ID`() {
        val legacyAllStructures = """
            {
              "version": 2,
              "cash": 2500,
              "activeParkId": "meadow",
              "dayNumber": 50,
              "onboardingStep": 7,
              "parks": [
                {
                  "parkId": "meadow",
                  "unlocked": true,
                  "structures": [
                    { "id": "s1", "type": "water_bowl", "x": 14, "y": 14, "rot": 0, "tier": 1 },
                    { "id": "s2", "type": "waste_station", "x": 15, "y": 14, "rot": 1, "tier": 1 },
                    { "id": "s3", "type": "bench", "x": 16, "y": 14, "rot": 2, "tier": 1 },
                    { "id": "s4", "type": "puppuccino_stand", "x": 17, "y": 14, "rot": 3, "tier": 2 },
                    { "id": "s5", "type": "treat_bakery", "x": 18, "y": 14, "rot": 0, "tier": 2 },
                    { "id": "s6", "type": "collar_shop", "x": 19, "y": 14, "rot": 1, "tier": 2 },
                    { "id": "s7", "type": "ball_pit", "x": 14, "y": 16, "rot": 2, "tier": 3 },
                    { "id": "s8", "type": "agility_ramp", "x": 15, "y": 16, "rot": 3, "tier": 3 },
                    { "id": "s9", "type": "tunnel_run", "x": 16, "y": 16, "rot": 0, "tier": 3 },
                    { "id": "s10", "type": "splash_pad", "x": 17, "y": 16, "rot": 1, "tier": 3 },
                    { "id": "s11", "type": "puppy_slide", "x": 18, "y": 16, "rot": 2, "tier": 4 },
                    { "id": "s12", "type": "doggie_coaster", "x": 19, "y": 16, "rot": 3, "tier": 5 },
                    { "id": "s13", "type": "grooming_spa", "x": 20, "y": 16, "rot": 0, "tier": 4 }
                  ]
                }
              ]
            }
        """.trimIndent()

        val migrated = LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(legacyAllStructures)
        assertNotNull(migrated)
        val structs = SaveJson.parseObject(migrated!!)
            .getJSONObject("parks")
            .getJSONObject("NEIGHBORHOOD_MEADOW")
            .getJSONArray("structures")

        assertEquals(13, structs.length())
        val invalidTypes = mutableListOf<String>()
        for (i in 0 until structs.length()) {
            val t = structs.getJSONObject(i).getString("type")
            if (!liveCatalogStructureTypes.contains(t)) {
                invalidTypes.add(t)
            }
        }
        assertTrue(
            "All migrated structure types must exist in live CATALOG.STRUCTURES, but found unknown IDs: $invalidTypes",
            invalidTypes.isEmpty()
        )
    }

    @Test
    fun `A40 LegacyAndroidSaveMigrator emits v2 tutorial metadata and accurate invertRotation default`() {
        val minimalLegacy = """
            {
              "version": 2,
              "cash": 900,
              "activeParkId": "meadow",
              "dayNumber": 12,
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

        val migrated = LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(minimalLegacy)!!
        val root = SaveJson.parseObject(migrated)
        assertTrue("Migrated save should explicitly set tutorialV2 = true", root.optBoolean("tutorialV2", false))
        assertEquals("Completed legacy tutorial should migrate to v2 step 12", 12, root.optInt("tutorialStep", -1))
        assertTrue("Migrated save should include claimedTutorialRewards array", root.has("claimedTutorialRewards"))
        assertTrue("Missing invertRotation should default to true (matching JS default)", root.optBoolean("invertRotation", false))
    }

    @Test
    fun `A41 BarkitectNativeBridge sanitizes traversal, blank, special chars, and uppercase extensions`() {
        assertEquals("BarkitectTycoon_Save.json", BarkitectNativeBridge.sanitizeExportFilename(""))
        assertEquals("BarkitectTycoon_Save.json", BarkitectNativeBridge.sanitizeExportFilename("///..."))
        assertEquals("my_park.json", BarkitectNativeBridge.sanitizeExportFilename("../../my park"))
        assertEquals("PARK_BACKUP.JSON", BarkitectNativeBridge.sanitizeExportFilename("PARK_BACKUP.JSON"))
    }
}
