package com.example.game.engine

import com.example.game.model.*
import kotlin.math.roundToInt

enum class ValueRating(val label: String) {
    GREAT_VALUE("Great Value"),
    FAIR("Fair Price"),
    SLIGHTLY_PRICEY("Slightly Pricey"),
    OVERPRICED("Overpriced")
}

data class PriceValueFeedback(
    val rating: ValueRating,
    val fairPrice: Int,
    val reason: String,
    val isOverpriced: Boolean
) {
    val label: String get() = rating.label
}

data class AdmissionPriceFeedback(
    val fairPrice: Int,
    val workingAttractions: Int,
    val message: String,
    val isOverpriced: Boolean,
    val rating: ValueRating = if (isOverpriced) ValueRating.OVERPRICED else ValueRating.FAIR
) {
    val label: String get() = rating.label
}

enum class StaffPayTier(val label: String) {
    GENEROUS("Generous Pay"),
    FAIR("Fair Pay"),
    TIGHT("Tight Pay"),
    UNDERPAID("Underpaid")
}

data class StaffPayEvaluation(
    val actualWage: Int,
    val fairWage: Int,
    val ratio: Float,
    val tier: StaffPayTier,
    val targetMorale: Float,
    val speedMultiplier: Float,
    val summary: String
)

/**
 * Authoritative pure-Kotlin economy calculator for Barkitect Tycoon.
 * Eliminates duplicated formulas across ParkSimulator, ViewModel, SaveManager, and Compose UI.
 */
object ParkEconomy {

    fun clampAdmissionFee(fee: Int): Int =
        fee.coerceIn(ParkBalance.MIN_ADMISSION_FEE, ParkBalance.MAX_ADMISSION_FEE)

    fun workingAttractionCount(structures: List<PlacedStructure>): Int =
        structures.count { it.type.category == StructureCategory.DOG_ATTRACTION && !it.isBroken }

    fun fairAdmissionFee(
        rating: Float,
        workingAttractions: Int,
        theme: ParkThemeSpec
    ): Int {
        val raw = (ParkBalance.ADMISSION_FAIR_BASE +
            rating * ParkBalance.ADMISSION_FAIR_RATING_WEIGHT +
            workingAttractions * ParkBalance.ADMISSION_FAIR_ATTRACTION_WEIGHT) *
            theme.admissionToleranceMultiplier
        return raw.toInt().coerceAtLeast(1)
    }

    fun fairAdmissionFee(park: ParkState): Int {
        val theme = GameCatalog.parkThemes[park.parkId] ?: GameCatalog.parkThemes.values.first()
        return fairAdmissionFee(park.rating, workingAttractionCount(park.structures), theme)
    }

    fun isAdmissionTooExpensive(admissionFee: Int, fairPrice: Int): Boolean =
        admissionFee > fairPrice * ParkBalance.ADMISSION_TURN_AWAY_MULTIPLIER && admissionFee > 2

    fun evaluateAdmissionFeedback(park: ParkState): AdmissionPriceFeedback {
        val attrCount = workingAttractionCount(park.structures)
        val fairPrice = fairAdmissionFee(park)
        val maxSlightlyPricey = (fairPrice * ParkBalance.ADMISSION_TURN_AWAY_MULTIPLIER).toInt()
        val attrNoun = if (attrCount == 1) "1 attraction" else "$attrCount attractions"
        val ratingStr = String.format(java.util.Locale.US, "%.1f★", park.rating)

        val (valueRating, message) = when {
            park.admissionFee == 0 -> ValueRating.GREAT_VALUE to
                "Free gate draws maximum foot traffic! Earn revenue via rides & snacks (Fair ~ \$$fairPrice)."
            park.admissionFee <= (fairPrice * 0.85f).roundToInt().coerceAtLeast(1) -> ValueRating.GREAT_VALUE to
                "Great value gate for $attrNoun & $ratingStr rating — guests love the deal (Fair ~ \$$fairPrice)."
            park.admissionFee <= fairPrice -> ValueRating.FAIR to
                "Fair entry price for $attrNoun & $ratingStr park rating (Fair ~ \$$fairPrice)."
            park.admissionFee <= maxSlightlyPricey -> ValueRating.SLIGHTLY_PRICEY to
                "Gate (\$${park.admissionFee}) feels steep for $attrNoun — add attractions or aim near \$$fairPrice."
            else -> ValueRating.OVERPRICED to
                "Park entry (\$${park.admissionFee}) feels too expensive for $attrNoun — guests turn away above \$$maxSlightlyPricey (Fair ~ \$$fairPrice)."
        }

        return AdmissionPriceFeedback(
            fairPrice = fairPrice,
            workingAttractions = attrCount,
            message = message,
            isOverpriced = isAdmissionTooExpensive(park.admissionFee, fairPrice),
            rating = valueRating
        )
    }

