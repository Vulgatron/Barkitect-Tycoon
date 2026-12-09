package com.example.game.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.game.model.*
import com.example.ui.theme.*

private enum class GuestFilter(val label: String) {
    ALL("All"),
    SMALL("Small Dogs"),
    LARGE("Large Dogs"),
    VIP("VIPs")
}

/**
 * Landscape Visitor Profiles Directory Modal listing all active Owner+Dog pairs
 * with breed, traits, owner persona, spend, mood, and one-tap Focus & Inspect.
 */
@Composable
fun VisitorDirectoryModal(
    parkName: String,
    visitors: List<VisitorPair>,
    onSelectVisitor: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var filter by remember { mutableStateOf(GuestFilter.ALL) }

    val filtered = remember(visitors, filter) {
        when (filter) {
            GuestFilter.ALL -> visitors
            GuestFilter.SMALL -> visitors.filter { it.dogSize == DogSize.SMALL }
            GuestFilter.LARGE -> visitors.filter { it.dogSize == DogSize.LARGE }
            GuestFilter.VIP -> visitors.filter { it.ownerPersona == OwnerPersona.VIP_PAMPERER }
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(20.dp),
            shadowElevation = 16.dp,
            modifier = Modifier
                .fillMaxWidth(0.86f)
                .widthIn(max = 740.dp)
                .fillMaxHeight(0.84f)
                .border(1.5.dp, HudBorder, RoundedCornerShape(20.dp))
                .testTag("visitor_directory_modal")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(WarmAmberContainer),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.Pets, contentDescription = null, tint = WarmGold, modifier = Modifier.size(19.dp))
                        }
                        Column {
                            Text("Visitor Profiles — $parkName", style = MaterialTheme.typography.titleMedium, color = HudTextPrimary)
                            Text("${visitors.size} active Owner & Dog pairs • Tap any guest to focus & inspect", style = MaterialTheme.typography.bodySmall, color = HudTextSecondary)
                        }
                    }

                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(ForestSurface)
                            .testTag("close_visitor_directory_btn")
                    ) {
                        Icon(Icons.Filled.Close, contentDescription = "Close visitor directory", tint = HudTextPrimary, modifier = Modifier.size(16.dp))
                    }
                }

                // Filter Chips Row
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (f in GuestFilter.entries) {
                        val sel = f == filter
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (sel) MeadowAccent else ForestSurface)
                                .clickable { filter = f }
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                                .testTag("guest_filter_${f.name.lowercase()}")
                        ) {
                            Text(
                                text = f.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (sel) ForestDeep else HudTextPrimary,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }

                if (filtered.isEmpty()) {
                    Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                        Text(
                            text = if (visitors.isEmpty()) "No visitors in the park yet — open attractions and keep gate admission fair!" else "No guests match this filter.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = HudTextSecondary
                        )
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier.weight(1f).fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(filtered, key = { it.id }) { v ->
                            VisitorProfileRowCard(
                                v = v,
                                onClick = { onSelectVisitor(v.id) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun VisitorProfileRowCard(
    v: VisitorPair,
    onClick: () -> Unit
) {
    val coatColor = GameCatalog.dogCoatColors[v.coatColorIndex % GameCatalog.dogCoatColors.size]
    val shirtColor = GameCatalog.ownerShirtColors[v.shirtColorIndex % GameCatalog.ownerShirtColors.size]

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Dual Avatar Medallion (Owner shirt + Dog coat)
            Box(modifier = Modifier.size(42.dp)) {
                Box(
                    modifier = Modifier
                        .size(30.dp)
                        .clip(CircleShape)
                        .background(shirtColor)
                        .align(Alignment.TopStart),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Filled.Person, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                }
                Box(
                    modifier = Modifier
                        .size(24.dp)
                        .clip(CircleShape)
                        .background(coatColor)
                        .border(2.dp, ForestSurface, CircleShape)
                        .align(Alignment.BottomEnd),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Filled.Pets, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
                }
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("${v.dogName} (${v.dogBreed})", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                    Surface(color = v.ownerPersona.badgeColor.copy(alpha = 0.2f), shape = RoundedCornerShape(6.dp)) {
                        Text(
                            text = v.ownerPersona.title,
                            style = MaterialTheme.typography.labelSmall,
                            color = v.ownerPersona.badgeColor,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                        )
                    }
                }
                Text(
                    text = "Owner: ${v.ownerName} • ${v.dogSize.label} Breed • ${v.activity.label}",
                    style = MaterialTheme.typography.bodySmall,
                    color = HudTextSecondary
                )
                if (v.dogTraits.isNotEmpty()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        for (trait in v.dogTraits) {
                            Surface(
                                color = trait.badgeColor.copy(alpha = 0.18f),
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier.border(1.dp, trait.badgeColor.copy(alpha = 0.5f), RoundedCornerShape(6.dp))
                            ) {
                                Text(
                                    text = trait.label,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = trait.badgeColor,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                                )
                            }
                        }
                    }
                }
            }

            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("${v.ownerHappiness.toInt()}% Happy", style = MaterialTheme.typography.labelMedium, color = WarmGold)
                Text("Spent \$${v.moneySpent}", style = MaterialTheme.typography.labelSmall, color = CashGreen)
                if (v.weeklyFineCount > 0) {
                    val fColor = if (v.weeklyFineCount >= 3) CoralAlert else WarmGold
                    Surface(
                        color = fColor.copy(alpha = 0.18f),
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = "${v.weeklyFineCount}/4 fines",
                            style = MaterialTheme.typography.labelSmall,
                            color = fColor,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                        )
                    }
                } else {
                    Text("Wallet \$${v.ownerCash}", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                }
            }
        }
    }
}
