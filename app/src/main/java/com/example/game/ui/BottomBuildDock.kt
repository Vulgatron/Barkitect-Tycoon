package com.example.game.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import com.example.game.model.*
import com.example.game.viewmodel.GameUiState
import com.example.ui.theme.*
import java.util.Locale
import kotlin.math.abs

@Composable
fun BottomBuildDock(
    state: GameUiState,
    onSelectTab: (BuildTab) -> Unit,
    onToggleDock: () -> Unit,
    onSelectTool: (BuildTool) -> Unit,
    onHireStaff: (StaffRole) -> Unit,
    onInspectStaff: (String) -> Unit,
    onCycleRangerDuty: (String) -> Unit,
    onInspectPaddock: (String) -> Unit,
    onBuyPlot: (PlotCoord) -> Unit,
    onSelectOrUnlockPark: (ParkId) -> Unit,
    onSetAdmissionFee: (Int) -> Unit,
    onOpenAnalytics: () -> Unit,
    onOpenFinanceLedger: () -> Unit,
    isCompact: Boolean = false,
    hideHeaderRow: Boolean = false,
    modifier: Modifier = Modifier
) {
    val park = state.activePark
    val franchise = state.franchise

    if (hideHeaderRow && !state.dockExpanded) {
        return
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = if (isCompact) 6.dp else 10.dp, vertical = if (isCompact) 3.dp else 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        if (!state.dockExpanded) {
            val shouldHighlightExpand = franchise.onboardingStep in 2..6
            // Minimized unobtrusive pill so players can admire their full park
            Surface(
                color = HudScrimDark,
                shape = RoundedCornerShape(22.dp),
                shadowElevation = 6.dp,
                modifier = Modifier
                    .border(1.dp, HudBorder, RoundedCornerShape(22.dp))
                    .tutorialSpotlight(shouldHighlightExpand, RoundedCornerShape(22.dp))
                    .clickable(onClick = onToggleDock)
                    .testTag("expand_dock_pill")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = if (isCompact) 12.dp else 16.dp, vertical = if (isCompact) 6.dp else 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Filled.Construction, contentDescription = null, tint = WarmGold, modifier = Modifier.size(16.dp))
                    Text("Build & Manage", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                    Icon(Icons.Filled.KeyboardArrowUp, contentDescription = stringResource(R.string.cd_toggle_dock), tint = HudTextSecondary, modifier = Modifier.size(18.dp))
                }
            }
            return
        }

        Surface(
            color = HudScrimDark,
            shape = RoundedCornerShape(if (isCompact) 14.dp else 16.dp),
            shadowElevation = 10.dp,
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, HudBorder, RoundedCornerShape(if (isCompact) 14.dp else 16.dp))
        ) {
            Column(modifier = Modifier.padding(horizontal = if (isCompact) 7.dp else 10.dp, vertical = if (isCompact) 4.dp else 6.dp)) {
                if (!hideHeaderRow) {
                    // Header Row: Tabs + Quick Sandbox Tools (Inspect / Relocate / Bulldoze) + Collapse
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        val tutorialTargetTab = when (franchise.onboardingStep) {
                            2 -> BuildTab.PATHS
                            3, 5 -> BuildTab.ATTRACTIONS
                            4 -> BuildTab.FENCES
                            6 -> BuildTab.STAFF
                            else -> null
                        }
                        for (tab in BuildTab.entries) {
                            val selected = state.activeTab == tab
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (selected) MeadowAccent else ForestSurface)
                                    .tutorialSpotlight(tutorialTargetTab == tab, RoundedCornerShape(10.dp))
                                    .clickable { onSelectTab(tab) }
                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                                    .testTag("dock_tab_${tab.name.lowercase()}")
                            ) {
                                Text(
                                    text = tab.label,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = if (selected) ForestDeep else HudTextPrimary
                                )
                            }
                        }

                        Spacer(Modifier.width(6.dp))

                        // Inspect / Relocate / Bulldoze Quick Buttons
                        QuickToolChip(
                            label = "Inspect",
                            icon = Icons.Filled.TouchApp,
                            active = state.activeTool is BuildTool.Inspect,
                            accent = SkyWater,
                            testTag = "tool_inspect",
                            onClick = { onSelectTool(BuildTool.Inspect) }
                        )
                        QuickToolChip(
                            label = "Move",
                            icon = Icons.Filled.OpenWith,
                            active = state.activeTool is BuildTool.Relocate,
                            accent = WarmGold,
                            testTag = "tool_relocate",
                            onClick = { onSelectTool(BuildTool.Relocate(null)) }
                        )
                        QuickToolChip(
                            label = "Bulldoze",
                            icon = Icons.Filled.DeleteSweep,
                            active = state.activeTool is BuildTool.Bulldoze,
                            accent = CoralAlert,
                            testTag = "tool_bulldoze",
                            onClick = { onSelectTool(BuildTool.Bulldoze) }
                        )

                        IconButton(
                            onClick = onToggleDock,
                            modifier = Modifier
                                .size(30.dp)
                                .clip(CircleShape)
                                .background(ForestSurface)
                                .testTag("collapse_dock_button")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.KeyboardArrowDown,
                                contentDescription = stringResource(R.string.cd_toggle_dock),
                                tint = HudTextPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }

                    Spacer(Modifier.height(6.dp))
                } else {
                    // Slim single-row Side Rail strip header: tiny category title + collapse pill
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 4.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = state.activeTab.label.uppercase(),
                            style = MaterialTheme.typography.labelSmall,
                            color = MeadowAccent,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(ForestSurface)
                                .clickable(onClick = onToggleDock)
                                .padding(horizontal = 7.dp, vertical = 2.dp)
                                .testTag("collapse_dock_button"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text("Hide", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                            Icon(
                                imageVector = Icons.Filled.KeyboardArrowDown,
                                contentDescription = stringResource(R.string.cd_toggle_dock),
                                tint = HudTextPrimary,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                    }
                }

                // Tab Content Strip
                AnimatedVisibility(visible = true) {
                    when (state.activeTab) {
                        BuildTab.PATHS -> PathsAndZonesRow(park, state.activeTool, onSelectTool, onInspectPaddock)
                        BuildTab.FENCES -> FencesAndGatesRow(park, state.activeTool, onSelectTool)
                        BuildTab.ATTRACTIONS -> StructuresRow(
                            park = park,
                            types = StructureType.entries.filter { it.category == StructureCategory.DOG_ATTRACTION },
                            activeTool = state.activeTool,
                            onSelectTool = onSelectTool
                        )
                        BuildTab.AMENITIES -> StructuresRow(
                            park = park,
                            types = StructureType.entries.filter { it.category != StructureCategory.DOG_ATTRACTION },
                            activeTool = state.activeTool,
                            onSelectTool = onSelectTool
                        )
                        BuildTab.STAFF -> StaffManagementRow(
                            park = park,
                            cash = franchise.cash,
                            onHireStaff = onHireStaff,
                            onInspectStaff = onInspectStaff,
                            onCycleRangerDuty = onCycleRangerDuty
                        )
                        BuildTab.LAND -> LandAndParksRow(franchise, park, onBuyPlot, onSelectOrUnlockPark)
                        BuildTab.FINANCES -> FinancesRow(park, onSetAdmissionFee, onOpenAnalytics, onOpenFinanceLedger)
                    }
                }
            }
        }
    }
}

