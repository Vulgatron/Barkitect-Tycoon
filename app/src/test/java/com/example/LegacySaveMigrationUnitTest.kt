package com.example

import com.example.web.BarkitectAssetInterceptor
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
 * Pure JVM tests verifying automatic legacy Android save migration, crash-safe atomic unified
 * save rotation/recovery, and offline asset path sanitization & MIME mapping.
 */
class LegacySaveMigrationUnitTest {

    private fun sampleDay288LegacySaveJson(): String = """
        {
          "version": 2,
          "cash": 1422,
          "activeParkId": "meadow",
          "dayNumber": 288,
          "dayProgress": 0.42,
          "totalElapsedSec": 18240.5,
          "simSpeed": 1,
          "goldenHour": false,
          "muted": false,
          "invertRotation": true,
          "oneFingerMode": "pan",
          "onboardingStep": 7,
          "parks": [
            {
              "parkId": "meadow",
              "unlocked": true,
              "admissionFee": 61,
              "rating": 5.0,
              "entranceX": 17,
              "entranceY": 23,
              "camera": { "panX": 14.5, "panY": -8.25, "zoom": 1.65, "rotationDeg": 45.0, "pitchDeg": 38.0 },
              "ownedPlots": [{ "px": 1, "py": 1 }, { "px": 2, "py": 1 }],
              "paths": [{ "x": 17, "y": 22, "t": 5 }, { "x": 17, "y": 21, "t": 4 }],
              "fences": [
                { "x": 14, "y": 15, "a": "H", "t": 5, "g": true },
                { "x": 14, "y": 15, "a": "V", "t": 5, "g": false }
              ],
              "paddockRules": [{ "id": "pad_sm", "cx": 15, "cy": 16, "rule": "SMALL_ONLY" }],
              "structures": [
                {
                  "id": "st_slide_1",
                  "type": "puppy_slide",
                  "x": 16,
                  "y": 18,
                  "rot": 2,
                  "tier": 5,
                  "cond": 94.5,
                  "broken": false,
                  "price": 21,
                  "uses": 312,
                  "rev": 6552
                },
                {
                  "id": "st_pup_1",
                  "type": "puppuccino_stand",
                  "x": 18,
                  "y": 19,
                  "rot": 1,
                  "tier": 4,
                  "cond": 88.0,
                  "broken": false,
                  "price": 12,
                  "uses": 205,
                  "rev": 2460
                }
              ],
              "ridePricePolicies": {
                "puppy_slide": { "ref": 21, "anchor": 5, "t5": true }
              },
              "concessionPricePolicies": {
                "puppuccino_stand": { "ref": 14, "anchor": 5, "t5": true }
              },
              "staff": [
                {
                  "id": "emp_ava",
                  "name": "Ava",
                  "role": "cleaner",
                  "level": 4,
                  "duty": "repairs",
                  "morale": 92.0,
                  "lastFbDay": 284,
                  "customWage": 78,
                  "fx": 16.5,
                  "fy": 18.5,
                  "skin": 2,
                  "hair": 3
                },
                {
                  "id": "emp_toby",
                  "name": "Toby",
                  "role": "scooper",
                  "level": 3,
                  "duty": "cleaning",
                  "morale": 85.0,
                  "lastFbDay": 282,
                  "fx": 17.5,
                  "fy": 20.5
                }
              ],
              "litter": [{ "id": "lit_1", "fx": 17.2, "fy": 20.8 }],
              "weather": {
                "current": "rainy",
                "forecast": [{ "w": "rainy" }, { "w": "sunny" }, { "w": "breezy" }]
              },
              "finances": {
                "tAdm": 610,
                "tRide": 420,
                "tCon": 280,
                "tFin": 45,
                "tWag": 120,
                "tMnt": 95,
                "tCns": 0,
                "hist": [
                  { "d": 287, "a": 540, "rt": 390, "c": 240, "fn": 30, "w": 240, "m": 110 }
                ]
              },
              "payrollQuartersPaidToday": 2,
              "analyticsHistory": [{ "d": 287, "v": 28 }],
              "unreadSocial": 2,
              "socialFeed": [
                {
                  "id": "post_1",
                  "author": "Maya & Cooper",
                  "handle": "@cooperpaws",
                  "breed": "Corgi",
                  "stars": 5,
                  "topic": "attractions",
                  "sent": "rave",
                  "body": "Best Puppy Slide in town!",
                  "tags": ["#Barkitect", "#5Stars"],
                  "hint": "Keep rides well maintained.",
                  "day": 288,
                  "likes": 19,
                  "liked": true,
                  "comments": [{ "id": "c1", "author": "Sam", "handle": "@sam", "text": "Agreed!", "likes": 3 }]
                }
              ],
              "totalFinesCollected": 645,
              "totalBanFeesCollected": 210,
              "guestProfiles": [
                {
                  "id": "gp_repeat",
                  "owner": "Derek",
                  "dog": "Rocco",
                  "breed": "Bulldog",
                  "small": false,
                  "persona": "rushed",
                  "coat": 4,
                  "shirt": 2,
                  "diligence": 0.25,
                  "fineDays": [280, 284, 288],
                  "offenseDays": [280, 284, 288],
                  "finesCount": 3,
                  "finesPaid": 105,
                  "timesBanned": 1,
                  "dailyOffenseDay": 288,
                  "dailyOffenseCount": 2
                }
              ],
              "bannedGuests": [
                {
                  "id": "gp_banned_1",
                  "owner": "Trent",
                  "dog": "Tank",
                  "breed": "Boxer",
                  "small": false,
                  "persona": "forgetful",
                  "bannedDay": 275,
                  "offenses": 4,
                  "lifetimeOffenses": 12,
                  "offenseDays": [270, 272, 274, 275],
                  "timesBanned": 4,
                  "finesPaid": 340,
                  "cooldown": 15.0,
                  "minEligibleDay": 282,
                  "sentence": "one_year",
                  "expiresDay": 640,
                  "needsEscalation": false,
                  "appeal": {
                    "id": "app_1",
                    "offer": 75,
                    "msg": "I bought a whole crate of biodegradable bags!",
                    "day": 283
                  }
                }
              ],
              "unreadStaffFeedback": 1,
              "staffFeedback": [
                {
                  "id": "sfb_1",
                  "staffId": "emp_ava",
                  "staffName": "Ava",
                  "role": "cleaner",
                  "day": 284,
                  "sent": "positive",
                  "cat": "PAY",
                  "msg": "Thanks for the raise! Keeping every attraction spotless."
                }
              ],
              "monthlySummaryHistory": [
                {
                  "month": 9,
                  "startDay": 241,
                  "endDay": 270,
                  "avgSat": 91.0,
                  "avgRating": 4.9,
                  "visitors": 680,
                  "revenue": 31400,
                  "praises": [{ "label": "Clean Park", "count": 42, "quote": "Spotless!" }],
                  "complaints": [],
                  "rec": "Expand to Lakeside Retreat!"
                }
              ]
            }
          ]
        }
    """.trimIndent()

