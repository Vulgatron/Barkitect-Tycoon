package com.example.game.model

import androidx.compose.ui.graphics.Color

enum class ParkId(val id: String) {
    NEIGHBORHOOD_MEADOW("meadow"),
    LAKESIDE_RETREAT("lakeside"),
    DOWNTOWN_ROOFTOP("rooftop");

    companion object {
        fun fromId(id: String): ParkId = entries.find { it.id == id } ?: NEIGHBORHOOD_MEADOW
    }
}

data class ParkThemeSpec(
    val id: ParkId,
    val name: String,
    val subtitle: String,
    val unlockStars: Float,
    val unlockCost: Int,
    val thirstRateMultiplier: Float,
    val admissionToleranceMultiplier: Float,
    val landCostMultiplier: Float,
    val litterRateMultiplier: Float,
    val drinkRevenueBonus: Float,
    val grassLight: Color,
    val grassDark: Color,
    val grassBorder: Color,
    val lockedTint: Color,
    val skyDayTop: Color,
    val skyDayBottom: Color,
    val skyGoldenTop: Color,
    val skyGoldenBottom: Color,
    val modifierBadge: String
)

enum class BuildTab(val label: String) {
    PATHS("Paths & Zones"),
    FENCES("Fences"),
    ATTRACTIONS("Attractions"),
    AMENITIES("Amenities"),
    STAFF("Staff"),
    LAND("Land & Parks"),
    FINANCES("Finances")
}

enum class StructureCategory {
    DOG_ATTRACTION,
    OWNER_AMENITY,
    CONCESSION
}