@Composable
private fun QuickToolChip(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    active: Boolean,
    accent: Color,
    testTag: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (active) accent else ForestDeep)
            .border(1.dp, if (active) accent else HudBorder, RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 5.dp)
            .testTag(testTag),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Icon(icon, contentDescription = label, tint = if (active) ForestDeep else accent, modifier = Modifier.size(14.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = if (active) ForestDeep else HudTextPrimary, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun PathsAndZonesRow(
    park: ParkState,
    activeTool: BuildTool,
    onSelectTool: (BuildTool) -> Unit,
    onInspectPaddock: (String) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        for (spec in GameCatalog.pathTiers) {
            val locked = park.rating < spec.minStars
            val selected = activeTool is BuildTool.PlacePath && activeTool.tier == spec.tier
            BuildItemCard(
                title = "T${spec.tier} ${spec.name}",
                subtitle = "Speed +${((spec.speedBonus - 1f) * 100).toInt()}% • Drag to lay",
                priceText = "\$${spec.cost}/tile",
                swatchColor = spec.topColor,
                lockedReason = if (locked) "${spec.minStars}★" else null,
                selected = selected,
                testTag = "path_tier_${spec.tier}",
                onClick = { onSelectTool(BuildTool.PlacePath(spec.tier)) }
            )
        }

        // Detected Enclosed Paddocks quick chips
        if (park.paddocks.isNotEmpty()) {
            VerticalDivider(modifier = Modifier.height(54.dp), color = HudBorder)
            for ((idx, paddock) in park.paddocks.withIndex()) {
                Surface(
                    color = ForestSurface,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .border(1.dp, MeadowAccent, RoundedCornerShape(12.dp))
                        .clickable { onInspectPaddock(paddock.id) }
                ) {
                    Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
                        Text("Paddock #${idx + 1}", style = MaterialTheme.typography.titleSmall, color = MeadowLight)
                        Text("${paddock.rule.label} (${paddock.tiles.size} tiles)", style = MaterialTheme.typography.bodySmall, color = WarmGold)
                    }
                }
            }
        }
    }
}