    @Test
    fun `migrates rich Day-288 legacy Android save with full data parity`() {
        val migratedRaw = LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(sampleDay288LegacySaveJson())
        assertNotNull("Migration should return valid unified JSON", migratedRaw)

        val root = SaveJson.parseObject(migratedRaw!!)
        assertEquals(1422, root.optInt("cash"))
        assertEquals(288, root.optInt("dayNumber"))
        assertEquals("NEIGHBORHOOD_MEADOW", root.optString("activeParkId"))
        assertEquals("PAN", root.optString("oneFingerMode"))
        assertTrue(root.optBoolean("invertRotation"))
        assertTrue(root.optBoolean("migratedFromLegacyAndroid"))
        assertTrue(root.optBoolean("tutorialV2"))
        assertEquals(12, root.optInt("tutorialStep"))
        assertEquals(12, root.optJSONArray("claimedTutorialRewards")?.length())

        val parks = root.optJSONObject("parks")
        assertNotNull(parks)
        assertTrue(parks!!.has("NEIGHBORHOOD_MEADOW"))
        assertTrue(parks.has("LAKESIDE_RETREAT"))
        assertTrue(parks.has("DOWNTOWN_ROOFTOP"))

        val meadow = parks.optJSONObject("NEIGHBORHOOD_MEADOW")!!
        assertEquals(61, meadow.optInt("admissionFee"))
        assertEquals(5.0, meadow.optDouble("rating"), 0.01)
        assertEquals(2, meadow.optInt("payrollQuartersPaidToday"))

        // Paths, fences, paddocks
        assertEquals(5, meadow.optJSONObject("pathTiles")!!.optInt("17,22"))
        val gate = meadow.optJSONObject("fences")!!.optJSONObject("14,15,H")!!
        assertEquals(5, gate.optInt("tier"))
        assertTrue(gate.optBoolean("isGate"))
        assertEquals("SMALL_ONLY", meadow.optJSONArray("paddocks")!!.optJSONObject(0)!!.optString("rule"))

        // Structures & tier-proportional policies
        val structs = meadow.optJSONArray("structures")!!
        assertEquals(2, structs.length())
        val slide = structs.optJSONObject(0)!!
        assertEquals("PUPPY_SLIDE", slide.optString("type"))
        assertEquals(5, slide.optInt("tier"))
        assertEquals(21, slide.optInt("price"))
        assertEquals(6552, slide.optInt("totalRevenue"))
        val stand = structs.optJSONObject(1)!!
        assertEquals("TREAT_STAND", stand.optString("type"))

        val ridePol = meadow.optJSONObject("ridePricePolicies")!!.optJSONObject("PUPPY_SLIDE")!!
        assertEquals(21, ridePol.optInt("referencePrice"))
        assertEquals(5, ridePol.optInt("anchorTier"))
        assertTrue(ridePol.optBoolean("explicitTier5"))
        val conPol = meadow.optJSONObject("concessionPricePolicies")!!.optJSONObject("TREAT_STAND")!!
        assertEquals(14, conPol.optInt("referencePrice"))

        // Staff with custom wage, duty, morale, weekly feedback day
        val staff = meadow.optJSONArray("staff")!!
        assertEquals(2, staff.length())
        val ava = staff.optJSONObject(0)!!
        assertEquals("CLEANER", ava.optString("role"))
        assertEquals("REPAIRS", ava.optString("duty"))
        assertEquals(78, ava.optInt("customWage"))
        assertEquals(284, ava.optInt("lastFeedbackDay"))

        // Guest profiles with escalating same-day poop offense tracking
        val gp = meadow.optJSONArray("guestProfiles")!!.optJSONObject(0)!!
        assertEquals("RUSHED_COMMUTER", gp.optString("ownerPersona"))
        assertEquals(288, gp.optInt("dailyOffenseDay"))
        assertEquals(2, gp.optInt("dailyOffenseCount"))

        // Banned guest with 4th-ban 1-year sentence and active appeal
        val ban = meadow.optJSONArray("bannedGuests")!!.optJSONObject(0)!!
        assertEquals("ONE_YEAR", ban.optString("sentenceType"))
        assertEquals(640, ban.optInt("banExpiresDay"))
        assertEquals(282, ban.optInt("minAppealEligibleDay"))
        assertEquals(75, ban.optJSONObject("activeAppeal")!!.optInt("baseOffer"))

        // Weekly staff feedback & monthly summary
        val sfb = meadow.optJSONArray("staffFeedbackLog")!!.optJSONObject(0)!!
        assertEquals("POSITIVE", sfb.optString("sentiment"))
        val ms = meadow.optJSONArray("monthlySummaryHistory")!!.optJSONObject(0)!!
        assertEquals("Thriving", ms.optString("overallSentiment"))
        assertEquals(9, ms.optInt("monthNumber"))
    }

