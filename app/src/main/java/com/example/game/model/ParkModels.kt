package com.example.game.model

import androidx.compose.ui.graphics.Color

data class GridCoord(val x: Int, val y: Int) {
    fun plotCoord(): PlotCoord = PlotCoord(x / GameCatalog.PLOT_SIZE, y / GameCatalog.PLOT_SIZE)
    fun key(): String = "$x,$y"
}

data class PlotCoord(val px: Int, val py: Int) {
    fun key(): String = "$px,$py"
}

/**
 * Canonical tile edge representation:
 * - NORTH: edge between (x, y-1) and (x, y)
 * - WEST: edge between (x-1, y) and (x, y)
 * Every tile boundary in the 36x36 grid has a unique EdgeKey!
 */
enum class EdgeAxis(val code: String) {
    NORTH("N"),
    WEST("W");

    companion object {
        fun fromCode(code: String): EdgeAxis = if (code == "W") WEST else NORTH
    }
}

data class EdgeKey(val x: Int, val y: Int, val axis: EdgeAxis) {
    fun key(): String = "$x,$y,${axis.code}"
}

enum class PaddockRule(val label: String, val badge: String) {
    ALL_DOGS("All Dogs", "ALL"),
    SMALL_ONLY("Small Breeds Only", "SM"),
    LARGE_ONLY("Large Breeds Only", "LG");

    companion object {
        fun fromName(name: String): PaddockRule = entries.find { it.name == name } ?: ALL_DOGS
    }
}

enum class DogSize(val label: String) {
    SMALL("Small"),
    LARGE("Large")
}

enum class DogTrait(
    val id: String,
    val label: String,
    val shortEffect: String,
    val badgeColor: Color
) {
    WATER_LOVER("water_lover", "Water Lover", "+35% splash fun • Loves rain", Color(0xFF38BDF8)),
    AGILITY_PRO("agility_pro", "Agility Pro", "+35% agility fun • Fast sprint", Color(0xFFF59E0B)),
    SHY_PUP("shy_pup", "Shy Pup", "Prefers quiet paths & shade", Color(0xFFC084FC)),
    TREAT_HOUND("treat_hound", "Treat Hound", "Craves bakery • +\$2 treat tips", Color(0xFFFB7185)),
    MUD_MAGNET("mud_magnet", "Mud Magnet", "2x muddy • Loves Dog Wash", Color(0xFFA16207)),
    SOCIAL_BUTTERFLY("social_butterfly", "Social Butterfly", "Calms nearby dogs", Color(0xFF4ADE80)),
    ZOOMIES("zoomies", "Zoomies", "+25% run speed • High energy", Color(0xFFFACC15));

    companion object {
        fun fromId(id: String): DogTrait? = entries.find { it.id == id }
    }
}

enum class OwnerPersona(
    val id: String,
    val title: String,
    val tagline: String,
    val cashMultiplier: Float,
    val priceTolerance: Float,
    val badgeColor: Color
) {
    WEEKEND_EXPLORER("explorer", "Weekend Explorer", "Enjoys a balanced park visit", 1.0f, 1.0f, Color(0xFF4ADE80)),
    VIP_PAMPERER("vip", "VIP Pamperer", "Generous spender • Loves Spa & Treats", 1.65f, 1.35f, Color(0xFFF4B942)),
    COFFEE_CONNOISSEUR("coffee", "Coffee Connoisseur", "Loves Barista Carts & shade", 1.25f, 1.15f, Color(0xFFD97706)),
    AGILITY_ENTHUSIAST("agility", "Agility Coach", "Brings athletic pups for courses", 1.15f, 1.10f, Color(0xFF38BDF8)),
    BUDGET_NEIGHBOR("neighbor", "Local Regular", "Value-focused neighborhood fan", 0.85f, 0.88f, Color(0xFFA78BFA));

    companion object {
        fun fromId(id: String): OwnerPersona = entries.find { it.id == id } ?: WEEKEND_EXPLORER
    }
}

enum class PhotoFilter(val label: String) {
    NATURAL("Natural"),
    GOLDEN("Golden"),
    VINTAGE("Vintage"),
    POLAROID("Polaroid"),
    NOIR("Noir")
}

data class PhotoComment(
    val id: String,
    val authorName: String,
    val handle: String,
    val text: String,
    val likes: Int = 3
)