enum class StructureType(
    val id: String,
    val displayName: String,
    val shortName: String,
    val category: StructureCategory,
    val width: Int,
    val height: Int,
    val baseCost: Int,
    val baseCapacity: Int,
    val requiresAttendant: Boolean,
    val isPaidRide: Boolean = false,
    val defaultPrice: Int = 0,
    val minPrice: Int = 0,
    val maxPrice: Int = 0,
    val description: String
) {
    WATER_BOWL(
        id = "water_bowl",
        displayName = "Water Bowl & Hydration",
        shortName = "Water Bowl",
        category = StructureCategory.DOG_ATTRACTION,
        width = 1,
        height = 1,
        baseCost = 90,
        baseCapacity = 8,
        requiresAttendant = false,
        description = "Ground-level hydration basin that refreshes multiple pups quickly."
    ),
    AGILITY_RAMP(
        id = "agility_ramp",
        displayName = "Agility A-Frame Ramp",
        shortName = "A-Frame",
        category = StructureCategory.DOG_ATTRACTION,
        width = 2,
        height = 1,
        baseCost = 220,
        baseCapacity = 3,
        requiresAttendant = false,
        description = "Classic climbing ramp that boosts dog fun and park rating."
    ),
    WEAVE_POLES(
        id = "weave_poles",
        displayName = "Agility Weave Poles",
        shortName = "Weave Poles",
        category = StructureCategory.DOG_ATTRACTION,
        width = 2,
        height = 1,
        baseCost = 260,
        baseCapacity = 3,
        requiresAttendant = false,
        description = "Slalom poles for energetic sprints and agility training."
    ),
    BALL_LAUNCHER(
        id = "ball_launcher",
        displayName = "Auto Fetch Ball Launcher",
        shortName = "Ball Launcher",
        category = StructureCategory.DOG_ATTRACTION,
        width = 1,
        height = 1,
        baseCost = 380,
        baseCapacity = 4,
        requiresAttendant = false,
        description = "Launches tennis balls automatically for massive fun boosts."
    ),
    SPLASH_PAD(
        id = "splash_pad",
        displayName = "Interactive Splash Pad",
        shortName = "Splash Pad",
        category = StructureCategory.DOG_ATTRACTION,
        width = 2,
        height = 2,
        baseCost = 550,
        baseCapacity = 8,
        requiresAttendant = false,
        description = "Cooling water jets that skyrocket fun and quench thirst."
    ),
    PUPPY_SLIDE(
        id = "puppy_slide",
        displayName = "Spiral Puppy Slide",
        shortName = "Puppy Slide",
        category = StructureCategory.DOG_ATTRACTION,
        width = 3,
        height = 2,
        baseCost = 480,
        baseCapacity = 6,
        requiresAttendant = true,
        isPaidRide = true,
        defaultPrice = 7,
        minPrice = 2,
        maxPrice = 28,
        description = "Grand twisting slide chute where pups glide visibly down. Needs Attendant & charges tickets."
    ),
    BARK_CAROUSEL(
        id = "bark_carousel",
        displayName = "Bark Carousel",
        shortName = "Bark Carousel",
        category = StructureCategory.DOG_ATTRACTION,
        width = 3,
        height = 3,
        baseCost = 620,
        baseCapacity = 8,
        requiresAttendant = true,
        isPaidRide = true,
        defaultPrice = 9,
        minPrice = 3,
        maxPrice = 32,
        description = "Open-air canine merry-go-round with high canopy & visible pup seats. Needs Attendant."
    ),
    SPLASH_FLUME(
        id = "splash_flume",
        displayName = "Splash Flume Water Slide",
        shortName = "Splash Flume",
        category = StructureCategory.DOG_ATTRACTION,
        width = 3,
        height = 2,
        baseCost = 700,
        baseCapacity = 6,
        requiresAttendant = true,
        isPaidRide = true,
        defaultPrice = 10,
        minPrice = 3,
        maxPrice = 36,
        description = "Wide water-chute plunge slide with floating pup rafts & lagoon. Needs Attendant."
    ),
    PAW_COASTER(
        id = "paw_coaster",
        displayName = "Paw-Coaster Mini Track",
        shortName = "Paw-Coaster",
        category = StructureCategory.DOG_ATTRACTION,
        width = 4,
        height = 3,
        baseCost = 780,
        baseCapacity = 9,
        requiresAttendant = true,
        isPaidRide = true,
        defaultPrice = 12,
        minPrice = 4,
        maxPrice = 40,
        description = "Grand open-track puppy roller coaster with banked hills & multi-pup train. Needs Attendant."
    ),
    BENCH(
        id = "bench",
        displayName = "Bench & Shade Gazebo",
        shortName = "Bench",
        category = StructureCategory.OWNER_AMENITY,
        width = 1,
        height = 1,
        baseCost = 85,
        baseCapacity = 3,
        requiresAttendant = false,
        description = "Restores owner energy and upgrades into lush shaded gazebos."
    ),
    WASTE_STATION(
        id = "waste_station",
        displayName = "Waste Bag & Trash Station",
        shortName = "Waste Bin",
        category = StructureCategory.OWNER_AMENITY,
        width = 1,
        height = 1,
        baseCost = 110,
        baseCapacity = 8,
        requiresAttendant = false,
        description = "Reduces poop & litter buildup within a wide radius."
    ),
    TREAT_STAND(
        id = "treat_stand",
        displayName = "Doggie Treat & Bakery",
        shortName = "Treat Stand",
        category = StructureCategory.CONCESSION,
        width = 1,
        height = 1,
        baseCost = 340,
        baseCapacity = 3,
        requiresAttendant = true,
        defaultPrice = 6,
        minPrice = 2,
        maxPrice = 30,
        description = "Sells gourmet pupcakes and biscuits. Requires an Attendant."
    ),
    COFFEE_CART(
        id = "coffee_cart",
        displayName = "Barista Coffee & Snacks",
        shortName = "Coffee Cart",
        category = StructureCategory.CONCESSION,
        width = 2,
        height = 1,
        baseCost = 440,
        baseCapacity = 4,
        requiresAttendant = true,
        defaultPrice = 7,
        minPrice = 2,
        maxPrice = 35,
        description = "Refreshes thirsty owners with espresso and pastries. Needs Attendant."
    ),
    DOG_WASH(
        id = "dog_wash",
        displayName = "Self-Serve Dog Wash Spa",
        shortName = "Dog Wash",
        category = StructureCategory.CONCESSION,
        width = 2,
        height = 1,
        baseCost = 620,
        baseCapacity = 3,
        requiresAttendant = true,
        defaultPrice = 14,
        minPrice = 5,
        maxPrice = 55,
        description = "High-margin grooming spa that restores dog cleanliness. Needs Attendant."
    );

    companion object {
        fun fromId(id: String): StructureType? = entries.find { it.id == id }
    }
}

