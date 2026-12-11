package com.example.game.engine

import com.example.game.model.*
import kotlin.math.abs
import kotlin.random.Random

enum class ActionSound {
    PLACE,
    UPGRADE,
    BULLDOZE
}

data class ParkActionResult(
    val franchise: FranchiseState,
    val succeeded: Boolean = true,
    val sound: ActionSound? = null,
    val toast: String? = null,
    val clearInspectorStructureId: String? = null,
    val clearInspectorStaffId: String? = null,
    val clearInspectorAll: Boolean = false
)

/**
 * Pure-Kotlin authoritative gameplay action controller.
 * Keeps BarkitectViewModel lean and makes all economy, pricing, structure, staff,
 * land expansion, and franchise mutations independently unit-testable on the JVM.
 */
object ParkActionController {

    fun setAdmissionFee(franchise: FranchiseState, fee: Int): ParkActionResult {
        val park = franchise.activePark
        val clamped = ParkEconomy.clampAdmissionFee(fee)
        val nextPark = park.copy(admissionFee = clamped)
        return ParkActionResult(
            franchise = franchise.withUpdatedPark(nextPark)
        )
    }

    fun setRideReferencePrice(
        franchise: FranchiseState,
        type: StructureType,
        referencePrice: Int,
        forceExplicitTier5: Boolean = false
    ): ParkActionResult {
        val nextPark = RidePricingEngine.setRideReferencePrice(
            park = franchise.activePark,
            type = type,
            newReferencePrice = referencePrice,
            forceExplicitTier5 = forceExplicitTier5
        )
        return ParkActionResult(franchise = franchise.withUpdatedPark(nextPark))
    }

    fun setConcessionReferencePrice(
        franchise: FranchiseState,
        type: StructureType,
        referencePrice: Int,
        forceExplicitTier5: Boolean = false
    ): ParkActionResult {
        val nextPark = RidePricingEngine.setConcessionReferencePrice(
            park = franchise.activePark,
            type = type,
            newReferencePrice = referencePrice,
            forceExplicitTier5 = forceExplicitTier5
        )
        return ParkActionResult(franchise = franchise.withUpdatedPark(nextPark))
    }

    fun setConcessionPrice(
        franchise: FranchiseState,
        type: StructureType,
        price: Int
    ): ParkActionResult = setConcessionReferencePrice(franchise, type, price)

    /**
     * Routes price edits from the Structure Inspector through the centralized pricing engine:
     * - Paid rides and concessions update that type's reference price and sync all Tier 1..5 copies proportionally.
     */
    fun setStructurePriceFromInspector(
        franchise: FranchiseState,
        structureId: String,
        price: Int
    ): ParkActionResult {
        val park = franchise.activePark
        val target = park.structures.firstOrNull { it.id == structureId }
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        return when {
            target.type.isPaidRide -> setRideReferencePrice(franchise, target.type, price)
            target.type.category == StructureCategory.CONCESSION -> setConcessionReferencePrice(franchise, target.type, price)
            else -> {
                val clamped = price.coerceIn(target.type.minPrice, target.type.maxPrice)
                val nextPark = park.copy(
                    structures = park.structures.map { s ->
                        if (s.id == structureId) s.copy(customPrice = clamped) else s
                    }
                )
                ParkActionResult(franchise = franchise.withUpdatedPark(nextPark))
            }
        }
    }

    fun canPlaceStructure(
        park: ParkState,
        type: StructureType,
        anchor: GridCoord,
        rotation: Int,
        ignoreStructureId: String? = null
    ): Boolean {
        val probe = PlacedStructure("probe", type, anchor.x, anchor.y, rotation, 1)
        for (t in probe.occupiedTiles()) {
            if (!park.isTileOwned(t)) return false
            if (t == park.entranceTile) return false
            val clash = park.structures.any { it.id != ignoreStructureId && t in it.occupiedTiles() }
            if (clash) return false
        }
        return true
    }