data class SavedPhotoMeta(
    val id: String,
    val fileName: String,
    val parkName: String,
    val dayNumber: Int,
    val weatherLabel: String,
    val eventTitle: String?,
    val filterLabel: String,
    val dogCount: Int,
    val timestampMs: Long,
    val isAutoCaptured: Boolean = false,
    val momentTitle: String = "Park Postcard",
    val caption: String = "",
    val category: String = "Manual",
    val subjectDogName: String? = null,
    val postedToSocial: Boolean = false,
    val comments: List<PhotoComment> = emptyList()
)

data class AutoSnapshotMoment(
    val title: String,
    val caption: String,
    val category: String,
    val subjectVisitorId: String,
    val subjectDogName: String,
    val subjectDogBreed: String,
    val subjectOwnerName: String,
    val subjectPersona: OwnerPersona,
    val coatColorIndex: Int,
    val shirtColorIndex: Int,
    val dogSize: DogSize,
    val fx: Float,
    val fy: Float
)

enum class SocialPostTopic(
    val id: String,
    val label: String,
    val badgeColor: Color
) {
    ATTRACTIONS("attractions", "Play & Rides", Color(0xFF4ADE80)),
    CONCESSIONS("concessions", "Treats & Wash", Color(0xFFF4B942)),
    CLEANLINESS("cleanliness", "Cleanliness", Color(0xFF38BDF8)),
    PRICING("pricing", "Value", Color(0xFFC084FC)),
    MAINTENANCE("maintenance", "Equipment", Color(0xFFEF5350)),
    WEATHER_EVENT("weather", "Weather & Events", Color(0xFFF59E0B)),
    SOCIAL("social", "Paddock Vibes", Color(0xFFFB7185));

    companion object {
        fun fromId(id: String): SocialPostTopic = entries.find { it.id == id } ?: ATTRACTIONS
    }
}

enum class SocialSentiment(val id: String, val label: String) {
    RAVE("rave", "Pawsitive"),
    MIXED("mixed", "Mixed"),
    COMPLAINT("complaint", "Ruff");

    companion object {
        fun fromId(id: String): SocialSentiment = entries.find { it.id == id } ?: MIXED
    }
}

data class SocialReviewPost(
    val id: String,
    val visitorId: String? = null,
    val authorName: String,
    val handle: String,
    val dogBreed: String,
    val dogSize: DogSize = DogSize.LARGE,
    val ownerPersona: OwnerPersona = OwnerPersona.WEEKEND_EXPLORER,
    val coatColorIndex: Int = 0,
    val shirtColorIndex: Int = 0,
    val starRating: Int, // 1..5
    val topic: SocialPostTopic,
    val sentiment: SocialSentiment,
    val body: String,
    val hashtags: List<String> = emptyList(),
    val actionableHint: String? = null,
    val dayNumber: Int = 1,
    val likes: Int = 0,
    val likedByManager: Boolean = false,
    val timestampMs: Long = System.currentTimeMillis(),
    val attachedPhotoId: String? = null,
    val attachedPhotoFileName: String? = null,
    val photoMomentTitle: String? = null,
    val comments: List<PhotoComment> = emptyList()
)

data class FenceSegment(
    val edge: EdgeKey,
    val tier: Int = 1,
    val isGate: Boolean = false
)

data class PlacedStructure(
    val id: String,
    val type: StructureType,
    val x: Int,
    val y: Int,
    val rotation: Int = 0, // 0, 1, 2, 3 (90-degree increments)
    val tier: Int = 1,
    val condition: Float = 100f,
    val isBroken: Boolean = false,
    val customPrice: Int = type.defaultPrice,
    val assignedAttendantId: String? = null,
    val totalRevenue: Int = 0,
    val usesCount: Int = 0
) {
    fun effectiveWidth(): Int = if (rotation % 2 == 0) type.width else type.height
    fun effectiveHeight(): Int = if (rotation % 2 == 0) type.height else type.width

    fun occupiedTiles(): List<GridCoord> {
        val w = effectiveWidth()
        val h = effectiveHeight()
        val list = ArrayList<GridCoord>(w * h)
        for (dx in 0 until w) {
            for (dy in 0 until h) {
                list.add(GridCoord(x + dx, y + dy))
            }
        }
        return list
    }

    fun centerFx(): Float = x + effectiveWidth() / 2f
    fun centerFy(): Float = y + effectiveHeight() / 2f
}