enum class StaffRole(
    val id: String,
    val title: String,
    val hireCost: Int,
    val dailyWage: Int,
    val uniformColor: Color,
    val description: String
) {
    CLEANER(
        id = "cleaner",
        title = "Park Ranger",
        hireCost = 200,
        dailyWage = 48,
        uniformColor = Color(0xFF2E7D32),
        description = "Flexible park pro: assign to Repairs, Cleaning, or Floating as needed."
    ),
    SCOOPER(
        id = "scooper",
        title = "Scoop Crew",
        hireCost = 140,
        dailyWage = 26,
        uniformColor = Color(0xFF10B981),
        description = "Dedicated poop & waste specialist with 1.7x faster scooping speed."
    ),
    ATTENDANT(
        id = "attendant",
        title = "Ride & Stall Attendant",
        hireCost = 210,
        dailyWage = 55,
        uniformColor = Color(0xFFD97706),
        description = "Operates Paid Dog Rides, Treat Stands, Coffee Carts, and Dog Wash Spas."
    ),
    TRAINER(
        id = "trainer",
        title = "Dog Trainer",
        hireCost = 290,
        dailyWage = 70,
        uniformColor = Color(0xFF2563EB),
        description = "Patrols paddocks, boosts agility fun, and keeps pups calm & happy."
    );

    companion object {
        fun fromId(id: String): StaffRole = entries.find { it.id == id } ?: CLEANER
    }
}

data class PathTierSpec(
    val tier: Int,
    val name: String,
    val cost: Int,
    val minStars: Float,
    val speedBonus: Float,
    val beautyScore: Float,
    val topColor: Color,
    val accentColor: Color
)

data class FenceTierSpec(
    val tier: Int,
    val name: String,
    val fenceCost: Int,
    val gateCost: Int,
    val minStars: Float,
    val prestige: Float,
    val postColor: Color,
    val railColor: Color
)

object GameCatalog {
    const val WORLD_SIZE = 36
    const val PLOT_SIZE = 12
    const val STARTING_CASH = 1500
    const val REFUND_RATE = 0.60f

    val parkThemes: Map<ParkId, ParkThemeSpec> = mapOf(
        ParkId.NEIGHBORHOOD_MEADOW to ParkThemeSpec(
            id = ParkId.NEIGHBORHOOD_MEADOW,
            name = "Neighborhood Meadow",
            subtitle = "Sunny suburban lawn & welcoming community regulars",
            unlockStars = 0.0f,
            unlockCost = 0,
            thirstRateMultiplier = 1.0f,
            admissionToleranceMultiplier = 1.0f,
            landCostMultiplier = 1.0f,
            litterRateMultiplier = 1.0f,
            drinkRevenueBonus = 1.0f,
            grassLight = Color(0xFF74B85B),
            grassDark = Color(0xFF66AA4F),
            grassBorder = Color(0xFF559340),
            lockedTint = Color(0xFF3E6342),
            skyDayTop = Color(0xFF6EC6E8),
            skyDayBottom = Color(0xFFBFE7D2),
            skyGoldenTop = Color(0xFFE07A5F),
            skyGoldenBottom = Color(0xFFF6C28B),
            modifierBadge = "Balanced Meadow • Standard Flow"
        ),
        ParkId.LAKESIDE_RETREAT to ParkThemeSpec(
            id = ParkId.LAKESIDE_RETREAT,
            name = "Lakeside Retreat",
            subtitle = "Warm sandy shores where dogs crave hydration & splash pads",
            unlockStars = 3.0f,
            unlockCost = 18000,
            thirstRateMultiplier = 1.35f,
            admissionToleranceMultiplier = 1.25f,
            landCostMultiplier = 1.35f,
            litterRateMultiplier = 1.05f,
            drinkRevenueBonus = 1.30f,
            grassLight = Color(0xFF91C46C),
            grassDark = Color(0xFFD8C58E),
            grassBorder = Color(0xFFBEA871),
            lockedTint = Color(0xFF47787C),
            skyDayTop = Color(0xFF38BDF8),
            skyDayBottom = Color(0xFFBAE6FD),
            skyGoldenTop = Color(0xFFD96B43),
            skyGoldenBottom = Color(0xFFFDE0A3),
            modifierBadge = "+35% Thirst • +30% Drink & Splash Bonus"
        ),
        ParkId.DOWNTOWN_ROOFTOP to ParkThemeSpec(
            id = ParkId.DOWNTOWN_ROOFTOP,
            name = "Downtown Rooftop Run",
            subtitle = "High-rise skyline turf for affluent city pups",
            unlockStars = 4.5f,
            unlockCost = 65000,
            thirstRateMultiplier = 1.15f,
            admissionToleranceMultiplier = 2.0f,
            landCostMultiplier = 2.0f,
            litterRateMultiplier = 1.60f,
            drinkRevenueBonus = 1.45f,
            grassLight = Color(0xFF5CA678),
            grassDark = Color(0xFF7B8794),
            grassBorder = Color(0xFF52606D),
            lockedTint = Color(0xFF364152),
            skyDayTop = Color(0xFF4B7BEC),
            skyDayBottom = Color(0xFFCBD5E1),
            skyGoldenTop = Color(0xFFC0565B),
            skyGoldenBottom = Color(0xFFF3B58A),
            modifierBadge = "2x Admission & Wealth • 2x Land Cost • High Litter"
        )
    )