    fun rideDemandBoost(park: ParkState, type: StructureType): Float {
        val weather = park.weatherState.current
        val event = park.weatherState.activeEvent
        return when (type) {
            StructureType.SPLASH_FLUME, StructureType.SPLASH_PAD ->
                weather.splashFunMult * if (event == ParkEventType.SPLASH_GROOM_BASH) 1.35f else 1f
            StructureType.AGILITY_RAMP, StructureType.WEAVE_POLES, StructureType.BALL_LAUNCHER ->
                weather.agilityFunMult * if (event == ParkEventType.AGILITY_CUP) 1.35f else 1f
            else -> if (event == ParkEventType.PUPPY_FESTIVAL) 1.25f else 1f
        }
    }

    fun concessionDemandBoost(park: ParkState, type: StructureType): Float {
        val weather = park.weatherState.current
        val event = park.weatherState.activeEvent
        return when (type) {
            StructureType.DOG_WASH -> weather.dogWashDemandBonus * if (event == ParkEventType.SPLASH_GROOM_BASH) 1.25f else 1f
            StructureType.COFFEE_CART -> weather.coffeeDemandBonus
            StructureType.TREAT_STAND -> if (event == ParkEventType.PUPPY_FESTIVAL) 1.25f else 1f
            else -> 1f
        }
    }

