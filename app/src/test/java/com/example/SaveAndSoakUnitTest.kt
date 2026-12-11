package com.example

import com.example.game.engine.ParkActionController
import com.example.game.engine.ParkEconomy
import com.example.game.engine.ParkSimulator
import com.example.game.engine.RidePricingEngine
import com.example.game.engine.SaveManager
import com.example.game.engine.SocialFeedGenerator
import com.example.game.model.*
import com.example.game.render.FrameProfiler
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class SaveAndSoakUnitTest {

    @Test
    fun `v2 save round-trip preserves admission up to 100 ride pricing policies concessions and daily offenses`() {
        var franchise = ParkSimulator.createNewFranchise()
        val customStaff = StaffEntity(
            id = "st_custom_1",
            name = "Milo",
            role = StaffRole.CLEANER,
            level = 2,
            fx = 16.5f,
            fy = 16.5f,
            targetFx = 16.5f,
            targetFy = 16.5f,
            customDailyWage = 66,
            morale = 91.5f,
            lastFeedbackDay = 3
        )
        val fbEntry = StaffFeedbackEntry(
            id = "sfb_1",
            staffId = "st_custom_1",
            staffName = "Milo",
            role = StaffRole.CLEANER,
            staffLevel = 2,
            category = StaffFeedbackCategory.PAY,
            sentiment = StaffFeedbackSentiment.POSITIVE,
            message = "Appreciate the \$66/day raise!",
            actionableTip = "Keep morale high.",
            dayNumber = 4
        )
        val boostedPark = franchise.activePark.copy(
            rating = 4.5f,
            admissionFee = 85,
            structures = listOf(
                PlacedStructure("slide_1", StructureType.PUPPY_SLIDE, 14, 14, tier = 1),
                PlacedStructure("slide_3", StructureType.PUPPY_SLIDE, 16, 14, tier = 3),
                PlacedStructure("treat_1", StructureType.TREAT_STAND, 18, 14, tier = 1),
                PlacedStructure("treat_3", StructureType.TREAT_STAND, 20, 14, tier = 3)
            ),
            staff = listOf(customStaff),
            payrollQuartersPaidToday = 2,
            staffFeedback = listOf(fbEntry),
            unreadStaffFeedbackCount = 1,
            bannedGuests = listOf(
                BannedGuestRecord(
                    profileId = "gp_ban_save",
                    ownerName = "Jordan",
                    dogName = "Biscuit",
                    dogBreed = "Pug",
                    dogSize = DogSize.SMALL,
                    ownerPersona = OwnerPersona.WEEKEND_EXPLORER,
                    coatColorIndex = 1,
                    shirtColorIndex = 2,
                    bannedDay = 4,
                    offensesCount = 4,
                    lifetimeOffensesCount = 16,
                    timesBanned = 4,
                    totalFinesPaid = 240,
                    appealCooldownSec = 30f,
                    minAppealEligibleDay = 369,
                    sentenceType = BanSentenceType.ONE_YEAR,
                    banExpiresDay = 369,
                    needsEscalationDecision = false
                )
            ),
            pendingBanEscalationProfileId = "gp_ban_save",
            pendingMonthlySummary = MonthlyGuestSummary(
                monthNumber = 1,
                startDay = 1,
                endDay = 30,
                overallSentiment = SocialSentiment.RAVE,
                avgRating = 4.2f,
                avgSatisfaction = 85f,
                totalVisitors = 120,
                totalRevenue = 3200,
                topPraises = listOf(
                    FeedbackTrendItem(SocialPostTopic.ATTRACTIONS, "Beloved Rides", 5, "Awesome!", "Keep upgrading.")
                ),
                topComplaints = listOf(
                    FeedbackTrendItem(SocialPostTopic.PRICING, "Gate Pushback", 2, "Steep!", "Lower gate.")
                ),
                headline = "Month 1 was a hit!",
                managerRecommendation = "Lower gate."
            ),
            monthlySummaryHistory = listOf(
                MonthlyGuestSummary(
                    monthNumber = 1,
                    startDay = 1,
                    endDay = 30,
                    overallSentiment = SocialSentiment.RAVE,
                    avgRating = 4.2f,
                    avgSatisfaction = 85f,
                    totalVisitors = 120,
                    totalRevenue = 3200,
                    topPraises = emptyList(),
                    topComplaints = emptyList(),
                    headline = "Month 1",
                    managerRecommendation = "Keep going"
                )
            ),
            guestProfiles = franchise.activePark.guestProfiles.mapIndexed { i, gp ->
                if (i == 0) gp.copy(dailyOffenseDay = 4, dailyOffenseCount = 3) else gp
            }
        )
        franchise = franchise.copy(
            cash = 7_500,
            dayNumber = 4,
            parks = franchise.parks + (boostedPark.parkId to boostedPark)
        )
        franchise = ParkActionController.setRideReferencePrice(franchise, StructureType.PUPPY_SLIDE, 18).franchise
        franchise = ParkActionController.setConcessionReferencePrice(franchise, StructureType.TREAT_STAND, 15).franchise

        val json = SaveManager.toJsonString(franchise)
        val restored = SaveManager.fromJsonString(json)
        assertNotNull("v2 JSON must deserialize cleanly", restored)
        val rp = restored!!.activePark

        assertEquals(7_500, restored.cash)
        assertEquals(85, rp.admissionFee)
        assertEquals(18, rp.ridePricePolicies[StructureType.PUPPY_SLIDE]?.referencePrice)
        assertEquals(3, rp.ridePricePolicies[StructureType.PUPPY_SLIDE]?.anchorTier)
        assertEquals(6, rp.structures.first { it.id == "slide_1" }.customPrice)
        assertEquals(18, rp.structures.first { it.id == "slide_3" }.customPrice)
        assertEquals(15, rp.concessionPricePolicies[StructureType.TREAT_STAND]?.referencePrice)
        assertEquals(5, rp.structures.first { it.id == "treat_1" }.customPrice)
        assertEquals(15, rp.structures.first { it.id == "treat_3" }.customPrice)
        assertEquals(2, rp.payrollQuartersPaidToday)
        assertEquals(66, rp.staff.first().customDailyWage)
        assertEquals(91.5f, rp.staff.first().morale, 0.1f)
        assertEquals(1, rp.staffFeedback.size)
        assertEquals("Milo", rp.staffFeedback.first().staffName)
        assertEquals(1, rp.unreadStaffFeedbackCount)
        assertEquals(4, rp.guestProfiles.first().dailyOffenseDay)
        assertEquals(3, rp.guestProfiles.first().dailyOffenseCount)
        assertEquals(BanSentenceType.ONE_YEAR, rp.bannedGuests.first().sentenceType)
        assertEquals(369, rp.bannedGuests.first().banExpiresDay)
        assertEquals(369, rp.bannedGuests.first().minAppealEligibleDay)
        assertEquals("gp_ban_save", rp.pendingBanEscalationProfileId)
        val pms = rp.pendingMonthlySummary
        assertNotNull(pms)
        assertEquals(1, pms!!.monthNumber)
        assertEquals(3200, pms.totalRevenue)
        assertEquals(1, pms.topPraises.size)
        assertEquals(1, rp.monthlySummaryHistory.size)
    }

    @Test
    fun `legacy v1 save migrates cleanly to v2 without losing progress and hydrates pricing policies`() {
        val legacyV1Json = """
            {
              "version": 1,
              "cash": 4200,
              "activeParkId": "meadow",
              "simSpeed": 2,
              "dayNumber": 9,
              "parks": [
                {
                  "parkId": "meadow",
                  "unlocked": true,
                  "admissionFee": 65,
                  "rating": 3.5,
                  "ownedPlots": [{"px": 1, "py": 1}],
                  "structures": [
                    {"id": "car_1", "type": "bark_carousel", "x": 14, "y": 14, "rot": 0, "tier": 1, "cond": 92.0, "broken": false, "price": 8, "rev": 120, "uses": 15},
                    {"id": "car_3", "type": "bark_carousel", "x": 18, "y": 14, "rot": 0, "tier": 3, "cond": 95.0, "broken": false, "price": 15, "rev": 300, "uses": 20},
                    {"id": "tr_1", "type": "treat_stand", "x": 15, "y": 18, "rot": 0, "tier": 1, "cond": 100.0, "broken": false, "price": 9, "rev": 90, "uses": 10}
                  ],
                  "litter": [
                    {"id": "l1", "fx": 15.5, "fy": 15.5, "poop": true}
                  ]
                }
              ]
            }
        """.trimIndent()

        val migrated = SaveManager.fromJsonString(legacyV1Json)
        assertNotNull("Legacy v1 save must migrate cleanly", migrated)
        val park = migrated!!.activePark

        assertEquals(4200, migrated.cash)
        assertEquals(65, park.admissionFee)
        assertEquals(ParkEconomy.computeCleanliness(1), park.cleanliness, 0.001f)
        assertEquals(3, park.structures.size)

        // Hydrated ride policy from Tier 3 price ($15) -> Tier 3 = $15, Tier 1 synced proportionally = $5
        assertEquals(15, park.ridePricePolicies[StructureType.BARK_CAROUSEL]?.referencePrice)
        assertEquals(15, park.structures.first { it.id == "car_3" }.customPrice)
        assertEquals(5, park.structures.first { it.id == "car_1" }.customPrice)
        assertEquals(9, park.concessionPrices[StructureType.TREAT_STAND])
        assertEquals(9, park.structures.first { it.id == "tr_1" }.customPrice)
    }

    @Test
    fun `atomic save rotates verified backup and recovers automatically from corrupted primary file`() {
        val tempDir: File = Files.createTempDirectory("barkitect_save_test").toFile()
        try {
            val state1 = ParkSimulator.createNewFranchise().copy(cash = 1_111, dayNumber = 2)
            assertTrue(SaveManager.saveToDirectory(tempDir, state1))

            val state2 = state1.copy(cash = 2_222, dayNumber = 5)
            assertTrue(SaveManager.saveToDirectory(tempDir, state2))

            // Primary loads state2 cleanly without backup recovery
            val normalLoad = SaveManager.loadFromDirectory(tempDir)
            assertFalse(normalLoad.recoveredFromBackup)
            assertEquals(2_222, normalLoad.state?.cash)
            assertEquals(5, normalLoad.state?.dayNumber)

            // Corrupt the primary file -> loader must recover verified backup (state1)
            File(tempDir, "barkitect_franchise_save.json").writeText("{corrupted-truncated-json")
            val recovered = SaveManager.loadFromDirectory(tempDir)
            assertTrue("Must report recovery from verified backup", recovered.recoveredFromBackup)
            assertEquals(1_111, recovered.state?.cash)
            assertEquals(2, recovered.state?.dayNumber)
        } finally {
            SaveManager.deleteSaveInDirectory(tempDir)
            tempDir.delete()
        }
    }

    @Test
    fun `import validation rejects empty malformed missing-parks and future-version payloads`() {
        assertNull(SaveManager.validateImportJson("").first)
        assertNull(SaveManager.validateImportJson("not json").first)
        assertNull(SaveManager.validateImportJson("""{"version": 2, "parks": []}""").first)
        val (futureState, futureErr) = SaveManager.validateImportJson("""{"version": 99, "parks": [{"parkId":"meadow"}]}""")
        assertNull(futureState)
        assertTrue(futureErr?.contains("v99") == true)

        val validJson = SaveManager.toJsonString(ParkSimulator.createNewFranchise())
        val (okState, okErr) = SaveManager.validateImportJson(validJson)
        assertNotNull(okState)
        assertNull(okErr)
    }

    @Test
    fun `progression gates enforce star unlocks land expansion and multi-park franchise unlocking`() {
        var franchise = ParkSimulator.createNewFranchise()
        // Cannot build Tier 2 structure at starter 1.2 stars
        val blockedTier2 = ParkActionController.placeStructure(
            franchise = franchise,
            tile = GridCoord(14, 14),
            type = StructureType.WATER_BOWL,
            tier = 2,
            rotation = 0
        )
        assertFalse("Tier 2 must be locked below 1.8★", blockedTier2.succeeded)

        // Boost rating & cash -> land expansion and Lakeside Retreat unlock succeed
        val boosted = franchise.activePark.copy(rating = 3.5f)
        franchise = franchise.copy(cash = 25_000, parks = franchise.parks + (boosted.parkId to boosted))

        val landRes = ParkActionController.buyAdjacentPlot(franchise, PlotCoord(1, 0))
        assertTrue("Adjacent plot should unlock when rating and cash are met", landRes.succeeded)
        assertTrue(PlotCoord(1, 0) in landRes.franchise.activePark.ownedPlots)

        val parkRes = ParkActionController.selectOrUnlockPark(landRes.franchise, ParkId.LAKESIDE_RETREAT)
        assertTrue("Lakeside Retreat should unlock at 3.5★ with sufficient cash", parkRes.succeeded)
        assertEquals(ParkId.LAKESIDE_RETREAT, parkRes.franchise.activeParkId)
        assertTrue(parkRes.franchise.parks[ParkId.LAKESIDE_RETREAT]!!.unlocked)
    }

    @Test
    fun `multi-day simulation soak maintains finite values bounded collections and healthy tick cost`() {
        FrameProfiler.reset()
        var franchise = ParkSimulator.createNewFranchise().copy(simSpeed = 3, cash = 5_000)
        // Build a compact working park: attraction, water bowl, treat stand, ranger & tech
        franchise = ParkActionController.placeStructure(franchise, GridCoord(14, 14), StructureType.WATER_BOWL, 1, 0).franchise
        franchise = ParkActionController.placeStructure(franchise, GridCoord(16, 14), StructureType.PUPPY_SLIDE, 1, 0).franchise
        franchise = ParkActionController.placeStructure(franchise, GridCoord(19, 14), StructureType.TREAT_STAND, 1, 0).franchise
        franchise = ParkActionController.hireStaff(franchise, StaffRole.CLEANER).franchise
        franchise = ParkActionController.hireStaff(franchise, StaffRole.ATTENDANT).franchise

        // Run >2 full simulated game days (each day = 150s; 2000 ticks * 0.18s clamped dt = 360s sim = 2.4 days)
        val startDay = franchise.dayNumber
        repeat(2000) {
            val t0 = System.nanoTime()
            val (next, _) = ParkSimulator.stepFranchise(franchise, rawDt = 0.1f)
            FrameProfiler.recordSimTickNs(System.nanoTime() - t0)
            franchise = next
        }

        val park = franchise.activePark
        assertTrue("Soak must advance multiple in-game days", franchise.dayNumber >= startDay + 2)
        assertFalse("Rating must never be NaN", park.rating.isNaN())
        assertFalse("Cleanliness must never be NaN", park.cleanliness.isNaN())
        assertFalse("Beauty must never be NaN", park.beauty.isNaN())
        assertFalse("FunScore must never be NaN", park.funScore.isNaN())
        assertTrue("Rating must stay in 0..5", park.rating in 0f..5f)
        assertTrue("Cleanliness must stay in 0..100", park.cleanliness in 0f..100f)
        assertTrue("Social feed must remain bounded", park.socialFeed.size <= SocialFeedGenerator.MAX_FEED_SIZE)
        assertTrue("Staff feedback must remain bounded", park.staffFeedback.size <= 40)
        assertTrue("Expense log must remain bounded", park.finances.expenseLog.size <= 60)
        assertTrue("Visitors must have no NaN coordinates", park.visitors.none { it.fx.isNaN() || it.fy.isNaN() })

        val profile = FrameProfiler.snapshot()
        assertTrue("Profiler should collect simulation tick samples", profile.simSamples > 0)
        assertTrue("Average sim tick should stay well under 25ms on JVM (${profile.simAvgMs}ms)", profile.simAvgMs < 25f)
        assertEquals(
            "Ride pricing parity must remain intact after multi-day soak",
            RidePricingEngine.priceForRideTier(park, StructureType.PUPPY_SLIDE, 1),
            park.structures.first { it.type == StructureType.PUPPY_SLIDE }.customPrice
        )
        assertEquals(
            "Concession tier pricing parity must remain intact after multi-day soak",
            RidePricingEngine.priceForConcessionTier(park, StructureType.TREAT_STAND, 1),
            park.structures.first { it.type == StructureType.TREAT_STAND }.customPrice
        )
    }
}