    val pathTiers = listOf(
        PathTierSpec(1, "Dirt Trail", 10, 0.0f, 1.08f, 0.3f, Color(0xFFB58E63), Color(0xFF98734B)),
        PathTierSpec(2, "Crushed Gravel", 25, 1.0f, 1.18f, 0.7f, Color(0xFFA8A29E), Color(0xFF78716C)),
        PathTierSpec(3, "Red Brick", 60, 2.0f, 1.28f, 1.2f, Color(0xFFC25E48), Color(0xFF9A3E2D)),
        PathTierSpec(4, "Cobblestone", 130, 3.2f, 1.40f, 1.8f, Color(0xFF8C96A0), Color(0xFF5E6873)),
        PathTierSpec(5, "Heated Marble Plaza", 280, 4.2f, 1.55f, 2.8f, Color(0xFFF1ECE1), Color(0xFFD4AF37))
    )

    val fenceTiers = listOf(
        FenceTierSpec(1, "Chain-Link", 12, 30, 0.0f, 0.3f, Color(0xFF64748B), Color(0xFF94A3B8)),
        FenceTierSpec(2, "Wood Picket", 30, 65, 1.0f, 0.8f, Color(0xFFF3ECE1), Color(0xFFD6C7B2)),
        FenceTierSpec(3, "Split-Rail Timber", 65, 120, 2.2f, 1.4f, Color(0xFF8D5B34), Color(0xFF6E4322)),
        FenceTierSpec(4, "Wrought Iron", 140, 240, 3.4f, 2.2f, Color(0xFF1F2937), Color(0xFF374151)),
        FenceTierSpec(5, "Smart Glass & LED", 300, 480, 4.4f, 3.4f, Color(0xFF0EA5E9), Color(0xFF67E8F9))
    )

    fun structureTierCost(type: StructureType, tier: Int): Int {
        val multipliers = floatArrayOf(1.0f, 2.1f, 4.2f, 8.5f, 16.5f)
        return (type.baseCost * multipliers[(tier - 1).coerceIn(0, 4)]).toInt()
    }

    fun structureUpgradeCost(type: StructureType, currentTier: Int): Int {
        if (currentTier >= 5) return 0
        val nextCost = structureTierCost(type, currentTier + 1)
        return (nextCost * 0.78f).toInt()
    }

    fun structureTierMinStars(tier: Int): Float = when (tier) {
        1 -> 0.0f
        2 -> 1.2f
        3 -> 2.4f
        4 -> 3.5f
        else -> 4.3f
    }