data class PaddockZone(
    val id: String,
    val tiles: Set<GridCoord>,
    val gateEdges: Set<EdgeKey>,
    val rule: PaddockRule = PaddockRule.ALL_DOGS,
    val center: GridCoord
)

enum class VisitorActivity(val label: String) {
    ENTERING("Arriving at gate"),
    EXPLORING("Strolling through park"),
    QUEUING("Waiting in line"),
    PLAYING("Playing at attraction"),
    DRINKING("Hydrating"),
    RESTING("Resting on bench"),
    SHOPPING("Buying concessions"),
    WASHING("Getting a dog wash"),
    SCUFFLE("Social scuffle!"),
    LEAVING("Heading home")
}

data class GuestProfile(
    val profileId: String,
    val ownerName: String,
    val dogName: String,
    val dogBreed: String,
    val dogSize: DogSize,
    val dogTraits: List<DogTrait> = emptyList(),
    val ownerPersona: OwnerPersona = OwnerPersona.WEEKEND_EXPLORER,
    val coatColorIndex: Int = 0,
    val shirtColorIndex: Int = 0,
    val skinToneIndex: Int = 0,
    val hairStyleIndex: Int = 0,
    val scoopDiligence: Float = 0.52f, // 0.14..0.90 base chance of scooping after dog
    val fineDays: List<Int> = emptyList(), // in-game days fined (rolling 7-day window)
    val offenseDays: List<Int> = emptyList(), // full lifetime offense day log
    val totalFinesCount: Int = 0,
    val totalFinesPaid: Int = 0,
    val timesBanned: Int = 0,
    val dailyOffenseDay: Int = 0,
    val dailyOffenseCount: Int = 0
) {
    fun recentFinesCount(currentDay: Int): Int =
        fineDays.count { it >= currentDay - 6 }

    fun offensesOnDay(currentDay: Int): Int =
        if (dailyOffenseDay == currentDay) dailyOffenseCount else 0
}

data class RidePricePolicy(
    val referencePrice: Int,
    val anchorTier: Int = 1,
    val explicitTier5: Boolean = false
)

data class ReentryAppeal(
    val appealId: String,
    val baseOffer: Int,
    val message: String,
    val submittedDay: Int
)

enum class BanSentenceType(val id: String, val label: String) {
    STANDARD("standard", "Standard Ban"),
    ONE_YEAR("one_year", "1-Year Ban"),
    LIFETIME("lifetime", "Lifetime Ban");

    companion object {
        fun fromId(id: String): BanSentenceType = entries.find { it.id == id } ?: STANDARD
    }
}

data class FeedbackTrendItem(
    val topic: SocialPostTopic,
    val label: String,
    val count: Int,
    val sampleQuote: String,
    val actionableTip: String
)

data class MonthlyGuestSummary(
    val monthNumber: Int,
    val startDay: Int,
    val endDay: Int,
    val overallSentiment: SocialSentiment,
    val avgRating: Float,
    val avgSatisfaction: Float,
    val totalVisitors: Int,
    val totalRevenue: Int,
    val topPraises: List<FeedbackTrendItem>,
    val topComplaints: List<FeedbackTrendItem>,
    val headline: String,
    val managerRecommendation: String
)

data class BannedGuestRecord(
    val profileId: String,
    val ownerName: String,
    val dogName: String,
    val dogBreed: String,
    val dogSize: DogSize,
    val ownerPersona: OwnerPersona = OwnerPersona.WEEKEND_EXPLORER,
    val coatColorIndex: Int = 0,
    val shirtColorIndex: Int = 0,
    val bannedDay: Int,
    val offensesCount: Int, // 7-day strikes triggering the ban
    val lifetimeOffensesCount: Int = offensesCount,
    val offenseDays: List<Int> = emptyList(),
    val timesBanned: Int = 1,
    val totalFinesPaid: Int,
    val appealCooldownSec: Float = 65f,
    val activeAppeal: ReentryAppeal? = null,
    val minAppealEligibleDay: Int = bannedDay + 7,
    val sentenceType: BanSentenceType = BanSentenceType.STANDARD,
    val banExpiresDay: Int? = null,
    val needsEscalationDecision: Boolean = false
)

