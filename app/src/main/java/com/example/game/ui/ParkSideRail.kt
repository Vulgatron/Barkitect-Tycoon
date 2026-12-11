package com.example.game.ui

import androidx.compose.animation.animateContentSize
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.game.model.BuildTab
import com.example.game.model.BuildTool
import com.example.game.viewmodel.GameUiState
import com.example.ui.theme.*

/**
 * Full Left Side Rail designed for foldable inner screens, dual-screen devices, and tablets.
 * Consolidates Quick Sandbox Tools, all 7 Build Categories, and every Park Hub menu into one
 * ergonomic frosted vertical rail so the center 2.5D park canvas stays wide and unobstructed.
 */
@Composable
fun ParkSideRail(
    state: GameUiState,
    expanded: Boolean,
    onToggleExpanded: () -> Unit,
    onSelectTool: (BuildTool) -> Unit,
    onSelectBuildTab: (BuildTab) -> Unit,
    onOpenInventory: () -> Unit,
    onOpenPrices: () -> Unit,
    onOpenStaffRoster: () -> Unit,
    onOpenFinanceLedger: () -> Unit,
    onOpenBannedGuests: () -> Unit,
    onOpenSocialFeed: () -> Unit,
    onOpenVisitorDirectory: () -> Unit,
    onOpenPhotoGallery: () -> Unit,
    onOpenAnalytics: () -> Unit,
    onEnterPhotoMode: () -> Unit,
    onOpenSettingsAndHub: () -> Unit,
    modifier: Modifier = Modifier
) {
    val park = state.activePark
    val inventoryAlertCount = park.brokenCount + park.blockedStructureIds.size
    val pendingAppeals = park.pendingAppealsCount
    val staffUnread = park.unreadStaffFeedbackCount
    val totalAlerts = inventoryAlertCount + park.unreadSocialCount + state.unreadAutoPhotos + pendingAppeals + staffUnread

    Box(
        modifier = modifier
            .fillMaxHeight()
            .statusBarsPadding()
            .navigationBarsPadding()
            .displayCutoutPadding()
            .padding(start = 6.dp, top = 6.dp, bottom = 6.dp)
            .animateContentSize(),
        contentAlignment = Alignment.CenterStart
    ) {
        if (!expanded) {
            // Slim vertical pull-tab to reopen Side Rail anytime
            Surface(
                color = HudScrimDark,
                shape = RoundedCornerShape(14.dp),
                shadowElevation = 8.dp,
                modifier = Modifier
                    .width(30.dp)
                    .heightIn(min = 96.dp)
                    .border(1.dp, if (inventoryAlertCount > 0) CoralAlert else HudBorder, RoundedCornerShape(14.dp))
                    .clickable(onClick = onToggleExpanded)
                    .testTag("side_rail_expand_btn")
            ) {
                Column(
                    modifier = Modifier.padding(vertical = 10.dp, horizontal = 2.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.ChevronRight,
                        contentDescription = "Open side rail",
                        tint = MeadowAccent,
                        modifier = Modifier.size(18.dp)
                    )
                    if (totalAlerts > 0) {
                        Box(
                            modifier = Modifier
                                .size(18.dp)
                                .clip(CircleShape)
                                .background(if (inventoryAlertCount > 0) CoralAlert else WarmGold),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = totalAlerts.coerceAtMost(9).toString(),
                                color = if (inventoryAlertCount > 0) Color.White else ForestDeep,
                                fontSize = 9.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                    Icon(
                        imageVector = Icons.Filled.Pets,
                        contentDescription = null,
                        tint = WarmGold,
                        modifier = Modifier.size(14.dp)
                    )
                }
            }
            return
        }

        Surface(
            color = HudScrimDark,
            shape = RoundedCornerShape(18.dp),
            shadowElevation = 10.dp,
            modifier = Modifier
                .width(78.dp)
                .fillMaxHeight()
                .border(1.dp, HudBorder, RoundedCornerShape(18.dp))
                .testTag("park_side_rail")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 5.dp, vertical = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                // Header: Brand paw emblem + collapse chevron
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(ForestPrimary)
                        .clickable(onClick = onToggleExpanded)
                        .padding(horizontal = 6.dp, vertical = 5.dp)
                        .testTag("side_rail_collapse_btn"),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Filled.Pets,
                        contentDescription = "Barkitect menu",
                        tint = WarmGold,
                        modifier = Modifier.size(15.dp)
                    )
                    Icon(
                        imageVector = Icons.Filled.ChevronLeft,
                        contentDescription = "Collapse side rail",
                        tint = HudTextPrimary,
                        modifier = Modifier.size(16.dp)
                    )
                }

                Spacer(Modifier.height(5.dp))

                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState()),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    // --- SECTION 1: SANDBOX TOOLS ---
                    RailSectionHeader("TOOLS")
                    RailItemButton(
                        icon = Icons.Filled.TouchApp,
                        label = "Inspect",
                        active = state.activeTool is BuildTool.Inspect,
                        accent = SkyWater,
                        testTag = "rail_tool_inspect",
                        onClick = { onSelectTool(BuildTool.Inspect) }
                    )
                    RailItemButton(
                        icon = Icons.Filled.OpenWith,
                        label = "Move",
                        active = state.activeTool is BuildTool.Relocate,
                        accent = WarmGold,
                        testTag = "rail_tool_move",
                        onClick = { onSelectTool(BuildTool.Relocate(null)) }
                    )
                    RailItemButton(
                        icon = Icons.Filled.DeleteSweep,
                        label = "Clear",
                        active = state.activeTool is BuildTool.Bulldoze,
                        accent = CoralAlert,
                        testTag = "rail_tool_bulldoze",
                        onClick = { onSelectTool(BuildTool.Bulldoze) }
                    )

                    HorizontalDivider(modifier = Modifier.padding(vertical = 3.dp), color = HudBorder)

                    // --- SECTION 2: ALL 7 BUILD CATEGORIES ---
                    RailSectionHeader("BUILD")
                    val tutorialTargetTab = when (state.franchise.onboardingStep) {
                        2 -> BuildTab.PATHS
                        3, 5 -> BuildTab.ATTRACTIONS
                        4 -> BuildTab.FENCES
                        6 -> BuildTab.STAFF
                        else -> null
                    }
                    for (tab in BuildTab.entries) {
                        val active = state.dockExpanded && state.activeTab == tab
                        RailItemButton(
                            icon = buildTabIcon(tab),
                            label = buildTabShortLabel(tab),
                            active = active,
                            accent = MeadowAccent,
                            highlighted = tutorialTargetTab == tab,
                            testTag = "rail_tab_${tab.name.lowercase()}",
                            onClick = { onSelectBuildTab(tab) }
                        )
                    }

                    HorizontalDivider(modifier = Modifier.padding(vertical = 3.dp), color = HudBorder)

                    // --- SECTION 3: ALL PARK HUB MENUS ---
                    RailSectionHeader("PARK")
                    RailItemButton(
                        icon = Icons.Filled.Inventory2,
                        label = "Items",
                        active = state.showInventoryModal,
                        accent = if (inventoryAlertCount > 0) CoralAlert else MeadowAccent,
                        badge = if (inventoryAlertCount > 0) "$inventoryAlertCount" else "${park.structures.size}",
                        badgeAlert = inventoryAlertCount > 0,
                        testTag = "rail_hub_inventory",
                        onClick = onOpenInventory
                    )
                    RailItemButton(
                        icon = Icons.Filled.Sell,
                        label = "Prices",
                        active = state.showPricesModal,
                        accent = WarmGold,
                        badge = "\$${park.admissionFee}",
                        testTag = "rail_hub_prices",
                        onClick = onOpenPrices
                    )
                    RailItemButton(
                        icon = Icons.Filled.Badge,
                        label = "Staff",
                        active = state.showStaffRosterModal,
                        accent = if (staffUnread > 0) WarmGold else SkyWater,
                        badge = if (staffUnread > 0) "$staffUnread!" else "${park.staff.size}",
                        badgeAlert = staffUnread > 0,
                        testTag = "rail_hub_staff",
                        onClick = onOpenStaffRoster
                    )
                    RailItemButton(
                        icon = Icons.Filled.AccountBalanceWallet,
                        label = "Ledger",
                        active = state.showFinanceLedgerModal,
                        accent = CashGreen,
                        testTag = "rail_hub_finances",
                        onClick = onOpenFinanceLedger
                    )
                    RailItemButton(
                        icon = Icons.Filled.Forum,
                        label = "Feed",
                        active = state.showSocialFeed,
                        accent = WarmGold,
                        badge = if (park.unreadSocialCount > 0) "${park.unreadSocialCount}" else null,
                        badgeAlert = park.unreadSocialCount > 0,
                        testTag = "rail_hub_social",
                        onClick = onOpenSocialFeed
                    )
                    RailItemButton(
                        icon = Icons.Filled.Pets,
                        label = "Guests",
                        active = state.showVisitorDirectory,
                        accent = MeadowLight,
                        badge = "${park.visitors.size}",
                        testTag = "rail_hub_visitors",
                        onClick = onOpenVisitorDirectory
                    )
                    RailItemButton(
                        icon = Icons.Filled.Gavel,
                        label = "Banned",
                        active = state.showBannedGuestsModal,
                        accent = if (pendingAppeals > 0) CoralAlert else WarmGold,
                        badge = when {
                            pendingAppeals > 0 -> "$pendingAppeals"
                            park.bannedGuests.isNotEmpty() -> "${park.bannedGuests.size}"
                            else -> null
                        },
                        badgeAlert = pendingAppeals > 0,
                        testTag = "rail_hub_banned",
                        onClick = onOpenBannedGuests
                    )
                    RailItemButton(
                        icon = Icons.Filled.PhotoLibrary,
                        label = "Photos",
                        active = state.showPhotoGallery,
                        accent = WarmGold,
                        badge = if (state.unreadAutoPhotos > 0) "${state.unreadAutoPhotos}" else null,
                        badgeAlert = state.unreadAutoPhotos > 0,
                        testTag = "rail_hub_gallery",
                        onClick = onOpenPhotoGallery
                    )
                    RailItemButton(
                        icon = Icons.Filled.BarChart,
                        label = "Stats",
                        active = state.showAnalyticsModal,
                        accent = SkyWater,
                        testTag = "rail_hub_analytics",
                        onClick = onOpenAnalytics
                    )
                    RailItemButton(
                        icon = Icons.Filled.CameraAlt,
                        label = "Cam",
                        active = state.isPhotoMode,
                        accent = WarmGold,
                        testTag = "rail_hub_camera",
                        onClick = onEnterPhotoMode
                    )
                    RailItemButton(
                        icon = Icons.Filled.Tune,
                        label = "Menu",
                        active = state.showParkHubDrawer || state.showSaveDialog,
                        accent = HudTextPrimary,
                        testTag = "rail_hub_settings",
                        onClick = onOpenSettingsAndHub
                    )
                    Spacer(Modifier.height(4.dp))
                }
            }
        }
    }
}