    fun structureTierName(type: StructureType, tier: Int): String = when (type) {
        StructureType.WATER_BOWL -> listOf("Steel Bowl", "Twin Basin", "Stone Fountain", "Filtered Oasis", "Smart Hydro Bar")[tier - 1]
        StructureType.AGILITY_RAMP -> listOf("Pine Ramp", "Painted A-Frame", "Pro Grip Ramp", "Championship Arch", "Holo-Telemetry Ramp")[tier - 1]
        StructureType.WEAVE_POLES -> listOf("PVC Poles", "Striped Slalom", "Spring-Flex Poles", "Stadium Slalom", "Laser-Timed Weave")[tier - 1]
        StructureType.BALL_LAUNCHER -> listOf("Mini Tosser", "Auto-Fetch MkII", "Turbo Cannon", "Smart Tracking Lobber", "Quantum Ball Turret")[tier - 1]
        StructureType.SPLASH_PAD -> listOf("Kiddie Pool", "Sprinkler Pad", "Lagoon Jets", "Resort Waterpark", "Thermal Hydro Dome")[tier - 1]
        StructureType.PUPPY_SLIDE -> listOf("Meadow Slide", "Corkscrew Chute", "Rainbow Spiral", "Turbo Paw Twister", "Aurora Sky Slide")[tier - 1]
        StructureType.BARK_CAROUSEL -> listOf("Garden Spinner", "Canopy Carousel", "Golden Wag-Go-Round", "Grand Paw Pavilion", "Celestial Star Carousel")[tier - 1]
        StructureType.SPLASH_FLUME -> listOf("Puddle Chute", "Rapids Slide", "Lagoon Plunge", "Tidal Wave Flume", "Hydro-Jet Aquacoaster")[tier - 1]
        StructureType.PAW_COASTER -> listOf("Puppy Express", "Zoomie Loop", "Tailspin Coaster", "Bark-Force Racer", "Hyper-Paws Grand Track")[tier - 1]
        StructureType.BENCH -> listOf("Timber Bench", "Umbrella Bench", "Pergola Seat", "Garden Gazebo", "Heated VIP Pavilion")[tier - 1]
        StructureType.WASTE_STATION -> listOf("Bag Post", "Covered Bin", "Odor-Lock Station", "Solar Compactor", "Bio-Clean Smart Hub")[tier - 1]
        StructureType.TREAT_STAND -> listOf("Biscuit Cart", "Pupcake Booth", "Artisan Bakery", "Gourmet Barkery", "Michelin Paw Patisserie")[tier - 1]
        StructureType.COFFEE_CART -> listOf("Drip Coffee Cart", "Espresso Van", "Craft Roastery", "Terrace Cafe", "Skyline Barista Lounge")[tier - 1]
        StructureType.DOG_WASH -> listOf("Tub & Hose", "Suds Booth", "Blow-Dry Station", "Boutique Groomer", "Luxury Canine Spa")[tier - 1]
    }

    fun structureFunBonus(type: StructureType, tier: Int): Float {
        val base = when (type) {
            StructureType.WATER_BOWL -> 10f
            StructureType.AGILITY_RAMP -> 26f
            StructureType.WEAVE_POLES -> 28f
            StructureType.BALL_LAUNCHER -> 34f
            StructureType.SPLASH_PAD -> 42f
            StructureType.PUPPY_SLIDE -> 44f
            StructureType.BARK_CAROUSEL -> 46f
            StructureType.SPLASH_FLUME -> 52f
            StructureType.PAW_COASTER -> 58f
            else -> 12f
        }
        return base * (1f + (tier - 1) * 0.35f)
    }

    fun structureDurabilityFactor(tier: Int): Float = 1f / (1f + (tier - 1) * 0.32f)

    fun structureCapacity(type: StructureType, tier: Int): Int =
        type.baseCapacity + (tier - 1)

    fun staffUpgradeCost(role: StaffRole, currentLevel: Int): Int {
        if (currentLevel >= 5) return 0
        return (role.hireCost * (0.9f + currentLevel * 0.85f)).toInt()
    }

    fun plotUnlockRequirement(ownedCount: Int, parkTheme: ParkThemeSpec): Pair<Int, Float> {
        // Starter is 1 plot; up to 8 expansions (total 9 plots = 36x36)
        val expansionIndex = (ownedCount - 1).coerceIn(0, 7)
        val baseCosts = intArrayOf(1200, 2400, 4200, 6800, 10500, 15500, 22000, 32000)
        val starGates = floatArrayOf(1.0f, 1.6f, 2.2f, 2.8f, 3.3f, 3.8f, 4.2f, 4.6f)
        val cost = (baseCosts[expansionIndex] * parkTheme.landCostMultiplier).toInt()
        return cost to starGates[expansionIndex]
    }

    val dogNames = listOf(
        "Astro", "Juno", "Clover", "Pretzel", "Sprout", "Mango", "Banjo", "Kiwi",
        "Boomer", "Zuzu", "Churro", "Pogo", "Gizmo", "Sunny", "Peaches", "Rascal",
        "Tater", "Indie", "Nimbus", "Pippa", "Bandit", "Roux", "Cricket", "Bubbles",
        "Ozzy", "Fern", "Tango", "Marigold", "Zephyr", "Puddles", "Nacho", "Dash"
    )

