package com.example.game.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.game.engine.ParkBalance
import com.example.game.engine.ParkEconomy
import com.example.game.engine.RidePricingEngine
import com.example.game.engine.StaffPayTier
import com.example.game.engine.ValueRating
import com.example.game.model.*
import com.example.ui.theme.*
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun InspectorCard(
    target: InspectorTarget,
    park: ParkState,
    franchiseCash: Int,
    onClose: () -> Unit,
    onUpgradeStructure: (String) -> Unit,
    onRepairStructure: (String) -> Unit,
    onRelocateStructure: (String) -> Unit,
    onSellStructure: (String) -> Unit,
    onSetStructurePrice: (String, Int) -> Unit,
    onSetPaddockRule: (String, PaddockRule) -> Unit,
    onUpgradeStaff: (String) -> Unit,
    onSetRangerDuty: (String, RangerDuty) -> Unit,
    onSetStaffWage: (String, Int) -> Unit,
    onResetStaffWage: (String) -> Unit,
    onFireStaff: (String) -> Unit,
    onSetAdmissionFee: (Int) -> Unit,
    onRelocateEntranceGate: () -> Unit,
    onFocusVisitor: (String) -> Unit,
    onOpenPhotoMode: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = HudCardDark,
        shape = RoundedCornerShape(16.dp),
        shadowElevation = 12.dp,
        modifier = modifier
            .width(268.dp)
            .heightIn(max = 310.dp)
            .border(1.5.dp, HudBorder, RoundedCornerShape(16.dp))
            .testTag("inspector_card")
    ) {
        Column(
            modifier = Modifier
                .padding(12.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            when (target) {
                is InspectorTarget.Structure -> {
                    val s = park.structures.firstOrNull { it.id == target.structureId } ?: return@Column
                    StructureInspectorContent(
                        s = s,
                        park = park,
                        cash = franchiseCash,
                        onClose = onClose,
                        onUpgrade = { onUpgradeStructure(s.id) },
                        onRepair = { onRepairStructure(s.id) },
                        onRelocate = { onRelocateStructure(s.id) },
                        onSell = { onSellStructure(s.id) },
                        onSetPrice = { onSetStructurePrice(s.id, it) }
                    )
                }
                is InspectorTarget.Visitor -> {
                    val v = park.visitors.firstOrNull { it.id == target.visitorId } ?: return@Column
                    VisitorInspectorContent(
                        v = v,
                        onClose = onClose,
                        onFocus = { onFocusVisitor(v.id) },
                        onSnapPhoto = {
                            onFocusVisitor(v.id)
                            onOpenPhotoMode()
                        }
                    )
                }
                is InspectorTarget.Staff -> {
                    val st = park.staff.firstOrNull { it.id == target.staffId } ?: return@Column
                    StaffInspectorContent(
                        st = st,
                        cash = franchiseCash,
                        onClose = onClose,
                        onUpgrade = { onUpgradeStaff(st.id) },
                        onSetDuty = { duty -> onSetRangerDuty(st.id, duty) },
                        onSetWage = { wage -> onSetStaffWage(st.id, wage) },
                        onResetWage = { onResetStaffWage(st.id) },
                        onFire = { onFireStaff(st.id) }
                    )
                }
                is InspectorTarget.Paddock -> {
                    val p = park.paddocks.firstOrNull { it.id == target.paddockId } ?: return@Column
                    PaddockInspectorContent(p, onClose) { rule -> onSetPaddockRule(p.id, rule) }
                }
                InspectorTarget.EntranceGate -> {
                    EntranceInspectorContent(park, onClose, onSetAdmissionFee, onRelocateEntranceGate)
                }
            }
        }
    }
}

@Composable
private fun InspectorHeader(title: String, subtitle: String, onClose: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = HudTextPrimary, maxLines = 1)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = WarmGold, maxLines = 1)
        }
        IconButton(
            onClick = onClose,
            modifier = Modifier
                .size(28.dp)
                .clip(CircleShape)
                .background(ForestSurface)
                .testTag("close_inspector_button")
        ) {
            Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.cd_close_inspector), tint = HudTextPrimary, modifier = Modifier.size(16.dp))
        }
    }
}

