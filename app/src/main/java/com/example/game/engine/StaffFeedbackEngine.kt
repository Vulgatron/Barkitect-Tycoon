package com.example.game.engine

import com.example.game.model.*
import kotlin.math.roundToInt

/**
 * Dedicated Staff Morale & Feedback Engine for Barkitect Tycoon.
 * Completely separate from Guest BarkFeed / visitor thought bubbles:
 * evaluates per-employee pay fairness, morale drift, and real park operational strain
 * (broken rides, litter pile-ups, unmanned stalls) to surface actionable team reports.
 */
object StaffFeedbackEngine {

    /**
     * Smoothly updates an individual employee's live morale toward their pay-fairness
     * target adjusted by current role-specific park workload.
     */
    fun updateStaffMorale(
        staff: StaffEntity,
        park: ParkState,
        brokenCount: Int,
        litterCount: Int,
        unmannedCount: Int,
        dt: Float
    ): StaffEntity {
        val payEval = ParkEconomy.evaluateStaffPay(staff)
        val workloadDelta = when (staff.role) {
            StaffRole.CLEANER -> when {
                brokenCount >= 3 || litterCount >= 9 -> -12f
                brokenCount >= 2 || litterCount >= 6 -> -6f
                brokenCount == 0 && litterCount <= 2 -> +4f
                else -> 0f
            }
            StaffRole.SCOOPER -> when {
                litterCount >= 8 -> -10f
                litterCount >= 5 -> -5f
                litterCount <= 2 -> +4f
                else -> 0f
            }
            StaffRole.ATTENDANT -> when {
                unmannedCount >= 2 -> -8f
                unmannedCount == 1 -> -4f
                else -> +3f
            }
            StaffRole.TRAINER -> when {
                park.paddocks.isNotEmpty() -> +4f
                else -> -2f
            }
        }
        val target = (payEval.targetMorale + workloadDelta).coerceIn(10f, 100f)
        val step = (dt * 0.55f).coerceAtMost(1f)
        val nextMorale = (staff.morale + (target - staff.morale) * step).coerceIn(10f, 100f)
        return staff.copy(morale = nextMorale)
    }

