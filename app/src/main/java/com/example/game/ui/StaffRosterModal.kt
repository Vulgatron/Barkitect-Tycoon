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
import com.example.game.engine.ParkBalance
import com.example.game.engine.ParkEconomy
import com.example.game.engine.StaffPayTier
import com.example.game.model.*
import com.example.ui.theme.*
import java.util.Locale
import kotlin.math.roundToInt

private enum class StaffModalTab(val label: String) {
    ROSTER("Team Roster"),
    FEEDBACK("Staff Feedback")
}

private enum class StaffRosterFilter(val label: String, val role: StaffRole?) {
    ALL("All Staff", null),
    RANGERS("Rangers", StaffRole.CLEANER),
    SCOOPERS("Scoop Crew", StaffRole.SCOOPER),
    ATTENDANTS("Attendants", StaffRole.ATTENDANT),
    TRAINERS("Trainers", StaffRole.TRAINER)
}

private enum class StaffFeedbackFilter(val label: String, val category: StaffFeedbackCategory?) {
    ALL("All", null),
    PAY("Pay", StaffFeedbackCategory.PAY),
    WORKLOAD("Workload", StaffFeedbackCategory.WORKLOAD),
    EQUIPMENT("Equipment", StaffFeedbackCategory.EQUIPMENT),
    CLEANLINESS("Cleanliness", StaffFeedbackCategory.CLEANLINESS),
    MORALE("Morale", StaffFeedbackCategory.MORALE)
}