data class VisitorPair(
    val id: String,
    val profileId: String = "",
    val dogName: String,
    val dogBreed: String = "Golden Retriever",
    val dogTraits: List<DogTrait> = emptyList(),
    val ownerName: String,
    val ownerPersona: OwnerPersona = OwnerPersona.WEEKEND_EXPLORER,
    val dogSize: DogSize,
    val coatColorIndex: Int,
    val shirtColorIndex: Int,
    val skinToneIndex: Int = 0,
    val hairStyleIndex: Int = 0,
    val fx: Float,
    val fy: Float,
    val ownerFx: Float,
    val ownerFy: Float,
    val targetFx: Float,
    val targetFy: Float,
    val targetStructureId: String? = null,
    val activity: VisitorActivity = VisitorActivity.ENTERING,
    val activityTimer: Float = 0f,
    val animPhase: Float = 0f,
    // Dog stats (0..100)
    val dogFun: Float = 45f,
    val dogThirst: Float = 25f, // higher = thirstier
    val dogEnergy: Float = 90f,
    val dogBladder: Float = 15f, // higher = needs to poop
    val dogStress: Float = 5f,
    val dogCleanliness: Float = 88f,
    // Owner stats (0..100)
    val ownerHappiness: Float = 72f,
    val ownerHungerThirst: Float = 20f,
    val ownerEnergy: Float = 92f,
    val ownerCash: Int = 55,
    val moneySpent: Int = 0,
    val attractionsTried: Int = 0,
    val stayDuration: Float = 0f,
    val paidAdmission: Boolean = false,
    val activeBubble: String? = null,
    val bubbleTimer: Float = 0f,
    val thoughts: List<String> = emptyList(),
    val pathWaypoints: List<GridCoord> = emptyList(),
    val playReturnTile: GridCoord? = null,
    val activeRideStructureId: String? = null,
    val queueStructureId: String? = null,
    val queueSlotIndex: Int = -1,
    val headingRad: Float = 0f,
    val ownerHeadingRad: Float = 0f,
    val unscoopedWasteFx: Float? = null,
    val unscoopedWasteFy: Float? = null,
    val weeklyFineCount: Int = 0
)

enum class StaffActivity(val label: String) {
    PATROLLING("Patrolling park"),
    CLEANING("Scooping waste"),
    REPAIRING("Repairing equipment"),
    STAFFING("Operating stall"),
    TRAINING("Coaching dogs")
}

enum class RangerDuty(
    val id: String,
    val label: String,
    val shortLabel: String,
    val description: String
) {
    FLOATING("floating", "Floating (As Needed)", "Floating", "Repairs broken attractions first, then scoops waste."),
    REPAIRS("repairs", "Repairs Only", "Repairs", "Dedicated to fixing and maintaining attractions."),
    CLEANING("cleaning", "Cleaning Only", "Cleaning", "Dedicated to scooping waste and litter.");

    fun next(): RangerDuty = when (this) {
        FLOATING -> REPAIRS
        REPAIRS -> CLEANING
        CLEANING -> FLOATING
    }

    companion object {
        fun fromId(id: String): RangerDuty = entries.find { it.id == id } ?: FLOATING
    }
}

enum class StaffFeedbackCategory(val id: String, val label: String) {
    PAY("pay", "Pay & Wages"),
    WORKLOAD("workload", "Workload"),
    EQUIPMENT("equipment", "Equipment"),
    CLEANLINESS("cleanliness", "Cleanliness"),
    MORALE("morale", "Team Morale");

    companion object {
        fun fromId(id: String): StaffFeedbackCategory = entries.find { it.id == id } ?: MORALE
    }
}

enum class StaffFeedbackSentiment(val id: String, val label: String) {
    POSITIVE("positive", "Positive"),
    NOTICE("notice", "Notice"),
    URGENT("urgent", "Urgent");

    companion object {
        fun fromId(id: String): StaffFeedbackSentiment = entries.find { it.id == id } ?: NOTICE
    }
}

data class StaffFeedbackEntry(
    val id: String,
    val staffId: String,
    val staffName: String,
    val role: StaffRole,
    val staffLevel: Int = 1,
    val category: StaffFeedbackCategory,
    val sentiment: StaffFeedbackSentiment,
    val message: String,
    val actionableTip: String,
    val dayNumber: Int = 1,
    val timestampMs: Long = System.currentTimeMillis()
)

