package com.example.game.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.game.engine.ParkNavigation
import com.example.game.model.*
import com.example.ui.theme.*
import java.util.Locale

private enum class InventoryFilter(val label: String) {
    ALL("All"),
    ATTRACTIONS("Attractions"),
    AMENITIES("Amenities"),
    CONCESSIONS("Concessions"),
    NEEDS_CARE("Needs Care")
}

@Composable
fun ParkInventoryModal(
    parkName: String,
    park: ParkState,
    franchiseCash: Int,
    onJumpToStructure: (String) -> Unit,
    onRepairStructure: (String) -> Unit,
    onUpgradeStructure: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var activeFilter by remember { mutableStateOf(InventoryFilter.ALL) }

    val structures = park.structures
    val needsCareCount = remember(structures) {
        structures.count { it.isBroken || it.condition < 65f || (it.type.requiresAttendant && it.assignedAttendantId == null) }
    }
    val avgTier = remember(structures) {
        if (structures.isEmpty()) 0f else structures.map { it.tier }.average().toFloat()
    }
    val totalConcessionRevenue = remember(structures) {
        structures.sumOf { it.totalRevenue }
    }

    val filteredStructures = remember(structures, activeFilter) {
        val list = when (activeFilter) {
            InventoryFilter.ALL -> structures
            InventoryFilter.ATTRACTIONS -> structures.filter { it.type.category == StructureCategory.DOG_ATTRACTION }
            InventoryFilter.AMENITIES -> structures.filter { it.type.category == StructureCategory.OWNER_AMENITY }
            InventoryFilter.CONCESSIONS -> structures.filter { it.type.category == StructureCategory.CONCESSION }
            InventoryFilter.NEEDS_CARE -> structures.filter {
                it.isBroken || it.condition < 65f || (it.type.requiresAttendant && it.assignedAttendantId == null)
            }
        }
        // Strictly stable alphabetical -> Tier (High-to-Low) -> ID ordering so rows never jump around!
        list.sortedWith(
            compareBy<PlacedStructure> { it.type.displayName.lowercase(Locale.US) }
                .thenByDescending { it.tier }
                .thenBy { it.id }
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.62f))
            .clickable(onClick = onDismiss)
            .padding(horizontal = 24.dp, vertical = 14.dp)
            .testTag("park_inventory_modal"),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(22.dp),
            shadowElevation = 18.dp,
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 780.dp)
                .fillMaxHeight(0.90f)
                .border(1.5.dp, HudBorder, RoundedCornerShape(22.dp))
                .clickable(enabled = false) {}
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Header
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(ForestPrimary)
                                .border(1.dp, MeadowAccent.copy(alpha = 0.7f), RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Inventory2,
                                contentDescription = null,
                                tint = MeadowAccent,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Column {
                            Text(
                                text = "Installed Park Inventory",
                                style = MaterialTheme.typography.titleLarge,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "$parkName • Jump, repair, or upgrade placed attractions & amenities",
                                style = MaterialTheme.typography.bodySmall,
                                color = HudTextSecondary
                            )
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        // Cash reminder pill
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(ForestPrimary)
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Icon(Icons.Filled.AttachMoney, contentDescription = null, tint = CashGreen, modifier = Modifier.size(14.dp))
                            Text(
                                text = String.format(Locale.US, "%,d", franchiseCash),
                                style = MaterialTheme.typography.labelLarge,
                                color = CashGreen
                            )
                        }
                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(ForestSurface)
                                .testTag("close_inventory_modal")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Close,
                                contentDescription = "Close park inventory",
                                tint = HudTextPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }

                // KPI Summary Strip
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    InventoryKpiTile(
                        label = "Installed",
                        value = "${structures.size}",
                        accent = MeadowAccent,
                        modifier = Modifier.weight(1f)
                    )
                    InventoryKpiTile(
                        label = "Needs Care",
                        value = "$needsCareCount",
                        accent = if (needsCareCount > 0) CoralAlert else CashGreen,
                        modifier = Modifier.weight(1f)
                    )
                    InventoryKpiTile(
                        label = "Avg Tier",
                        value = if (structures.isEmpty()) "—" else String.format(Locale.US, "T%.1f", avgTier),
                        accent = WarmGold,
                        modifier = Modifier.weight(1f)
                    )
                    InventoryKpiTile(
                        label = "Stall Revenue",
                        value = "\$${String.format(Locale.US, "%,d", totalConcessionRevenue)}",
                        accent = CashGreen,
                        modifier = Modifier.weight(1f)
                    )
                }

                // Category Filter Bar
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    for (filter in InventoryFilter.entries) {
                        val count = when (filter) {
                            InventoryFilter.ALL -> structures.size
                            InventoryFilter.ATTRACTIONS -> structures.count { it.type.category == StructureCategory.DOG_ATTRACTION }
                            InventoryFilter.AMENITIES -> structures.count { it.type.category == StructureCategory.OWNER_AMENITY }
                            InventoryFilter.CONCESSIONS -> structures.count { it.type.category == StructureCategory.CONCESSION }
                            InventoryFilter.NEEDS_CARE -> needsCareCount
                        }
                        val selected = activeFilter == filter
                        val highlightAlert = filter == InventoryFilter.NEEDS_CARE && count > 0
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(
                                    when {
                                        selected -> if (highlightAlert) CoralAlert else MeadowAccent
                                        highlightAlert -> CoralContainer
                                        else -> ForestSurface
                                    }
                                )
                                .border(
                                    1.dp,
                                    when {
                                        selected -> if (highlightAlert) CoralAlert else MeadowAccent
                                        highlightAlert -> CoralAlert.copy(alpha = 0.65f)
                                        else -> HudBorder
                                    },
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable { activeFilter = filter }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                                .testTag("inventory_filter_${filter.name.lowercase()}"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Text(
                                text = filter.label,
                                style = MaterialTheme.typography.labelLarge,
                                color = if (selected) ForestDeep else if (highlightAlert) CoralAlert else HudTextPrimary
                            )
                            Text(
                                text = "$count",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (selected) ForestDeep else HudTextSecondary,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }

                // Installed Items List
                if (filteredStructures.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f)
                            .clip(RoundedCornerShape(14.dp))
                            .background(ForestDeep.copy(alpha = 0.65f))
                            .border(1.dp, HudBorder.copy(alpha = 0.5f), RoundedCornerShape(14.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.padding(24.dp)
                        ) {
                            Icon(
                                imageVector = if (activeFilter == InventoryFilter.NEEDS_CARE) Icons.Filled.CheckCircle else Icons.Filled.Park,
                                contentDescription = null,
                                tint = if (activeFilter == InventoryFilter.NEEDS_CARE) MeadowAccent else WarmGold,
                                modifier = Modifier.size(34.dp)
                            )
                            Text(
                                text = if (activeFilter == InventoryFilter.NEEDS_CARE) {
                                    "All installed equipment is in great shape!"
                                } else {
                                    "No items installed in this category yet."
                                },
                                style = MaterialTheme.typography.titleMedium,
                                color = HudTextPrimary
                            )
                            Text(
                                text = if (activeFilter == InventoryFilter.NEEDS_CARE) {
                                    "Your Park Rangers are keeping everything tuned up."
                                } else {
                                    "Open the Build Dock at the bottom to place attractions, benches, and concessions."
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = HudTextSecondary
                            )
                        }
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(filteredStructures, key = { it.id }) { s ->
                            val isBlocked = s.id in park.blockedStructureIds ||
                                !ParkNavigation.getGrid(park).isStructureReachable(s.id)
                            InventoryStructureCard(
                                structure = s,
                                isBlocked = isBlocked,
                                parkRating = park.rating,
                                franchiseCash = franchiseCash,
                                onJump = { onJumpToStructure(s.id) },
                                onRepair = { onRepairStructure(s.id) },
                                onUpgrade = { onUpgradeStructure(s.id) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun InventoryKpiTile(
    label: String,
    value: String,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(12.dp),
        modifier = modifier.border(1.dp, HudBorder, RoundedCornerShape(12.dp))
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
            Text(value, style = MaterialTheme.typography.titleMedium, color = accent)
        }
    }
}

@Composable
private fun InventoryStructureCard(
    structure: PlacedStructure,
    isBlocked: Boolean,
    parkRating: Float,
    franchiseCash: Int,
    onJump: () -> Unit,
    onRepair: () -> Unit,
    onUpgrade: () -> Unit
) {
    val tierTitle = GameCatalog.structureTierName(structure.type, structure.tier)
    val categoryAccent = when (structure.type.category) {
        StructureCategory.DOG_ATTRACTION -> MeadowAccent
        StructureCategory.OWNER_AMENITY -> SkyWater
        StructureCategory.CONCESSION -> WarmGold
    }
    val categoryIcon = structureIcon(structure.type)
    val needsRepair = structure.isBroken || structure.condition < 75f
    val repairCost = 15 + structure.tier * 12
    val unmanned = structure.type.requiresAttendant && structure.assignedAttendantId == null

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(
                width = if (structure.isBroken) 1.5.dp else 1.dp,
                color = when {
                    structure.isBroken -> CoralAlert
                    unmanned -> WarmGold.copy(alpha = 0.7f)
                    else -> HudBorder
                },
                shape = RoundedCornerShape(14.dp)
            )
            .testTag("inventory_item_${structure.id}")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Structure Icon Badge
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(11.dp))
                    .background(categoryAccent.copy(alpha = 0.16f))
                    .border(1.dp, categoryAccent.copy(alpha = 0.5f), RoundedCornerShape(11.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = categoryIcon,
                    contentDescription = structure.type.shortName,
                    tint = categoryAccent,
                    modifier = Modifier.size(22.dp)
                )
            }

            // Info & Condition Bar
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = structure.type.shortName,
                        style = MaterialTheme.typography.titleSmall,
                        color = HudTextPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Surface(
                        color = WarmAmberContainer,
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = "T${structure.tier}",
                            style = MaterialTheme.typography.labelSmall,
                            color = WarmGold,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                        )
                    }
                    if (structure.type.isPaidRide) {
                        StatusChip("PAID RIDE", WarmGold, ForestDeep)
                    }
                    if (isBlocked) {
                        StatusChip("BLOCKED", CoralAlert, Color.White)
                    } else if (structure.isBroken) {
                        StatusChip("BROKEN", CoralAlert, Color.White)
                    } else if (unmanned) {
                        StatusChip("UNMANNED", WarmGold, ForestDeep)
                    } else if (structure.condition < 55f) {
                        StatusChip("WORN", WarmGold, ForestDeep)
                    }
                }

                Text(
                    text = buildString {
                        append(tierTitle)
                        append(" • Tile (${structure.x},${structure.y})")
                        append(" • ${structure.usesCount} uses")
                        if (structure.type.requiresAttendant) {
                            append(" • \$${structure.totalRevenue} rev")
                        }
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = HudTextSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )

                // Condition progress meter
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .width(120.dp)
                            .height(6.dp)
                            .clip(CircleShape)
                            .background(ForestDeep)
                    ) {
                        val condColor = when {
                            structure.isBroken -> CoralAlert
                            structure.condition < 45f -> WarmGold
                            else -> MeadowAccent
                        }
                        Box(
                            modifier = Modifier
                                .fillMaxHeight()
                                .fillMaxWidth((structure.condition / 100f).coerceIn(0f, 1f))
                                .clip(CircleShape)
                                .background(condColor)
                        )
                    }
                    Text(
                        text = "${structure.condition.toInt()}% cond",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (structure.isBroken) CoralAlert else HudTextSecondary
                    )
                }
            }

            // One-tap Action Buttons (Jump, Repair, Upgrade)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                OutlinedButton(
                    onClick = onJump,
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                    modifier = Modifier
                        .height(34.dp)
                        .testTag("inventory_jump_${structure.id}")
                ) {
                    Icon(Icons.Filled.MyLocation, contentDescription = null, tint = SkyWater, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Jump", style = MaterialTheme.typography.labelMedium, color = HudTextPrimary)
                }

                if (needsRepair) {
                    Button(
                        onClick = onRepair,
                        enabled = franchiseCash >= repairCost,
                        colors = ButtonDefaults.buttonColors(containerColor = CoralAlert),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        modifier = Modifier
                            .height(34.dp)
                            .testTag("inventory_repair_${structure.id}")
                    ) {
                        Icon(Icons.Filled.Build, contentDescription = null, tint = Color.White, modifier = Modifier.size(13.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("\$$repairCost", style = MaterialTheme.typography.labelMedium, color = Color.White)
                    }
                }

                if (structure.tier < 5) {
                    val nextTier = structure.tier + 1
                    val upgCost = GameCatalog.structureUpgradeCost(structure.type, structure.tier)
                    val starGate = GameCatalog.structureTierMinStars(nextTier)
                    val meetsStars = parkRating >= starGate
                    val canBuy = meetsStars && franchiseCash >= upgCost
                    Button(
                        onClick = onUpgrade,
                        enabled = canBuy,
                        colors = ButtonDefaults.buttonColors(containerColor = WarmGold),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        modifier = Modifier
                            .height(34.dp)
                            .testTag("inventory_upgrade_${structure.id}")
                    ) {
                        Text(
                            text = if (meetsStars) "T$nextTier \$$upgCost" else "${starGate}★",
                            style = MaterialTheme.typography.labelMedium,
                            color = ForestDeep
                        )
                    }
                } else {
                    Surface(
                        color = WarmAmberContainer,
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(
                            text = "MAX",
                            style = MaterialTheme.typography.labelSmall,
                            color = WarmGold,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StatusChip(label: String, bg: Color, fg: Color) {
    Surface(color = bg, shape = RoundedCornerShape(6.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = fg,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
        )
    }
}

private fun structureIcon(type: StructureType): ImageVector = when (type) {
    StructureType.WATER_BOWL -> Icons.Filled.WaterDrop
    StructureType.AGILITY_RAMP -> Icons.Filled.Terrain
    StructureType.WEAVE_POLES -> Icons.Filled.Flag
    StructureType.BALL_LAUNCHER -> Icons.Filled.SportsBaseball
    StructureType.SPLASH_PAD -> Icons.Filled.Waves
    StructureType.PUPPY_SLIDE -> Icons.Filled.DownhillSkiing
    StructureType.BARK_CAROUSEL -> Icons.Filled.Attractions
    StructureType.SPLASH_FLUME -> Icons.Filled.Pool
    StructureType.PAW_COASTER -> Icons.Filled.RollerSkating
    StructureType.BENCH -> Icons.Filled.Chair
    StructureType.WASTE_STATION -> Icons.Filled.Delete
    StructureType.TREAT_STAND -> Icons.Filled.BakeryDining
    StructureType.COFFEE_CART -> Icons.Filled.LocalCafe
    StructureType.DOG_WASH -> Icons.Filled.Bathtub
}