    fun fairRidePrice(
        type: StructureType,
        tier: Int,
        theme: ParkThemeSpec,
        demandBoost: Float,
        personaTolerance: Float
    ): Float =
        type.defaultPrice *
            (1f + (tier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER) - 1) * ParkBalance.RIDE_FAIR_TIER_STEP) *
            theme.admissionToleranceMultiplier *
            demandBoost *
            personaTolerance

    fun isRideOverpriced(price: Int, fairPrice: Float): Boolean =
        price > fairPrice * ParkBalance.RIDE_OVERPRICED_MULTIPLIER

    fun evaluateRideValue(
        park: ParkState,
        type: StructureType,
        tier: Int,
        price: Int
    ): PriceValueFeedback {
        val theme = GameCatalog.parkThemes[park.parkId] ?: GameCatalog.parkThemes.values.first()
        val clampedTier = tier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER)
        val demandBoost = rideDemandBoost(park, type)
        val fairRaw = fairRidePrice(type, clampedTier, theme, demandBoost, personaTolerance = 1.0f)
        val fairInt = fairRaw.roundToInt().coerceAtLeast(1)
        val maxSlightlyPricey = (fairRaw * ParkBalance.RIDE_OVERPRICED_MULTIPLIER).toInt().coerceAtLeast(fairInt + 1)
        val excitementLabel = when (clampedTier) {
            1 -> "basic Tier 1 excitement"
            2 -> "Tier 2 excitement"
            3 -> "strong Tier 3 thrills"
            4 -> "high Tier 4 thrills"
            else -> "top Tier 5 excitement"
        }
        val demandNote = if (demandBoost >= 1.15f) " during peak demand" else ""

        return when {
            price == 0 -> PriceValueFeedback(
                rating = ValueRating.GREAT_VALUE,
                fairPrice = fairInt,
                reason = "Free ride! Huge fun boost, though guests will gladly pay ~\$$fairInt for $excitementLabel.",
                isOverpriced = false
            )
            price <= (fairRaw * 0.85f).roundToInt().coerceAtLeast(1) -> PriceValueFeedback(
                rating = ValueRating.GREAT_VALUE,
                fairPrice = fairInt,
                reason = "Great value ticket (\$$price) for $excitementLabel$demandNote — fair ~\$$fairInt.",
                isOverpriced = false
            )
            price <= (fairRaw * 1.12f).roundToInt().coerceAtLeast(fairInt) -> PriceValueFeedback(
                rating = ValueRating.FAIR,
                fairPrice = fairInt,
                reason = "Well-priced (\$$price) for $excitementLabel$demandNote (Fair ~\$$fairInt).",
                isOverpriced = false
            )
            price <= maxSlightlyPricey -> PriceValueFeedback(
                rating = ValueRating.SLIGHTLY_PRICEY,
                fairPrice = fairInt,
                reason = "Slightly pricey (\$$price) for $excitementLabel — upgrade tier or trim near \$$fairInt.",
                isOverpriced = false
            )
            else -> PriceValueFeedback(
                rating = ValueRating.OVERPRICED,
                fairPrice = fairInt,
                reason = "Ticket (\$$price) is too high for $excitementLabel — budget guests walk away above \$$maxSlightlyPricey (Fair ~\$$fairInt).",
                isOverpriced = true
            )
        }
    }

    fun fairConcessionPrice(
        type: StructureType,
        tier: Int,
        theme: ParkThemeSpec,
        demandBoost: Float,
        personaTolerance: Float
    ): Float =
        type.defaultPrice *
            (1f + (tier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER) - 1) * ParkBalance.CONCESSION_FAIR_TIER_STEP) *
            theme.admissionToleranceMultiplier *
            demandBoost *
            personaTolerance

    fun isConcessionOverpriced(price: Int, fairPrice: Float): Boolean =
        price > fairPrice * ParkBalance.CONCESSION_OVERPRICED_MULTIPLIER

    fun evaluateConcessionValue(
        park: ParkState,
        type: StructureType,
        tier: Int,
        price: Int
    ): PriceValueFeedback {
        val theme = GameCatalog.parkThemes[park.parkId] ?: GameCatalog.parkThemes.values.first()
        val clampedTier = tier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER)
        val demandBoost = concessionDemandBoost(park, type)
        val fairRaw = fairConcessionPrice(type, clampedTier, theme, demandBoost, personaTolerance = 1.0f)
        val fairInt = fairRaw.roundToInt().coerceAtLeast(1)
        val maxSlightlyPricey = (fairRaw * ParkBalance.CONCESSION_OVERPRICED_MULTIPLIER).toInt().coerceAtLeast(fairInt + 1)
        val itemNoun = when (type) {
            StructureType.TREAT_STAND -> "snack"
            StructureType.COFFEE_CART -> "brew"
            StructureType.DOG_WASH -> "spa wash"
            else -> "item"
        }
        val demandNote = if (demandBoost >= 1.15f) " in today's demand" else ""

        return when {
            price == 0 -> PriceValueFeedback(
                rating = ValueRating.GREAT_VALUE,
                fairPrice = fairInt,
                reason = "Free $itemNoun! Guests are thrilled, though Tier $clampedTier easily supports ~\$$fairInt.",
                isOverpriced = false
            )
            price <= (fairRaw * 0.85f).roundToInt().coerceAtLeast(1) -> PriceValueFeedback(
                rating = ValueRating.GREAT_VALUE,
                fairPrice = fairInt,
                reason = "Great value Tier $clampedTier $itemNoun (\$$price)$demandNote — guests buy eagerly (Fair ~\$$fairInt).",
                isOverpriced = false
            )
            price <= (fairRaw * 1.12f).roundToInt().coerceAtLeast(fairInt) -> PriceValueFeedback(
                rating = ValueRating.FAIR,
                fairPrice = fairInt,
                reason = "Fair Tier $clampedTier $itemNoun price (\$$price)$demandNote (Fair ~\$$fairInt).",
                isOverpriced = false
            )
            price <= maxSlightlyPricey -> PriceValueFeedback(
                rating = ValueRating.SLIGHTLY_PRICEY,
                fairPrice = fairInt,
                reason = "A bit pricey (\$$price) for Tier $clampedTier quality — upgrade stall or aim near \$$fairInt.",
                isOverpriced = false
            )
            else -> PriceValueFeedback(
                rating = ValueRating.OVERPRICED,
                fairPrice = fairInt,
                reason = "Too expensive (\$$price) for a Tier $clampedTier $itemNoun — guests skip above \$$maxSlightlyPricey (Fair ~\$$fairInt).",
                isOverpriced = true
            )
        }
    }

    // -------------------------------------------------------------------------
    // Staff Wages, Per-Employee Pay Evaluation & Quarterly Shift Payroll
    // -------------------------------------------------------------------------

    /**
     * Fair daily wage benchmark for a staff role and level.
     * Level 1 base wages stay intact from StaffRole; training adds +$10/level.
     */
    fun staffDailyWage(role: StaffRole, level: Int): Int =
        role.dailyWage + (level.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER) - 1) * ParkBalance.STAFF_WAGE_INCREMENT_PER_LEVEL

    fun fairStaffDailyWage(role: StaffRole, level: Int): Int =
        staffDailyWage(role, level)

    fun minStaffDailyWage(role: StaffRole, level: Int): Int =
        maxOf(
            ParkBalance.STAFF_MIN_WAGE_ABSOLUTE,
            (fairStaffDailyWage(role, level) * ParkBalance.STAFF_MIN_WAGE_RATIO).roundToInt()
        )

    fun maxStaffDailyWage(role: StaffRole, level: Int): Int {
        val fair = fairStaffDailyWage(role, level)
        return (fair * ParkBalance.STAFF_MAX_WAGE_RATIO).roundToInt().coerceAtLeast(fair + 20)
    }

    fun clampStaffDailyWage(role: StaffRole, level: Int, wage: Int): Int =
        wage.coerceIn(minStaffDailyWage(role, level), maxStaffDailyWage(role, level))

    fun effectiveStaffDailyWage(staff: StaffEntity): Int =
        staff.customDailyWage?.let { clampStaffDailyWage(staff.role, staff.level, it) }
            ?: fairStaffDailyWage(staff.role, staff.level)

    fun projectedDailyPayroll(staff: List<StaffEntity>): Int =
        staff.sumOf { effectiveStaffDailyWage(it) }

    fun evaluateStaffPay(staff: StaffEntity): StaffPayEvaluation {
        val fair = fairStaffDailyWage(staff.role, staff.level).coerceAtLeast(1)
        val actual = effectiveStaffDailyWage(staff)
        val ratio = actual.toFloat() / fair.toFloat()

        val (tier, targetMorale, paySpeedMult, summary) = when {
            ratio >= ParkBalance.STAFF_GENEROUS_PAY_RATIO -> {
                val extraNorm = ((ratio - ParkBalance.STAFF_GENEROUS_PAY_RATIO) / 0.45f).coerceIn(0f, 1f)
                val bonus = 0.08f + extraNorm * (ParkBalance.STAFF_MAX_SPEED_BONUS - 0.08f)
                val bonusPct = (bonus * 100f).roundToInt()
                Quad(
                    StaffPayTier.GENEROUS,
                    (88f + extraNorm * 12f).coerceIn(88f, 100f),
                    1f + bonus,
                    "Generous pay (\$$actual vs \$$fair fair) • +$bonusPct% work speed"
                )
            }
            ratio >= ParkBalance.STAFF_FAIR_PAY_MIN_RATIO -> {
                val slightLift = ((ratio - 1.0f) / 0.15f).coerceIn(0f, 1f) * 0.06f
                Quad(
                    StaffPayTier.FAIR,
                    78f + ((ratio - 0.95f) / 0.20f).coerceIn(0f, 1f) * 10f,
                    1f + slightLift,
                    "Fair pay (\$$actual vs \$$fair fair) • Steady morale & full speed"
                )
            }
            ratio >= ParkBalance.STAFF_TIGHT_PAY_MIN_RATIO -> {
                val deficitNorm = ((ParkBalance.STAFF_FAIR_PAY_MIN_RATIO - ratio) / 0.20f).coerceIn(0f, 1f)
                val penalty = 0.06f + deficitNorm * 0.09f
                val penPct = (penalty * 100f).roundToInt()
                Quad(
                    StaffPayTier.TIGHT,
                    (66f - deficitNorm * 22f).coerceIn(44f, 66f),
                    1f - penalty,
                    "Below fair (\$$actual vs \$$fair fair) • -$penPct% work speed"
                )
            }
            else -> {
                val severeNorm = ((ParkBalance.STAFF_TIGHT_PAY_MIN_RATIO - ratio) / 0.25f).coerceIn(0f, 1f)
                val penalty = 0.16f + severeNorm * (ParkBalance.STAFF_MAX_SPEED_PENALTY - 0.16f)
                val penPct = (penalty * 100f).roundToInt()
                Quad(
                    StaffPayTier.UNDERPAID,
                    (36f - severeNorm * 22f).coerceIn(14f, 36f),
                    1f - penalty,
                    "Underpaid (\$$actual vs \$$fair fair) • -$penPct% speed — raise near \$$fair"
                )
            }
        }

        return StaffPayEvaluation(
            actualWage = actual,
            fairWage = fair,
            ratio = ratio,
            tier = tier,
            targetMorale = targetMorale,
            speedMultiplier = paySpeedMult,
            summary = summary
        )
    }

    /**
     * Combines current pay fairness and live morale into an effective walk/work speed multiplier.
     */
    fun staffEfficiencyMultiplier(staff: StaffEntity): Float {
        val payEval = evaluateStaffPay(staff)
        val moraleFactor = when {
            staff.morale >= 85f -> 1f + ((staff.morale - 85f) / 15f) * 0.06f
            staff.morale < 45f -> 1f - ((45f - staff.morale) / 45f) * 0.08f
            else -> 1f
        }
        return (payEval.speedMultiplier * moraleFactor).coerceIn(0.72f, 1.24f)
    }

    /**
     * Deterministic exact-sum quarter-day payroll split.
     * Ensures installments across quarters 0..3 sum exactly to dailyPayroll without drift.
     */
    fun payrollInstallmentAmount(
        dailyPayroll: Int,
        quarterIndex: Int,
        alreadyPaidToday: Int
    ): Int {
        if (dailyPayroll <= 0) return 0
        val clampedQuarter = quarterIndex.coerceIn(0, ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY - 1)
        val cumulativeTarget = ((dailyPayroll * (clampedQuarter + 1)) + (ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY / 2)) /
            ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY
        val finalTarget = if (clampedQuarter == ParkBalance.PAYROLL_INSTALLMENTS_PER_DAY - 1) {
            dailyPayroll
        } else {
            cumulativeTarget
        }
        return (finalTarget - alreadyPaidToday).coerceAtLeast(0)
    }

    fun emergencyRepairCost(tier: Int): Int =
        ParkBalance.EMERGENCY_REPAIR_BASE_COST +
            tier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER) * ParkBalance.EMERGENCY_REPAIR_COST_PER_TIER

    fun structureSellRefund(type: StructureType, tier: Int): Int =
        (GameCatalog.structureTierCost(type, tier) * GameCatalog.REFUND_RATE).toInt()

    fun pathSellRefund(tier: Int): Int =
        (GameCatalog.pathTiers[(tier - 1).coerceIn(0, GameCatalog.pathTiers.lastIndex)].cost * GameCatalog.REFUND_RATE).toInt()

    fun fenceSellRefund(tier: Int, isGate: Boolean): Int {
        val spec = GameCatalog.fenceTiers[(tier - 1).coerceIn(0, GameCatalog.fenceTiers.lastIndex)]
        return ((if (isGate) spec.gateCost else spec.fenceCost) * GameCatalog.REFUND_RATE).toInt()
    }

    fun computeCleanliness(litterCount: Int): Float =
        (100f - litterCount.coerceAtLeast(0) * ParkBalance.CLEANLINESS_PENALTY_PER_LITTER).coerceIn(0f, 100f)

    /**
     * Strict cleanliness review threshold:
     * - Negative cleanliness reviews may ONLY occur when cleanliness < 78%.
     * - 77.9% and below can trigger; 78.0% and above CANNOT trigger.
     */
    fun canTriggerNegativeCleanlinessReview(cleanliness: Float): Boolean =
        cleanliness < ParkBalance.CLEANLINESS_NEGATIVE_REVIEW_THRESHOLD

    private data class Quad<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)
}