    @Test
    fun `UnifiedSaveStore auto-migrates legacy file on first launch and preserves original`() {
        val tempDir = Files.createTempDirectory("barkitect_migrate_test").toFile()
        try {
            val legacyFile = File(tempDir, UnifiedSaveStore.LEGACY_SAVE_FILE)
            val legacyPayload = sampleDay288LegacySaveJson()
            legacyFile.writeText(legacyPayload, Charsets.UTF_8)

            // First launch: migrates automatically
            val first = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertTrue("First launch should migrate from legacy file", first.migratedFromLegacy)
            assertFalse(first.recoveredFromBackup)
            assertNotNull(first.json)
            assertTrue("Unified save file should now exist on disk", File(tempDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).exists())
            assertTrue("Legacy file must remain untouched on disk", legacyFile.exists())
            assertEquals(legacyPayload, legacyFile.readText(Charsets.UTF_8))

            // Second launch: loads directly from unified save without re-migrating
            val second = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertFalse(second.migratedFromLegacy)
            assertEquals(first.json, second.json)
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `UnifiedSaveStore recovers from corrupted primary using backup file`() {
        val tempDir = Files.createTempDirectory("barkitect_backup_test").toFile()
        try {
            val migrated = LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(sampleDay288LegacySaveJson())!!
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, migrated))
            // Second save rotates first save into .bak
            val updated = migrated.replace("\"cash\":1422", "\"cash\":1999")
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, updated))
            assertTrue(File(tempDir, UnifiedSaveStore.UNIFIED_BACKUP_FILE).exists())

