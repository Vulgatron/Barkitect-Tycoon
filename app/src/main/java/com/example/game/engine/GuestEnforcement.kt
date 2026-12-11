package com.example.game.engine

import com.example.game.model.*
import kotlin.math.exp
import kotlin.math.roundToInt
import kotlin.random.Random

data class LitterFineResult(
    val updatedProfiles: List<GuestProfile>,
    val updatedBannedGuests: List<BannedGuestRecord>,
    val weeklyStrikes: Int,
    val newlyBanned: Boolean,
    val bannedRecord: BannedGuestRecord?,
    val fineAmount: Int = ParkBalance.BASE_POOP_FINE,
    val dailyOffenseCount: Int = 1
)

data class AppealResolutionResult(
    val accepted: Boolean,
    val feeCollected: Int,
    val updatedProfiles: List<GuestProfile>,
    val updatedBannedGuests: List<BannedGuestRecord>,
    val message: String
)

/**
 * Pure domain engine for pet waste cleanup enforcement:
 * - Returning neighborhood guest profiles (so repeat visitors accumulate rolling 7-day strikes)
 * - Automatic $15 fines when guests walk away without scooping
 * - Automatic ban at 4 fines within a rolling 7-day week
 * - Periodic re-entry appeals and counter-offer probability negotiation
 */
object GuestEnforcement {
    const val LITTER_FINE_AMOUNT = ParkBalance.BASE_POOP_FINE
    const val MAX_POOP_FINE_AMOUNT = ParkBalance.MAX_POOP_FINE
    const val BAN_STRIKE_THRESHOLD = ParkBalance.BAN_STRIKE_THRESHOLD
    const val BAN_WINDOW_DAYS = ParkBalance.BAN_WINDOW_DAYS
    const val COUNTER_OFFER_STEP = 5
    const val MAX_EXTRA_REQUEST = 150
    const val MIN_ACCEPTANCE_ODDS = 0.05f
    const val DEFAULT_ROSTER_SIZE = 24
    const val MAX_ROSTER_SIZE = 44

    /**
     * Same-day escalating poop-offense fine:
     * 1st offense today (previousCountToday = 0) -> $15
     * 2nd -> $30, 3rd -> $60, 4th -> $120, ..., capped at $1,920.
     */
    fun calculateEscalatingPoopFine(previousOffensesToday: Int): Int {
        val doublings = previousOffensesToday.coerceIn(0, ParkBalance.MAX_POOP_FINE_DOUBLINGS)
        return (ParkBalance.BASE_POOP_FINE * (1 shl doublings)).coerceAtMost(ParkBalance.MAX_POOP_FINE)
    }

    private val appealMessages = listOf(
        "I bought a 500-pack of poop bags—please let %s back into the park!",
        "%s stares at the park gate every morning. I promise to scoop every single time!",
        "Lesson learned! I'll keep biodegradable bags clipped to %s's leash from now on.",
        "I'm really sorry for walking away before. %s misses their friends here so much!",
        "No more forgetting bags—I'll be the tidiest owner in the park if %s can return.",
        "Please give us a second chance! %s hasn't stopped whining since we got banned."
    )

    fun createInitialGuestRoster(parkId: ParkId, count: Int = DEFAULT_ROSTER_SIZE): List<GuestProfile> {
        val list = ArrayList<GuestProfile>(count)
        for (i in 0 until count) {
            list.add(createRandomGuestProfile(parkId, index = i))
        }
        return list
    }

    fun createRandomGuestProfile(
        parkId: ParkId,
        index: Int = Random.nextInt(10000),
        preferSmall: Boolean = Random.nextBoolean()
    ): GuestProfile {
        val dogName = GameCatalog.dogNames.random()
        val dogBreed = if (preferSmall) GameCatalog.smallBreeds.random() else GameCatalog.largeBreeds.random()
        val ownerName = GameCatalog.ownerNames.random()
        val persona = when {
            parkId == ParkId.DOWNTOWN_ROOFTOP && Random.nextFloat() < 0.42f -> OwnerPersona.VIP_PAMPERER
            else -> OwnerPersona.entries.random()
        }
        val traitCount = if (Random.nextFloat() < 0.65f) 2 else 1
        val traits = DogTrait.entries.shuffled().take(traitCount)
        // Balanced mix of diligent scoopers and careless repeat offenders
        val roll = Random.nextFloat()
        val scoopDiligence = when {
            roll < 0.34f -> 0.14f + Random.nextFloat() * 0.22f // Careless: 14%..36%
            roll < 0.72f -> 0.44f + Random.nextFloat() * 0.24f // Average: 44%..68%
            else -> 0.72f + Random.nextFloat() * 0.18f         // Diligent: 72%..90%
        }
        return GuestProfile(
            profileId = "gp_${parkId.id}_${index}_${System.nanoTime()}_${Random.nextInt(999)}",
            ownerName = ownerName,
            dogName = dogName,
            dogBreed = dogBreed,
            dogSize = if (preferSmall) DogSize.SMALL else DogSize.LARGE,
            dogTraits = traits,
            ownerPersona = persona,
            coatColorIndex = Random.nextInt(GameCatalog.dogCoatColors.size),
            shirtColorIndex = Random.nextInt(GameCatalog.ownerShirtColors.size),
            skinToneIndex = Random.nextInt(GameCatalog.humanSkinTones.size),
            hairStyleIndex = Random.nextInt(5),
            scoopDiligence = scoopDiligence
        )
    }