data class StaffEntity(
    val id: String,
    val name: String,
    val role: StaffRole,
    val level: Int = 1,
    val duty: RangerDuty = RangerDuty.FLOATING,
    val customDailyWage: Int? = null,
    val morale: Float = 80f,
    val lastFeedbackDay: Int = 0,
    val fx: Float,
    val fy: Float,
    val targetFx: Float,
    val targetFy: Float,
    val activity: StaffActivity = StaffActivity.PATROLLING,
    val targetId: String? = null,
    val workTimer: Float = 0f,
    val animPhase: Float = 0f,
    val assignedStructureId: String? = null,
    val patrolPaddockId: String? = null,
    val thoughts: List<String> = listOf("Ready for duty!"),
    val pathWaypoints: List<GridCoord> = emptyList(),
    val skinToneIndex: Int = 0,
    val hairStyleIndex: Int = 0,
    val headingRad: Float = 0f
)

data class LitterItem(
    val id: String,
    val fx: Float,
    val fy: Float,
    val isPoop: Boolean,
    val age: Float = 0f
)

enum class PopupKind {
    CASH,
    ALERT,
    RATING,
    THOUGHT
}

data class FloatingPopup(
    val id: String,
    val fx: Float,
    val fy: Float,
    val text: String,
    val kind: PopupKind,
    val age: Float = 0f,
    val maxAge: Float = 2.0f
)

data class SplashParticle(
    val fx: Float,
    val fy: Float,
    val vx: Float,
    val vy: Float,
    val z: Float,
    val vz: Float,
    val age: Float,
    val color: Color
)

enum class OneFingerCameraMode(val id: String, val label: String, val hint: String) {
    ROTATE("rotate", "Orbit 360°", "1-finger rotates 360° • 2-finger pans & zooms"),
    PAN("pan", "Pan Camera", "1-finger pans • 2-finger twists to rotate & zooms");

    companion object {
        fun fromId(id: String): OneFingerCameraMode = entries.find { it.id == id } ?: ROTATE
    }
}

enum class FinanceLogCategory(val id: String, val label: String) {
    PAYROLL("payroll", "Staff Payroll"),
    STAFF_HIRE("staff_hire", "Staff Hire & Training"),
    MAINTENANCE("maintenance", "Repairs & Maintenance"),
    CONSTRUCTION("construction", "Construction & Upgrades"),
    LAND("land", "Land Expansion"),
    FINES_AND_FEES("fines", "Fines & Ban Fees"),
    DAILY_REVENUE("revenue", "Daily Revenue Summary");

    companion object {
        fun fromId(id: String): FinanceLogCategory = entries.find { it.id == id } ?: MAINTENANCE
    }
}

data class FinanceLogEntry(
    val id: String,
    val day: Int,
    val category: FinanceLogCategory,
    val title: String,
    val detail: String,
    val amount: Int // negative for expenses, positive for revenue rollups
)

data class DailyFinanceSnapshot(
    val day: Int,
    val admission: Int,
    val rideTickets: Int = 0,
    val concessions: Int,
    val fines: Int = 0,
    val wages: Int,
    val maintenance: Int
) {
    val net: Int get() = admission + rideTickets + concessions + fines - wages - maintenance
}

data class ParkFinances(
    val todayAdmission: Int = 0,
    val todayRideTickets: Int = 0,
    val todayConcessions: Int = 0,
    val todayFines: Int = 0,
    val todayWages: Int = 0,
    val lastDayWagesPaid: Int = 0,
    val todayMaintenance: Int = 0,
    val todayConstruction: Int = 0,
    val monthlyAdmission: Int = 0,
    val monthlyRideTickets: Int = 0,
    val monthlyConcessions: Int = 0,
    val monthlyFines: Int = 0,
    val monthlyWages: Int = 0,
    val monthlyMaintenance: Int = 0,
    val history: List<DailyFinanceSnapshot> = emptyList(),
    val expenseLog: List<FinanceLogEntry> = emptyList()
) {
    val todayRevenue: Int get() = todayAdmission + todayRideTickets + todayConcessions + todayFines
    val todayNet: Int get() = todayRevenue - todayWages - todayMaintenance
    val monthlyNet: Int get() = monthlyAdmission + monthlyRideTickets + monthlyConcessions + monthlyFines - monthlyWages - monthlyMaintenance

    fun appendLog(entry: FinanceLogEntry): ParkFinances =
        copy(expenseLog = (listOf(entry) + expenseLog).take(60))
}