            // Corrupt primary unified save
            File(tempDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).writeText("{corrupted-json", Charsets.UTF_8)

            val recovered = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertTrue("Should recover from unified backup", recovered.recoveredFromBackup)
            assertFalse(recovered.migratedFromLegacy)
            assertEquals(1422, SaveJson.parseObject(recovered.json!!).optInt("cash"))

            // Also test legacy backup fallback when no unified files exist
            File(tempDir, UnifiedSaveStore.UNIFIED_SAVE_FILE).delete()
            File(tempDir, UnifiedSaveStore.UNIFIED_BACKUP_FILE).delete()
            File(tempDir, UnifiedSaveStore.LEGACY_SAVE_FILE).writeText("{broken", Charsets.UTF_8)
            File(tempDir, UnifiedSaveStore.LEGACY_BACKUP_FILE).writeText(sampleDay288LegacySaveJson(), Charsets.UTF_8)

            val fromLegacyBak = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertTrue(fromLegacyBak.migratedFromLegacy)
            assertTrue(fromLegacyBak.recoveredFromBackup)
            assertEquals(288, SaveJson.parseObject(fromLegacyBak.json!!).optInt("dayNumber"))
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `BarkitectAssetInterceptor sanitizes traversal paths and resolves exact MIME types`() {
        assertEquals("index.html", BarkitectAssetInterceptor.normalizeAssetPath(""))
        assertEquals("index.html", BarkitectAssetInterceptor.normalizeAssetPath("/"))
        assertEquals("game.js", BarkitectAssetInterceptor.normalizeAssetPath("/game.js?v=13"))
        assertEquals("icons/icon-512.png", BarkitectAssetInterceptor.normalizeAssetPath("./icons/icon-512.png#hash"))
        assertNull(BarkitectAssetInterceptor.normalizeAssetPath("../secret.txt"))
        assertNull(BarkitectAssetInterceptor.normalizeAssetPath("icons/../../etc/passwd"))

        assertEquals("text/html", BarkitectAssetInterceptor.mimeTypeFor("index.html"))
        assertEquals("application/javascript", BarkitectAssetInterceptor.mimeTypeFor("render3d.js"))
        assertEquals("text/css", BarkitectAssetInterceptor.mimeTypeFor("styles.css"))
        assertEquals("image/png", BarkitectAssetInterceptor.mimeTypeFor("icons/icon-512.png"))
        assertEquals("image/jpeg", BarkitectAssetInterceptor.mimeTypeFor("photo.jpg"))
        assertEquals("application/manifest+json", BarkitectAssetInterceptor.mimeTypeFor("manifest.webmanifest"))
    }