@Composable
private fun StructureInspectorContent(
    s: PlacedStructure,
    park: ParkState,
    cash: Int,
    onClose: () -> Unit,
    onUpgrade: () -> Unit,
    onRepair: () -> Unit,
    onRelocate: () -> Unit,
    onSell: () -> Unit,
    onSetPrice: (Int) -> Unit
) {
    val tierTitle = GameCatalog.structureTierName(s.type, s.tier)
    InspectorHeader(
        title = "${s.type.shortName} • Tier ${s.tier}",
        subtitle = tierTitle,
        onClose = onClose
    )

    // Condition & Status Bar
    StatMeter(
        label = if (s.isBroken) "BROKEN! Needs Repair" else "Condition",
        value = s.condition / 100f,
        color = when {
            s.isBroken -> CoralAlert
            s.condition < 45f -> WarmGold
            else -> MeadowAccent
        }
    )

    val isBlocked = s.id in park.blockedStructureIds
    if (isBlocked) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(WarmGold.copy(alpha = 0.16f))
                .border(1.dp, WarmGold.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                .padding(horizontal = 8.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(
                Icons.Filled.Block,
                contentDescription = "Blocked access",
                tint = WarmGold,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = "Blocked! Add a fence gate or clear an adjacent tile so guests can reach it.",
                style = MaterialTheme.typography.labelSmall,
                color = WarmGold
            )
        }
    }

    if (s.type.requiresAttendant) {
        val manned = s.assignedAttendantId != null
        Text(
            text = when {
                manned && s.type.isPaidRide -> "Operated by Ride & Stall Attendant"
                manned -> "Staffed by Ride & Stall Attendant"
                s.type.isPaidRide -> "UNMANNED — Hire an Attendant in Staff to open this ride!"
                else -> "UNMANNED — Hire an Attendant in Staff to sell!"
            },
            style = MaterialTheme.typography.labelSmall,
            color = if (manned) CashGreen else WarmGold
        )
    }

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(if (s.type.isPaidRide) "Rides: ${s.usesCount}" else "Uses: ${s.usesCount}", style = MaterialTheme.typography.bodySmall, color = HudTextSecondary)
        if (s.type.requiresAttendant) {
            Text(
                text = if (s.type.isPaidRide) "Tickets: \$${s.totalRevenue}" else "Revenue: \$${s.totalRevenue}",
                style = MaterialTheme.typography.labelMedium,
                color = CashGreen
            )
        }
    }

    // Tier-Synced Ride Ticket & Concession Reference Price Slider + Actionable Value Feedback
    if (s.type.requiresAttendant) {
        val policy = RidePricingEngine.effectivePolicy(park, s.type)
        val refTier = RidePricingEngine.effectiveReferenceTier(park, s.type)
        val minRef = RidePricingEngine.minReferencePrice(s.type)
        val maxRef = RidePricingEngine.maxReferencePrice(s.type)
        val valueFeedback = if (s.type.isPaidRide) {
            ParkEconomy.evaluateRideValue(park, s.type, s.tier, s.customPrice)
        } else {
            ParkEconomy.evaluateConcessionValue(park, s.type, s.tier, s.customPrice)
        }
        val ratingColor = inspectorValueColor(valueFeedback.rating)
        val itemNoun = if (s.type.isPaidRide) "Ticket" else "Price"

        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(
                    text = "Tier ${s.tier} $itemNoun (Synced)",
                    style = MaterialTheme.typography.labelSmall,
                    color = HudTextSecondary
                )
                Text("\$${s.customPrice}", style = MaterialTheme.typography.labelMedium, color = CashGreen, fontWeight = FontWeight.Bold)
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(
                    text = "T$refTier Ref Price (All ${s.type.shortName}s)",
                    style = MaterialTheme.typography.labelSmall,
                    color = WarmGold
                )
                Text("\$${policy.referencePrice}", style = MaterialTheme.typography.labelMedium, color = WarmGold)
            }
            Slider(
                value = policy.referencePrice.toFloat().coerceIn(minRef.toFloat(), maxRef.toFloat()),
                onValueChange = { onSetPrice(it.roundToInt()) },
                valueRange = minRef.toFloat()..maxRef.toFloat(),
                modifier = Modifier
                    .height(26.dp)
                    .testTag(if (s.type.isPaidRide) "inspector_ride_ref_price_slider" else "inspector_concession_price_slider")
            )
            // Actionable Guest Value Feedback Pill & Reason
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(ratingColor.copy(alpha = 0.12f))
                    .border(1.dp, ratingColor.copy(alpha = 0.45f), RoundedCornerShape(8.dp))
                    .padding(horizontal = 8.dp, vertical = 5.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = valueFeedback.label,
                        style = MaterialTheme.typography.labelSmall,
                        color = ratingColor,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Fair ~\$${valueFeedback.fairPrice}",
                        style = MaterialTheme.typography.labelSmall,
                        color = HudTextSecondary
                    )
                }
                Text(
                    text = valueFeedback.reason,
                    style = MaterialTheme.typography.labelSmall,
                    color = HudTextPrimary
                )
            }
        }
    }

    // Emergency Repair Button
    if (s.isBroken || s.condition < 75f) {
        val repairCost = ParkEconomy.emergencyRepairCost(s.tier)
        Button(
            onClick = onRepair,
            colors = ButtonDefaults.buttonColors(containerColor = CoralAlert),
            modifier = Modifier
                .fillMaxWidth()
                .height(36.dp)
                .testTag("inspector_repair_btn"),
            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)
        ) {
            Text("Repair Now (\$$repairCost)", style = MaterialTheme.typography.labelLarge, color = Color.White)
        }
    }

    // Tier 1..5 Upgrade Button
    if (s.tier < 5) {
        val nextTier = s.tier + 1
        val upgCost = GameCatalog.structureUpgradeCost(s.type, s.tier)
        val starGate = GameCatalog.structureTierMinStars(nextTier)
        val meetsStars = park.rating >= starGate
        val canBuy = meetsStars && cash >= upgCost
        Button(
            onClick = onUpgrade,
            enabled = canBuy,
            colors = ButtonDefaults.buttonColors(containerColor = WarmGold),
            modifier = Modifier
                .fillMaxWidth()
                .height(36.dp)
                .testTag("inspector_upgrade_btn"),
            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)
        ) {
            Text(
                text = if (meetsStars) "Upgrade T$nextTier (\$$upgCost)" else "T$nextTier unlocks at ${starGate}★",
                style = MaterialTheme.typography.labelLarge,
                color = ForestDeep
            )
        }
    } else {
        Text("MAX TIER 5 ACHIEVED", style = MaterialTheme.typography.labelMedium, color = WarmGold)
    }

    // Relocate & Sell Row
    val refund = ParkEconomy.structureSellRefund(s.type, s.tier)
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        OutlinedButton(
            onClick = onRelocate,
            modifier = Modifier.weight(1f).height(34.dp).testTag("inspector_relocate_btn"),
            contentPadding = PaddingValues(4.dp)
        ) {
            Text("Move", style = MaterialTheme.typography.labelSmall, color = HudTextPrimary)
        }
        OutlinedButton(
            onClick = onSell,
            modifier = Modifier.weight(1f).height(34.dp).testTag("inspector_sell_btn"),
            contentPadding = PaddingValues(4.dp)
        ) {
            Text("Sell +\$$refund", style = MaterialTheme.typography.labelSmall, color = CoralAlert)
        }
    }
}