@Composable
private fun RailSectionHeader(title: String) {
    Text(
        text = title,
        fontSize = 9.sp,
        fontWeight = FontWeight.ExtraBold,
        letterSpacing = 0.8.sp,
        color = HudTextSecondary,
        modifier = Modifier.padding(top = 2.dp, bottom = 1.dp)
    )
}

@Composable
private fun RailItemButton(
    icon: ImageVector,
    label: String,
    active: Boolean,
    accent: Color,
    highlighted: Boolean = false,
    badge: String? = null,
    badgeAlert: Boolean = false,
    testTag: String,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(if (active) accent.copy(alpha = 0.22f) else ForestSurface.copy(alpha = 0.72f))
            .border(
                width = if (active) 1.5.dp else 1.dp,
                color = if (active) accent else HudBorder.copy(alpha = 0.65f),
                shape = RoundedCornerShape(12.dp)
            )
            .tutorialSpotlight(highlighted, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 3.dp, vertical = 5.dp)
            .testTag(testTag),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (active) accent else HudTextPrimary,
                modifier = Modifier.size(18.dp)
            )
            Text(
                text = label,
                fontSize = 10.sp,
                lineHeight = 11.sp,
                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                color = if (active) accent else HudTextSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center
            )
        }
        if (badge != null) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(2.dp)
                    .clip(CircleShape)
                    .background(if (badgeAlert) CoralAlert else ForestDeep)
                    .border(0.75.dp, if (badgeAlert) Color.White else HudBorder, CircleShape)
                    .padding(horizontal = 4.dp, vertical = 1.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = badge,
                    fontSize = 8.sp,
                    lineHeight = 9.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (badgeAlert) Color.White else HudTextPrimary
                )
            }
        }
    }
}

private fun buildTabIcon(tab: BuildTab): ImageVector = when (tab) {
    BuildTab.PATHS -> Icons.Filled.Route
    BuildTab.FENCES -> Icons.Filled.Fence
    BuildTab.ATTRACTIONS -> Icons.Filled.Attractions
    BuildTab.AMENITIES -> Icons.Filled.Storefront
    BuildTab.STAFF -> Icons.Filled.Engineering
    BuildTab.LAND -> Icons.Filled.Map
    BuildTab.FINANCES -> Icons.Filled.Payments
}

private fun buildTabShortLabel(tab: BuildTab): String = when (tab) {
    BuildTab.PATHS -> "Paths"
    BuildTab.FENCES -> "Fences"
    BuildTab.ATTRACTIONS -> "Rides"
    BuildTab.AMENITIES -> "Shops"
    BuildTab.STAFF -> "Hire"
    BuildTab.LAND -> "Land"
    BuildTab.FINANCES -> "Cash"
}