    val legacyDogNames = setOf(
        "Buster", "Luna", "Milo", "Daisy", "Cooper", "Bella", "Charlie", "Sadie",
        "Waffles", "Mochi", "Ziggy", "Biscuit", "Noodle", "Rosie", "Otis", "Penny",
        "Barnaby", "Maple", "Scout", "Pippin", "Toby", "Willow", "Finn", "Pepper",
        "Pickles", "Taco", "Cheddar", "Koda", "Bean"
    )

    fun migrateDogName(name: String, seed: Int = 0): String =
        if (name in legacyDogNames) {
            dogNames[kotlin.math.abs(name.hashCode() + seed) % dogNames.size]
        } else {
            name
        }

    val ownerNames = listOf(
        "Amara", "Mateo", "Priya", "Kenji", "Malik", "Sofia", "Mei", "Tariq",
        "Nadia", "Carlos", "Zara", "Devon", "Imani", "Hana", "Kwame", "Elena",
        "Arjun", "Camila", "Yusuf", "Aisha", "Rafael", "Tessa", "Samira", "Diego"
    )

    /** Balanced 8-tone human skin spectrum spanning deep espresso to fair ivory. */
    val humanSkinTones = listOf(
        Color(0xFF4A2918), // Deep Espresso
        Color(0xFF6B3A24), // Rich Mahogany
        Color(0xFF8D5524), // Warm Chestnut
        Color(0xFFA96E42), // Caramel Bronze
        Color(0xFFC68642), // Golden Olive
        Color(0xFFDFAA7B), // Warm Sand
        Color(0xFFF1C27D), // Light Peach
        Color(0xFFFAD7B8)  // Fair Ivory
    )

    val humanHairColors = listOf(
        Color(0xFF141418), // Jet Black
        Color(0xFF2A1B14), // Deep Espresso
        Color(0xFF54331D), // Chestnut Brown
        Color(0xFF7C3418), // Warm Auburn
        Color(0xFFD6A548), // Honey Blonde
        Color(0xFF9CA3AF)  // Silver Gray
    )

    val staffNames = listOf(
        "Amina", "Malik", "Yuki", "Mateo", "Priya", "Kenji", "Imani", "Tariq",
        "Zara", "Rafael", "Hana", "Kwame", "Camila", "Arjun", "Nadia", "Diego",
        "Samira", "Caleb", "Nora", "Felix", "Iris", "Julian", "Mila", "Soren",
        "Theo", "Sienna", "Jasper", "Cora", "Gideon", "Wren", "Micah", "Clara",
        "Hector", "Kendra", "Dante", "Lydia", "Naomi", "Kieran", "Maren", "Freya",
        "Cedric", "Bianca", "Roman", "Phoebe", "Gemma", "Simone", "Ezra", "Jolene",
        "Callum", "Casey", "Morgan", "Riley", "Avery", "Quinn", "Skyler", "Rowan"
    )

    val dogCoatColors = listOf(
        Color(0xFFD99B52), // Golden
        Color(0xFF7B4B2A), // Chocolate
        Color(0xFF2F2F35), // Black Lab
        Color(0xFFEAE2D3), // Cream Poodle
        Color(0xFFC26D3A), // Corgi Orange
        Color(0xFF9CA3AF), // Husky Grey
        Color(0xFFB58057)  // Beagle Tan
    )

    val smallBreeds = listOf(
        "Pembroke Corgi", "French Bulldog", "Mini Dachshund", "Beagle",
        "Pomeranian", "Shiba Inu", "Cavalier Spaniel", "Jack Russell"
    )

    val largeBreeds = listOf(
        "Golden Retriever", "Border Collie", "Siberian Husky", "Labrador",
        "Australian Shepherd", "Bernese Mountain", "German Shepherd", "Samoyed"
    )

    val ownerShirtColors = listOf(
        Color(0xFF3B82F6),
        Color(0xFFEC4899),
        Color(0xFF10B981),
        Color(0xFFF59E0B),
        Color(0xFF8B5CF6),
        Color(0xFFEF4444),
        Color(0xFF14B8A6)
    )
}
