package com.example.game.engine

import com.example.game.model.*
import kotlin.math.roundToInt

data class RidePricingBreakdown(
    val type: StructureType,
    val ownedCount: Int,
    val highestOwnedTier: Int,
    val ownedTiers: Set<Int>,
    val referenceTier: Int,
    val referencePrice: Int,
    val explicitTier5: Boolean,
    val minReferencePrice: Int,
    val maxReferencePrice: Int,
    val tierPrices: Map<Int, Int>
)

data class ConcessionPricingRow(
    val type: StructureType,
    val ownedCount: Int,
    val price: Int,
    val minPrice: Int,
    val maxPrice: Int
)

/**
 * Authoritative automatic tier-based proportional pricing engine for BOTH Paid Rides AND Concessions.
 *
 * Guarantees:
 * - Identical ride or concession type + identical tier ALWAYS share the exact same price.
 * - Proportional whole-dollar scaling: round(referencePrice * (targetTier / referenceTier)), min $1 unless ref is $0.
 * - Reference tier is the highest owned tier for that type, or Tier 5 once an explicit Tier-5 price is set.
 * - Editing any ride or concession price (Prices tab or Inspector) updates that type's reference price and syncs all copies.
 * - Adding/upgrading syncs automatically; removing a structure preserves pricing without unexpected jumps.
 * - Legacy saves with flat concessionPrices seamlessly migrate into proportional tier policies.
 */
object RidePricingEngine {

    val paidRideTypes: List<StructureType> = StructureType.entries.filter { it.isPaidRide }
    val concessionTypes: List<StructureType> = StructureType.entries.filter { it.category == StructureCategory.CONCESSION }

    fun supportsTierPricing(type: StructureType): Boolean =
        type.isPaidRide || type.category == StructureCategory.CONCESSION

    fun minReferencePrice(type: StructureType): Int = 0

    fun maxReferencePrice(type: StructureType): Int = when {
        type.isPaidRide -> maxOf(type.maxPrice, 60)
        type.category == StructureCategory.CONCESSION -> maxOf(type.maxPrice, 50)
        else -> type.maxPrice
    }