    @Test
    fun `UnifiedSaveStore supports canonical v2 envelope, enforces saveSeq, and rejects unsupported versions`() {
        val tempDir = Files.createTempDirectory("barkitect_v2_seq_test").toFile()
        try {
            fun v2Payload(seq: Int, cash: Int, schemaVersion: Int = 2): String = """
                {
                  "format": "barkitect-tycoon-save",
                  "schemaVersion": $schemaVersion,
                  "saveSeq": $seq,
                  "savedAt": "2026-12-12T10:30:00.000Z",
                  "data": {
                    "cash": $cash,
                    "dayNumber": 5,
                    "tutorialStep": 4,
                    "tutorialIntroConfirmed": true,
                    "parks": {
                      "NEIGHBORHOOD_MEADOW": { "parkId": "NEIGHBORHOOD_MEADOW", "unlocked": true }
                    }
                  }
                }
            """.trimIndent()

            // Save seq 5
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Payload(seq = 5, cash = 500)))
            // Save seq 6 succeeds and rotates seq 5 into .bak
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Payload(seq = 6, cash = 650)))

            // Stale write (seq 4 < 6) must be rejected without overwriting newer primary!
            assertFalse(UnifiedSaveStore.saveToDirectory(tempDir, v2Payload(seq = 4, cash = 100)))
            val loadedAfterStale = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertEquals(650, SaveJson.parseObject(loadedAfterStale.json!!).getJSONObject("data").optInt("cash"))

            // Forced write (explicit import) is permitted even with lower seq
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, v2Payload(seq = 2, cash = 999), force = true))
            val loadedAfterImport = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertEquals(999, SaveJson.parseObject(loadedAfterImport.json!!).getJSONObject("data").optInt("cash"))

            // Unsupported future schema version must be rejected safely
            assertFalse(UnifiedSaveStore.saveToDirectory(tempDir, v2Payload(seq = 99, cash = 1234, schemaVersion = 99)))
            val loadedAfterFuture = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertEquals(999, SaveJson.parseObject(loadedAfterFuture.json!!).getJSONObject("data").optInt("cash"))
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `UnifiedSaveStore clean reset wipes backup and prevents legacy file resurrection`() {
        val tempDir = Files.createTempDirectory("barkitect_reset_test").toFile()
        try {
            // Seed legacy file AND active unified save + .bak
            File(tempDir, UnifiedSaveStore.LEGACY_SAVE_FILE).writeText(sampleDay288LegacySaveJson(), Charsets.UTF_8)
            val first = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertTrue(first.migratedFromLegacy)
            val secondJson = first.json!!.replace("\"cash\":1422", "\"cash\":3200")
            assertTrue(UnifiedSaveStore.saveToDirectory(tempDir, secondJson))
            assertTrue(File(tempDir, UnifiedSaveStore.UNIFIED_BACKUP_FILE).exists())

            // Execute clean reset
            val freshClean = """
                {
                  "format": "barkitect-tycoon-save",
                  "schemaVersion": 2,
                  "saveSeq": 1,
                  "savedAt": "2026-12-12T10:35:00.000Z",
                  "data": {
                    "cash": 0,
                    "dayNumber": 1,
                    "simSpeed": 0,
                    "tutorialStep": 0,
                    "tutorialIntroConfirmed": false,
                    "parks": {
                      "NEIGHBORHOOD_MEADOW": { "parkId": "NEIGHBORHOOD_MEADOW", "unlocked": true }
                    }
                  }
                }
            """.trimIndent()
            assertTrue(UnifiedSaveStore.resetDirectoryToCleanSave(tempDir, freshClean))
            assertFalse("Old .bak must be removed on reset", File(tempDir, UnifiedSaveStore.UNIFIED_BACKUP_FILE).exists())

            // Subsequent load must return clean fresh state (cash=0, Day 1) and NOT re-migrate legacy file
            val reloaded = UnifiedSaveStore.loadOrMigrateFromDirectory(tempDir)
            assertFalse(reloaded.migratedFromLegacy)
            assertFalse(reloaded.recoveredFromBackup)
            val data = SaveJson.parseObject(reloaded.json!!).getJSONObject("data")
            assertEquals(0, data.optInt("cash"))
            assertEquals(1, data.optInt("dayNumber"))
            assertEquals(0, data.optInt("tutorialStep"))
            assertFalse(data.optBoolean("tutorialIntroConfirmed"))
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `BarkitectNativeBridge sanitizes export filenames safely`() {
        assertEquals(
            "BarkitectTycoon_Save_2026-12-12.json",
            com.example.web.BarkitectNativeBridge.sanitizeExportFilename("BarkitectTycoon_Save_2026-12-12.json")
        )
        assertEquals(
            "BarkitectTycoon_Save.json",
            com.example.web.BarkitectNativeBridge.sanitizeExportFilename("   ")
        )
        assertEquals(
            "my_save_file.json",
            com.example.web.BarkitectNativeBridge.sanitizeExportFilename("../my/save file")
        )
    }

    @Test
    fun `Stage 7A S7-B13 clamps legacy staff morale to 0-100 and validates numeric customWage across roles`() {
        val legacyWithEdgeCases = """
            {
              "version": 2,
              "cash": 500,
              "dayNumber": 15,
              "activeParkId": "meadow",
              "parks": [
                {
                  "parkId": "meadow",
                  "unlocked": true,
                  "rating": 2.5,
                  "staff": [
                    {
                      "id": "emp_morale_zero",
                      "name": "Zero",
                      "role": "scooper",
                      "level": 1,
                      "morale": 0.0,
                      "customWage": "not_a_number"
                    },
                    {
                      "id": "emp_morale_neg",
                      "name": "Low",
                      "role": "trainer",
                      "level": 2,
                      "morale": -25.5,
                      "customWage": "70abc"
                    },
                    {
                      "id": "emp_morale_high",
                      "name": "High",
                      "role": "attendant",
                      "level": 3,
                      "morale": 145.0,
                      "customWage": 72
                    },
                    {
                      "id": "emp_missing_wage",
                      "name": "Default",
                      "role": "cleaner",
                      "level": 1,
                      "morale": 64.0
                    },
                    {
                      "id": "emp_nonpos_wage",
                      "name": "ZeroWage",
                      "role": "scooper",
                      "level": 1,
                      "morale": 50.0,
                      "customWage": 0
                    },
                    {
                      "id": "emp_valid_scooper",
                      "name": "ValidScoop",
                      "role": "scooper",
                      "level": 1,
                      "morale": 8.5,
                      "customWage": 31
                    }
                  ]
                }
              ]
            }
        """.trimIndent()

        val migratedJson = LegacyAndroidSaveMigrator.migrateLegacyFranchiseJson(legacyWithEdgeCases)
        assertNotNull(migratedJson)
        val meadow = SaveJson.parseObject(migratedJson!!)
            .getJSONObject("parks")
            .getJSONObject("NEIGHBORHOOD_MEADOW")
        val staff = meadow.getJSONArray("staff")
        assertEquals(6, staff.length())

        // 1. Morale 0 preserved (not forced up to 10); malformed string customWage omitted (not forced to 48)
        val s0 = staff.getJSONObject(0)
        assertEquals("SCOOPER", s0.optString("role"))
        assertEquals(0.0, s0.optDouble("morale", -1.0), 0.0001)
        assertFalse("Malformed string customWage must be omitted for SCOOPER", s0.has("customWage"))

        // 2. Negative morale clamped to 0.0; malformed string customWage omitted for TRAINER
        val s1 = staff.getJSONObject(1)
        assertEquals("TRAINER", s1.optString("role"))
        assertEquals(0.0, s1.optDouble("morale", -1.0), 0.0001)
        assertFalse("Malformed string customWage must be omitted for TRAINER", s1.has("customWage"))

        // 3. Morale > 100 clamped to 100.0; valid numeric customWage preserved for ATTENDANT
        val s2 = staff.getJSONObject(2)
        assertEquals("ATTENDANT", s2.optString("role"))
        assertEquals(100.0, s2.optDouble("morale", -1.0), 0.0001)
        assertTrue(s2.has("customWage"))
        assertEquals(72, s2.optInt("customWage", -1))

        // 4. Missing customWage omitted cleanly for CLEANER
        val s3 = staff.getJSONObject(3)
        assertEquals("CLEANER", s3.optString("role"))
        assertEquals(64.0, s3.optDouble("morale", -1.0), 0.0001)
        assertFalse("Missing customWage must remain omitted", s3.has("customWage"))

        // 5. Non-positive numeric customWage (0) omitted cleanly
        val s4 = staff.getJSONObject(4)
        assertEquals("SCOOPER", s4.optString("role"))
        assertFalse("Non-positive customWage must be omitted", s4.has("customWage"))

        // 6. Morale between 0 and 10 preserved accurately (8.5) and valid SCOOPER customWage preserved
        val s5 = staff.getJSONObject(5)
        assertEquals("SCOOPER", s5.optString("role"))
        assertEquals(8.5, s5.optDouble("morale", -1.0), 0.0001)
        assertTrue(s5.has("customWage"))
        assertEquals(31, s5.optInt("customWage", -1))
    }
}