data class CameraState(
    val panX: Float = 0f,
    val panY: Float = 0f,
    val zoom: Float = 1.05f,
    val rotationDegrees: Float = 0f, // Continuous 0f..360f smooth 3D yaw orbit
    val pitchDegrees: Float = 38f    // Smooth 3D tilt angle (14° dog-eye .. 72° overhead)
) {
    val normalizedDegrees: Float
        get() = ((rotationDegrees % 360f) + 360f) % 360f

    val clampedPitch: Float
        get() = pitchDegrees.coerceIn(14f, 72f)
}

enum class WeatherType(
    val id: String,
    val label: String,
    val shortEffect: String,
    val thirstMult: Float,
    val cleanlinessDecayMult: Float,
    val dogWashDemandBonus: Float,
    val coffeeDemandBonus: Float,
    val splashFunMult: Float,
    val agilityFunMult: Float,
    val visitorSpawnMult: Float,
    val happinessDelta: Float
) {
    SUNNY(
        id = "sunny",
        label = "Sunny",
        shortEffect = "Balanced • +5% Happy",
        thirstMult = 1.0f,
        cleanlinessDecayMult = 1.0f,
        dogWashDemandBonus = 1.0f,
        coffeeDemandBonus = 1.0f,
        splashFunMult = 1.05f,
        agilityFunMult = 1.0f,
        visitorSpawnMult = 1.08f,
        happinessDelta = 0.4f
    ),
    PARTLY_CLOUDY(
        id = "cloudy",
        label = "Cloudy",
        shortEffect = "Mild • Longer Stays",
        thirstMult = 0.90f,
        cleanlinessDecayMult = 1.0f,
        dogWashDemandBonus = 1.0f,
        coffeeDemandBonus = 1.10f,
        splashFunMult = 0.92f,
        agilityFunMult = 1.05f,
        visitorSpawnMult = 1.0f,
        happinessDelta = 0.15f
    ),
    BREEZY(
        id = "breezy",
        label = "Breezy",
        shortEffect = "+15% Agility Fun",
        thirstMult = 0.95f,
        cleanlinessDecayMult = 1.05f,
        dogWashDemandBonus = 1.05f,
        coffeeDemandBonus = 1.15f,
        splashFunMult = 0.95f,
        agilityFunMult = 1.15f,
        visitorSpawnMult = 1.04f,
        happinessDelta = 0.25f
    ),
    RAINY(
        id = "rainy",
        label = "Rainy",
        shortEffect = "Muddy Paws • +60% Wash",
        thirstMult = 0.72f,
        cleanlinessDecayMult = 3.2f,
        dogWashDemandBonus = 1.60f,
        coffeeDemandBonus = 1.35f,
        splashFunMult = 0.70f,
        agilityFunMult = 0.85f,
        visitorSpawnMult = 0.86f,
        happinessDelta = -0.25f
    ),
    HEATWAVE(
        id = "heatwave",
        label = "Heatwave",
        shortEffect = "+40% Thirst • +35% Splash",
        thirstMult = 1.40f,
        cleanlinessDecayMult = 1.15f,
        dogWashDemandBonus = 1.15f,
        coffeeDemandBonus = 1.25f,
        splashFunMult = 1.35f,
        agilityFunMult = 0.90f,
        visitorSpawnMult = 1.02f,
        happinessDelta = -0.15f
    );

    companion object {
        fun fromId(id: String): WeatherType = entries.find { it.id == id } ?: SUNNY
    }
}