    /**
     * Picks an eligible returning guest profile (not currently inside the park and not banned),
     * or adds a new profile to the roster if all current ones are occupied or banned.
     */
    fun selectEligibleProfile(
        park: ParkState,
        activeEvent: ParkEventType
    ): Pair<GuestProfile, List<GuestProfile>> {
        val roster = if (park.guestProfiles.isEmpty()) {
            createInitialGuestRoster(park.parkId).toMutableList()
        } else {
            park.guestProfiles.toMutableList()
        }
        val inParkIds = park.visitors.mapTo(HashSet()) { it.profileId }
        val bannedIds = park.bannedGuests.mapTo(HashSet()) { it.profileId }

        val eligible = roster.filter { it.profileId !in inParkIds && it.profileId !in bannedIds }
        val chosen = if (eligible.isNotEmpty()) {
            when (activeEvent) {
                ParkEventType.PUPPY_FESTIVAL -> {
                    val smalls = eligible.filter { it.dogSize == DogSize.SMALL }
                    if (smalls.isNotEmpty() && Random.nextFloat() < 0.72f) smalls.random() else eligible.random()
                }
                ParkEventType.AGILITY_CUP -> {
                    val coaches = eligible.filter {
                        it.ownerPersona == OwnerPersona.AGILITY_ENTHUSIAST || DogTrait.AGILITY_PRO in it.dogTraits
                    }
                    if (coaches.isNotEmpty() && Random.nextFloat() < 0.55f) coaches.random() else eligible.random()
                }
                else -> eligible.random()
            }
        } else {
            val preferSmall = if (activeEvent == ParkEventType.PUPPY_FESTIVAL) Random.nextFloat() < 0.72f else Random.nextBoolean()
            val fresh = createRandomGuestProfile(park.parkId, index = roster.size, preferSmall = preferSmall)
            if (roster.size < MAX_ROSTER_SIZE) {
                roster.add(fresh)
            }
            fresh
        }
        return chosen to roster
    }

    /**
     * Evaluates whether a guest scoops up after their dog.
     * Nearby working Waste Stations significantly boost cleanup rates.
     */
    fun shouldGuestScoop(
        profile: GuestProfile?,
        nearWasteStation: Boolean,
        rng: Random = Random.Default
    ): Boolean {
        val base = profile?.scoopDiligence ?: 0.45f
        val effective = (base + if (nearWasteStation) 0.28f else 0f).coerceIn(0.10f, 0.94f)
        return rng.nextFloat() < effective
    }