@Composable
private fun VisitorInspectorContent(
    v: VisitorPair,
    onClose: () -> Unit,
    onFocus: () -> Unit,
    onSnapPhoto: () -> Unit
) {
    val coatColor = GameCatalog.dogCoatColors[v.coatColorIndex % GameCatalog.dogCoatColors.size]
    val shirtColor = GameCatalog.ownerShirtColors[v.shirtColorIndex % GameCatalog.ownerShirtColors.size]

    InspectorHeader(
        title = "${v.dogName} & ${v.ownerName}",
        subtitle = "${v.dogBreed} (${v.dogSize.label}) • ${v.activity.label}",
        onClose = onClose
    )

    // Profile Identity & Owner Persona Card
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, v.ownerPersona.badgeColor.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
    ) {
        Row(
            modifier = Modifier.padding(8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Box(modifier = Modifier.size(34.dp)) {
                Box(
                    modifier = Modifier.size(24.dp).clip(CircleShape).background(shirtColor).align(Alignment.TopStart),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Filled.Person, contentDescription = null, tint = Color.White, modifier = Modifier.size(13.dp))
                }
                Box(
                    modifier = Modifier.size(19.dp).clip(CircleShape).background(coatColor)
                        .border(1.5.dp, ForestSurface, CircleShape).align(Alignment.BottomEnd),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Filled.Pets, contentDescription = null, tint = Color.White, modifier = Modifier.size(10.dp))
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(v.ownerPersona.title, style = MaterialTheme.typography.labelLarge, color = v.ownerPersona.badgeColor)
                Text(v.ownerPersona.tagline, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
            }
        }
    }

    // Dog Traits Section with Live Gameplay Effects
    if (v.dogTraits.isNotEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Dog Traits", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
            for (trait in v.dogTraits) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(trait.badgeColor.copy(alpha = 0.14f))
                        .border(1.dp, trait.badgeColor.copy(alpha = 0.45f), RoundedCornerShape(8.dp))
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(trait.label, style = MaterialTheme.typography.labelSmall, color = trait.badgeColor, fontWeight = FontWeight.Bold)
                    Text(trait.shortEffect, style = MaterialTheme.typography.labelSmall, color = HudTextPrimary)
                }
            }
        }
    }

    // Visit Metrics Strip
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Spent: \$${v.moneySpent}", style = MaterialTheme.typography.labelMedium, color = CashGreen)
        Text("Wallet: \$${v.ownerCash}", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
        Text("Rides: ${v.attractionsTried}", style = MaterialTheme.typography.labelSmall, color = WarmGold)
    }

    // Rolling 7-Day Litter Fine Strikes Indicator
    val strikeColor = when {
        v.weeklyFineCount >= 3 -> CoralAlert
        v.weeklyFineCount >= 1 -> WarmGold
        else -> MeadowAccent
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(strikeColor.copy(alpha = 0.14f))
            .border(1.dp, strikeColor.copy(alpha = 0.45f), RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = "Litter Fines (7d)",
            style = MaterialTheme.typography.labelSmall,
            color = HudTextSecondary
        )
        Text(
            text = when {
                v.weeklyFineCount >= 4 -> "4/4 • BANNED"
                v.weeklyFineCount == 3 -> "3/4 • 1 more = Ban!"
                v.weeklyFineCount > 0 -> "${v.weeklyFineCount}/4 fines"
                else -> "0/4 • Clean"
            },
            style = MaterialTheme.typography.labelSmall,
            color = strikeColor,
            fontWeight = FontWeight.Bold
        )
    }

    // Focus Camera & Snap Photo Quick Buttons
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        OutlinedButton(
            onClick = onFocus,
            modifier = Modifier.weight(1f).height(32.dp).testTag("profile_focus_btn"),
            contentPadding = PaddingValues(2.dp)
        ) {
            Icon(Icons.Filled.CenterFocusStrong, contentDescription = null, tint = SkyWater, modifier = Modifier.size(14.dp))
            Spacer(Modifier.width(4.dp))
            Text("Focus", style = MaterialTheme.typography.labelSmall, color = HudTextPrimary)
        }
        Button(
            onClick = onSnapPhoto,
            colors = ButtonDefaults.buttonColors(containerColor = WarmGold),
            modifier = Modifier.weight(1f).height(32.dp).testTag("profile_photo_btn"),
            contentPadding = PaddingValues(2.dp)
        ) {
            Icon(Icons.Filled.CameraAlt, contentDescription = null, tint = ForestDeep, modifier = Modifier.size(14.dp))
            Spacer(Modifier.width(4.dp))
            Text("Photo", style = MaterialTheme.typography.labelSmall, color = ForestDeep)
        }
    }

    StatMeter("Dog Fun", v.dogFun / 100f, MeadowAccent)
    StatMeter("Dog Thirst", v.dogThirst / 100f, SkyWater)
    StatMeter("Dog Cleanliness", v.dogCleanliness / 100f, Color(0xFF67E8F9))
    StatMeter("Dog Stress", v.dogStress / 100f, CoralAlert)
    StatMeter("Owner Happiness", v.ownerHappiness / 100f, WarmGold)

    if (v.thoughts.isNotEmpty()) {
        Text("Recent Thoughts", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
        for (thought in v.thoughts.take(4)) {
            Text("• \"$thought\"", style = MaterialTheme.typography.bodySmall, color = HudTextPrimary)
        }
    }
}

