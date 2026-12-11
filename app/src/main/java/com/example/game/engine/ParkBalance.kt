package com.example.game.engine

/**
 * Centralized, configurable game balance parameters for Barkitect Tycoon (Android authoritative).
 * All economy, pricing, staffing, camera, enforcement, and cleanliness thresholds derive from this single source.
 */
object ParkBalance {
    // Simulation Day & Pacing
    const val DAY_DURATION_SECONDS = 150f
    const val PAYROLL_INSTALLMENTS_PER_DAY = 4
    const val EARLY_PARK_SPAWN_BOOST_MAX_STARS = 3.0f
    const val EARLY_PARK_SPAWN_MULTIPLIER = 1.15f

    // Camera Rotation Speed (additional 20% reduction from 0.175f / 0.50f -> 0.14f / 0.40f)
    const val CAMERA_ORBIT_DRAG_SENSITIVITY = 0.14f
    const val CAMERA_TWIST_ROTATION_SENSITIVITY = 0.40f

    // Calendar, Feedback Cadence & Ban Escalation
    const val DAYS_PER_WEEK = 7
    const val DAYS_PER_MONTH = 30
    const val DAYS_PER_YEAR = 365
    const val STAFF_FEEDBACK_INTERVAL_DAYS = 7 // Individual staff only surface feedback once per in-game week
    const val MIN_BAN_DURATION_DAYS = 7 // Minimum 1-week ban before a banned guest is eligible to appeal
    const val ONE_YEAR_BAN_DAYS = 365 // 1-Year ban sentencing option on 4th+ offense
    const val FOURTH_BAN_THRESHOLD = 4 // Trigger 1-Year vs Lifetime sentencing modal on 4th ban
    const val MAX_MONTHLY_SUMMARIES = 12

    // Gate Admission
    const val MIN_ADMISSION_FEE = 0
    const val MAX_ADMISSION_FEE = 100
    const val DEFAULT_ADMISSION_FEE = 8
    const val ADMISSION_FAIR_BASE = 4f
    const val ADMISSION_FAIR_RATING_WEIGHT = 4.2f
    const val ADMISSION_FAIR_ATTRACTION_WEIGHT = 1.4f
    const val ADMISSION_TURN_AWAY_MULTIPLIER = 1.35f

    // Ride & Concession Valuation
    const val MAX_STRUCTURE_TIER = 5
    const val RIDE_FAIR_TIER_STEP = 0.42f
    const val RIDE_OVERPRICED_MULTIPLIER = 1.48f
    const val CONCESSION_FAIR_TIER_STEP = 0.45f
    const val CONCESSION_OVERPRICED_MULTIPLIER = 1.45f

    // Staff Payroll, Per-Employee Wages & Maintenance Economy
    // Level 1 base wages live in StaffRole (GameCatalog) and remain untouched.
    const val STAFF_WAGE_INCREMENT_PER_LEVEL = 10
    const val STAFF_WAGE_STEP = 2
    const val STAFF_MIN_WAGE_ABSOLUTE = 10
    const val STAFF_MIN_WAGE_RATIO = 0.50f
    const val STAFF_MAX_WAGE_RATIO = 2.00f
    const val STAFF_GENEROUS_PAY_RATIO = 1.15f
    const val STAFF_FAIR_PAY_MIN_RATIO = 0.95f
    const val STAFF_TIGHT_PAY_MIN_RATIO = 0.75f
    const val STAFF_MAX_SPEED_BONUS = 0.20f
    const val STAFF_MAX_SPEED_PENALTY = 0.25f
    const val MAX_STAFF_FEEDBACK_ENTRIES = 35

    const val EMERGENCY_REPAIR_BASE_COST = 15
    const val EMERGENCY_REPAIR_COST_PER_TIER = 12

    // Park Cleanliness & Reviews
    const val CLEANLINESS_PENALTY_PER_LITTER = 6.5f
    const val CLEANLINESS_ALERT_THRESHOLD = 55f
    const val CLEANLINESS_NEGATIVE_REVIEW_THRESHOLD = 78f

    // Repeat Poop Offense Enforcement (Doubles same-day: $15 -> $30 -> ... -> $1,920 cap)
    const val BASE_POOP_FINE = 15
    const val MAX_POOP_FINE = 1920
    const val MAX_POOP_FINE_DOUBLINGS = 7
    const val BAN_STRIKE_THRESHOLD = 4
    const val BAN_WINDOW_DAYS = 7
}