@Composable
private fun FencesAndGatesRow(
    park: ParkState,
    activeTool: BuildTool,
    onSelectTool: (BuildTool) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        for (spec in GameCatalog.fenceTiers) {
            val locked = park.rating < spec.minStars
            val selectedFence = activeTool is BuildTool.PlaceFence && activeTool.tier == spec.tier && !activeTool.isGate
            val selectedGate = activeTool is BuildTool.PlaceFence && activeTool.tier == spec.tier && activeTool.isGate

            BuildItemCard(
                title = "T${spec.tier} ${spec.name}",
                subtitle = "Drag edges to enclose",
                priceText = "\$${spec.fenceCost}",
                swatchColor = spec.postColor,
                lockedReason = if (locked) "${spec.minStars}★" else null,
                selected = selectedFence,
                testTag = "fence_tier_${spec.tier}",
                onClick = { onSelectTool(BuildTool.PlaceFence(spec.tier, isGate = false)) }
            )
            BuildItemCard(
                title = "T${spec.tier} Gate",
                subtitle = "Snap onto fence edge",
                priceText = "\$${spec.gateCost}",
                swatchColor = spec.railColor,
                lockedReason = if (locked) "${spec.minStars}★" else null,
                selected = selectedGate,
                testTag = "gate_tier_${spec.tier}",
                onClick = { onSelectTool(BuildTool.PlaceFence(spec.tier, isGate = true)) }
            )
        }
    }
}

@Composable
private fun StructuresRow(
    park: ParkState,
    types: List<StructureType>,
    activeTool: BuildTool,
    onSelectTool: (BuildTool) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        for (type in types) {
            val selected = activeTool is BuildTool.PlaceStructure && activeTool.type == type
            val swatch = when (type) {
                StructureType.WATER_BOWL, StructureType.SPLASH_PAD, StructureType.SPLASH_FLUME, StructureType.DOG_WASH -> SkyWater
                StructureType.AGILITY_RAMP, StructureType.TREAT_STAND, StructureType.PAW_COASTER -> CoralAlert
                StructureType.WEAVE_POLES, StructureType.BALL_LAUNCHER, StructureType.PUPPY_SLIDE, StructureType.BARK_CAROUSEL -> WarmGold
                else -> MeadowAccent
            }
            val meta = buildString {
                append("${type.width}×${type.height}")
                when {
                    type.isPaidRide -> append(" • Paid Ride • \$${type.defaultPrice} tkt")
                    type.requiresAttendant -> append(" • Attendant")
                    else -> append(" • Up to T5")
                }
            }
            BuildItemCard(
                title = type.shortName,
                subtitle = meta,
                priceText = "\$${type.baseCost}",
                swatchColor = swatch,
                lockedReason = null,
                selected = selected,
                testTag = "build_${type.id}",
                onClick = { onSelectTool(BuildTool.PlaceStructure(type, tier = 1)) }
            )
        }
    }
}