    /**
     * Records an automatic $15 litter fine against the guest's profile using a rolling 7-day window.
     * If the guest reaches 4 fines within the last 7 days, they are automatically added to the Banned List.
     */
    fun recordLitterFine(
        profiles: List<GuestProfile>,
        bannedGuests: List<BannedGuestRecord>,
        visitor: VisitorPair,
        currentDay: Int,
        rng: Random = Random.Default
    ): LitterFineResult {
        val windowStart = currentDay - (BAN_WINDOW_DAYS - 1)
        val mutableProfiles = profiles.toMutableList()
        val idx = mutableProfiles.indexOfFirst { it.profileId == visitor.profileId }

        val existing = if (idx >= 0) {
            mutableProfiles[idx]
        } else {
            GuestProfile(
                profileId = visitor.profileId.ifBlank { "gp_dyn_${visitor.id}" },
                ownerName = visitor.ownerName,
                dogName = visitor.dogName,
                dogBreed = visitor.dogBreed,
                dogSize = visitor.dogSize,
                dogTraits = visitor.dogTraits,
                ownerPersona = visitor.ownerPersona,
                coatColorIndex = visitor.coatColorIndex,
                shirtColorIndex = visitor.shirtColorIndex,
                skinToneIndex = visitor.skinToneIndex,
                hairStyleIndex = visitor.hairStyleIndex
            )
        }

        val prevToday = existing.offensesOnDay(currentDay)
        val fineAmount = calculateEscalatingPoopFine(prevToday)
        val nextTodayCount = prevToday + 1

        val prunedDays = existing.fineDays.filter { it >= windowStart } + currentDay
        val weeklyStrikes = prunedDays.size
        val shouldBan = weeklyStrikes >= BAN_STRIKE_THRESHOLD
        val allOffenseDays = (existing.offenseDays + currentDay).takeLast(24)
        val updatedProfile = existing.copy(
            fineDays = prunedDays,
            offenseDays = allOffenseDays,
            totalFinesCount = existing.totalFinesCount + 1,
            totalFinesPaid = existing.totalFinesPaid + fineAmount,
            timesBanned = existing.timesBanned + if (shouldBan) 1 else 0,
            dailyOffenseDay = currentDay,
            dailyOffenseCount = nextTodayCount
        )

        if (idx >= 0) {
            mutableProfiles[idx] = updatedProfile
        } else {
            mutableProfiles.add(updatedProfile)
        }

        val mutableBanned = bannedGuests.toMutableList()
        var newlyBanned = false
        var banRecord: BannedGuestRecord? = null

        if (shouldBan && mutableBanned.none { it.profileId == updatedProfile.profileId }) {
            val timesBannedNow = updatedProfile.timesBanned.coerceAtLeast(1)
            val isFourthOrMore = timesBannedNow >= ParkBalance.FOURTH_BAN_THRESHOLD
            val cooldown = 25f + rng.nextFloat() * 25f // After minimum 7-day lock passes, appeal arrives shortly
            banRecord = BannedGuestRecord(
                profileId = updatedProfile.profileId,
                ownerName = updatedProfile.ownerName,
                dogName = updatedProfile.dogName,
                dogBreed = updatedProfile.dogBreed,
                dogSize = updatedProfile.dogSize,
                ownerPersona = updatedProfile.ownerPersona,
                coatColorIndex = updatedProfile.coatColorIndex,
                shirtColorIndex = updatedProfile.shirtColorIndex,
                bannedDay = currentDay,
                offensesCount = weeklyStrikes,
                lifetimeOffensesCount = updatedProfile.totalFinesCount,
                offenseDays = updatedProfile.offenseDays,
                timesBanned = timesBannedNow,
                totalFinesPaid = updatedProfile.totalFinesPaid,
                appealCooldownSec = cooldown,
                activeAppeal = null,
                minAppealEligibleDay = currentDay + ParkBalance.MIN_BAN_DURATION_DAYS,
                sentenceType = BanSentenceType.STANDARD,
                banExpiresDay = null,
                needsEscalationDecision = isFourthOrMore
            )
            mutableBanned.add(0, banRecord)
            newlyBanned = true
        }

        return LitterFineResult(
            updatedProfiles = mutableProfiles,
            updatedBannedGuests = mutableBanned,
            weeklyStrikes = weeklyStrikes,
            newlyBanned = newlyBanned,
            bannedRecord = banRecord,
            fineAmount = fineAmount,
            dailyOffenseCount = nextTodayCount
        )
    }

    /**
     * Returns how many in-game days remain before this banned guest is eligible to submit an appeal,
     * or Int.MAX_VALUE if they are serving a Lifetime Ban.
     */
    fun daysUntilAppealEligible(record: BannedGuestRecord, currentDay: Int): Int {
        if (record.sentenceType == BanSentenceType.LIFETIME) return Int.MAX_VALUE
        return (record.minAppealEligibleDay - currentDay).coerceAtLeast(0)
    }

    /**
     * Applies the player's sentencing choice on a guest's 4th+ ban:
     * - ONE_YEAR: locks the guest out for 365 in-game days with no appeals; auto-lifts on expiry.
     * - LIFETIME: permanently bans the guest with zero future appeals.
     */
    fun applyFourthBanSentence(
        bannedGuests: List<BannedGuestRecord>,
        profileId: String,
        sentenceType: BanSentenceType,
        currentDay: Int
    ): List<BannedGuestRecord> {
        val chosen = if (sentenceType == BanSentenceType.LIFETIME) BanSentenceType.LIFETIME else BanSentenceType.ONE_YEAR
        return bannedGuests.map { rec ->
            if (rec.profileId != profileId) {
                rec
            } else if (chosen == BanSentenceType.LIFETIME) {
                rec.copy(
                    sentenceType = BanSentenceType.LIFETIME,
                    minAppealEligibleDay = Int.MAX_VALUE,
                    banExpiresDay = null,
                    needsEscalationDecision = false,
                    activeAppeal = null,
                    appealCooldownSec = 999_999f
                )
            } else {
                val expiryDay = currentDay + ParkBalance.ONE_YEAR_BAN_DAYS
                rec.copy(
                    sentenceType = BanSentenceType.ONE_YEAR,
                    minAppealEligibleDay = expiryDay,
                    banExpiresDay = expiryDay,
                    needsEscalationDecision = false,
                    activeAppeal = null,
                    appealCooldownSec = 45f
                )
            }
        }
    }