enum class ParkEventType(
    val id: String,
    val title: String,
    val shortBonus: String,
    val visitorSpawnMult: Float,
    val revenueTipBonus: Int
) {
    NONE(
        id = "none",
        title = "Regular Day",
        shortBonus = "Standard park schedule",
        visitorSpawnMult = 1.0f,
        revenueTipBonus = 0
    ),
    PUPPY_FESTIVAL(
        id = "puppy_festival",
        title = "Puppy Festival",
        shortBonus = "+50% Guests • Extra Small Pups & Treats",
        visitorSpawnMult = 1.50f,
        revenueTipBonus = 3
    ),
    AGILITY_CUP(
        id = "agility_cup",
        title = "Agility Cup",
        shortBonus = "+35% Agility Fun & Star Boost",
        visitorSpawnMult = 1.30f,
        revenueTipBonus = 2
    ),
    SPLASH_GROOM_BASH(
        id = "splash_bash",
        title = "Splash & Groom Bash",
        shortBonus = "+45% Splash Pad & Dog Wash Tips",
        visitorSpawnMult = 1.35f,
        revenueTipBonus = 4
    );

    companion object {
        fun fromId(id: String): ParkEventType = entries.find { it.id == id } ?: NONE
    }
}

data class ForecastDay(
    val day: Int,
    val weather: WeatherType,
    val event: ParkEventType = ParkEventType.NONE
)

data class WeatherState(
    val current: WeatherType = WeatherType.SUNNY,
    val activeEvent: ParkEventType = ParkEventType.NONE,
    val forecast: List<ForecastDay> = emptyList()
)

data class DailyAnalyticsPoint(
    val day: Int,
    val revenue: Int,
    val visitors: Int,
    val satisfaction: Float, // 0..100
    val weather: WeatherType = WeatherType.SUNNY,
    val event: ParkEventType = ParkEventType.NONE,
    val isLiveToday: Boolean = false
)

data class ParkState(
    val parkId: ParkId,
    val unlocked: Boolean,
    val ownedPlots: Set<PlotCoord>,
    val entranceTile: GridCoord,
    val pathTiles: Map<GridCoord, Int>, // GridCoord -> tier 1..5
    val fences: Map<EdgeKey, FenceSegment>,
    val structures: List<PlacedStructure>,
    val paddocks: List<PaddockZone>,
    val visitors: List<VisitorPair>,
    val staff: List<StaffEntity>,
    val litter: List<LitterItem>,
    val popups: List<FloatingPopup>,
    val particles: List<SplashParticle>,
    val admissionFee: Int = 8,
    val rating: Float = 1.2f,
    val cleanliness: Float = 95f,
    val beauty: Float = 25f,
    val funScore: Float = 20f,
    val brokenCount: Int = 0,
    val alertBadge: String? = null,
    val finances: ParkFinances = ParkFinances(),
    val camera: CameraState = CameraState(),
    val spawnAccumulator: Float = 0f,
    val backgroundNetPerMinute: Int = 0,
    val weatherState: WeatherState = WeatherState(),
    val todayVisitorsCount: Int = 0,
    val todaySatisfactionSum: Float = 0f,
    val todaySatisfactionSamples: Int = 0,
    val analyticsHistory: List<DailyAnalyticsPoint> = emptyList(),
    val socialFeed: List<SocialReviewPost> = emptyList(),
    val unreadSocialCount: Int = 0,
    val blockedStructureIds: Set<String> = emptySet(),
    val guestProfiles: List<GuestProfile> = emptyList(),
    val bannedGuests: List<BannedGuestRecord> = emptyList(),
    val totalFinesCollected: Int = 0,
    val totalBanFeesCollected: Int = 0,
    val ridePricePolicies: Map<StructureType, RidePricePolicy> = emptyMap(),
    val concessionPrices: Map<StructureType, Int> = emptyMap(),
    val concessionPricePolicies: Map<StructureType, RidePricePolicy> = emptyMap(),
    val payrollQuartersPaidToday: Int = 0,
    val staffFeedback: List<StaffFeedbackEntry> = emptyList(),
    val unreadStaffFeedbackCount: Int = 0,
    val pendingMonthlySummary: MonthlyGuestSummary? = null,
    val monthlySummaryHistory: List<MonthlyGuestSummary> = emptyList(),
    val pendingBanEscalationProfileId: String? = null
) {
    val pendingAppealsCount: Int
        get() = bannedGuests.count { it.activeAppeal != null }

    fun profileFor(profileId: String): GuestProfile? =
        guestProfiles.firstOrNull { it.profileId == profileId }

    fun isProfileBanned(profileId: String): Boolean =
        bannedGuests.any { it.profileId == profileId }

    fun isTileOwned(coord: GridCoord): Boolean {
        if (coord.x !in 0 until GameCatalog.WORLD_SIZE || coord.y !in 0 until GameCatalog.WORLD_SIZE) {
            return false
        }
        return coord.plotCoord() in ownedPlots
    }

    fun isEdgeBuildable(edge: EdgeKey): Boolean {
        val t1 = GridCoord(edge.x, edge.y)
        val t2 = when (edge.axis) {
            EdgeAxis.NORTH -> GridCoord(edge.x, edge.y - 1)
            EdgeAxis.WEST -> GridCoord(edge.x - 1, edge.y)
        }
        return isTileOwned(t1) || isTileOwned(t2)
    }

    fun structureAt(coord: GridCoord): PlacedStructure? =
        structures.firstOrNull { coord in it.occupiedTiles() }

    fun paddockAt(coord: GridCoord): PaddockZone? =
        paddocks.firstOrNull { coord in it.tiles }

    fun currentLiveSatisfaction(): Float = when {
        todaySatisfactionSamples > 0 -> (todaySatisfactionSum / todaySatisfactionSamples).coerceIn(0f, 100f)
        visitors.isNotEmpty() -> visitors.map { it.ownerHappiness }.average().toFloat().coerceIn(0f, 100f)
        else -> (rating / 5f * 100f).coerceIn(15f, 100f)
    }

    /**
     * Returns up to the last 7 days of analytics for this park, combining completed
     * day snapshots with the live in-progress today point.
     */
    fun isBoundaryEdgeTile(coord: GridCoord): Boolean {
        if (!isTileOwned(coord)) return false
        val neighbors = listOf(
            GridCoord(coord.x + 1, coord.y),
            GridCoord(coord.x - 1, coord.y),
            GridCoord(coord.x, coord.y + 1),
            GridCoord(coord.x, coord.y - 1)
        )
        return neighbors.any { !isTileOwned(it) }
    }

    fun projectedDailyPayroll(): Int =
        com.example.game.engine.ParkEconomy.projectedDailyPayroll(staff)

    fun buildLast7DaysSeries(currentDay: Int): List<DailyAnalyticsPoint> {
        val liveToday = DailyAnalyticsPoint(
            day = currentDay,
            revenue = finances.todayAdmission + finances.todayRideTickets + finances.todayConcessions + finances.todayFines,
            visitors = todayVisitorsCount,
            satisfaction = currentLiveSatisfaction(),
            weather = weatherState.current,
            event = weatherState.activeEvent,
            isLiveToday = true
        )
        val past = analyticsHistory.filter { it.day < currentDay }.takeLast(6)
        return (past + liveToday).takeLast(7)
    }
}