    fun calculateTierPrice(
        referencePrice: Int,
        targetTier: Int,
        referenceTier: Int
    ): Int {
        val clampedRef = referencePrice.coerceAtLeast(0)
        if (clampedRef == 0) return 0
        val t = targetTier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER)
        val r = referenceTier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER)
        return ((clampedRef.toDouble() * t) / r).roundToInt().coerceAtLeast(1)
    }

    fun highestOwnedTier(structures: List<PlacedStructure>, type: StructureType): Int =
        structures.filter { it.type == type }.maxOfOrNull { it.tier } ?: 0

    fun defaultPolicyFor(
        type: StructureType,
        structures: List<PlacedStructure>,
        legacyFlatPrice: Int? = null
    ): RidePricePolicy {
        val matching = structures.filter { it.type == type }
        val maxTier = matching.maxOfOrNull { it.tier } ?: 1
        val tierStep = if (type.category == StructureCategory.CONCESSION) {
            ParkBalance.CONCESSION_FAIR_TIER_STEP
        } else {
            ParkBalance.RIDE_FAIR_TIER_STEP
        }
        val existingTopPrice = legacyFlatPrice
            ?: matching
                .filter { it.tier == maxTier }
                .maxOfOrNull { it.customPrice }
            ?: (type.defaultPrice * (1f + (maxTier - 1) * tierStep)).roundToInt()
        return RidePricePolicy(
            referencePrice = existingTopPrice.coerceIn(minReferencePrice(type), maxReferencePrice(type)),
            anchorTier = maxTier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER),
            explicitTier5 = maxTier >= ParkBalance.MAX_STRUCTURE_TIER
        )
    }

    fun effectivePolicy(park: ParkState, type: StructureType): RidePricePolicy {
        val existing = when {
            type.isPaidRide -> park.ridePricePolicies[type]
            type.category == StructureCategory.CONCESSION -> park.concessionPricePolicies[type]
            else -> null
        }
        if (existing != null) {
            val maxOwned = highestOwnedTier(park.structures, type)
            val effectiveAnchor = when {
                existing.explicitTier5 -> ParkBalance.MAX_STRUCTURE_TIER
                maxOwned > existing.anchorTier -> maxOwned
                else -> existing.anchorTier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER)
            }
            return existing.copy(
                referencePrice = existing.referencePrice.coerceIn(minReferencePrice(type), maxReferencePrice(type)),
                anchorTier = effectiveAnchor
            )
        }
        val legacyFlat = if (type.category == StructureCategory.CONCESSION) park.concessionPrices[type] else null
        return defaultPolicyFor(type, park.structures, legacyFlatPrice = legacyFlat)
    }

    fun effectiveReferenceTier(park: ParkState, type: StructureType): Int {
        val policy = effectivePolicy(park, type)
        return if (policy.explicitTier5) ParkBalance.MAX_STRUCTURE_TIER else policy.anchorTier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER)
    }

    fun priceForRideTier(park: ParkState, type: StructureType, tier: Int): Int {
        val policy = effectivePolicy(park, type)
        val refTier = if (policy.explicitTier5) ParkBalance.MAX_STRUCTURE_TIER else policy.anchorTier
        return calculateTierPrice(policy.referencePrice, tier, refTier)
    }

    fun priceForConcessionTier(park: ParkState, type: StructureType, tier: Int): Int {
        val policy = effectivePolicy(park, type)
        val refTier = if (policy.explicitTier5) ParkBalance.MAX_STRUCTURE_TIER else policy.anchorTier
        return calculateTierPrice(policy.referencePrice, tier, refTier)
    }

    fun concessionPriceFor(park: ParkState, type: StructureType): Int =
        effectivePolicy(park, type).referencePrice

    fun priceForNewStructure(park: ParkState, type: StructureType, tier: Int): Int = when {
        type.isPaidRide -> priceForRideTier(park, type, tier)
        type.category == StructureCategory.CONCESSION -> priceForConcessionTier(park, type, tier)
        else -> type.defaultPrice
    }

    /**
     * Sets the editable reference price for a paid ride type, automatically computing all Tier 1..5
     * proportional prices and synchronizing every placed ride of that type immediately.
     */
    fun setRideReferencePrice(
        park: ParkState,
        type: StructureType,
        newReferencePrice: Int,
        forceExplicitTier5: Boolean = false
    ): ParkState {
        if (!type.isPaidRide) return park
        val prev = park.ridePricePolicies[type]
        val maxOwned = highestOwnedTier(park.structures, type)
        val explicitT5 = forceExplicitTier5 || prev?.explicitTier5 == true || maxOwned >= ParkBalance.MAX_STRUCTURE_TIER
        val refTier = if (explicitT5) {
            ParkBalance.MAX_STRUCTURE_TIER
        } else {
            maxOwned.coerceAtLeast(1)
        }
        val clamped = newReferencePrice.coerceIn(minReferencePrice(type), maxReferencePrice(type))
        val nextPolicy = RidePricePolicy(
            referencePrice = clamped,
            anchorTier = refTier,
            explicitTier5 = explicitT5
        )
        val nextPolicies = park.ridePricePolicies + (type to nextPolicy)
        val syncedStructures = park.structures.map { s ->
            if (s.type == type) {
                s.copy(customPrice = calculateTierPrice(clamped, s.tier, refTier))
            } else s
        }
        return park.copy(
            ridePricePolicies = nextPolicies,
            structures = syncedStructures
        )
    }

    /**
     * Sets the editable reference price for a concession type, automatically computing all Tier 1..5
     * proportional prices and synchronizing every placed stall of that type immediately.
     */
    fun setConcessionReferencePrice(
        park: ParkState,
        type: StructureType,
        newReferencePrice: Int,
        forceExplicitTier5: Boolean = false
    ): ParkState {
        if (type.category != StructureCategory.CONCESSION) return park
        val prev = park.concessionPricePolicies[type]
        val maxOwned = highestOwnedTier(park.structures, type)
        val explicitT5 = forceExplicitTier5 || prev?.explicitTier5 == true || maxOwned >= ParkBalance.MAX_STRUCTURE_TIER
        val refTier = if (explicitT5) {
            ParkBalance.MAX_STRUCTURE_TIER
        } else {
            maxOwned.coerceAtLeast(1)
        }
        val clamped = newReferencePrice.coerceIn(minReferencePrice(type), maxReferencePrice(type))
        val nextPolicy = RidePricePolicy(
            referencePrice = clamped,
            anchorTier = refTier,
            explicitTier5 = explicitT5
        )
        val nextPolicies = park.concessionPricePolicies + (type to nextPolicy)
        val nextFlatMap = park.concessionPrices + (type to clamped)
        val syncedStructures = park.structures.map { s ->
            if (s.type == type) {
                s.copy(customPrice = calculateTierPrice(clamped, s.tier, refTier))
            } else s
        }
        return park.copy(
            concessionPricePolicies = nextPolicies,
            concessionPrices = nextFlatMap,
            structures = syncedStructures
        )
    }

    /**
     * Backward-compatible alias that updates a concession type's reference price and syncs all tiers.
     */
    fun setConcessionPrice(
        park: ParkState,
        type: StructureType,
        newPrice: Int
    ): ParkState = setConcessionReferencePrice(park, type, newPrice)

    /**
     * Adjusts policies smoothly when a ride or concession is placed or upgraded to a higher tier than previously owned,
     * keeping existing lower tiers stable while stepping the newly unlocked tier up proportionally.
     */
    fun onStructureAddedOrUpgraded(park: ParkState, type: StructureType, newTier: Int): ParkState {
        if (type.isPaidRide) {
            val prev = park.ridePricePolicies[type]
            val nextPolicy = scalePolicyOnNewTier(type, park.structures, prev, newTier, legacyFlat = null)
            return syncAllPrices(park.copy(ridePricePolicies = park.ridePricePolicies + (type to nextPolicy)))
        }
        if (type.category == StructureCategory.CONCESSION) {
            val prev = park.concessionPricePolicies[type]
            val nextPolicy = scalePolicyOnNewTier(type, park.structures, prev, newTier, legacyFlat = park.concessionPrices[type])
            return syncAllPrices(
                park.copy(
                    concessionPricePolicies = park.concessionPricePolicies + (type to nextPolicy),
                    concessionPrices = park.concessionPrices + (type to nextPolicy.referencePrice)
                )
            )
        }
        return park
    }

    private fun scalePolicyOnNewTier(
        type: StructureType,
        structures: List<PlacedStructure>,
        prev: RidePricePolicy?,
        newTier: Int,
        legacyFlat: Int?
    ): RidePricePolicy {
        if (prev == null) {
            return defaultPolicyFor(type, structures, legacyFlatPrice = legacyFlat)
        }
        if (!prev.explicitTier5 && newTier > prev.anchorTier) {
            val scaledRef = if (prev.referencePrice == 0) {
                0
            } else {
                ((prev.referencePrice.toDouble() * newTier) / prev.anchorTier.coerceAtLeast(1))
                    .roundToInt()
                    .coerceIn(1, maxReferencePrice(type))
            }
            return RidePricePolicy(
                referencePrice = scaledRef,
                anchorTier = newTier.coerceIn(1, ParkBalance.MAX_STRUCTURE_TIER),
                explicitTier5 = newTier >= ParkBalance.MAX_STRUCTURE_TIER
            )
        }
        return prev
    }

    /**
     * Reconciles all stored ride policies and concession tier policies against placed structures.
     * - Hydrates missing policies for legacy saves (including migrating flat concessionPrices).
     * - Never discards or resets stored reference prices when structures are removed.
     * - Enforces exact same-type/same-tier price parity across all rides and concession stalls.
     */
    fun syncAllPrices(park: ParkState): ParkState {
        val nextRidePolicies = LinkedHashMap(park.ridePricePolicies)
        val nextConcessionPolicies = LinkedHashMap(park.concessionPricePolicies)
        val nextConcessionPrices = LinkedHashMap(park.concessionPrices)

        // Migrate any legacy flat concessionPrices into tier policies even if stalls were temporarily sold
        for ((type, flatPrice) in park.concessionPrices) {
            if (type.category == StructureCategory.CONCESSION && !nextConcessionPolicies.containsKey(type)) {
                nextConcessionPolicies[type] = defaultPolicyFor(type, park.structures, legacyFlatPrice = flatPrice)
            }
        }

        for (s in park.structures) {
            if (s.type.isPaidRide && !nextRidePolicies.containsKey(s.type)) {
                nextRidePolicies[s.type] = defaultPolicyFor(s.type, park.structures)
            } else if (s.type.category == StructureCategory.CONCESSION && !nextConcessionPolicies.containsKey(s.type)) {
                val policy = defaultPolicyFor(s.type, park.structures, legacyFlatPrice = nextConcessionPrices[s.type])
                nextConcessionPolicies[s.type] = policy
                nextConcessionPrices[s.type] = policy.referencePrice
            }
        }

        // Keep flat concessionPrices mirror in sync with concessionPricePolicies
        for ((type, policy) in nextConcessionPolicies) {
            nextConcessionPrices[type] = policy.referencePrice
        }

        val syncedStructures = park.structures.map { s ->
            when {
                s.type.isPaidRide -> {
                    val policy = nextRidePolicies[s.type] ?: defaultPolicyFor(s.type, park.structures)
                    val refTier = if (policy.explicitTier5) ParkBalance.MAX_STRUCTURE_TIER else policy.anchorTier
                    val exact = calculateTierPrice(policy.referencePrice, s.tier, refTier)
                    if (s.customPrice == exact) s else s.copy(customPrice = exact)
                }
                s.type.category == StructureCategory.CONCESSION -> {
                    val policy = nextConcessionPolicies[s.type] ?: defaultPolicyFor(s.type, park.structures)
                    val refTier = if (policy.explicitTier5) ParkBalance.MAX_STRUCTURE_TIER else policy.anchorTier
                    val exact = calculateTierPrice(policy.referencePrice, s.tier, refTier)
                    if (s.customPrice == exact) s else s.copy(customPrice = exact)
                }
                else -> s
            }
        }

        return park.copy(
            ridePricePolicies = nextRidePolicies,
            concessionPricePolicies = nextConcessionPolicies,
            concessionPrices = nextConcessionPrices,
            structures = syncedStructures
        )
    }

    fun ownedRideBreakdowns(park: ParkState): List<RidePricingBreakdown> =
        buildBreakdowns(park, paidRideTypes)

    fun ownedConcessionBreakdowns(park: ParkState): List<RidePricingBreakdown> =
        buildBreakdowns(park, concessionTypes)

    private fun buildBreakdowns(park: ParkState, types: List<StructureType>): List<RidePricingBreakdown> =
        types.mapNotNull { type ->
            val owned = park.structures.filter { it.type == type }
            if (owned.isEmpty()) return@mapNotNull null
            val policy = effectivePolicy(park, type)
            val refTier = if (policy.explicitTier5) ParkBalance.MAX_STRUCTURE_TIER else policy.anchorTier
            val maxOwned = owned.maxOf { it.tier }
            val tierMap = LinkedHashMap<Int, Int>(5)
            for (t in 1..ParkBalance.MAX_STRUCTURE_TIER) {
                tierMap[t] = calculateTierPrice(policy.referencePrice, t, refTier)
            }
            RidePricingBreakdown(
                type = type,
                ownedCount = owned.size,
                highestOwnedTier = maxOwned,
                ownedTiers = owned.mapTo(HashSet()) { it.tier },
                referenceTier = refTier,
                referencePrice = policy.referencePrice,
                explicitTier5 = policy.explicitTier5,
                minReferencePrice = minReferencePrice(type),
                maxReferencePrice = maxReferencePrice(type),
                tierPrices = tierMap
            )
        }

    fun ownedConcessionRows(park: ParkState): List<ConcessionPricingRow> =
        concessionTypes.mapNotNull { type ->
            val owned = park.structures.filter { it.type == type }
            if (owned.isEmpty()) return@mapNotNull null
            ConcessionPricingRow(
                type = type,
                ownedCount = owned.size,
                price = concessionPriceFor(park, type),
                minPrice = minReferencePrice(type),
                maxPrice = maxReferencePrice(type)
            )
        }
}