@Composable
private fun StaffInspectorContent(
    st: StaffEntity,
    cash: Int,
    onClose: () -> Unit,
    onUpgrade: () -> Unit,
    onSetDuty: (RangerDuty) -> Unit,
    onSetWage: (Int) -> Unit,
    onResetWage: () -> Unit,
    onFire: () -> Unit
) {
    val payEval = ParkEconomy.evaluateStaffPay(st)
    val effMult = ParkEconomy.staffEfficiencyMultiplier(st)
    val minWage = ParkEconomy.minStaffDailyWage(st.role, st.level)
    val maxWage = ParkEconomy.maxStaffDailyWage(st.role, st.level)
    val payDeltaPct = ((effMult - 1f) * 100f).roundToInt()
    val payDeltaText = if (payDeltaPct >= 0) "+$payDeltaPct%" else "$payDeltaPct%"
    val payColor = when (payEval.tier) {
        StaffPayTier.GENEROUS -> CashGreen
        StaffPayTier.FAIR -> MeadowAccent
        StaffPayTier.TIGHT -> WarmGold
        StaffPayTier.UNDERPAID -> CoralAlert
    }
    val moraleColor = when {
        st.morale >= 75f -> MeadowAccent
        st.morale >= 50f -> WarmGold
        else -> CoralAlert
    }

    InspectorHeader(
        title = "${st.name} • Lvl ${st.level}",
        subtitle = "${st.role.title} • ${st.activity.label}",
        onClose = onClose
    )

    StatMeter("Morale", st.morale / 100f, moraleColor)

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Training Bonus: +${(st.level - 1) * 25}%", style = MaterialTheme.typography.labelSmall, color = MeadowAccent)
        Text("Pay/Morale: $payDeltaText", style = MaterialTheme.typography.labelSmall, color = payColor, fontWeight = FontWeight.Bold)
    }

    // Per-Employee Daily Wage Adjustment Controls
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(ForestSurface)
            .border(1.dp, payColor.copy(alpha = 0.5f), RoundedCornerShape(10.dp))
            .padding(8.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Daily Wage", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .background(payColor.copy(alpha = 0.16f))
                    .padding(horizontal = 6.dp, vertical = 2.dp)
            ) {
                Text(payEval.tier.label, style = MaterialTheme.typography.labelSmall, color = payColor, fontWeight = FontWeight.Bold)
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(ForestDeep)
                        .border(1.dp, HudBorder, CircleShape)
                        .clickable(enabled = payEval.actualWage > minWage) {
                            onSetWage((payEval.actualWage - 2).coerceAtLeast(minWage))
                        }
                        .testTag("inspector_staff_wage_minus_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    Text("−", style = MaterialTheme.typography.labelLarge, color = HudTextPrimary, fontWeight = FontWeight.Bold)
                }
                Text(
                    text = "\$${payEval.actualWage}/d",
                    style = MaterialTheme.typography.titleSmall,
                    color = WarmGold,
                    fontWeight = FontWeight.Bold
                )
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(ForestDeep)
                        .border(1.dp, HudBorder, CircleShape)
                        .clickable(enabled = payEval.actualWage < maxWage) {
                            onSetWage((payEval.actualWage + 2).coerceAtMost(maxWage))
                        }
                        .testTag("inspector_staff_wage_plus_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    Text("+", style = MaterialTheme.typography.labelLarge, color = HudTextPrimary, fontWeight = FontWeight.Bold)
                }
            }
            val needsReset = payEval.actualWage != payEval.fairWage || st.customDailyWage != null
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (needsReset) MeadowAccent.copy(alpha = 0.18f) else ForestDeep)
                    .border(1.dp, if (needsReset) MeadowAccent else HudBorder, RoundedCornerShape(8.dp))
                    .clickable(enabled = needsReset) { onResetWage() }
                    .padding(horizontal = 7.dp, vertical = 4.dp)
                    .testTag("inspector_staff_wage_fair_btn")
            ) {
                Text(
                    text = "Fair \$${payEval.fairWage}",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (needsReset) MeadowLight else HudTextSecondary,
                    fontWeight = FontWeight.Bold
                )
            }
        }
        Slider(
            value = payEval.actualWage.toFloat().coerceIn(minWage.toFloat(), maxWage.toFloat()),
            onValueChange = { onSetWage(it.roundToInt()) },
            valueRange = minWage.toFloat()..maxWage.toFloat(),
            modifier = Modifier
                .height(26.dp)
                .testTag("inspector_staff_wage_slider")
        )
        Text(
            text = payEval.summary,
            style = MaterialTheme.typography.labelSmall,
            color = HudTextSecondary
        )
    }

    if (st.role == StaffRole.CLEANER) {
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text("Ranger Duty Assignment", style = MaterialTheme.typography.labelSmall, color = WarmGold)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                for (duty in listOf(RangerDuty.REPAIRS, RangerDuty.CLEANING, RangerDuty.FLOATING)) {
                    val selected = st.duty == duty
                    val activeTint = when (duty) {
                        RangerDuty.REPAIRS -> WarmGold
                        RangerDuty.CLEANING -> MeadowAccent
                        RangerDuty.FLOATING -> SkyWater
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (selected) activeTint else ForestSurface)
                            .border(
                                1.dp,
                                if (selected) activeTint else HudBorder,
                                RoundedCornerShape(9.dp)
                            )
                            .clickable { onSetDuty(duty) }
                            .padding(vertical = 7.dp)
                            .testTag("ranger_duty_${duty.id}"),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = duty.shortLabel,
                            style = MaterialTheme.typography.labelSmall,
                            color = if (selected) ForestDeep else HudTextPrimary,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
            Text(
                text = st.duty.description,
                style = MaterialTheme.typography.labelSmall,
                color = HudTextSecondary
            )
        }
    } else if (st.role == StaffRole.SCOOPER) {
        Surface(
            color = ForestSurface,
            shape = RoundedCornerShape(9.dp),
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, MeadowAccent.copy(alpha = 0.6f), RoundedCornerShape(9.dp))
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(Icons.Filled.CleaningServices, contentDescription = null, tint = MeadowAccent, modifier = Modifier.size(15.dp))
                Text(
                    text = "Dedicated Poop Specialist • Fast Sweep",
                    style = MaterialTheme.typography.labelSmall,
                    color = MeadowLight
                )
            }
        }
    }

    st.thoughts.firstOrNull()?.let {
        Text("\"$it\"", style = MaterialTheme.typography.bodySmall, color = HudTextPrimary)
    }
    if (st.level < 5) {
        val cost = GameCatalog.staffUpgradeCost(st.role, st.level)
        Button(
            onClick = onUpgrade,
            enabled = cash >= cost,
            colors = ButtonDefaults.buttonColors(containerColor = WarmGold),
            modifier = Modifier.fillMaxWidth().height(36.dp)
        ) {
            Text("Train to Lvl ${st.level + 1} (\$$cost)", style = MaterialTheme.typography.labelLarge, color = ForestDeep)
        }
    }
    OutlinedButton(onClick = onFire, modifier = Modifier.fillMaxWidth().height(34.dp)) {
        Text("Dismiss Staff", style = MaterialTheme.typography.labelSmall, color = CoralAlert)
    }
}