sealed interface BuildTool {
    data object Inspect : BuildTool
    data object Bulldoze : BuildTool
    data class Relocate(val structureId: String?, val movingEntranceGate: Boolean = false) : BuildTool
    data class PlacePath(val tier: Int) : BuildTool
    data class PlaceFence(val tier: Int, val isGate: Boolean) : BuildTool
    data class PlaceStructure(val type: StructureType, val tier: Int = 1) : BuildTool
}

sealed interface InspectorTarget {
    data class Structure(val structureId: String) : InspectorTarget
    data class Visitor(val visitorId: String) : InspectorTarget
    data class Staff(val staffId: String) : InspectorTarget
    data class Paddock(val paddockId: String) : InspectorTarget
    data object EntranceGate : InspectorTarget
}

data class FranchiseState(
    val cash: Int = GameCatalog.STARTING_CASH,
    val activeParkId: ParkId = ParkId.NEIGHBORHOOD_MEADOW,
    val parks: Map<ParkId, ParkState>,
    val simSpeed: Int = 1, // 0 = Pause (Planning), 1, 2, 3
    val goldenHour: Boolean = false,
    val muted: Boolean = false,
    val invertRotation: Boolean = false,
    val oneFingerMode: OneFingerCameraMode = OneFingerCameraMode.ROTATE,
    val dayNumber: Int = 1,
    val dayProgress: Float = 0.25f, // 0..1 per in-game day
    val totalElapsedSec: Float = 0f,
    val onboardingStep: Int = 0, // 0..6 active interactive tutorial, 7 = completed/dismissed
    val lastSavedEpochMs: Long = 0L
) {
    val activePark: ParkState
        get() = parks[activeParkId] ?: parks.values.first()

    val highestRating: Float
        get() = parks.values.filter { it.unlocked }.maxOfOrNull { it.rating } ?: 0f
}