@Composable
fun StaffRosterModal(
    parkName: String,
    park: ParkState,
    franchiseCash: Int,
    onHireStaff: (StaffRole) -> Unit,
    onSetRangerDuty: (String, RangerDuty) -> Unit,
    onSetStaffWage: (String, Int) -> Unit,
    onResetStaffWage: (String) -> Unit,
    onMarkStaffFeedbackRead: () -> Unit,
    onUpgradeStaff: (String) -> Unit,
    onFireStaff: (String) -> Unit,
    onJumpToStaff: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var activeTab by remember { mutableStateOf(StaffModalTab.ROSTER) }
    var activeFilter by remember { mutableStateOf(StaffRosterFilter.ALL) }
    var feedbackFilter by remember { mutableStateOf(StaffFeedbackFilter.ALL) }

    val staffList = park.staff
    val dailyPayroll = remember(staffList) { park.projectedDailyPayroll() }

    LaunchedEffect(activeTab, park.unreadStaffFeedbackCount) {
        if (activeTab == StaffModalTab.FEEDBACK && park.unreadStaffFeedbackCount > 0) {
            onMarkStaffFeedbackRead()
        }
    }

    val filteredStaff = remember(staffList, activeFilter) {
        val base = if (activeFilter.role == null) staffList else staffList.filter { it.role == activeFilter.role }
        base.sortedWith(
            compareBy<StaffEntity> { it.role.ordinal }
                .thenBy { it.name.lowercase(Locale.US) }
                .thenBy { it.id }
        )
    }

    val filteredFeedback = remember(park.staffFeedback, feedbackFilter) {
        if (feedbackFilter.category == null) park.staffFeedback
        else park.staffFeedback.filter { it.category == feedbackFilter.category }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.62f))
            .clickable(onClick = onDismiss)
            .statusBarsPadding()
            .navigationBarsPadding()
            .displayCutoutPadding()
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .testTag("staff_roster_modal"),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(22.dp),
            shadowElevation = 18.dp,
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 820.dp)
                .fillMaxHeight(0.92f)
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
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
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
                                text = "Park Staff & Team Pulse",
                                style = MaterialTheme.typography.titleLarge,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "$parkName • ${staffList.size} hired • Payroll: -\$$dailyPayroll/day (4 shifts)",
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
                                .size(42.dp)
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

                // Top Segmented Tab Switch: Team Roster vs Dedicated Staff Feedback
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    for (tab in StaffModalTab.entries) {
                        val selected = activeTab == tab
                        val count = if (tab == StaffModalTab.ROSTER) staffList.size else park.staffFeedback.size
                        val unread = if (tab == StaffModalTab.FEEDBACK) park.unreadStaffFeedbackCount else 0
                        Surface(
                            color = if (selected) MeadowAccent else ForestSurface,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 44.dp)
                                .border(
                                    width = 1.dp,
                                    color = when {
                                        selected -> MeadowAccent
                                        unread > 0 -> WarmGold
                                        else -> HudBorder
                                    },
                                    shape = RoundedCornerShape(12.dp)
                                )
                                .clickable {
                                    activeTab = tab
                                    if (tab == StaffModalTab.FEEDBACK && park.unreadStaffFeedbackCount > 0) {
                                        onMarkStaffFeedbackRead()
                                    }
                                }
                                .testTag("staff_modal_tab_${tab.name.lowercase()}")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center
                            ) {
                                Icon(
                                    imageVector = if (tab == StaffModalTab.ROSTER) Icons.Filled.Groups else Icons.Filled.Assignment,
                                    contentDescription = null,
                                    tint = if (selected) ForestDeep else if (unread > 0) WarmGold else SkyWater,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = "${tab.label} ($count)",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = if (selected) ForestDeep else HudTextPrimary,
                                    fontWeight = FontWeight.Bold
                                )
                                if (unread > 0) {
                                    Spacer(Modifier.width(6.dp))
                                    Box(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CoralAlert)
                                            .padding(horizontal = 6.dp, vertical = 1.dp)
                                    ) {
                                        Text(
                                            text = "$unread new",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Color.White,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                if (activeTab == StaffModalTab.ROSTER) {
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
                                            text = "Hire \$${role.hireCost} • Fair \$${role.dailyWage}/d",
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
                                    onSetWage = { wage -> onSetStaffWage(member.id, wage) },
                                    onResetWage = { onResetStaffWage(member.id) },
                                    onTrain = { onUpgradeStaff(member.id) },
                                    onFire = { onFireStaff(member.id) },
                                    onJump = { onJumpToStaff(member.id) }
                                )
                            }
                        }
                    }
                } else {
                    // DEDICATED STAFF FEEDBACK CHANNEL (Separate from Guest BarkFeed)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        for (filter in StaffFeedbackFilter.entries) {
                            val selected = feedbackFilter == filter
                            val count = if (filter.category == null) park.staffFeedback.size
                            else park.staffFeedback.count { it.category == filter.category }
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (selected) SkyWater else ForestSurface)
                                    .border(1.dp, if (selected) SkyWater else HudBorder, RoundedCornerShape(10.dp))
                                    .clickable { feedbackFilter = filter }
                                    .padding(horizontal = 10.dp, vertical = 6.dp)
                                    .testTag("staff_feedback_filter_${filter.name.lowercase()}"),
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

                    if (filteredFeedback.isEmpty()) {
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
                                Icon(Icons.Filled.Assignment, contentDescription = null, tint = SkyWater, modifier = Modifier.size(34.dp))
                                Text(
                                    text = "No staff reports yet.",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = HudTextPrimary
                                )
                                Text(
                                    text = "Your team posts pay, workload, breakdown, cleanliness, and morale reports here — completely separate from guest BarkFeed reviews.",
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
                            items(filteredFeedback, key = { it.id }) { entry ->
                                val stillEmployed = staffList.any { it.id == entry.staffId }
                                StaffFeedbackCard(
                                    entry = entry,
                                    stillEmployed = stillEmployed,
                                    onJump = { onJumpToStaff(entry.staffId) },
                                    onReviewPay = {
                                        activeFilter = StaffRosterFilter.ALL
                                        activeTab = StaffModalTab.ROSTER
                                    }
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
private fun StaffMemberCard(
    staff: StaffEntity,
    franchiseCash: Int,
    onSetDuty: (RangerDuty) -> Unit,
    onSetWage: (Int) -> Unit,
    onResetWage: () -> Unit,
    onTrain: () -> Unit,
    onFire: () -> Unit,
    onJump: () -> Unit
) {
    val payEval = ParkEconomy.evaluateStaffPay(staff)
    val effMult = ParkEconomy.staffEfficiencyMultiplier(staff)
    val effPct = ((effMult - 1f) * 100f).roundToInt()
    val minWage = ParkEconomy.minStaffDailyWage(staff.role, staff.level)
    val maxWage = ParkEconomy.maxStaffDailyWage(staff.role, staff.level)
    val trainCost = GameCatalog.staffUpgradeCost(staff.role, staff.level)

    val (payBg, payFg) = when (payEval.tier) {
        StaffPayTier.GENEROUS -> ForestPrimary to CashGreen
        StaffPayTier.FAIR -> ForestDeep to MeadowLight
        StaffPayTier.TIGHT -> WarmAmberContainer to WarmGold
        StaffPayTier.UNDERPAID -> CoralContainer to CoralAlert
    }

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(
                width = 1.dp,
                color = if (payEval.tier == StaffPayTier.UNDERPAID) CoralAlert.copy(alpha = 0.7f) else HudBorder,
                shape = RoundedCornerShape(14.dp)
            )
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
                        Surface(
                            color = payBg,
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier.border(0.8.dp, payFg.copy(alpha = 0.6f), RoundedCornerShape(6.dp))
                        ) {
                            Text(
                                text = payEval.tier.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = payFg,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                            )
                        }
                    }
                    Text(
                        text = "${staff.role.title} • Morale ${staff.morale.roundToInt()}% • Speed ${if (effPct >= 0) "+$effPct%" else "$effPct%"}",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (effPct < 0) CoralAlert else MeadowLight,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "\"${staff.thoughts.firstOrNull() ?: staff.activity.label}\"",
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

            // Per-Employee Daily Wage Adjustment Row
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(ForestDeep.copy(alpha = 0.72f))
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Daily Wage: \$${payEval.actualWage}/day (Fair \$${payEval.fairWage})",
                        style = MaterialTheme.typography.labelMedium,
                        color = payFg,
                        fontWeight = FontWeight.Bold
                    )
                    if (payEval.actualWage != payEval.fairWage) {
                        Surface(
                            color = ForestPrimary,
                            shape = RoundedCornerShape(7.dp),
                            modifier = Modifier
                                .border(1.dp, MeadowAccent.copy(alpha = 0.6f), RoundedCornerShape(7.dp))
                                .clickable(onClick = onResetWage)
                                .testTag("staff_wage_fair_${staff.id}")
                        ) {
                            Text(
                                text = "Set Fair \$${payEval.fairWage}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MeadowAccent,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    FilledTonalIconButton(
                        onClick = { onSetWage(payEval.actualWage - ParkBalance.STAFF_WAGE_STEP) },
                        enabled = payEval.actualWage > minWage,
                        colors = IconButtonDefaults.filledTonalIconButtonColors(
                            containerColor = ForestPrimary,
                            contentColor = HudTextPrimary
                        ),
                        modifier = Modifier
                            .size(36.dp)
                            .testTag("staff_wage_minus_${staff.id}")
                    ) {
                        Icon(Icons.Filled.Remove, contentDescription = "Decrease ${staff.name} wage", modifier = Modifier.size(16.dp))
                    }
                    Slider(
                        value = payEval.actualWage.toFloat(),
                        onValueChange = { onSetWage(it.roundToInt()) },
                        valueRange = minWage.toFloat()..maxWage.toFloat(),
                        modifier = Modifier
                            .weight(1f)
                            .height(28.dp)
                            .testTag("staff_wage_slider_${staff.id}")
                    )
                    FilledTonalIconButton(
                        onClick = { onSetWage(payEval.actualWage + ParkBalance.STAFF_WAGE_STEP) },
                        enabled = payEval.actualWage < maxWage,
                        colors = IconButtonDefaults.filledTonalIconButtonColors(
                            containerColor = ForestPrimary,
                            contentColor = HudTextPrimary
                        ),
                        modifier = Modifier
                            .size(36.dp)
                            .testTag("staff_wage_plus_${staff.id}")
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = "Increase ${staff.name} wage", modifier = Modifier.size(16.dp))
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

@Composable
private fun StaffFeedbackCard(
    entry: StaffFeedbackEntry,
    stillEmployed: Boolean,
    onJump: () -> Unit,
    onReviewPay: () -> Unit
) {
    val (sentBg, sentFg) = when (entry.sentiment) {
        StaffFeedbackSentiment.URGENT -> CoralContainer to CoralAlert
        StaffFeedbackSentiment.NOTICE -> WarmAmberContainer to WarmGold
        StaffFeedbackSentiment.POSITIVE -> ForestPrimary to MeadowAccent
    }
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, sentFg.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
            .testTag("staff_feedback_item_${entry.id}")
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(entry.role.uniformColor.copy(alpha = 0.22f))
                            .border(1.5.dp, entry.role.uniformColor, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = entry.staffName.take(1).uppercase(Locale.US),
                            style = MaterialTheme.typography.labelLarge,
                            color = entry.role.uniformColor,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Column {
                        Text(
                            text = "${entry.staffName} • Lvl ${entry.staffLevel} ${entry.role.title}",
                            style = MaterialTheme.typography.titleSmall,
                            color = HudTextPrimary
                        )
                        Text(
                            text = "Day ${entry.dayNumber} • ${entry.category.label}",
                            style = MaterialTheme.typography.labelSmall,
                            color = HudTextSecondary
                        )
                    }
                }

                Surface(
                    color = sentBg,
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.border(1.dp, sentFg.copy(alpha = 0.6f), RoundedCornerShape(8.dp))
                ) {
                    Text(
                        text = entry.sentiment.label,
                        style = MaterialTheme.typography.labelSmall,
                        color = sentFg,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }

            Text(
                text = "\"${entry.message}\"",
                style = MaterialTheme.typography.bodyMedium,
                color = HudTextPrimary
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(ForestDeep.copy(alpha = 0.72f))
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = entry.actionableTip,
                    style = MaterialTheme.typography.labelSmall,
                    color = MeadowLight,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (entry.category == StaffFeedbackCategory.PAY && stillEmployed) {
                        TextButton(
                            onClick = onReviewPay,
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            modifier = Modifier.height(32.dp)
                        ) {
                            Text("Adjust Pay", style = MaterialTheme.typography.labelSmall, color = WarmGold, fontWeight = FontWeight.Bold)
                        }
                    }
                    if (stillEmployed) {
                        OutlinedButton(
                            onClick = onJump,
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            modifier = Modifier.height(32.dp)
                        ) {
                            Text("Locate", style = MaterialTheme.typography.labelSmall, color = SkyWater)
                        }
                    }
                }
            }
        }
    }
}
