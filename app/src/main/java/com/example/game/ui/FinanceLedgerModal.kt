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

private enum class LedgerTab(val label: String) {
    OVERVIEW("Finances & Payroll"),
    EXPENSE_LOG("Expense Log")
}

@Composable
fun FinanceLedgerModal(
    parkName: String,
    park: ParkState,
    franchiseCash: Int,
    dayNumber: Int,
    onDismiss: () -> Unit
) {
    var activeTab by remember { mutableStateOf(LedgerTab.OVERVIEW) }
    var selectedCategory by remember { mutableStateOf<FinanceLogCategory?>(null) }

    val fin = park.finances
    val projectedPayroll = remember(park.staff) { park.projectedDailyPayroll() }
    val todayRev = fin.todayAdmission + fin.todayRideTickets + fin.todayConcessions + fin.todayFines
    val sortedStaff = remember(park.staff) {
        park.staff.sortedWith(compareBy<StaffEntity> { it.role.ordinal }.thenBy { it.name.lowercase(Locale.US) })
    }
    val filteredLog = remember(fin.expenseLog, selectedCategory) {
        if (selectedCategory == null) fin.expenseLog
        else fin.expenseLog.filter { it.category == selectedCategory }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.62f))
            .clickable(onClick = onDismiss)
            .padding(horizontal = 20.dp, vertical = 14.dp)
            .testTag("finance_ledger_modal"),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(22.dp),
            shadowElevation = 18.dp,
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 820.dp)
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
                                .border(1.dp, WarmGold.copy(alpha = 0.7f), RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.AccountBalance, contentDescription = null, tint = WarmGold, modifier = Modifier.size(20.dp))
                        }
                        Column {
                            Text("Finance Ledger & Expense Log", style = MaterialTheme.typography.titleLarge, color = HudTextPrimary)
                            Text(
                                text = "$parkName • Day $dayNumber • Clear cashflow & daily staff payroll",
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
                                .testTag("close_finance_ledger_modal")
                        ) {
                            Icon(Icons.Filled.Close, contentDescription = "Close finance ledger", tint = HudTextPrimary, modifier = Modifier.size(18.dp))
                        }
                    }
                }

                // Top KPI Summary Strip
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    LedgerKpi("Today Revenue", "+\$$todayRev", CashGreen, Modifier.weight(1f))
                    LedgerKpi("Ride Tickets", "+\$${fin.todayRideTickets}", WarmGold, Modifier.weight(1f))
                    LedgerKpi("Est. Daily Payroll", "-\$$projectedPayroll/d", CoralAlert, Modifier.weight(1f))
                    LedgerKpi(
                        label = "Monthly Net",
                        value = "${if (fin.monthlyNet >= 0) "+" else ""}\$${fin.monthlyNet}",
                        accent = if (fin.monthlyNet >= 0) MeadowAccent else CoralAlert,
                        modifier = Modifier.weight(1f)
                    )
                }

                // Sub-tabs
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (tab in LedgerTab.entries) {
                        val selected = activeTab == tab
                        Surface(
                            color = if (selected) MeadowAccent else ForestSurface,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .border(1.dp, if (selected) MeadowAccent else HudBorder, RoundedCornerShape(10.dp))
                                .clickable { activeTab = tab }
                                .testTag("ledger_tab_${tab.name.lowercase()}")
                        ) {
                            Text(
                                text = if (tab == LedgerTab.EXPENSE_LOG) "${tab.label} (${fin.expenseLog.size})" else tab.label,
                                style = MaterialTheme.typography.labelLarge,
                                color = if (selected) ForestDeep else HudTextPrimary,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
                            )
                        }
                    }
                }

                if (activeTab == LedgerTab.OVERVIEW) {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        item {
                            // Plain-English Revenue & Expense Guide
                            Surface(
                                color = ForestSurface,
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text("How Park Finances Work", style = MaterialTheme.typography.titleMedium, color = WarmGold)
                                    FinanceExplainerRow(
                                        label = "Gate Admissions",
                                        todayVal = "+\$${fin.todayAdmission}",
                                        monthlyVal = "+\$${fin.monthlyAdmission}/mo",
                                        desc = "Paid immediately when guests walk through your Admission Gate (\$${park.admissionFee}/guest).",
                                        accent = CashGreen
                                    )
                                    FinanceExplainerRow(
                                        label = "Paid Rides & Slides",
                                        todayVal = "+\$${fin.todayRideTickets}",
                                        monthlyVal = "+\$${fin.monthlyRideTickets}/mo",
                                        desc = "Collected whenever dogs ride staffed Puppy Slides, Carousels, Splash Flumes, or Paw-Coasters.",
                                        accent = WarmGold
                                    )
                                    FinanceExplainerRow(
                                        label = "Concessions & Wash",
                                        todayVal = "+\$${fin.todayConcessions}",
                                        monthlyVal = "+\$${fin.monthlyConcessions}/mo",
                                        desc = "Earned from Treat Stands, Coffee Carts, and Groom & Wash stations staffed by Attendants.",
                                        accent = MeadowAccent
                                    )
                                    FinanceExplainerRow(
                                        label = "Fines & Ban Fees",
                                        todayVal = "+\$${fin.todayFines}",
                                        monthlyVal = "+\$${fin.monthlyFines}/mo",
                                        desc = "Automatic \$15 fines when guests walk away from pet waste, plus negotiated ban-lift fees.",
                                        accent = WarmGold
                                    )
                                    FinanceExplainerRow(
                                        label = "Staff Payroll",
                                        todayVal = "-\$${fin.todayWages} / -\$$projectedPayroll",
                                        monthlyVal = "-\$${fin.monthlyWages}/mo",
                                        desc = "Deducted smoothly in 4 shift installments per day (customized per employee). Yesterday: -\$${fin.lastDayWagesPaid}.",
                                        accent = CoralAlert
                                    )
                                    FinanceExplainerRow(
                                        label = "Repairs & Build",
                                        todayVal = "-\$${fin.todayMaintenance + fin.todayConstruction}",
                                        monthlyVal = "-\$${fin.monthlyMaintenance} maint",
                                        desc = "Instant emergency repairs, building new structures, upgrades, and land plot purchases.",
                                        accent = SkyWater
                                    )
                                }
                            }
                        }

                        // Itemized Staff Payroll Table
                        item {
                            Surface(
                                color = ForestSurface,
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "Daily Staff Payroll Breakdown (${sortedStaff.size} staff)",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = HudTextPrimary
                                        )
                                        Text(
                                            text = "Total: -\$$projectedPayroll/day",
                                            style = MaterialTheme.typography.labelLarge,
                                            color = CoralAlert,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    if (sortedStaff.isEmpty()) {
                                        Text(
                                            text = "No staff currently on payroll. Hire Rangers, Scoop Crew, or Attendants as your park grows.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = HudTextSecondary
                                        )
                                    } else {
                                        for (st in sortedStaff) {
                                            val wage = com.example.game.engine.ParkEconomy.effectiveStaffDailyWage(st)
                                            val fair = com.example.game.engine.ParkEconomy.fairStaffDailyWage(st.role, st.level)
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(8.dp))
                                                    .background(ForestDeep.copy(alpha = 0.6f))
                                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.SpaceBetween
                                            ) {
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(8.dp)
                                                            .clip(CircleShape)
                                                            .background(st.role.uniformColor)
                                                    )
                                                    Text(
                                                        text = "${st.name} (Lvl ${st.level} ${st.role.title})",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = HudTextPrimary
                                                    )
                                                }
                                                Text(
                                                    text = if (wage != fair) "-\$$wage/day (fair \$$fair)" else "-\$$wage/day",
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = CoralAlert,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    // Expense & Payroll Log Tab
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        LogFilterPill("All", selectedCategory == null) { selectedCategory = null }
                        for (cat in FinanceLogCategory.entries) {
                            LogFilterPill(cat.label, selectedCategory == cat) { selectedCategory = cat }
                        }
                    }

                    if (filteredLog.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .weight(1f)
                                .clip(RoundedCornerShape(14.dp))
                                .background(ForestDeep.copy(alpha = 0.65f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "No transactions recorded in this category yet. Staff payroll logs automatically at the end of each day.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = HudTextSecondary,
                                modifier = Modifier.padding(24.dp)
                            )
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier
                                .fillMaxWidth()
                                .weight(1f),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            items(filteredLog, key = { it.id }) { entry ->
                                val isPositive = entry.amount >= 0
                                val catColor = when (entry.category) {
                                    FinanceLogCategory.PAYROLL -> CoralAlert
                                    FinanceLogCategory.STAFF_HIRE -> WarmGold
                                    FinanceLogCategory.MAINTENANCE -> Color(0xFFFB923C)
                                    FinanceLogCategory.CONSTRUCTION -> SkyWater
                                    FinanceLogCategory.LAND -> MeadowAccent
                                    FinanceLogCategory.FINES_AND_FEES -> WarmGold
                                    FinanceLogCategory.DAILY_REVENUE -> CashGreen
                                }
                                Surface(
                                    color = ForestSurface,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, HudBorder, RoundedCornerShape(12.dp))
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 12.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Row(
                                            modifier = Modifier.weight(1f),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Surface(
                                                color = catColor.copy(alpha = 0.18f),
                                                shape = RoundedCornerShape(7.dp)
                                            ) {
                                                Text(
                                                    text = "D${entry.day} • ${entry.category.label}",
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = catColor,
                                                    fontWeight = FontWeight.Bold,
                                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                                                )
                                            }
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = entry.title,
                                                    style = MaterialTheme.typography.titleSmall,
                                                    color = HudTextPrimary,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = entry.detail,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = HudTextSecondary,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                        Text(
                                            text = if (isPositive) "+\$${entry.amount}" else "-\$${-entry.amount}",
                                            style = MaterialTheme.typography.titleSmall,
                                            color = if (isPositive) CashGreen else CoralAlert,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LedgerKpi(label: String, value: String, accent: Color, modifier: Modifier = Modifier) {
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(12.dp),
        modifier = modifier.border(1.dp, HudBorder, RoundedCornerShape(12.dp))
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(value, style = MaterialTheme.typography.titleMedium, color = accent, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun FinanceExplainerRow(
    label: String,
    todayVal: String,
    monthlyVal: String,
    desc: String,
    accent: Color
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(ForestDeep.copy(alpha = 0.55f))
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(label, style = MaterialTheme.typography.labelLarge, color = accent, fontWeight = FontWeight.Bold)
            Text(
                text = "Today: $todayVal  |  $monthlyVal",
                style = MaterialTheme.typography.labelMedium,
                color = HudTextPrimary
            )
        }
        Text(desc, style = MaterialTheme.typography.bodySmall, color = HudTextSecondary)
    }
}

@Composable
private fun LogFilterPill(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        color = if (selected) MeadowAccent else ForestSurface,
        shape = RoundedCornerShape(9.dp),
        modifier = Modifier
            .border(1.dp, if (selected) MeadowAccent else HudBorder, RoundedCornerShape(9.dp))
            .clickable(onClick = onClick)
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = if (selected) ForestDeep else HudTextPrimary,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
        )
    }
}