    /**
     * Ticks down appeal cooldowns for banned guests and periodically generates new re-entry appeals.
     * Enforces:
     * - Minimum 1-week (7-day) ban duration before standard appeals can arrive.
     * - Pending 4th-ban sentencing records wait for player choice before ticking.
     * - Lifetime bans never generate appeals.
     * - 1-Year bans block appeals for 365 days and automatically lift once the 1-year term completes.
     */
    fun tickBannedAppeals(
        bannedGuests: List<BannedGuestRecord>,
        dt: Float,
        dayRolledOver: Boolean,
        currentDay: Int,
        parkRating: Float,
        rng: Random = Random.Default
    ): Pair<List<BannedGuestRecord>, List<BannedGuestRecord>> {
        if (bannedGuests.isEmpty()) return bannedGuests to emptyList()
        val newlySubmitted = mutableListOf<BannedGuestRecord>()
        val next = ArrayList<BannedGuestRecord>(bannedGuests.size)
        for (rec in bannedGuests) {
            // Auto-lift completed 1-Year sentences once 365 in-game days have elapsed
            if (rec.sentenceType == BanSentenceType.ONE_YEAR &&
                rec.banExpiresDay != null &&
                currentDay >= rec.banExpiresDay
            ) {
                continue
            }
            // Lifetime bans or pending 4th-ban decisions never submit appeals
            if (rec.sentenceType == BanSentenceType.LIFETIME || rec.needsEscalationDecision) {
                next.add(rec)
                continue
            }
            // Enforce minimum ban duration (7 days for standard bans, 365 days for 1-Year bans)
            val eligibleDay = maxOf(rec.minAppealEligibleDay, rec.bannedDay + ParkBalance.MIN_BAN_DURATION_DAYS)
            if (currentDay < eligibleDay) {
                next.add(rec)
                continue
            }
            if (rec.activeAppeal != null) {
                next.add(rec)
            } else {
                val dayJump = if (dayRolledOver) 28f else 0f
                val nextCooldown = rec.appealCooldownSec - dt - dayJump
                if (nextCooldown <= 0f) {
                    val appeal = createReentryAppeal(rec, currentDay, parkRating, rng)
                    val updated = rec.copy(appealCooldownSec = 0f, activeAppeal = appeal)
                    newlySubmitted.add(updated)
                    next.add(updated)
                } else {
                    next.add(rec.copy(appealCooldownSec = nextCooldown))
                }
            }
        }
        return next to newlySubmitted
    }

    fun createReentryAppeal(
        record: BannedGuestRecord,
        currentDay: Int,
        parkRating: Float,
        rng: Random = Random.Default
    ): ReentryAppeal {
        val personaDelta = when (record.ownerPersona) {
            OwnerPersona.VIP_PAMPERER -> 15
            OwnerPersona.COFFEE_CONNOISSEUR -> 5
            OwnerPersona.AGILITY_ENTHUSIAST -> 5
            OwnerPersona.WEEKEND_EXPLORER -> 0
            OwnerPersona.BUDGET_NEIGHBOR -> -5
        }
        val rawBase = 30 + personaDelta + (parkRating * 4f).roundToInt() + rng.nextInt(0, 3) * 5
        val roundedBase = ((rawBase + 2) / 5 * 5).coerceIn(25, 65)
        val template = appealMessages[rng.nextInt(appealMessages.size)]
        return ReentryAppeal(
            appealId = "app_${record.profileId}_${currentDay}_${rng.nextInt(9999)}",
            baseOffer = roundedBase,
            message = template.format(record.dogName),
            submittedDay = currentDay
        )
    }