@Composable
private fun PaddockInspectorContent(
    paddock: PaddockZone,
    onClose: () -> Unit,
    onSetRule: (PaddockRule) -> Unit
) {
    InspectorHeader(
        title = "Enclosed Dog Paddock",
        subtitle = "${paddock.tiles.size} tiles • ${paddock.gateEdges.size} gate(s)",
        onClose = onClose
    )
    Text(
        "Optional play-zone filter: customize which dogs can enter this fenced paddock.",
        style = MaterialTheme.typography.bodySmall,
        color = HudTextSecondary
    )
    for (rule in PaddockRule.entries) {
        val selected = paddock.rule == rule
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(if (selected) MeadowAccent else ForestSurface)
                .clickable { onSetRule(rule) }
                .padding(horizontal = 10.dp, vertical = 8.dp)
                .testTag("paddock_rule_${rule.name.lowercase()}"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = rule.label,
                style = MaterialTheme.typography.labelLarge,
                color = if (selected) ForestDeep else HudTextPrimary,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = rule.badge,
                style = MaterialTheme.typography.labelMedium,
                color = if (selected) ForestDeep else WarmGold
            )
        }
    }
}

@Composable
private fun EntranceInspectorContent(
    park: ParkState,
    onClose: () -> Unit,
    onSetAdmissionFee: (Int) -> Unit,
    onRelocateEntranceGate: () -> Unit
) {
    val feedbackInfo = ParkEconomy.evaluateAdmissionFeedback(park)
    val ratingColor = inspectorValueColor(feedbackInfo.rating)

    InspectorHeader(
        title = "Park Entrance Gate",
        subtitle = "Admission Fee & Outer-Edge Location",
        onClose = onClose
    )
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Admission Fee", style = MaterialTheme.typography.labelLarge, color = HudTextPrimary)
        Text("\$${park.admissionFee}", style = MaterialTheme.typography.titleMedium, color = WarmGold)
    }
    Slider(
        value = park.admissionFee.toFloat(),
        onValueChange = { onSetAdmissionFee(it.toInt()) },
        valueRange = ParkBalance.MIN_ADMISSION_FEE.toFloat()..ParkBalance.MAX_ADMISSION_FEE.toFloat(),
        modifier = Modifier.testTag("entrance_fee_slider")
    )
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(ratingColor.copy(alpha = 0.12f))
            .border(1.dp, ratingColor.copy(alpha = 0.45f), RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 5.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = feedbackInfo.label,
                style = MaterialTheme.typography.labelSmall,
                color = ratingColor,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = "Fair ~\$${feedbackInfo.fairPrice}",
                style = MaterialTheme.typography.labelSmall,
                color = HudTextSecondary
            )
        }
        Text(
            text = feedbackInfo.message,
            style = MaterialTheme.typography.bodySmall,
            color = HudTextPrimary
        )
    }
    Text(
        text = "Park Rating: ${String.format(Locale.US, "%.1f", park.rating)}★ • ${feedbackInfo.workingAttractions} working attractions",
        style = MaterialTheme.typography.labelSmall,
        color = HudTextSecondary
    )
    Button(
        onClick = onRelocateEntranceGate,
        colors = ButtonDefaults.buttonColors(containerColor = WarmGold),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
        modifier = Modifier
            .fillMaxWidth()
            .height(36.dp)
            .testTag("inspector_move_gate_btn")
    ) {
        Icon(Icons.Filled.OpenWith, contentDescription = null, tint = ForestDeep, modifier = Modifier.size(15.dp))
        Spacer(Modifier.width(6.dp))
        Text("Move Gate (Outer Edge)", style = MaterialTheme.typography.labelLarge, color = ForestDeep)
    }
}

private fun inspectorValueColor(rating: ValueRating): Color = when (rating) {
    ValueRating.GREAT_VALUE -> CashGreen
    ValueRating.FAIR -> MeadowAccent
    ValueRating.SLIGHTLY_PRICEY -> WarmGold
    ValueRating.OVERPRICED -> CoralAlert
}

@Composable
private fun StatMeter(label: String, value: Float, color: Color) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
            Text("${(value * 100).toInt()}%", style = MaterialTheme.typography.labelSmall, color = HudTextPrimary)
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(CircleShape)
                .background(ForestDeep)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxHeight()
                    .fillMaxWidth(value.coerceIn(0f, 1f))
                    .clip(CircleShape)
                    .background(color)
            )
        }
    }
}
