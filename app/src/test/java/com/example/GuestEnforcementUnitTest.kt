package com.example

import com.example.game.engine.GuestEnforcement
import com.example.game.engine.ParkSimulator
import com.example.game.model.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class GuestEnforcementUnitTest {

    private fun sampleProfile(id: String = "gp_test_1", diligence: Float = 0.0f): GuestProfile = GuestProfile(
        profileId = id,
        ownerName = "Devon",
        dogName = "Mango",
        dogBreed = "Corgi",
        dogSize = DogSize.SMALL,
        dogTraits = listOf(DogTrait.AGILITY_PRO),
        ownerPersona = OwnerPersona.WEEKEND_EXPLORER,
        coatColorIndex = 0,
        shirtColorIndex = 1,
        skinToneIndex = 2,
        hairStyleIndex = 1,
        scoopDiligence = diligence
    )

    private fun sampleVisitor(profile: GuestProfile, fx: Float = 16.5f, fy: Float = 16.5f): VisitorPair = VisitorPair(
        id = "vis_test_${profile.profileId}",
        profileId = profile.profileId,
        dogName = profile.dogName,
        dogBreed = profile.dogBreed,
        ownerName = profile.ownerName,
        dogSize = profile.dogSize,
        dogTraits = profile.dogTraits,
        ownerPersona = profile.ownerPersona,
        coatColorIndex = profile.coatColorIndex,
        shirtColorIndex = profile.shirtColorIndex,
        skinToneIndex = profile.skinToneIndex,
        hairStyleIndex = profile.hairStyleIndex,
        fx = fx,
        fy = fy,
        ownerFx = fx,
        ownerFy = fy,
        targetFx = fx + 2f,
        targetFy = fy,
        paidAdmission = true
    )

    @Test
    fun `four fines within rolling 7-day week bans guest while expired fines do not count`() {
        val profile = sampleProfile("gp_rolling")
        val visitor = sampleVisitor(profile)
        var profiles = listOf(profile)
        var banned = emptyList<BannedGuestRecord>()

        // 3 fines on Day 1 -> NOT banned yet
        repeat(3) { strike ->
            val res = GuestEnforcement.recordLitterFine(profiles, banned, visitor, currentDay = 1, rng = Random(strike))
            profiles = res.updatedProfiles
            banned = res.updatedBannedGuests
            assertEquals(strike + 1, res.weeklyStrikes)
            assertFalse("Guest should not be banned on strike ${strike + 1}", res.newlyBanned)
            assertTrue(banned.isEmpty())
        }

        // 1 fine on Day 8 -> Day 1 fines fell outside rolling 7-day window (Days 2..8), so count resets to 1
        val day8Res = GuestEnforcement.recordLitterFine(profiles, banned, visitor, currentDay = 8, rng = Random(10))
        assertEquals("Rolling 7-day window should drop Day 1 fines on Day 8", 1, day8Res.weeklyStrikes)
        assertFalse("Expired fines must not trigger ban", day8Res.newlyBanned)
        assertTrue(day8Res.updatedBannedGuests.isEmpty())

        // 3 more fines on Days 9, 10, 14 (all within Days 8..14 = 7 days) -> 4th fine bans the guest!
        profiles = day8Res.updatedProfiles
        banned = day8Res.updatedBannedGuests
        val r2 = GuestEnforcement.recordLitterFine(profiles, banned, visitor, currentDay = 9, rng = Random(11))
        assertEquals(2, r2.weeklyStrikes)
        assertFalse(r2.newlyBanned)
        val r3 = GuestEnforcement.recordLitterFine(r2.updatedProfiles, r2.updatedBannedGuests, visitor, currentDay = 10, rng = Random(12))
        assertEquals(3, r3.weeklyStrikes)
        assertFalse(r3.newlyBanned)
        val r4 = GuestEnforcement.recordLitterFine(r3.updatedProfiles, r3.updatedBannedGuests, visitor, currentDay = 14, rng = Random(13))
        assertEquals(4, r4.weeklyStrikes)
        assertTrue("4th fine inside 7-day window must ban guest", r4.newlyBanned)
        assertEquals(1, r4.updatedBannedGuests.size)
        assertEquals(profile.profileId, r4.updatedBannedGuests.first().profileId)
    }

    @Test
    fun `banned profiles are excluded from spawning and periodic appeals trigger cleanly`() {
        val fresh = ParkSimulator.createNewFranchise()
        val bannedProfile = sampleProfile("gp_banned_only")
        val cleanProfile = sampleProfile("gp_clean_only")
        val banRecord = BannedGuestRecord(
            profileId = bannedProfile.profileId,
            ownerName = bannedProfile.ownerName,
            dogName = bannedProfile.dogName,
            dogBreed = bannedProfile.dogBreed,
            dogSize = bannedProfile.dogSize,
            ownerPersona = bannedProfile.ownerPersona,
            coatColorIndex = 0,
            shirtColorIndex = 0,
            bannedDay = 2,
            offensesCount = 4,
            totalFinesPaid = 60,
            appealCooldownSec = 10f,
            activeAppeal = null
        )

        val park = fresh.activePark.copy(
            guestProfiles = listOf(bannedProfile, cleanProfile),
            bannedGuests = listOf(banRecord),
            visitors = emptyList()
        )

        // Repeatedly selecting an eligible profile must never return the banned profile
        repeat(20) {
            val (chosen, _) = GuestEnforcement.selectEligibleProfile(park, ParkEventType.NONE)
            assertTrue("Banned profile must never spawn", chosen.profileId != bannedProfile.profileId)
        }

        // Ticking appeals BEFORE 1-week minimum ban duration (bannedDay = 2 -> eligible Day 9) must block appeals
        val (stillLocked, earlySubmitted) = GuestEnforcement.tickBannedAppeals(
            bannedGuests = listOf(banRecord),
            dt = 12f,
            dayRolledOver = false,
            currentDay = 8,
            parkRating = 2.5f,
            rng = Random(42)
        )
        assertTrue("Appeals must be blocked during minimum 1-week ban duration", earlySubmitted.isEmpty())
        assertNull("No appeal may be submitted before bannedDay + 7", stillLocked.first().activeAppeal)

        // Ticking appeals on/after Day 9 (1 full week) generates a valid ReentryAppeal
        val (updatedBanned, newlySubmitted) = GuestEnforcement.tickBannedAppeals(
            bannedGuests = listOf(banRecord),
            dt = 12f,
            dayRolledOver = false,
            currentDay = 9,
            parkRating = 2.5f,
            rng = Random(42)
        )
        assertEquals(1, newlySubmitted.size)
        val appeal = updatedBanned.first().activeAppeal
        assertNotNull("Appeal should be generated once 1-week lock & cooldown expire", appeal)
        assertTrue("Base offer should be within $25..$65", appeal!!.baseOffer in 25..65)
    }

    @Test
    fun `re-entry negotiation odds decrease strictly as requested fee rises and respect 5 percent floor`() {
        val base = 40
        val oddsBase = GuestEnforcement.calculateAcceptanceOdds(base, base, parkRating = 2.0f, OwnerPersona.WEEKEND_EXPLORER)
        val oddsPlus10 = GuestEnforcement.calculateAcceptanceOdds(base, base + 10, parkRating = 2.0f, OwnerPersona.WEEKEND_EXPLORER)
        val oddsPlus30 = GuestEnforcement.calculateAcceptanceOdds(base, base + 30, parkRating = 2.0f, OwnerPersona.WEEKEND_EXPLORER)
        val oddsPlus80 = GuestEnforcement.calculateAcceptanceOdds(base, base + 80, parkRating = 2.0f, OwnerPersona.WEEKEND_EXPLORER)
        val oddsMax = GuestEnforcement.calculateAcceptanceOdds(base, base + 150, parkRating = 2.0f, OwnerPersona.BUDGET_NEIGHBOR)

        assertEquals("Base offer must always be 100% accepted", 1.0f, oddsBase, 0.0001f)
        assertTrue("Higher counter-offer must lower odds ($oddsPlus10 < $oddsBase)", oddsPlus10 < oddsBase)
        assertTrue("Even higher counter-offer must lower odds further", oddsPlus30 < oddsPlus10)
        assertTrue("Very high counter-offer must lower odds further", oddsPlus80 < oddsPlus30)
        assertTrue("Odds must never drop below 5% floor", oddsMax >= GuestEnforcement.MIN_ACCEPTANCE_ODDS)
        assertTrue("VIP Pamperer should have higher odds than Budget Neighbor for same counter-offer",
            GuestEnforcement.calculateAcceptanceOdds(base, base + 25, 2.0f, OwnerPersona.VIP_PAMPERER) >
                GuestEnforcement.calculateAcceptanceOdds(base, base + 25, 2.0f, OwnerPersona.BUDGET_NEIGHBOR)
        )
    }

    @Test
    fun `accepting base appeal lifts ban and resets strikes while rejection keeps guest banned`() {
        val profile = sampleProfile("gp_appeal_test", diligence = 0.20f).copy(fineDays = listOf(1, 2, 3, 4))
        val appeal = ReentryAppeal("app_1", baseOffer = 35, message = "Sorry!", submittedDay = 5)
        val rec = BannedGuestRecord(
            profileId = profile.profileId,
            ownerName = profile.ownerName,
            dogName = profile.dogName,
            dogBreed = profile.dogBreed,
            dogSize = profile.dogSize,
            ownerPersona = profile.ownerPersona,
            coatColorIndex = 0,
            shirtColorIndex = 0,
            bannedDay = 4,
            offensesCount = 4,
            totalFinesPaid = 60,
            appealCooldownSec = 0f,
            activeAppeal = appeal
        )

        // Accepting base offer succeeds deterministically
        val accepted = GuestEnforcement.resolveAppealOffer(
            profiles = listOf(profile),
            bannedGuests = listOf(rec),
            profileId = profile.profileId,
            requestedFee = 35,
            parkRating = 2.0f,
            rng = Random(1)
        )
        assertTrue("Base offer must be accepted", accepted.accepted)
        assertEquals(35, accepted.feeCollected)
        assertTrue("Accepted guest must be removed from Banned List", accepted.updatedBannedGuests.isEmpty())
        val updatedProf = accepted.updatedProfiles.first { it.profileId == profile.profileId }
        assertTrue("Reinstated guest should get a clean 0/4 strike slate", updatedProf.fineDays.isEmpty())
        assertTrue("Reinstated guest should become more diligent at scooping", updatedProf.scoopDiligence > profile.scoopDiligence)

        // Declining keeps guest banned and clears active appeal until next cooldown
        val afterDecline = GuestEnforcement.declineAppeal(listOf(rec), profile.profileId, rng = Random(2))
        assertEquals(1, afterDecline.size)
        assertNull("Declined appeal should clear activeAppeal", afterDecline.first().activeAppeal)
        assertTrue("Declined appeal should set positive cooldown", afterDecline.first().appealCooldownSec > 0f)
    }

    @Test
    fun `simulator automatically fines guest 15 dollars on walk-away and bans on 4th strike`() {
        val fresh = ParkSimulator.createNewFranchise()
        val repeatOffender = sampleProfile("gp_repeat_offender", diligence = 0f).copy(
            fineDays = listOf(1, 1, 1), // Already has 3 fines this week -> next walk-away triggers 4th fine & BAN!
            totalFinesCount = 3,
            totalFinesPaid = 45
        )
        val walkingAwayVisitor = sampleVisitor(repeatOffender, fx = 18.0f, fy = 16.5f).copy(
            ownerFx = 17.8f,
            ownerFy = 16.5f,
            unscoopedWasteFx = 16.0f, // > 1.8 tiles away from unscooped waste!
            unscoopedWasteFy = 16.5f,
            weeklyFineCount = 3,
            activity = VisitorActivity.EXPLORING
        )

        val park = fresh.activePark.copy(
            guestProfiles = listOf(repeatOffender),
            visitors = listOf(walkingAwayVisitor),
            bannedGuests = emptyList()
        )
        val simIn = fresh.copy(
            cash = 100,
            dayNumber = 2,
            parks = fresh.parks + (park.parkId to park)
        )

        val (simOut, events) = ParkSimulator.stepFranchise(simIn, rawDt = 0.2f)
        val afterPark = simOut.activePark
        assertEquals("Automatic $15 litter fine should be added to franchise cash", 115, simOut.cash)
        assertEquals("Today's fines revenue should record $15", 15, afterPark.finances.todayFines)
        assertEquals("4th fine in a week should add guest to Banned List", 1, afterPark.bannedGuests.size)
        assertEquals(repeatOffender.profileId, afterPark.bannedGuests.first().profileId)
        assertEquals("Newly banned guest should be escorted out (LEAVING)", VisitorActivity.LEAVING, afterPark.visitors.first().activity)
        assertNotNull("Banning a guest should surface an alert toast", events.alertToast)
    }

    @Test
    fun `offense counter tracks individual dated offenses, lifetime totals, and repeat bans across reinstatement`() {
        val profile = sampleProfile("gp_offense_tracker", diligence = 0.0f)
        val visitor = sampleVisitor(profile)
        var profiles = listOf(profile)
        var banned = emptyList<BannedGuestRecord>()

        // Log 3 individual offenses on Days 2, 3, 5 (watchlist state before ban)
        for (day in listOf(2, 3, 5)) {
            val res = GuestEnforcement.recordLitterFine(profiles, banned, visitor, currentDay = day, rng = Random(day))
            profiles = res.updatedProfiles
            banned = res.updatedBannedGuests
        }
        val watchProfile = profiles.first { it.profileId == profile.profileId }
        assertEquals("Watchlist should record 3 lifetime offenses", 3, watchProfile.totalFinesCount)
        assertEquals("Watchlist should record dated offense history", listOf(2, 3, 5), watchProfile.offenseDays)
        assertEquals("Watchlist should show 3 rolling strikes on Day 5", 3, watchProfile.recentFinesCount(5))
        assertTrue("Not banned yet at 3/4 strikes", banned.isEmpty())

        // 4th offense on Day 6 triggers 1st ban and copies offense history to BannedGuestRecord
        val ban1Res = GuestEnforcement.recordLitterFine(profiles, banned, visitor, currentDay = 6, rng = Random(6))
        assertTrue("4th offense must trigger ban", ban1Res.newlyBanned)
        val ban1Rec = ban1Res.updatedBannedGuests.first()
        assertEquals("Ban record should preserve all 4 dated offenses", listOf(2, 3, 5, 6), ban1Rec.offenseDays)
        assertEquals("Ban record should track 4 lifetime offenses", 4, ban1Rec.lifetimeOffensesCount)
        assertEquals("Ban record should track 1st ban", 1, ban1Rec.timesBanned)

        // Reinstate guest via appeal -> rolling 7-day fineDays resets, lifetime offenseDays & totalFinesCount persist!
        val withAppeal = ban1Rec.copy(activeAppeal = ReentryAppeal("app_track", baseOffer = 40, message = "Promise!", submittedDay = 7))
        val reinstated = GuestEnforcement.resolveAppealOffer(
            profiles = ban1Res.updatedProfiles,
            bannedGuests = listOf(withAppeal),
            profileId = profile.profileId,
            requestedFee = 40,
            parkRating = 2.5f,
            rng = Random(7)
        )
        assertTrue(reinstated.accepted)
        val cleanSlate = reinstated.updatedProfiles.first { it.profileId == profile.profileId }
        assertTrue("Rolling 7-day strikes reset on reinstatement", cleanSlate.fineDays.isEmpty())
        assertEquals("Lifetime offense count must survive reinstatement", 4, cleanSlate.totalFinesCount)
        assertEquals("Dated offense history must survive reinstatement", listOf(2, 3, 5, 6), cleanSlate.offenseDays)

        // 4 new offenses on Days 9..12 -> 2nd ban increments lifetimeOffensesCount to 8 and timesBanned to 2
        profiles = reinstated.updatedProfiles
        banned = reinstated.updatedBannedGuests
        for (day in listOf(9, 10, 11, 12)) {
            val res = GuestEnforcement.recordLitterFine(profiles, banned, visitor, currentDay = day, rng = Random(day))
            profiles = res.updatedProfiles
            banned = res.updatedBannedGuests
        }
        val ban2Rec = banned.first()
        assertEquals("Second ban must record 8 lifetime offenses", 8, ban2Rec.lifetimeOffensesCount)
        assertEquals("Second ban must increment timesBanned to 2", 2, ban2Rec.timesBanned)
        assertEquals("Offense history must contain all 8 dated offenses", listOf(2, 3, 5, 6, 9, 10, 11, 12), ban2Rec.offenseDays)
    }

    @Test
    fun `fourth ban triggers escalation choice between 1-year auto-expiring ban and permanent lifetime ban`() {
        val repeatProfile = sampleProfile("gp_fourth_ban").copy(
            timesBanned = 3,
            fineDays = listOf(10, 11, 12),
            offenseDays = listOf(10, 11, 12),
            totalFinesCount = 15,
            totalFinesPaid = 225
        )
        val visitor = sampleVisitor(repeatProfile)
        val ban4 = GuestEnforcement.recordLitterFine(
            profiles = listOf(repeatProfile),
            bannedGuests = emptyList(),
            visitor = visitor,
            currentDay = 13,
            rng = Random(99)
        )
        assertTrue("4th strike must trigger ban", ban4.newlyBanned)
        val rec = ban4.bannedRecord!!
        assertEquals(4, rec.timesBanned)
        assertTrue("4th ban must flag needsEscalationDecision", rec.needsEscalationDecision)

        // While awaiting sentencing choice, appeals must NOT fire even after 10 days
        val (waitingList, waitingAppeals) = GuestEnforcement.tickBannedAppeals(
            bannedGuests = ban4.updatedBannedGuests,
            dt = 100f,
            dayRolledOver = true,
            currentDay = 30,
            parkRating = 3.0f,
            rng = Random(1)
        )
        assertTrue("No appeals allowed while awaiting 4th-ban sentence", waitingAppeals.isEmpty())
        assertNull(waitingList.first().activeAppeal)

        // Option A: 1-Year Ban (365 days, no appeals during term, auto-lifts on Day 13 + 365 = 378)
        val oneYearList = GuestEnforcement.applyFourthBanSentence(
            bannedGuests = ban4.updatedBannedGuests,
            profileId = repeatProfile.profileId,
            sentenceType = BanSentenceType.ONE_YEAR,
            currentDay = 13
        )
        val oneYearRec = oneYearList.first()
        assertEquals(BanSentenceType.ONE_YEAR, oneYearRec.sentenceType)
        assertFalse(oneYearRec.needsEscalationDecision)
        assertEquals(13 + 365, oneYearRec.banExpiresDay)

        val (midYearList, midYearAppeals) = GuestEnforcement.tickBannedAppeals(
            bannedGuests = oneYearList,
            dt = 100f,
            dayRolledOver = true,
            currentDay = 200,
            parkRating = 3.0f,
            rng = Random(2)
        )
        assertEquals("Guest remains banned mid-year", 1, midYearList.size)
        assertTrue("No appeals during 1-year ban", midYearAppeals.isEmpty())

        val (expiredList, _) = GuestEnforcement.tickBannedAppeals(
            bannedGuests = oneYearList,
            dt = 1f,
            dayRolledOver = true,
            currentDay = 378,
            parkRating = 3.0f,
            rng = Random(3)
        )
        assertTrue("1-Year Ban must auto-lift once 365 days elapse", expiredList.isEmpty())

        // Option B: Lifetime Ban (permanent, never appeals, never expires)
        val lifetimeList = GuestEnforcement.applyFourthBanSentence(
            bannedGuests = ban4.updatedBannedGuests,
            profileId = repeatProfile.profileId,
            sentenceType = BanSentenceType.LIFETIME,
            currentDay = 13
        )
        val lifeRec = lifetimeList.first()
        assertEquals(BanSentenceType.LIFETIME, lifeRec.sentenceType)
        assertFalse(lifeRec.needsEscalationDecision)
        assertNull(lifeRec.banExpiresDay)
        assertEquals(Int.MAX_VALUE, GuestEnforcement.daysUntilAppealEligible(lifeRec, currentDay = 10_000))

        val (stillBannedForever, foreverAppeals) = GuestEnforcement.tickBannedAppeals(
            bannedGuests = lifetimeList,
            dt = 500f,
            dayRolledOver = true,
            currentDay = 10_000,
            parkRating = 5.0f,
            rng = Random(4)
        )
        assertEquals("Lifetime ban must never auto-lift", 1, stillBannedForever.size)
        assertTrue("Lifetime ban must never generate appeals", foreverAppeals.isEmpty())
    }
}