@Composable
private fun StaffManagementRow(
    park: ParkState,
    cash: Int,
    onHireStaff: (StaffRole) -> Unit,
    onInspectStaff: (String) -> Unit,
    onCycleRangerDuty: (String) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        for (role in StaffRole.entries) {
            val canAfford = cash >= role.hireCost
            Surface(
                color = ForestSurface,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .width(184.dp)
                    .border(1.dp, if (canAfford) HudBorder else CoralAlert.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                    .clickable(enabled = canAfford) { onHireStaff(role) }
                    .testTag("hire_${role.id}")
            ) {
                Row(
                    modifier = Modifier.padding(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(28.dp)
                            .clip(CircleShape)
                            .background(role.uniformColor),
                        contentAlignment = Alignment.Center
                    ) {
                        val roleIcon = when (role) {
                            StaffRole.CLEANER -> Icons.Filled.Build
                            StaffRole.SCOOPER -> Icons.Filled.CleaningServices
                            StaffRole.ATTENDANT -> Icons.Filled.Storefront
                            StaffRole.TRAINER -> Icons.Filled.Pets
                        }
                        Icon(roleIcon, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                    }
                    Column {
                        Text(role.title, style = MaterialTheme.typography.titleSmall, color = HudTextPrimary, maxLines = 1)
                        Text("Hire \$${role.hireCost} • \$${role.dailyWage}/day", style = MaterialTheme.typography.labelSmall, color = CashGreen)
                    }
                }
            }
        }

        if (park.staff.isNotEmpty()) {
            VerticalDivider(modifier = Modifier.height(50.dp), color = HudBorder)
            for (st in park.staff) {
                Surface(
                    color = ForestDeep,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier
                        .border(1.dp, st.role.uniformColor, RoundedCornerShape(10.dp))
                        .clickable { onInspectStaff(st.id) }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Column {
                            Text("${st.name} (Lvl ${st.level})", style = MaterialTheme.typography.labelLarge, color = HudTextPrimary)
                            Text("${st.role.title} • ${st.activity.label}", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                        }
                        if (st.role == StaffRole.CLEANER) {
                            val dutyColor = when (st.duty) {
                                RangerDuty.REPAIRS -> WarmGold
                                RangerDuty.CLEANING -> MeadowAccent
                                RangerDuty.FLOATING -> SkyWater
                            }
                            Surface(
                                color = dutyColor.copy(alpha = 0.20f),
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier
                                    .border(1.dp, dutyColor, RoundedCornerShape(8.dp))
                                    .clickable { onCycleRangerDuty(st.id) }
                                    .testTag("cycle_duty_${st.id}")
                            ) {
                                Text(
                                    text = st.duty.shortLabel,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = dutyColor,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LandAndParksRow(
    franchise: FranchiseState,
    park: ParkState,
    onBuyPlot: (PlotCoord) -> Unit,
    onSelectOrUnlockPark: (ParkId) -> Unit
) {
    val theme = GameCatalog.parkThemes[park.parkId]!!
    val (plotCost, plotStars) = GameCatalog.plotUnlockRequirement(park.ownedPlots.size, theme)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        // 3x3 Adjacent Plot Expansion Mini-Grid
        Surface(
            color = ForestSurface,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.border(1.dp, HudBorder, RoundedCornerShape(12.dp))
        ) {
            Row(
                modifier = Modifier.padding(8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    for (py in 0..2) {
                        Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                            for (px in 0..2) {
                                val coord = PlotCoord(px, py)
                                val owned = coord in park.ownedPlots
                                val adj = !owned && park.ownedPlots.any { abs(it.px - px) + abs(it.py - py) == 1 }
                                Box(
                                    modifier = Modifier
                                        .size(20.dp)
                                        .clip(RoundedCornerShape(4.dp))
                                        .background(
                                            when {
                                                owned -> MeadowAccent
                                                adj -> WarmGold
                                                else -> ForestDeep
                                            }
                                        )
                                        .clickable(enabled = adj) { onBuyPlot(coord) }
                                        .testTag("plot_${px}_${py}"),
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (adj) Text("+", style = MaterialTheme.typography.labelSmall, color = ForestDeep, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
                Column {
                    Text("Expand Plot (${park.ownedPlots.size}/9)", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                    if (park.ownedPlots.size < 9) {
                        Text("Next 12×12: \$$plotCost • ${plotStars}★", style = MaterialTheme.typography.bodySmall, color = WarmGold)
                        Text("Tap a gold '+' parcel", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                    } else {
                        Text("Full 36×36 Maxed!", style = MaterialTheme.typography.bodySmall, color = CashGreen)
                    }
                }
            }
        }

        // 3 Purchasable Franchise Parks
        for (pid in ParkId.entries) {
            val spec = GameCatalog.parkThemes[pid]!!
            val pState = franchise.parks[pid] ?: continue
            val isActive = franchise.activeParkId == pid
            Surface(
                color = if (isActive) ForestPrimary else ForestSurface,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .width(215.dp)
                    .border(
                        1.5.dp,
                        when {
                            isActive -> MeadowAccent
                            pState.alertBadge != null -> CoralAlert
                            else -> HudBorder
                        },
                        RoundedCornerShape(12.dp)
                    )
                    .clickable { onSelectOrUnlockPark(pid) }
                    .testTag("franchise_park_${pid.id}")
            ) {
                Column(modifier = Modifier.padding(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(spec.name, style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                        if (pState.unlocked) {
                            Text("${String.format(Locale.US, "%.1f", pState.rating)}★", style = MaterialTheme.typography.labelMedium, color = WarmGold)
                        } else {
                            Icon(Icons.Filled.Lock, contentDescription = null, tint = WarmGold, modifier = Modifier.size(14.dp))
                        }
                    }
                    Text(spec.modifierBadge, style = MaterialTheme.typography.labelSmall, color = MeadowLight, maxLines = 1)
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = when {
                            isActive -> "Active Park"
                            pState.unlocked && pState.alertBadge != null -> "ALERT: ${pState.alertBadge} (Tap to switch)"
                            pState.unlocked -> "Background: +\$${pState.backgroundNetPerMinute}/min • Switch"
                            else -> "Unlock: ${spec.unlockStars}★ + \$${String.format(Locale.US, "%,d", spec.unlockCost)}"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = if (pState.alertBadge != null) CoralAlert else CashGreen
                    )
                }
            }
        }
    }
}

@Composable
private fun FinancesRow(
    park: ParkState,
    onSetAdmissionFee: (Int) -> Unit,
    onOpenAnalytics: () -> Unit,
    onOpenFinanceLedger: () -> Unit
) {
    val fin = park.finances
    val projectedPayroll = park.projectedDailyPayroll()
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        // Finance Ledger & Payroll Log Launch Card
        Surface(
            color = ForestPrimary,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .border(1.5.dp, WarmGold, RoundedCornerShape(12.dp))
                .clickable(onClick = onOpenFinanceLedger)
                .testTag("finances_open_ledger_btn")
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(Icons.Filled.AccountBalance, contentDescription = null, tint = WarmGold, modifier = Modifier.size(18.dp))
                Column {
                    Text("Expense Log", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                    Text("Payroll & Breakdown", style = MaterialTheme.typography.labelSmall, color = WarmGold)
                }
            }
        }

        // 7-Day Daily Analytics Launch Card
        Surface(
            color = ForestPrimary,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .border(1.5.dp, CashGreen, RoundedCornerShape(12.dp))
                .clickable(onClick = onOpenAnalytics)
                .testTag("finances_open_analytics_btn")
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(Icons.Filled.ShowChart, contentDescription = null, tint = CashGreen, modifier = Modifier.size(18.dp))
                Column {
                    Text("Daily Analytics", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                    Text("7-Day Trends Chart", style = MaterialTheme.typography.labelSmall, color = MeadowLight)
                }
            }
        }

        FinanceStatCard("Today Admission", "+\$${fin.todayAdmission}", CashGreen)
        FinanceStatCard("Ride Tickets", "+\$${fin.todayRideTickets}", WarmGold)
        FinanceStatCard("Concessions", "+\$${fin.todayConcessions}", CashGreen)
        FinanceStatCard("Fines & Fees", "+\$${fin.todayFines}", WarmGold)
        FinanceStatCard("Daily Payroll", "-\$$projectedPayroll/d", NegativeRed)
        FinanceStatCard("Maintenance", "-\$${fin.todayMaintenance}", NegativeRed)
        FinanceStatCard(
            "Monthly Net",
            "${if (fin.monthlyNet >= 0) "+" else ""}\$${fin.monthlyNet}",
            if (fin.monthlyNet >= 0) CashGreen else NegativeRed
        )

        // Admission Fee Quick Adjuster
        Surface(
            color = ForestSurface,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .width(195.dp)
                .border(1.dp, HudBorder, RoundedCornerShape(12.dp))
        ) {
            Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Gate Admission", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                    Text("\$${park.admissionFee}", style = MaterialTheme.typography.labelMedium, color = WarmGold)
                }
                Slider(
                    value = park.admissionFee.toFloat(),
                    onValueChange = { onSetAdmissionFee(it.toInt()) },
                    valueRange = com.example.game.engine.ParkBalance.MIN_ADMISSION_FEE.toFloat()..com.example.game.engine.ParkBalance.MAX_ADMISSION_FEE.toFloat(),
                    modifier = Modifier.height(26.dp)
                )
            }
        }
    }
}

@Composable
private fun FinanceStatCard(label: String, value: String, valueColor: Color) {
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier.border(1.dp, HudBorder, RoundedCornerShape(10.dp))
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
            Text(value, style = MaterialTheme.typography.titleSmall, color = valueColor)
        }
    }
}

@Composable
private fun BuildItemCard(
    title: String,
    subtitle: String,
    priceText: String,
    swatchColor: Color,
    lockedReason: String?,
    selected: Boolean,
    testTag: String,
    onClick: () -> Unit
) {
    Surface(
        color = if (selected) ForestPrimary else ForestSurface,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier
            .width(146.dp)
            .border(
                width = if (selected) 2.dp else 1.dp,
                color = when {
                    selected -> WarmGold
                    lockedReason != null -> HudBorder.copy(alpha = 0.5f)
                    else -> HudBorder
                },
                shape = RoundedCornerShape(12.dp)
            )
            .clickable(onClick = onClick)
            .testTag(testTag)
    ) {
        Column(modifier = Modifier.padding(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(12.dp)
                        .clip(CircleShape)
                        .background(swatchColor)
                )
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = if (lockedReason != null) HudTextSecondary else HudTextPrimary,
                    maxLines = 1
                )
            }
            Text(subtitle, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary, maxLines = 1)
            Spacer(Modifier.height(2.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(priceText, style = MaterialTheme.typography.labelMedium, color = CashGreen)
                if (lockedReason != null) {
                    Text("🔒 $lockedReason", style = MaterialTheme.typography.labelSmall, color = WarmGold)
                }
            }
        }
    }
}