    /**
     * Calculates the live probability (0.05..1.0) that a banned guest will agree to a requested reinstatement fee.
     * - At baseOffer (extra == 0): 100% acceptance.
     * - Each additional dollar smoothly reduces odds via exponential decay, down to a 5% floor.
     */
    fun calculateAcceptanceOdds(
        baseOffer: Int,
        requestedFee: Int,
        parkRating: Float,
        persona: OwnerPersona
    ): Float {
        val extra = (requestedFee - baseOffer).coerceAtLeast(0)
        if (extra == 0) return 1.0f
        val personaFactor = when (persona) {
            OwnerPersona.VIP_PAMPERER -> 1.30f
            OwnerPersona.COFFEE_CONNOISSEUR -> 1.10f
            OwnerPersona.AGILITY_ENTHUSIAST -> 1.05f
            OwnerPersona.WEEKEND_EXPLORER -> 1.00f
            OwnerPersona.BUDGET_NEIGHBOR -> 0.80f
        }
        val ratingFactor = (0.85f + parkRating * 0.08f).coerceIn(0.85f, 1.25f)
        val scale = baseOffer.coerceAtLeast(25) * 0.85f * personaFactor * ratingFactor
        val raw = exp(-(extra / scale).toDouble()).toFloat()
        return raw.coerceIn(MIN_ACCEPTANCE_ODDS, 1.0f)
    }

    /**
     * Resolves a player's offer (either accepting baseOffer or counter-offering higher).
     */
    fun resolveAppealOffer(
        profiles: List<GuestProfile>,
        bannedGuests: List<BannedGuestRecord>,
        profileId: String,
        requestedFee: Int,
        parkRating: Float,
        rng: Random = Random.Default
    ): AppealResolutionResult {
        val record = bannedGuests.firstOrNull { it.profileId == profileId }
            ?: return AppealResolutionResult(false, 0, profiles, bannedGuests, "Appeal no longer available.")
        val appeal = record.activeAppeal
            ?: return AppealResolutionResult(false, 0, profiles, bannedGuests, "No active appeal for ${record.ownerName}.")

        val sanitizedFee = requestedFee.coerceIn(appeal.baseOffer, appeal.baseOffer + MAX_EXTRA_REQUEST)
        val odds = calculateAcceptanceOdds(appeal.baseOffer, sanitizedFee, parkRating, record.ownerPersona)
        val accepted = sanitizedFee <= appeal.baseOffer || rng.nextFloat() <= odds

        return if (accepted) {
            val nextBanned = bannedGuests.filterNot { it.profileId == profileId }
            val nextProfiles = profiles.map { gp ->
                if (gp.profileId == profileId) {
                    gp.copy(
                        fineDays = emptyList(), // Clean 0/4 probation slate
                        scoopDiligence = (gp.scoopDiligence + 0.14f).coerceAtMost(0.92f)
                    )
                } else gp
            }
            AppealResolutionResult(
                accepted = true,
                feeCollected = sanitizedFee,
                updatedProfiles = nextProfiles,
                updatedBannedGuests = nextBanned,
                message = "${record.ownerName} agreed to \$$sanitizedFee! ${record.dogName} is welcome back."
            )
        } else {
            val nextCooldown = 70f + rng.nextFloat() * 45f
            val nextBanned = bannedGuests.map { rec ->
                if (rec.profileId == profileId) {
                    rec.copy(activeAppeal = null, appealCooldownSec = nextCooldown)
                } else rec
            }
            AppealResolutionResult(
                accepted = false,
                feeCollected = 0,
                updatedProfiles = profiles,
                updatedBannedGuests = nextBanned,
                message = "${record.ownerName} balked at \$$sanitizedFee and walked away—still banned!"
            )
        }
    }

    /**
     * Declines a pending appeal, keeping the guest banned until their next cooldown expires.
     */
    fun declineAppeal(
        bannedGuests: List<BannedGuestRecord>,
        profileId: String,
        rng: Random = Random.Default
    ): List<BannedGuestRecord> {
        val nextCooldown = 85f + rng.nextFloat() * 45f
        return bannedGuests.map { rec ->
            if (rec.profileId == profileId) {
                rec.copy(activeAppeal = null, appealCooldownSec = nextCooldown)
            } else rec
        }
    }

    /**
     * Directly lifts a ban for free (mercy pardon) and resets the guest's 7-day strikes.
     */
    fun pardonBannedGuest(
        profiles: List<GuestProfile>,
        bannedGuests: List<BannedGuestRecord>,
        profileId: String
    ): Pair<List<GuestProfile>, List<BannedGuestRecord>> {
        val nextBanned = bannedGuests.filterNot { it.profileId == profileId }
        val nextProfiles = profiles.map { gp ->
            if (gp.profileId == profileId) {
                gp.copy(
                    fineDays = emptyList(),
                    scoopDiligence = (gp.scoopDiligence + 0.10f).coerceAtMost(0.92f)
                )
            } else gp
        }
        return nextProfiles to nextBanned
    }
}