    /**
     * Evaluates the active staff roster for a fresh, actionable StaffFeedbackEntry.
     * Enforces cooldowns so the Staff Feedback board stays informative without spamming.
     */
    fun evaluateStaffFeedback(
        park: ParkState,
        staffList: List<StaffEntity>,
        brokenCount: Int,
        litterCount: Int,
        unmannedCount: Int,
        currentDay: Int,
        nowMs: Long = System.currentTimeMillis(),
        minGapMs: Long = 16_000L
    ): Pair<List<StaffEntity>, StaffFeedbackEntry?> {
        if (staffList.isEmpty()) return staffList to null
        val latestTs = park.staffFeedback.firstOrNull()?.timestampMs ?: 0L
        if (minGapMs > 0L && nowMs - latestTs < minGapMs) {
            return staffList to null
        }

        // Weekly cadence: each individual employee only surfaces feedback once per in-game week (7 days)
        val eligible = staffList.filter { st ->
            st.lastFeedbackDay == 0 || (currentDay - st.lastFeedbackDay) >= ParkBalance.STAFF_FEEDBACK_INTERVAL_DAYS
        }
        if (eligible.isEmpty()) return staffList to null

        var chosenStaff: StaffEntity? = null
        var entry: StaffFeedbackEntry? = null

        // 1. Urgent Pay Fairness alert (highest priority)
        val underpaid = eligible.firstOrNull { ParkEconomy.evaluateStaffPay(it).tier == StaffPayTier.UNDERPAID }
        if (underpaid != null) {
            val eval = ParkEconomy.evaluateStaffPay(underpaid)
            chosenStaff = underpaid
            entry = StaffFeedbackEntry(
                id = "stfb_${currentDay}_${underpaid.id}_${nowMs}",
                staffId = underpaid.id,
                staffName = underpaid.name,
                role = underpaid.role,
                staffLevel = underpaid.level,
                category = StaffFeedbackCategory.PAY,
                sentiment = StaffFeedbackSentiment.URGENT,
                message = "My wage (\$${eval.actualWage}/day) is way below the \$${eval.fairWage}/day fair rate for a Lvl ${underpaid.level} ${underpaid.role.title}. Morale is dropping fast.",
                actionableTip = "Raise ${underpaid.name}'s pay toward \$${eval.fairWage}/day in Team Roster to restore full speed.",
                dayNumber = currentDay,
                timestampMs = nowMs
            )
        }

        // 2. Broken equipment overload (Park Rangers)
        if (entry == null && brokenCount >= 2) {
            val ranger = eligible.firstOrNull { it.role == StaffRole.CLEANER && it.duty != RangerDuty.CLEANING }
            if (ranger != null) {
                chosenStaff = ranger
                entry = StaffFeedbackEntry(
                    id = "stfb_${currentDay}_${ranger.id}_${nowMs}",
                    staffId = ranger.id,
                    staffName = ranger.name,
                    role = ranger.role,
                    staffLevel = ranger.level,
                    category = StaffFeedbackCategory.EQUIPMENT,
                    sentiment = StaffFeedbackSentiment.URGENT,
                    message = "$brokenCount attractions are down at once! I'm sprinting between breakdowns as fast as I can.",
                    actionableTip = "Hire another Park Ranger, set duty to Repairs Only, or trigger an Emergency Repair.",
                    dayNumber = currentDay,
                    timestampMs = nowMs
                )
            }
        }

        // 3. Heavy litter / waste backlog (Scoopers or Cleaning Rangers)
        if (entry == null && litterCount >= 6) {
            val cleaner = eligible.firstOrNull {
                it.role == StaffRole.SCOOPER || (it.role == StaffRole.CLEANER && it.duty != RangerDuty.REPAIRS)
            }
            if (cleaner != null) {
                chosenStaff = cleaner
                entry = StaffFeedbackEntry(
                    id = "stfb_${currentDay}_${cleaner.id}_${nowMs}",
                    staffId = cleaner.id,
                    staffName = cleaner.name,
                    role = cleaner.role,
                    staffLevel = cleaner.level,
                    category = StaffFeedbackCategory.CLEANLINESS,
                    sentiment = StaffFeedbackSentiment.URGENT,
                    message = "Cleanup backlog hit $litterCount messes! Even with non-stop scooping, grass cleanliness is slipping.",
                    actionableTip = "Add Waste Stations near busy paddocks or hire another Scoop Crew member.",
                    dayNumber = currentDay,
                    timestampMs = nowMs
                )
            }
        }

        // 4. Unmanned stalls / rides workload (Attendants)
        if (entry == null && unmannedCount > 0) {
            val attendant = eligible.firstOrNull { it.role == StaffRole.ATTENDANT }
            if (attendant != null) {
                chosenStaff = attendant
                entry = StaffFeedbackEntry(
                    id = "stfb_${currentDay}_${attendant.id}_${nowMs}",
                    staffId = attendant.id,
                    staffName = attendant.name,
                    role = attendant.role,
                    staffLevel = attendant.level,
                    category = StaffFeedbackCategory.WORKLOAD,
                    sentiment = StaffFeedbackSentiment.NOTICE,
                    message = "Guests are walking away from $unmannedCount unmanned ride(s) or stall(s) — I can only cover one counter at a time!",
                    actionableTip = "Hire an extra Ride & Stall Attendant so every counter stays open.",
                    dayNumber = currentDay,
                    timestampMs = nowMs
                )
            }
        }

        // 5. Tight pay notice (below fair benchmark but not severe)
        if (entry == null) {
            val tightPay = eligible.firstOrNull { ParkEconomy.evaluateStaffPay(it).tier == StaffPayTier.TIGHT }
            if (tightPay != null) {
                val eval = ParkEconomy.evaluateStaffPay(tightPay)
                chosenStaff = tightPay
                entry = StaffFeedbackEntry(
                    id = "stfb_${currentDay}_${tightPay.id}_${nowMs}",
                    staffId = tightPay.id,
                    staffName = tightPay.name,
                    role = tightPay.role,
                    staffLevel = tightPay.level,
                    category = StaffFeedbackCategory.PAY,
                    sentiment = StaffFeedbackSentiment.NOTICE,
                    message = "At \$${eval.actualWage}/day, my pay is a little under the \$${eval.fairWage}/day Lvl ${tightPay.level} benchmark.",
                    actionableTip = "Tap Fair (\$${eval.fairWage}) on ${tightPay.name}'s card to lift morale and speed.",
                    dayNumber = currentDay,
                    timestampMs = nowMs
                )
            }
        }

        // 6. Positive pay appreciation or high team morale check-in
        if (entry == null) {
            val generous = eligible.firstOrNull { ParkEconomy.evaluateStaffPay(it).tier == StaffPayTier.GENEROUS }
            if (generous != null) {
                val eval = ParkEconomy.evaluateStaffPay(generous)
                val bonusPct = ((eval.speedMultiplier - 1f) * 100f).roundToInt().coerceAtLeast(5)
                chosenStaff = generous
                entry = StaffFeedbackEntry(
                    id = "stfb_${currentDay}_${generous.id}_${nowMs}",
                    staffId = generous.id,
                    staffName = generous.name,
                    role = generous.role,
                    staffLevel = generous.level,
                    category = StaffFeedbackCategory.PAY,
                    sentiment = StaffFeedbackSentiment.POSITIVE,
                    message = "Really appreciate the generous \$${eval.actualWage}/day wage! Moving +$bonusPct% faster all shift.",
                    actionableTip = "Generous pay keeps ${generous.name} energized during peak park crowds.",
                    dayNumber = currentDay,
                    timestampMs = nowMs
                )
            }
        }

        if (entry == null) {
            val happy = eligible.firstOrNull { it.morale >= 76f }
            if (happy != null) {
                val msg = when (happy.role) {
                    StaffRole.CLEANER -> "All attractions in my patrol look solid and the turf is staying tidy!"
                    StaffRole.SCOOPER -> "Lawn sweep is caught up — guests and pups have spotless grass to play on."
                    StaffRole.ATTENDANT -> "Lines are moving smoothly and guests are leaving happy with their treats and rides!"
                    StaffRole.TRAINER -> "Pups are responding great to coaching — energy in the paddocks is top-notch!"
                }
                chosenStaff = happy
                entry = StaffFeedbackEntry(
                    id = "stfb_${currentDay}_${happy.id}_${nowMs}",
                    staffId = happy.id,
                    staffName = happy.name,
                    role = happy.role,
                    staffLevel = happy.level,
                    category = StaffFeedbackCategory.MORALE,
                    sentiment = StaffFeedbackSentiment.POSITIVE,
                    message = msg,
                    actionableTip = "Morale is ${happy.morale.roundToInt()}% — fair wages and balanced staffing are paying off.",
                    dayNumber = currentDay,
                    timestampMs = nowMs
                )
            }
        }

        if (chosenStaff == null || entry == null) return staffList to null

        val nextStaff = staffList.map { st ->
            if (st.id == chosenStaff.id) st.copy(lastFeedbackDay = currentDay) else st
        }
        return nextStaff to entry
    }
}
