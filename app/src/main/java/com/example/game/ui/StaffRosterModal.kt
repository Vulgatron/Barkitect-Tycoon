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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.game.model.*
import com.example.ui.theme.*
import java.util.Locale

private enum class StaffRosterFilter(val label: String, val role: StaffRole?) {
    ALL("All Staff", null),
    RANGERS("Rangers", StaffRole.CLEANER),
    SCOOPERS("Scoop Crew", StaffRole.SCOOPER),
    ATTENDANTS("Attendants", StaffRole.ATTENDANT),
    TRAINERS("Trainers", StaffRole.TRAINER)
}

@Composable
fun StaffRosterModal(
    parkName: String,
    park: ParkState,
    franchiseCash: Int,
    onHireStaff: (StaffRole) -> Unit,
    onSetRangerDuty: (String, RangerDuty) -> Unit,
    onUpgradeStaff: (String) -> Unit,
    onFireStaff: (String) -> Unit,
    onJumpToStaff: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var activeFilter by remember { mutableStateOf(StaffRosterFilter.ALL) }

    val staffList = park.staff
    val dailyPayroll = remember(staffList) { park.projectedDailyPayroll() }

    val filteredStaff = remember(staffList, activeFilter) {
        val base = if (activeFilter.role == null) staffList else staffList.filter { it.role == activeFilter.role }
        // Deterministic stable sort: Role -> Name A-Z -> ID (zero jumpiness)
        base.sortedWith(
            compareBy<StaffEntity> { it.role.ordinal }
                .thenBy { it.name.lowercase(Locale.US) }
                .thenBy { it.id }
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.62f))
            .clickable(onClick = onDismiss)
            .padding(horizontal = 20.dp, vertical = 14.dp)
            .testTag("staff_roster_modal"),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(22.dp),
            shadowElevation = 18.dp,
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 800.dp)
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
                                imageVector = Icons.Filled.Badge,
                                contentDescription = null,
                                tint = MeadowAccent,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Column {
                            Text(
                                text = "Park Staff Roster",
                                style = MaterialTheme.typography.titleLarge,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "$parkName • ${staffList.size} hired • Daily Payroll: -\$$dailyPayroll/day",
                                style = MaterialTheme.typography.bodySmall,
                                color = HudTextSecondary
                            )
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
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
                                .size(36.dp)
                                .clip(CircleShape)
                                .background(ForestSurface)
                                .testTag("close_staff_roster_modal")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Close,
                                contentDescription = "Close staff roster",
                                tint = HudTextPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }

                // Quick-Hire Strip
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    for (role in StaffRole.entries) {
                        val canAfford = franchiseCash >= role.hireCost
                        val count = staffList.count { it.role == role }
                        Surface(
                            color = ForestSurface,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .border(1.dp, role.uniformColor.copy(alpha = 0.65f), RoundedCornerShape(12.dp))
                                .clickable(enabled = canAfford) { onHireStaff(role) }
                                .testTag("roster_hire_${role.name.lowercase()}")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(7.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(10.dp)
                                        .clip(CircleShape)
                                        .background(role.uniformColor)
                                )
                                Column {
                                    Text(
                                        text = "+ ${role.title} ($count)",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (canAfford) HudTextPrimary else HudTextSecondary,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Text(
                                        text = "Hire \$${role.hireCost} • \$${role.dailyWage}/d",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (canAfford) CashGreen else CoralAlert
                                    )
                                }
                            }
                        }
                    }
                }

                // Role Filter Pills
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    for (filter in StaffRosterFilter.entries) {
                        val count = if (filter.role == null) staffList.size else staffList.count { it.role == filter.role }
                        val selected = activeFilter == filter
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (selected) MeadowAccent else ForestSurface)
                                .border(1.dp, if (selected) MeadowAccent else HudBorder, RoundedCornerShape(10.dp))
                                .clickable { activeFilter = filter }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                                .testTag("staff_filter_${filter.name.lowercase()}"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Text(
                                text = filter.label,
                                style = MaterialTheme.typography.labelLarge,
                                color = if (selected) ForestDeep else HudTextPrimary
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

                // Staff List
                if (filteredStaff.isEmpty()) {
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
                            Icon(Icons.Filled.Groups, contentDescription = null, tint = WarmGold, modifier = Modifier.size(34.dp))
                            Text(
                                text = "No staff hired in this role yet.",
                                style = MaterialTheme.typography.titleMedium,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "Use the Quick-Hire bar above to recruit Rangers, Scoop Crew, Ride & Stall Attendants, or Dog Trainers.",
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
                        items(filteredStaff, key = { it.id }) { member ->
                            StaffMemberCard(
                                staff = member,
                                franchiseCash = franchiseCash,
                                onSetDuty = { duty -> onSetRangerDuty(member.id, duty) },
                                onTrain = { onUpgradeStaff(member.id) },
                                onFire = { onFireStaff(member.id) },
                                onJump = { onJumpToStaff(member.id) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StaffMemberCard(
    staff: StaffEntity,
    franchiseCash: Int,
    onSetDuty: (RangerDuty) -> Unit,
    onTrain: () -> Unit,
    onFire: () -> Unit,
    onJump: () -> Unit
) {
    val dailyWage = staff.role.dailyWage + (staff.level - 1) * 18
    val trainCost = GameCatalog.staffUpgradeCost(staff.role, staff.level)

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
            .testTag("staff_roster_item_${staff.id}")
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .clip(CircleShape)
                        .background(staff.role.uniformColor.copy(alpha = 0.22f))
                        .border(1.5.dp, staff.role.uniformColor, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = staff.name.take(1).uppercase(Locale.US),
                        style = MaterialTheme.typography.titleMedium,
                        color = staff.role.uniformColor,
                        fontWeight = FontWeight.Bold
                    )
                }

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = staff.name,
                            style = MaterialTheme.typography.titleSmall,
                            color = HudTextPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Surface(color = WarmAmberContainer, shape = RoundedCornerShape(6.dp)) {
                            Text(
                                text = "Lvl ${staff.level}",
                                style = MaterialTheme.typography.labelSmall,
                                color = WarmGold,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                            )
                        }
                        Text(
                            text = staff.role.title,
                            style = MaterialTheme.typography.labelSmall,
                            color = staff.role.uniformColor,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Text(
                        text = "${staff.thoughts.firstOrNull() ?: staff.activity.label} • Wage: \$$dailyWage/day",
                        style = MaterialTheme.typography.bodySmall,
                        color = HudTextSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                // Actions: Jump, Train, Dismiss
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    OutlinedButton(
                        onClick = onJump,
                        contentPadding = PaddingValues(horizontal = 9.dp, vertical = 4.dp),
                        modifier = Modifier
                            .height(34.dp)
                            .testTag("staff_jump_${staff.id}")
                    ) {
                        Icon(Icons.Filled.MyLocation, contentDescription = null, tint = SkyWater, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Jump", style = MaterialTheme.typography.labelMedium, color = HudTextPrimary)
                    }

                    if (staff.level < 5) {
                        Button(
                            onClick = onTrain,
                            enabled = franchiseCash >= trainCost,
                            colors = ButtonDefaults.buttonColors(containerColor = WarmGold),
                            contentPadding = PaddingValues(horizontal = 9.dp, vertical = 4.dp),
                            modifier = Modifier
                                .height(34.dp)
                                .testTag("staff_train_${staff.id}")
                        ) {
                            Text("Lvl ${staff.level + 1} \$$trainCost", style = MaterialTheme.typography.labelMedium, color = ForestDeep)
                        }
                    } else {
                        Surface(color = WarmAmberContainer, shape = RoundedCornerShape(8.dp)) {
                            Text(
                                text = "MAX",
                                style = MaterialTheme.typography.labelSmall,
                                color = WarmGold,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp)
                            )
                        }
                    }

                    IconButton(
                        onClick = onFire,
                        modifier = Modifier
                            .size(34.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(CoralContainer)
                            .testTag("staff_fire_${staff.id}")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.PersonRemove,
                            contentDescription = "Dismiss ${staff.name}",
                            tint = CoralAlert,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
            }

            // Inline 3-way Ranger Duty selector for Park Rangers
            if (staff.role == StaffRole.CLEANER) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text("Duty:", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                    for (duty in RangerDuty.entries) {
                        val active = staff.duty == duty
                        val dutyAccent = when (duty) {
                            RangerDuty.REPAIRS -> WarmGold
                            RangerDuty.CLEANING -> SkyWater
                            RangerDuty.FLOATING -> MeadowAccent
                        }
                        Surface(
                            color = if (active) dutyAccent else ForestDeep,
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier
                                .border(1.dp, if (active) dutyAccent else HudBorder, RoundedCornerShape(8.dp))
                                .clickable { onSetDuty(duty) }
                                .testTag("roster_duty_${staff.id}_${duty.name.lowercase()}")
                        ) {
                            Text(
                                text = duty.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (active) ForestDeep else HudTextPrimary,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}
