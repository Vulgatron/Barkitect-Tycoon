package com.example

import com.example.game.engine.GuestEnforcement
import com.example.game.engine.MonthlyFeedbackEngine
import com.example.game.engine.ParkActionController
import com.example.game.engine.ParkBalance
import com.example.game.engine.ParkEconomy
import com.example.game.engine.ParkSimulator
import com.example.game.engine.RidePricingEngine
import com.example.game.engine.SocialFeedGenerator
import com.example.game.engine.StaffFeedbackEngine
import com.example.game.engine.StaffPayTier
import com.example.game.engine.ValueRating
import com.example.game.model.*
import com.example.game.render.IsoParkRenderer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class EconomyAndPricingUnitTest {

    private fun sampleProfile(id: String): GuestProfile = GuestProfile(
        profileId = id,
        ownerName = "Taylor",
        dogName = "Waffles",
        dogBreed = "Corgi",
        dogSize = DogSize.SMALL,
        dogTraits = listOf(DogTrait.WATER_LOVER),
        ownerPersona = OwnerPersona.WEEKEND_EXPLORER,
        coatColorIndex = 0,
        shirtColorIndex = 1,
        skinToneIndex = 1,
        hairStyleIndex = 0,
        scoopDiligence = 0.0f
    )

    private fun sampleVisitor(profile: GuestProfile): VisitorPair = VisitorPair(
        id = "vis_${profile.profileId}",
        profileId = profile.profileId,
        dogName = profile.dogName,
        dogBreed = profile.dogBreed,
        ownerName = profile.ownerName,
        dogSize = profile.dogSize,
        dogTraits = profile.dogTraits,
        ownerPersona = profile.ownerPersona,
        coatColorIndex = 0,
        shirtColorIndex = 1,
        skinToneIndex = 1,
        hairStyleIndex = 0,
        fx = 16.5f,
        fy = 16.5f,
        ownerFx = 16.5f,
        ownerFy = 16.5f,
        targetFx = 18.5f,
        targetFy = 16.5f,
        paidAdmission = true
    )

    @Test
    fun `gate admission supports 0 to 100 dollars and clamps out of bounds`() {
        assertEquals(0, ParkEconomy.clampAdmissionFee(-15))
        assertEquals(0, ParkEconomy.clampAdmissionFee(0))
        assertEquals(50, ParkEconomy.clampAdmissionFee(50))
        assertEquals(75, ParkEconomy.clampAdmissionFee(75))
        assertEquals(100, ParkEconomy.clampAdmissionFee(100))
        assertEquals(100, ParkEconomy.clampAdmissionFee(250))

        val fresh = ParkSimulator.createNewFranchise()
        val res100 = ParkActionController.setAdmissionFee(fresh, 100)
        assertEquals(100, res100.franchise.activePark.admissionFee)
        val resOver = ParkActionController.setAdmissionFee(res100.franchise, 140)
        assertEquals(100, resOver.franchise.activePark.admissionFee)

        val feedback = ParkEconomy.evaluateAdmissionFeedback(resOver.franchise.activePark)
        assertTrue("100 dollar gate fee on starter park must be marked overpriced", feedback.isOverpriced)
        assertTrue(ParkEconomy.isAdmissionTooExpensive(100, feedback.fairPrice))
        assertFalse(ParkEconomy.isAdmissionTooExpensive(feedback.fairPrice, feedback.fairPrice))
    }

    @Test
    fun `ride pricing scales proportionally from Tier 5 reference and dynamic lower reference tiers`() {
        // Tier 5 reference $25 -> 25 / 20 / 15 / 10 / 5
        assertEquals(25, RidePricingEngine.calculateTierPrice(25, targetTier = 5, referenceTier = 5))
        assertEquals(20, RidePricingEngine.calculateTierPrice(25, targetTier = 4, referenceTier = 5))
        assertEquals(15, RidePricingEngine.calculateTierPrice(25, targetTier = 3, referenceTier = 5))
        assertEquals(10, RidePricingEngine.calculateTierPrice(25, targetTier = 2, referenceTier = 5))
        assertEquals(5, RidePricingEngine.calculateTierPrice(25, targetTier = 1, referenceTier = 5))

        // Dynamic Tier 3 reference $15 -> 15 / 10 / 5
        assertEquals(15, RidePricingEngine.calculateTierPrice(15, targetTier = 3, referenceTier = 3))
        assertEquals(10, RidePricingEngine.calculateTierPrice(15, targetTier = 2, referenceTier = 3))
        assertEquals(5, RidePricingEngine.calculateTierPrice(15, targetTier = 1, referenceTier = 3))

        // Dynamic Tier 4 reference $12 -> 12 / 9 / 6 / 3
        assertEquals(12, RidePricingEngine.calculateTierPrice(12, targetTier = 4, referenceTier = 4))
        assertEquals(9, RidePricingEngine.calculateTierPrice(12, targetTier = 3, referenceTier = 4))
        assertEquals(6, RidePricingEngine.calculateTierPrice(12, targetTier = 2, referenceTier = 4))
        assertEquals(3, RidePricingEngine.calculateTierPrice(12, targetTier = 1, referenceTier = 4))

        // Free reference ($0) yields $0 everywhere; positive reference has $1 minimum floor
        assertEquals(0, RidePricingEngine.calculateTierPrice(0, targetTier = 1, referenceTier = 5))
        assertEquals(1, RidePricingEngine.calculateTierPrice(1, targetTier = 1, referenceTier = 5))
    }

    @Test
    fun `ride pricing enforces parity across copies and preserves prices when adding upgrading or removing rides`() {
        val fresh = ParkSimulator.createNewFranchise()
        val richPark = fresh.activePark.copy(
            rating = 5.0f,
            structures = listOf(
                PlacedStructure("c_t1_a", StructureType.BARK_CAROUSEL, 13, 13, tier = 1),
                PlacedStructure("c_t1_b", StructureType.BARK_CAROUSEL, 16, 13, tier = 1),
                PlacedStructure("c_t3", StructureType.BARK_CAROUSEL, 19, 13, tier = 3)
            )
        )
        var franchise = fresh.copy(cash = 20_000, parks = fresh.parks + (richPark.parkId to richPark))

        // Set Tier 3 reference price to $15 -> Tier 3 = $15, both Tier 1 copies = $5
        franchise = ParkActionController.setRideReferencePrice(franchise, StructureType.BARK_CAROUSEL, 15).franchise
        val synced = franchise.activePark.structures
        assertEquals(5, synced.first { it.id == "c_t1_a" }.customPrice)
        assertEquals(5, synced.first { it.id == "c_t1_b" }.customPrice)
        assertEquals(15, synced.first { it.id == "c_t3" }.customPrice)

        // Upgrade Tier 3 ride -> Tier 4: reference scales smoothly to $20 (20/4*1=5, 20/4*4=20), Tier 1 stays $5
        val upRes = ParkActionController.upgradeStructure(franchise, "c_t3")
        assertTrue(upRes.succeeded)
        franchise = upRes.franchise
        assertEquals(5, franchise.activePark.structures.first { it.id == "c_t1_a" }.customPrice)
        assertEquals(5, franchise.activePark.structures.first { it.id == "c_t1_b" }.customPrice)
        assertEquals(20, franchise.activePark.structures.first { it.id == "c_t3" }.customPrice)

        // Sell the Tier 4 ride -> policy is preserved so remaining Tier 1 rides do NOT jump in price!
        val sellRes = ParkActionController.sellStructure(franchise, "c_t3")
        assertTrue(sellRes.succeeded)
        franchise = sellRes.franchise
        assertEquals(5, franchise.activePark.structures.first { it.id == "c_t1_a" }.customPrice)
        assertEquals(5, franchise.activePark.structures.first { it.id == "c_t1_b" }.customPrice)

        // Editing via Inspector routes through RidePricingEngine and updates all copies of that ride type
        franchise = ParkActionController.setStructurePriceFromInspector(franchise, "c_t1_a", 12).franchise
        assertEquals(12, franchise.activePark.structures.first { it.id == "c_t1_a" }.customPrice)
        assertEquals(12, franchise.activePark.structures.first { it.id == "c_t1_b" }.customPrice)
    }

    @Test
    fun `concession tier pricing scales proportionally across copies upgrades and preserves policy on sell`() {
        val fresh = ParkSimulator.createNewFranchise()
        val park = fresh.activePark.copy(
            rating = 5.0f,
            structures = listOf(
                PlacedStructure("t1_a", StructureType.TREAT_STAND, 13, 13, tier = 1, customPrice = 6),
                PlacedStructure("t1_b", StructureType.TREAT_STAND, 14, 13, tier = 1, customPrice = 6),
                PlacedStructure("t3", StructureType.TREAT_STAND, 16, 13, tier = 3, customPrice = 12),
                PlacedStructure("c1", StructureType.COFFEE_CART, 18, 13, tier = 1, customPrice = 5)
            )
        )
        var franchise = fresh.copy(cash = 20_000, parks = fresh.parks + (park.parkId to park))

        // Set Tier 3 reference price to $15 -> Tier 3 = $15, both Tier 1 copies = $5, Coffee Cart untouched
        franchise = ParkActionController.setConcessionReferencePrice(franchise, StructureType.TREAT_STAND, 15).franchise
        var after = franchise.activePark
        assertEquals(5, after.structures.first { it.id == "t1_a" }.customPrice)
        assertEquals(5, after.structures.first { it.id == "t1_b" }.customPrice)
        assertEquals(15, after.structures.first { it.id == "t3" }.customPrice)
        assertEquals(5, after.structures.first { it.id == "c1" }.customPrice)
        assertEquals(15, after.concessionPricePolicies[StructureType.TREAT_STAND]?.referencePrice)

        // Upgrade Tier 3 stall -> Tier 4: reference smoothly steps to $20 so Tier 1 stays $5 and Tier 4 = $20
        val upgRes = ParkActionController.upgradeStructure(franchise, "t3")
        assertTrue(upgRes.succeeded)
        franchise = upgRes.franchise
        after = franchise.activePark
        assertEquals(5, after.structures.first { it.id == "t1_a" }.customPrice)
        assertEquals(5, after.structures.first { it.id == "t1_b" }.customPrice)
        assertEquals(20, after.structures.first { it.id == "t3" }.customPrice)

        // Sell Tier 4 stall -> policy preserved, Tier 1 stalls do NOT jump in price
        val sellRes = ParkActionController.sellStructure(franchise, "t3")
        assertTrue(sellRes.succeeded)
        franchise = sellRes.franchise
        after = franchise.activePark
        assertEquals(5, after.structures.first { it.id == "t1_a" }.customPrice)
        assertEquals(5, after.structures.first { it.id == "t1_b" }.customPrice)

        // Editing via Inspector syncs all copies of that concession type
        franchise = ParkActionController.setStructurePriceFromInspector(franchise, "t1_a", 9).franchise
        after = franchise.activePark
        assertEquals(9, after.structures.first { it.id == "t1_a" }.customPrice)
        assertEquals(9, after.structures.first { it.id == "t1_b" }.customPrice)
    }

    @Test
    fun `cleanliness negative review trigger strictly requires cleanliness below 78 percent`() {
        assertTrue("77.9% must allow negative cleanliness review", ParkEconomy.canTriggerNegativeCleanlinessReview(77.9f))
        assertTrue("50.0% must allow negative cleanliness review", ParkEconomy.canTriggerNegativeCleanlinessReview(50.0f))
        assertFalse("78.0% must NOT allow negative cleanliness review", ParkEconomy.canTriggerNegativeCleanlinessReview(78.0f))
        assertFalse("79.0% must NOT allow negative cleanliness review", ParkEconomy.canTriggerNegativeCleanlinessReview(79.0f))
        assertFalse("100.0% must NOT allow negative cleanliness review", ParkEconomy.canTriggerNegativeCleanlinessReview(100.0f))

        val fresh = ParkSimulator.createNewFranchise()
        val profile = sampleProfile("gp_clean_check")
        val visitor = sampleVisitor(profile)

        val parkAt78 = fresh.activePark.copy(cleanliness = 78.0f)
        assertNull(
            "SocialFeedGenerator must block DIRTY_PARK post at 78.0%",
            SocialFeedGenerator.generatePostOrNull(
                visitor = visitor,
                park = parkAt78,
                trigger = SocialFeedGenerator.ReviewTrigger.DIRTY_PARK,
                dayNumber = 1
            )
        )

        val parkAt77 = fresh.activePark.copy(cleanliness = 77.9f)
        val post = SocialFeedGenerator.generatePostOrNull(
            visitor = visitor,
            park = parkAt77,
            trigger = SocialFeedGenerator.ReviewTrigger.DIRTY_PARK,
            dayNumber = 1
        )
        assertNotNull("SocialFeedGenerator must allow DIRTY_PARK post at 77.9%", post)
        assertEquals(SocialPostTopic.CLEANLINESS, post!!.topic)
    }

    @Test
    fun `escalating same-day poop fines double up to 1920 cap reset next day and stay per-guest`() {
        val expectedSchedule = listOf(15, 30, 60, 120, 240, 480, 960, 1920, 1920)
        expectedSchedule.forEachIndexed { idx, expected ->
            assertEquals(
                "Offense #${idx + 1} (previousOffensesToday=$idx) should fine $$expected",
                expected,
                GuestEnforcement.calculateEscalatingPoopFine(idx)
            )
        }

        val guestA = sampleProfile("gp_esc_a")
        val guestB = sampleProfile("gp_esc_b")
        val visA = sampleVisitor(guestA)
        val visB = sampleVisitor(guestB)

        var profiles = listOf(guestA, guestB)
        var banned = emptyList<BannedGuestRecord>()

        // Guest A commits 3 offenses on Day 1 (leave/return modeled by creating fresh VisitorPair instance with same profileId)
        val finesA = mutableListOf<Int>()
        for (i in 1..3) {
            val returningVisA = sampleVisitor(guestA).copy(id = "vis_a_trip_$i")
            val res = GuestEnforcement.recordLitterFine(profiles, banned, returningVisA, currentDay = 1, rng = Random(i))
            profiles = res.updatedProfiles
            banned = res.updatedBannedGuests
            finesA.add(res.fineAmount)
            assertEquals(i, res.dailyOffenseCount)
        }
        assertEquals(listOf(15, 30, 60), finesA)

        // Guest B's 1st offense on Day 1 is independent -> starts at $15
        val resB = GuestEnforcement.recordLitterFine(profiles, banned, visB, currentDay = 1, rng = Random(10))
        profiles = resB.updatedProfiles
        banned = resB.updatedBannedGuests
        assertEquals(15, resB.fineAmount)
        assertEquals(1, resB.dailyOffenseCount)

        // Next day (Day 2): Guest A's daily escalation resets back to $15!
        val resADay2 = GuestEnforcement.recordLitterFine(profiles, banned, visA, currentDay = 2, rng = Random(20))
        assertEquals("New day must reset Guest A poop fine back to $15", ParkBalance.BASE_POOP_FINE, resADay2.fineAmount)
        assertEquals(1, resADay2.dailyOffenseCount)
    }

    @Test
    fun `economy formulas preserve level 1 base staff wages soften training steps and split payroll evenly across 4 shifts`() {
        // Level 1 base staff wages stay intact
        assertEquals(48, ParkEconomy.staffDailyWage(StaffRole.CLEANER, 1))
        assertEquals(26, ParkEconomy.staffDailyWage(StaffRole.SCOOPER, 1))
        assertEquals(55, ParkEconomy.staffDailyWage(StaffRole.ATTENDANT, 1))
        assertEquals(70, ParkEconomy.staffDailyWage(StaffRole.TRAINER, 1))

        // Training adds +$10/level
        assertEquals(58, ParkEconomy.staffDailyWage(StaffRole.CLEANER, 2))
        assertEquals(88, ParkEconomy.staffDailyWage(StaffRole.CLEANER, 5))

        // Day pacing is 150s and camera rotation is reduced an additional 20% to 0.14f / 0.40f
        assertEquals(150f, ParkBalance.DAY_DURATION_SECONDS, 0.001f)
        assertEquals(0.14f, ParkBalance.CAMERA_ORBIT_DRAG_SENSITIVITY, 0.0001f)
        assertEquals(0.40f, ParkBalance.CAMERA_TWIST_ROTATION_SENSITIVITY, 0.0001f)

        // Exact-sum 4-quarter shift payroll for odd & even payroll totals
        for (totalPayroll in listOf(26, 48, 73, 101, 215)) {
            var paid = 0
            val installments = mutableListOf<Int>()
            for (q in 0 until ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY) {
                val inc = ParkEconomy.payrollInstallmentAmount(totalPayroll, q, paid)
                installments.add(inc)
                paid += inc
            }
            assertEquals("4 shift installments must sum exactly to $totalPayroll", totalPayroll, paid)
            assertTrue("No single shift should drain full payroll", installments.all { it < totalPayroll })
        }

        assertEquals(27, ParkEconomy.emergencyRepairCost(1))
        assertEquals(75, ParkEconomy.emergencyRepairCost(5))
        assertEquals(100f, ParkEconomy.computeCleanliness(0), 0.001f)
        assertEquals(80.5f, ParkEconomy.computeCleanliness(3), 0.001f)
        assertEquals(74.0f, ParkEconomy.computeCleanliness(4), 0.001f)
    }

    @Test
    fun `actionable value evaluators categorize gate rides and concessions with concrete reasons`() {
        val park = ParkSimulator.createNewFranchise().activePark.copy(
            rating = 2.5f,
            admissionFee = 3,
            structures = listOf(
                PlacedStructure("r1", StructureType.PUPPY_SLIDE, 14, 14, tier = 1),
                PlacedStructure("c1", StructureType.TREAT_STAND, 17, 14, tier = 1)
            )
        )

        val greatGate = ParkEconomy.evaluateAdmissionFeedback(park.copy(admissionFee = 2))
        assertEquals(ValueRating.GREAT_VALUE, greatGate.rating)
        val highGate = ParkEconomy.evaluateAdmissionFeedback(park.copy(admissionFee = 65))
        assertEquals(ValueRating.OVERPRICED, highGate.rating)
        assertTrue(highGate.isOverpriced)
        assertTrue("Gate reason should mention attractions", highGate.message.contains("attraction"))

        val greatRide = ParkEconomy.evaluateRideValue(park, StructureType.PUPPY_SLIDE, tier = 1, price = 4)
        assertEquals(ValueRating.GREAT_VALUE, greatRide.rating)
        val priceyRide = ParkEconomy.evaluateRideValue(park, StructureType.PUPPY_SLIDE, tier = 1, price = 25)
        assertEquals(ValueRating.OVERPRICED, priceyRide.rating)
        assertTrue(priceyRide.isOverpriced)
        assertTrue("Ride reason should mention excitement/thrills", priceyRide.reason.contains("excitement"))

        val greatSnack = ParkEconomy.evaluateConcessionValue(park, StructureType.TREAT_STAND, tier = 1, price = 4)
        assertEquals(ValueRating.GREAT_VALUE, greatSnack.rating)
        val priceySnack = ParkEconomy.evaluateConcessionValue(park, StructureType.TREAT_STAND, tier = 1, price = 18)
        assertEquals(ValueRating.OVERPRICED, priceySnack.rating)
        assertTrue(priceySnack.isOverpriced)
        assertTrue("Concession reason should mention Tier", priceySnack.reason.contains("Tier 1"))
    }

    @Test
    fun `park 1 surrounding road geometry eliminates grass overlap and maintains monotonic depth layering`() {
        val quads = IsoParkRenderer.neighborhoodGroundLayout()
        val roadYMin = 38.2f
        val roadYMax = 45.2f

        val grassQuads = quads.filter { it.material == com.example.game.render.SurfaceMaterial.GRASS }
        val asphalt = quads.first { it.id == "asphalt_street" }
        val curb = quads.first { it.id == "south_curb" }
        val sidewalk = quads.first { it.id == "concrete_sidewalk" }

        assertTrue("Expected non-empty grass layout quads", grassQuads.isNotEmpty())
        for (g in grassQuads) {
            val overlapsRoadCorridor = g.y0 < roadYMax && g.y1 > roadYMin
            assertFalse(
                "Grass quad '${g.id}' (${g.y0}..${g.y1}) must NOT overlap road corridor ($roadYMin..$roadYMax)",
                overlapsRoadCorridor
            )
            assertTrue(
                "Grass quad '${g.id}' depthBias (${g.depthBias}) must draw strictly behind asphalt (${asphalt.depthBias})",
                g.depthBias > asphalt.depthBias
            )
        }
        assertTrue("Asphalt must draw behind curb", asphalt.depthBias > curb.depthBias)
        assertTrue("Curb must draw behind sidewalk", curb.depthBias > sidewalk.depthBias)
    }

    @Test
    fun `per-employee wage adjustment drives morale speed multiplier and isolated staff feedback channel`() {
        var franchise = ParkSimulator.createNewFranchise().copy(cash = 2_000)
        franchise = ParkActionController.hireStaff(franchise, StaffRole.CLEANER).franchise
        val staffId = franchise.activePark.staff.first().id
        val fairWage = ParkEconomy.fairStaffDailyWage(StaffRole.CLEANER, 1)
        assertEquals(48, fairWage)

        // Underpay employee -> UNDERPAID tier and slower efficiency multiplier
        val underRes = ParkActionController.setStaffDailyWage(franchise, staffId, 28)
        assertTrue(underRes.succeeded)
        franchise = underRes.franchise
        val underStaff = franchise.activePark.staff.first { it.id == staffId }
        val underEval = ParkEconomy.evaluateStaffPay(underStaff)
        assertEquals(28, underEval.actualWage)
        assertEquals(StaffPayTier.UNDERPAID, underEval.tier)
        assertTrue("Underpaid staff must work slower", ParkEconomy.staffEfficiencyMultiplier(underStaff) < 0.9f)

        // Evaluate StaffFeedbackEngine -> produces Staff Feedback strictly isolated from Guest BarkFeed
        val socialBefore = franchise.activePark.socialFeed.size
        val lowMoraleStaff = underStaff.copy(morale = 38f, lastFeedbackDay = 0)
        val lowMoralePark = franchise.activePark.copy(staff = listOf(lowMoraleStaff))
        val (updatedStaff, fbEntry) = StaffFeedbackEngine.evaluateStaffFeedback(
            park = lowMoralePark,
            staffList = listOf(lowMoraleStaff),
            brokenCount = 0,
            litterCount = 0,
            unmannedCount = 0,
            currentDay = 2,
            minGapMs = 0L
        )
        assertNotNull("Underpaid staff should generate a pay feedback report", fbEntry)
        assertEquals(StaffFeedbackCategory.PAY, fbEntry!!.category)
        assertEquals(StaffFeedbackSentiment.URGENT, fbEntry.sentiment)
        assertEquals(2, updatedStaff.first().lastFeedbackDay)
        assertEquals("Guest BarkFeed must remain untouched by staff feedback", socialBefore, lowMoralePark.socialFeed.size)

        // Generous raise -> GENEROUS tier and faster efficiency multiplier
        val raiseRes = ParkActionController.setStaffDailyWage(franchise, staffId, 68)
        assertTrue(raiseRes.succeeded)
        val raisedStaff = raiseRes.franchise.activePark.staff.first { it.id == staffId }.copy(morale = 92f)
        assertEquals(StaffPayTier.GENEROUS, ParkEconomy.evaluateStaffPay(raisedStaff).tier)
        assertTrue("Generously paid staff must work faster", ParkEconomy.staffEfficiencyMultiplier(raisedStaff) > 1.1f)

        // Reset to Fair -> clears custom override cleanly
        val resetRes = ParkActionController.resetStaffWageToFair(raiseRes.franchise, staffId)
        assertTrue(resetRes.succeeded)
        val resetStaff = resetRes.franchise.activePark.staff.first { it.id == staffId }
        assertNull(resetStaff.customDailyWage)
        assertEquals(48, ParkEconomy.effectiveStaffDailyWage(resetStaff))
    }

    @Test
    fun `staff feedback enforces once-per-week cooldown per individual employee`() {
        val fresh = ParkSimulator.createNewFranchise().copy(cash = 2_000)
        val hired = ParkActionController.hireStaff(fresh, StaffRole.CLEANER).franchise
        val staffId = hired.activePark.staff.first().id
        val underpaid = ParkActionController.setStaffDailyWage(hired, staffId, 28).franchise
        val staff0 = underpaid.activePark.staff.first().copy(morale = 35f, lastFeedbackDay = 0)
        val park0 = underpaid.activePark.copy(staff = listOf(staff0))

        // Day 2 -> first report succeeds and stamps lastFeedbackDay = 2
        val (afterDay2, firstReport) = StaffFeedbackEngine.evaluateStaffFeedback(
            park = park0,
            staffList = listOf(staff0),
            brokenCount = 0,
            litterCount = 0,
            unmannedCount = 0,
            currentDay = 2,
            minGapMs = 0L
        )
        assertNotNull(firstReport)
        assertEquals(2, afterDay2.first().lastFeedbackDay)

        // Days 3..8 (within 7-day cooldown) -> blocked for this same staff member
        for (day in 3..8) {
            val (_, blocked) = StaffFeedbackEngine.evaluateStaffFeedback(
                park = park0.copy(staff = afterDay2),
                staffList = afterDay2,
                brokenCount = 2,
                litterCount = 10,
                unmannedCount = 0,
                currentDay = day,
                minGapMs = 0L
            )
            assertNull("Same staff member must NOT emit feedback on Day $day (within 7-day throttle)", blocked)
        }

        // Day 9 (2 + 7) -> eligible again!
        val (afterDay9, nextReport) = StaffFeedbackEngine.evaluateStaffFeedback(
            park = park0.copy(staff = afterDay2),
            staffList = afterDay2,
            brokenCount = 0,
            litterCount = 0,
            unmannedCount = 0,
            currentDay = 9,
            minGapMs = 0L
        )
        assertNotNull("Staff member should be eligible for feedback again on Day 9", nextReport)
        assertEquals(9, afterDay9.first().lastFeedbackDay)
    }

    @Test
    fun `monthly guest feedback summary consolidates praises complaints sentiment and KPIs`() {
        val fresh = ParkSimulator.createNewFranchise()
        val posts = listOf(
            SocialReviewPost(id = "p1", authorName = "Alex & Scout", handle = "@alex", dogBreed = "Corgi", starRating = 5, topic = SocialPostTopic.ATTRACTIONS, sentiment = SocialSentiment.RAVE, body = "Best agility ramp!", dayNumber = 5, likes = 24),
            SocialReviewPost(id = "p2", authorName = "Sam & Luna", handle = "@sam", dogBreed = "Poodle", starRating = 5, topic = SocialPostTopic.ATTRACTIONS, sentiment = SocialSentiment.RAVE, body = "Pups loved the splash pad!", dayNumber = 12, likes = 31),
            SocialReviewPost(id = "p3", authorName = "Lee & Rex", handle = "@lee", dogBreed = "Beagle", starRating = 4, topic = SocialPostTopic.CLEANLINESS, sentiment = SocialSentiment.RAVE, body = "Super spotless grass!", dayNumber = 18, likes = 14),
            SocialReviewPost(id = "p4", authorName = "Pat & Milo", handle = "@pat", dogBreed = "Pug", starRating = 2, topic = SocialPostTopic.PRICING, sentiment = SocialSentiment.COMPLAINT, body = "Treats felt a bit pricey.", actionableHint = "Lower Treat Stand price near Fair Value.", dayNumber = 22, likes = 5)
        )
        val finHist = listOf(
            DailyFinanceSnapshot(day = 10, admission = 120, rideTickets = 90, concessions = 60, fines = 15, wages = 48, maintenance = 10),
            DailyFinanceSnapshot(day = 25, admission = 150, rideTickets = 110, concessions = 80, fines = 0, wages = 48, maintenance = 12)
        )
        val analytics = listOf(
            DailyAnalyticsPoint(day = 10, revenue = 285, visitors = 18, satisfaction = 84f),
            DailyAnalyticsPoint(day = 25, revenue = 340, visitors = 24, satisfaction = 88f)
        )
        val park = fresh.activePark.copy(
            rating = 3.6f,
            socialFeed = posts
        )

        val summary = MonthlyFeedbackEngine.generateMonthlySummary(
            park = park,
            completedDay = 30,
            monthHistory = finHist,
            monthAnalytics = analytics
        )

        assertEquals(1, summary.monthNumber)
        assertEquals(1, summary.startDay)
        assertEquals(30, summary.endDay)
        assertEquals(SocialSentiment.RAVE, summary.overallSentiment)
        assertEquals(42, summary.totalVisitors)
        assertEquals(625, summary.totalRevenue)
        assertEquals(86f, summary.avgSatisfaction, 0.1f)
        assertEquals(SocialPostTopic.ATTRACTIONS, summary.topPraises.first().topic)
        assertEquals(2, summary.topPraises.first().count)
        assertEquals(SocialPostTopic.PRICING, summary.topComplaints.first().topic)
        assertTrue(summary.managerRecommendation.contains("Treat Stand"))
    }
}