    fun placeStructure(
        franchise: FranchiseState,
        tile: GridCoord,
        type: StructureType,
        tier: Int,
        rotation: Int,
        idGenerator: () -> String = { "str_${System.nanoTime()}" }
    ): ParkActionResult {
        val park = franchise.activePark
        val clampedTier = tier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER)
        val minStars = GameCatalog.structureTierMinStars(clampedTier)
        if (park.rating < minStars) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Requires ${minStars}★ rating for Tier $clampedTier."
            )
        }
        if (!canPlaceStructure(park, type, tile, rotation, ignoreStructureId = null)) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Blocked! Place on clear owned tiles away from the entrance gate."
            )
        }
        val cost = GameCatalog.structureTierCost(type, clampedTier)
        if (franchise.cash < cost) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Insufficient funds! Need \$$cost."
            )
        }

        val initialPrice = RidePricingEngine.priceForNewStructure(park, type, clampedTier)
        val newStruct = PlacedStructure(
            id = idGenerator(),
            type = type,
            x = tile.x,
            y = tile.y,
            rotation = rotation,
            tier = clampedTier,
            customPrice = initialPrice
        )
        val updatedFinances = park.finances
            .copy(todayConstruction = park.finances.todayConstruction + cost)
            .appendLog(
                FinanceLogEntry(
                    id = "fin_${System.nanoTime()}",
                    day = franchise.dayNumber,
                    category = FinanceLogCategory.CONSTRUCTION,
                    title = "Built ${type.shortName}",
                    detail = "Tier $clampedTier ${GameCatalog.structureTierName(type, clampedTier)}",
                    amount = -cost
                )
            )
        val parkWithStruct = park.copy(
            structures = park.structures + newStruct,
            finances = updatedFinances
        )
        val syncedPark = RidePricingEngine.onStructureAddedOrUpgraded(parkWithStruct, type, clampedTier)
        var nextOnb = franchise.onboardingStep
        if (nextOnb <= 3 && type == StructureType.WATER_BOWL) nextOnb = 4
        else if (nextOnb <= 5 && type.category == StructureCategory.DOG_ATTRACTION && type != StructureType.WATER_BOWL) nextOnb = 6

        return ParkActionResult(
            franchise = franchise.copy(
                cash = franchise.cash - cost,
                parks = franchise.parks + (park.parkId to syncedPark),
                onboardingStep = nextOnb
            ),
            succeeded = true,
            sound = ActionSound.PLACE
        )
    }

    fun upgradeStructure(franchise: FranchiseState, structureId: String): ParkActionResult {
        val park = franchise.activePark
        val s = park.structures.firstOrNull { it.id == structureId }
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        if (s.tier >= ParkBalance.MAX_STRUCTURE_TIER) {
            return ParkActionResult(franchise = franchise, succeeded = false)
        }
        val nextTier = s.tier + 1
        val minStars = GameCatalog.structureTierMinStars(nextTier)
        if (park.rating < minStars) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Unlock Tier $nextTier at ${minStars}★ rating!"
            )
        }
        val cost = GameCatalog.structureUpgradeCost(s.type, s.tier)
        if (franchise.cash < cost) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Need \$$cost to upgrade to Tier $nextTier."
            )
        }

        val updatedFinances = park.finances
            .copy(todayConstruction = park.finances.todayConstruction + cost)
            .appendLog(
                FinanceLogEntry(
                    id = "fin_${System.nanoTime()}",
                    day = franchise.dayNumber,
                    category = FinanceLogCategory.CONSTRUCTION,
                    title = "Upgraded ${s.type.shortName}",
                    detail = "Tier ${s.tier} → Tier $nextTier",
                    amount = -cost
                )
            )
        val upgradedPark = park.copy(
            structures = park.structures.map { item ->
                if (item.id == structureId) item.copy(tier = nextTier, condition = 100f, isBroken = false) else item
            },
            finances = updatedFinances
        )
        val syncedPark = RidePricingEngine.onStructureAddedOrUpgraded(upgradedPark, s.type, nextTier)
        return ParkActionResult(
            franchise = franchise.copy(
                cash = franchise.cash - cost,
                parks = franchise.parks + (park.parkId to syncedPark)
            ),
            succeeded = true,
            sound = ActionSound.UPGRADE,
            toast = "Upgraded to Tier $nextTier ${GameCatalog.structureTierName(s.type, nextTier)}!"
        )
    }

    fun repairStructureManual(franchise: FranchiseState, structureId: String): ParkActionResult {
        val park = franchise.activePark
        val s = park.structures.firstOrNull { it.id == structureId }
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        val repairCost = ParkEconomy.emergencyRepairCost(s.tier)
        if (franchise.cash < repairCost) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Need \$$repairCost for emergency repair."
            )
        }
        val updatedFinances = park.finances
            .copy(
                todayMaintenance = park.finances.todayMaintenance + repairCost,
                monthlyMaintenance = park.finances.monthlyMaintenance + repairCost
            )
            .appendLog(
                FinanceLogEntry(
                    id = "fin_${System.nanoTime()}",
                    day = franchise.dayNumber,
                    category = FinanceLogCategory.MAINTENANCE,
                    title = "Emergency Repair",
                    detail = "${s.type.shortName} (Tier ${s.tier})",
                    amount = -repairCost
                )
            )
        val nextPark = park.copy(
            structures = park.structures.map { item ->
                if (item.id == structureId) item.copy(condition = 100f, isBroken = false) else item
            },
            finances = updatedFinances
        )
        return ParkActionResult(
            franchise = franchise.copy(
                cash = franchise.cash - repairCost,
                parks = franchise.parks + (park.parkId to nextPark)
            ),
            succeeded = true,
            sound = ActionSound.UPGRADE,
            toast = "Repaired ${s.type.shortName}!"
        )
    }

    /**
     * Sells a placed structure for 60% refund while intentionally preserving ridePricePolicies
     * and concessionPrices so remaining structures never suffer unexpected price jumps.
     */
    fun sellStructure(franchise: FranchiseState, structureId: String): ParkActionResult {
        val park = franchise.activePark
        val s = park.structures.firstOrNull { it.id == structureId }
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        val refund = ParkEconomy.structureSellRefund(s.type, s.tier)
        val nextPark = park.copy(
            structures = park.structures.filterNot { it.id == structureId },
            finances = park.finances.appendLog(
                FinanceLogEntry(
                    id = "fin_${System.nanoTime()}",
                    day = franchise.dayNumber,
                    category = FinanceLogCategory.CONSTRUCTION,
                    title = "Sold ${s.type.shortName}",
                    detail = "60% Tier ${s.tier} refund",
                    amount = refund
                )
            )
        )
        return ParkActionResult(
            franchise = franchise.copy(
                cash = franchise.cash + refund,
                parks = franchise.parks + (park.parkId to nextPark)
            ),
            succeeded = true,
            sound = ActionSound.BULLDOZE,
            toast = "Sold ${s.type.shortName} for +\$$refund (60% refund).",
            clearInspectorStructureId = structureId
        )
    }

    fun hireStaff(
        franchise: FranchiseState,
        role: StaffRole,
        rng: Random = Random.Default
    ): ParkActionResult {
        if (franchise.cash < role.hireCost) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Need \$${role.hireCost} to hire ${role.title}."
            )
        }
        val park = franchise.activePark
        val existingNames = park.staff.map { it.name }.toSet()
        val availableNames = GameCatalog.staffNames.filterNot { it in existingNames }
        val chosenName = (availableNames.ifEmpty { GameCatalog.staffNames }).random(rng)
        val nav = ParkNavigation.getGrid(park)
        val spawnTile = nav.entranceTile
        val stageTile = nav.entranceStagingTile()
        val initialWaypoints = if (stageTile != spawnTile) listOf(stageTile) else emptyList()
        val wage = ParkEconomy.staffDailyWage(role, level = 1)
        val staff = StaffEntity(
            id = "stf_${System.nanoTime()}",
            name = chosenName,
            role = role,
            level = 1,
            duty = RangerDuty.FLOATING,
            fx = spawnTile.x + 0.5f,
            fy = spawnTile.y + 0.5f,
            targetFx = stageTile.x + 0.5f,
            targetFy = stageTile.y + 0.5f,
            pathWaypoints = initialWaypoints,
            skinToneIndex = rng.nextInt(GameCatalog.humanSkinTones.size),
            hairStyleIndex = rng.nextInt(5)
        )
        val nextPark = park.copy(
            staff = park.staff + staff,
            finances = park.finances.appendLog(
                FinanceLogEntry(
                    id = "fin_${System.nanoTime()}",
                    day = franchise.dayNumber,
                    category = FinanceLogCategory.STAFF_HIRE,
                    title = "Hired ${staff.name}",
                    detail = "${role.title} (\$$wage/day)",
                    amount = -role.hireCost
                )
            )
        )
        val nextOnb = if (franchise.onboardingStep <= 6) 7 else franchise.onboardingStep
        return ParkActionResult(
            franchise = franchise.copy(
                cash = franchise.cash - role.hireCost,
                parks = franchise.parks + (park.parkId to nextPark),
                onboardingStep = nextOnb
            ),
            succeeded = true,
            sound = ActionSound.UPGRADE,
            toast = "Hired ${staff.name} (${role.title})!"
        )
    }

    fun setRangerDuty(franchise: FranchiseState, staffId: String, duty: RangerDuty): ParkActionResult {
        val park = franchise.activePark
        val staff = park.staff.firstOrNull { it.id == staffId && it.role == StaffRole.CLEANER }
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        val nextPark = park.copy(
            staff = park.staff.map { s ->
                if (s.id == staffId && s.role == StaffRole.CLEANER) s.copy(duty = duty, targetId = null) else s
            }
        )
        return ParkActionResult(
            franchise = franchise.withUpdatedPark(nextPark),
            succeeded = true,
            sound = ActionSound.PLACE,
            toast = "${staff.name} assigned to ${duty.label}."
        )
    }

    fun upgradeStaff(franchise: FranchiseState, staffId: String): ParkActionResult {
        val park = franchise.activePark
        val staff = park.staff.firstOrNull { it.id == staffId }
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        if (staff.level >= ParkBalance.MAX_STRUCTURE_TIER) {
            return ParkActionResult(franchise = franchise, succeeded = false)
        }
        val cost = GameCatalog.staffUpgradeCost(staff.role, staff.level)
        if (franchise.cash < cost) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Need \$$cost to train ${staff.name} to Level ${staff.level + 1}."
            )
        }
        val nextLevel = staff.level + 1
        val newFairWage = ParkEconomy.fairStaffDailyWage(staff.role, nextLevel)
        val effectiveNewWage = staff.customDailyWage?.let {
            ParkEconomy.clampStaffDailyWage(staff.role, nextLevel, it)
        } ?: newFairWage
        val nextPark = park.copy(
            staff = park.staff.map { s ->
                if (s.id == staffId) {
                    s.copy(
                        level = nextLevel,
                        customDailyWage = s.customDailyWage?.let { ParkEconomy.clampStaffDailyWage(s.role, nextLevel, it) }
                    )
                } else s
            },
            finances = park.finances.appendLog(
                FinanceLogEntry(
                    id = "fin_${System.nanoTime()}",
                    day = franchise.dayNumber,
                    category = FinanceLogCategory.STAFF_HIRE,
                    title = "Trained ${staff.name}",
                    detail = "${staff.role.title} → Lvl $nextLevel (\$$effectiveNewWage/day)",
                    amount = -cost
                )
            )
        )
        return ParkActionResult(
            franchise = franchise.copy(
                cash = franchise.cash - cost,
                parks = franchise.parks + (park.parkId to nextPark)
            ),
            succeeded = true,
            sound = ActionSound.UPGRADE,
            toast = "${staff.name} trained to Level $nextLevel! Fair wage is \$$newFairWage/day."
        )
    }

    fun setStaffDailyWage(
        franchise: FranchiseState,
        staffId: String,
        newDailyWage: Int
    ): ParkActionResult {
        val park = franchise.activePark
        val staff = park.staff.firstOrNull { it.id == staffId }
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        val clamped = ParkEconomy.clampStaffDailyWage(staff.role, staff.level, newDailyWage)
        val updatedStaff = staff.copy(customDailyWage = clamped)
        val payEval = ParkEconomy.evaluateStaffPay(updatedStaff)
        // Immediate gentle morale reaction toward the new pay tier
        val nudgedMorale = (staff.morale + (payEval.targetMorale - staff.morale) * 0.25f).coerceIn(10f, 100f)
        val reactionThought = when (payEval.tier) {
            StaffPayTier.GENEROUS -> "Thanks for the generous \$$clamped/day wage — feeling energized!"
            StaffPayTier.FAIR -> "Fair pay at \$$clamped/day — happy to keep the park running!"
            StaffPayTier.TIGHT -> "Wage trimmed to \$$clamped/day (fair ~\$${payEval.fairWage}) — feeling stretched."
            StaffPayTier.UNDERPAID -> "Pay cut to \$$clamped/day is rough (fair ~\$${payEval.fairWage})!"
        }
        val finalStaff = updatedStaff.copy(
            morale = nudgedMorale,
            thoughts = (listOf(reactionThought) + staff.thoughts).take(5)
        )
        val nextPark = park.copy(
            staff = park.staff.map { s -> if (s.id == staffId) finalStaff else s }
        )
        return ParkActionResult(
            franchise = franchise.withUpdatedPark(nextPark),
            succeeded = true
        )
    }

    fun resetStaffWageToFair(franchise: FranchiseState, staffId: String): ParkActionResult {
        val park = franchise.activePark
        val staff = park.staff.firstOrNull { it.id == staffId }
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        val fairWage = ParkEconomy.fairStaffDailyWage(staff.role, staff.level)
        val updatedStaff = staff.copy(
            customDailyWage = null,
            morale = maxOf(staff.morale, 78f),
            thoughts = (listOf("Back at fair pay (\$$fairWage/day) — ready to give 100%!") + staff.thoughts).take(5)
        )
        val nextPark = park.copy(
            staff = park.staff.map { s -> if (s.id == staffId) updatedStaff else s }
        )
        return ParkActionResult(
            franchise = franchise.withUpdatedPark(nextPark),
            succeeded = true,
            toast = "${staff.name}'s wage set to fair rate (\$$fairWage/day)."
        )
    }

    fun markStaffFeedbackRead(franchise: FranchiseState): ParkActionResult {
        val park = franchise.activePark
        if (park.unreadStaffFeedbackCount == 0) {
            return ParkActionResult(franchise = franchise, succeeded = true)
        }
        val nextPark = park.copy(unreadStaffFeedbackCount = 0)
        return ParkActionResult(
            franchise = franchise.withUpdatedPark(nextPark),
            succeeded = true
        )
    }

    fun fireStaff(franchise: FranchiseState, staffId: String): ParkActionResult {
        val park = franchise.activePark
        val nextPark = park.copy(staff = park.staff.filterNot { it.id == staffId })
        return ParkActionResult(
            franchise = franchise.withUpdatedPark(nextPark),
            succeeded = true,
            sound = ActionSound.BULLDOZE,
            clearInspectorStaffId = staffId
        )
    }

    fun isPlotAdjacent(park: ParkState, target: PlotCoord): Boolean =
        target !in park.ownedPlots && park.ownedPlots.any { abs(it.px - target.px) + abs(it.py - target.py) == 1 }

    fun buyAdjacentPlot(franchise: FranchiseState, plot: PlotCoord): ParkActionResult {
        val park = franchise.activePark
        if (!isPlotAdjacent(park, plot)) {
            return ParkActionResult(franchise = franchise, succeeded = false)
        }
        val theme = GameCatalog.parkThemes[park.parkId]
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        val (cost, minStars) = GameCatalog.plotUnlockRequirement(park.ownedPlots.size, theme)
        if (park.rating < minStars) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Need ${minStars}★ Park Rating to expand land!"
            )
        }
        if (franchise.cash < cost) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Need \$$cost to purchase this 12×12 expansion plot."
            )
        }
        val nextPlots = park.ownedPlots + plot
        val nextPaddocks = PaddockDetector.detectPaddocks(nextPlots, park.fences, park.paddocks)
        val nextPark = park.copy(
            ownedPlots = nextPlots,
            paddocks = nextPaddocks,
            finances = park.finances.appendLog(
                FinanceLogEntry(
                    id = "fin_${System.nanoTime()}",
                    day = franchise.dayNumber,
                    category = FinanceLogCategory.LAND,
                    title = "Land Expansion",
                    detail = "Plot (${plot.px},${plot.py}) • 12×12 tiles",
                    amount = -cost
                )
            )
        )
        return ParkActionResult(
            franchise = franchise.copy(
                cash = franchise.cash - cost,
                parks = franchise.parks + (park.parkId to nextPark)
            ),
            succeeded = true,
            sound = ActionSound.UPGRADE,
            toast = "Expanded park land by 12×12 tiles!"
        )
    }

    fun selectOrUnlockPark(franchise: FranchiseState, parkId: ParkId): ParkActionResult {
        val target = franchise.parks[parkId]
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        if (target.unlocked) {
            return ParkActionResult(
                franchise = franchise.copy(activeParkId = parkId),
                succeeded = true,
                sound = ActionSound.PLACE,
                clearInspectorAll = true
            )
        }
        val spec = GameCatalog.parkThemes[parkId]
            ?: return ParkActionResult(franchise = franchise, succeeded = false)
        if (franchise.highestRating < spec.unlockStars) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Reach ${spec.unlockStars}★ in an existing park to unlock ${spec.name}."
            )
        }
        if (franchise.cash < spec.unlockCost) {
            return ParkActionResult(
                franchise = franchise,
                succeeded = false,
                toast = "Need \$${spec.unlockCost} franchise cash to open ${spec.name}."
            )
        }
        val unlockedPark = target.copy(unlocked = true)
        return ParkActionResult(
            franchise = franchise.copy(
                cash = franchise.cash - spec.unlockCost,
                activeParkId = parkId,
                parks = franchise.parks + (parkId to unlockedPark)
            ),
            succeeded = true,
            sound = ActionSound.UPGRADE,
            toast = "Opened ${spec.name}! Your previous park continues earning in the background.",
            clearInspectorAll = true
        )
    }

    private fun FranchiseState.withUpdatedPark(nextPark: ParkState): FranchiseState =
        copy(parks = parks + (nextPark.parkId to nextPark))
}
