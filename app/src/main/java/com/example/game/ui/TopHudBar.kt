package com.example.game.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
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
import androidx.compose.material.icons.outlined.WbTwilight
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.game.model.FranchiseState
import com.example.game.model.GameCatalog
import com.example.game.model.OneFingerCameraMode
import com.example.game.model.ParkEventType
import com.example.game.model.ParkId
import com.example.ui.theme.*
import java.util.Locale

private fun formatCompactCash(cash: Int, isCompact: Boolean): String {
    if (!isCompact) return String.format(Locale.US, "%,d", cash)
    val absCash = kotlin.math.abs(cash)
    return when {
        absCash >= 1_000_000 -> String.format(Locale.US, "%.1fM", cash / 1_000_000f)
        absCash >= 10_000 -> String.format(Locale.US, "%.1fk", cash / 1_000f)
        else -> String.format(Locale.US, "%,d", cash)
    }
}

private fun shortParkLabel(parkId: ParkId, fullName: String, isCompact: Boolean): String {
    if (!isCompact) return fullName
    return when (parkId) {
        ParkId.NEIGHBORHOOD_MEADOW -> "Meadow"
        ParkId.LAKESIDE_RETREAT -> "Lakeside"
        ParkId.DOWNTOWN_ROOFTOP -> "Rooftop"
    }
}

/**
 * Minimal Floating Corner Pills HUD:
 * - Top-Left Pill: Cash, Star Rating, Park Switcher, Weather + Day chip
 * - Top-Right Pill: Speed controls (II / 1x / 2x / 3x), Quick Photo Mode, Park Hub Menu (≡) with alert badge
 * Auto-scales density and shortens labels on compact outer foldable screens so pills never collide or clip.
 */
@Composable
fun FloatingTopHud(
    franchise: FranchiseState,
    unreadAutoPhotos: Int,
    onSelectPark: (ParkId) -> Unit,
    onSetSimSpeed: (Int) -> Unit,
    onToggleWeatherForecast: () -> Unit,
    onEnterPhotoMode: () -> Unit,
    onOpenParkHub: () -> Unit,
    isCompact: Boolean = false,
    hideParkHubButton: Boolean = false,
    modifier: Modifier = Modifier
) {
    val park = franchise.activePark
    val activeTheme = GameCatalog.parkThemes[park.parkId]!!
    var switcherExpanded by remember { mutableStateOf(false) }

    val backgroundAlertCount = franchise.parks.values.count {
        it.unlocked && it.parkId != franchise.activeParkId && it.alertBadge != null
    }
    val hubBadgeCount = park.brokenCount + park.unreadSocialCount + unreadAutoPhotos + park.pendingAppealsCount
    val hasCriticalAlert = park.brokenCount > 0 || backgroundAlertCount > 0 || park.pendingAppealsCount > 0

    val outerHPad = if (isCompact) 6.dp else 10.dp
    val outerVPad = if (isCompact) 3.dp else 6.dp
    val pillHPad = if (isCompact) 5.dp else 8.dp
    val pillVPad = if (isCompact) 3.dp else 5.dp
    val pillGap = if (isCompact) 4.dp else 7.dp
    val chipHPad = if (isCompact) 6.dp else 8.dp
    val chipVPad = if (isCompact) 4.dp else 5.dp

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = outerHPad, vertical = outerVPad),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        // TOP-LEFT FLOATING PILL: Cash, Stars, Park Switcher, Weather & Day
        Surface(
            color = HudScrimDark,
            shape = RoundedCornerShape(if (isCompact) 14.dp else 18.dp),
            shadowElevation = 8.dp,
            modifier = Modifier.border(1.dp, HudBorder, RoundedCornerShape(if (isCompact) 14.dp else 18.dp))
        ) {
            Row(
                modifier = Modifier.padding(horizontal = pillHPad, vertical = pillVPad),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(pillGap)
            ) {
                // Cash Pill
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(ForestPrimary)
                        .tutorialSpotlight(franchise.onboardingStep == 0, RoundedCornerShape(10.dp))
                        .padding(horizontal = chipHPad, vertical = chipVPad)
                        .testTag("hud_cash_display"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.AttachMoney,
                        contentDescription = "Franchise cash",
                        tint = CashGreen,
                        modifier = Modifier.size(if (isCompact) 13.dp else 15.dp)
                    )
                    Text(
                        text = formatCompactCash(franchise.cash, isCompact),
                        style = if (isCompact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                        color = CashGreen,
                        maxLines = 1
                    )
                }

                // Star Rating + mini progress bar (progress bar hidden on compact outer screens)
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(WarmAmberContainer)
                        .padding(horizontal = chipHPad, vertical = chipVPad)
                        .testTag("hud_rating_display"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Star,
                        contentDescription = "Park star rating",
                        tint = WarmGold,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = String.format(Locale.US, "%.1f", park.rating),
                        style = if (isCompact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                        color = WarmGold,
                        maxLines = 1
                    )
                    if (!isCompact) {
                        Box(
                            modifier = Modifier
                                .width(30.dp)
                                .height(5.dp)
                                .clip(CircleShape)
                                .background(ForestDeep)
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxHeight()
                                    .fillMaxWidth((park.rating / 5f).coerceIn(0f, 1f))
                                    .clip(CircleShape)
                                    .background(WarmGold)
                            )
                        }
                    }
                }

                // Park Switcher Dropdown
                Box {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(ForestSurface)
                            .border(
                                1.dp,
                                if (backgroundAlertCount > 0 || park.alertBadge != null) CoralAlert else HudBorder,
                                RoundedCornerShape(10.dp)
                            )
                            .clickable { switcherExpanded = true }
                            .padding(horizontal = chipHPad, vertical = chipVPad)
                            .testTag("park_switcher_button"),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Park,
                            contentDescription = "Switch park",
                            tint = MeadowAccent,
                            modifier = Modifier.size(if (isCompact) 13.dp else 14.dp)
                        )
                        Text(
                            text = shortParkLabel(park.parkId, activeTheme.name, isCompact),
                            style = if (isCompact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                            color = HudTextPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = if (isCompact) Modifier.widthIn(max = 76.dp) else Modifier
                        )
                        if (backgroundAlertCount > 0) {
                            Box(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(CoralAlert)
                                    .padding(horizontal = 4.dp, vertical = 1.dp)
                            ) {
                                Text(
                                    text = "!$backgroundAlertCount",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                        Icon(
                            imageVector = Icons.Filled.ArrowDropDown,
                            contentDescription = null,
                            tint = HudTextSecondary,
                            modifier = Modifier.size(15.dp)
                        )
                    }

                    DropdownMenu(
                        expanded = switcherExpanded,
                        onDismissRequest = { switcherExpanded = false },
                        modifier = Modifier.background(HudCardDark)
                    ) {
                        for (parkId in ParkId.entries) {
                            val pState = franchise.parks[parkId] ?: continue
                            val spec = GameCatalog.parkThemes[parkId]!!
                            DropdownMenuItem(
                                text = {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = spec.name,
                                                style = MaterialTheme.typography.titleSmall,
                                                color = if (pState.unlocked) HudTextPrimary else HudTextSecondary
                                            )
                                            Text(
                                                text = if (pState.unlocked) {
                                                    "${String.format(Locale.US, "%.1f", pState.rating)}★ • ${pState.structures.size} items"
                                                } else {
                                                    "Unlock: ${spec.unlockStars}★ + \$${String.format(Locale.US, "%,d", spec.unlockCost)}"
                                                },
                                                style = MaterialTheme.typography.bodySmall,
                                                color = HudTextSecondary
                                            )
                                        }
                                        if (pState.unlocked && pState.alertBadge != null) {
                                            Surface(
                                                color = CoralAlert,
                                                shape = RoundedCornerShape(6.dp)
                                            ) {
                                                Text(
                                                    text = pState.alertBadge,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = Color.White,
                                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                                )
                                            }
                                        } else if (!pState.unlocked) {
                                            Icon(
                                                imageVector = Icons.Filled.Lock,
                                                contentDescription = "Locked",
                                                tint = WarmGold,
                                                modifier = Modifier.size(15.dp)
                                            )
                                        }
                                    }
                                },
                                onClick = {
                                    switcherExpanded = false
                                    onSelectPark(parkId)
                                }
                            )
                        }
                    }
                }

                // Compact Weather + Day Chip
                val weather = park.weatherState.current
                val hasEvent = park.weatherState.activeEvent != ParkEventType.NONE
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (hasEvent) WarmAmberContainer else ForestSurface)
                        .border(1.dp, if (hasEvent) WarmGold else HudBorder, RoundedCornerShape(10.dp))
                        .clickable(onClick = onToggleWeatherForecast)
                        .padding(horizontal = chipHPad, vertical = chipVPad)
                        .testTag("weather_forecast_pill"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                ) {
                    Icon(
                        imageVector = weatherIcon(weather),
                        contentDescription = stringResource(R.string.cd_weather_forecast),
                        tint = weatherTint(weather),
                        modifier = Modifier.size(if (isCompact) 13.dp else 14.dp)
                    )
                    Text(
                        text = "D${franchise.dayNumber}",
                        style = if (isCompact) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge,
                        color = HudTextPrimary,
                        maxLines = 1
                    )
                    if (hasEvent) {
                        Icon(
                            imageVector = Icons.Filled.Celebration,
                            contentDescription = "Active event",
                            tint = WarmGold,
                            modifier = Modifier.size(12.dp)
                        )
                    }
                }
            }
        }

        // TOP-RIGHT FLOATING PILL: Speed Controls, Quick Photo Mode, Park Hub Menu (≡)
        Surface(
            color = HudScrimDark,
            shape = RoundedCornerShape(if (isCompact) 14.dp else 18.dp),
            shadowElevation = 8.dp,
            modifier = Modifier.border(1.dp, HudBorder, RoundedCornerShape(if (isCompact) 14.dp else 18.dp))
        ) {
            Row(
                modifier = Modifier.padding(horizontal = pillHPad, vertical = pillVPad),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(pillGap)
            ) {
                // Simulation Speed Controls (II / 1x / 2x / 3x)
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(ForestDeep)
                        .border(1.dp, HudBorder, RoundedCornerShape(10.dp))
                        .tutorialSpotlight(franchise.onboardingStep == 0, RoundedCornerShape(10.dp))
                        .padding(2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(1.dp)
                ) {
                    val speeds = listOf(0 to "II", 1 to "1x", 2 to "2x", 3 to "3x")
                    for ((spd, lbl) in speeds) {
                        val active = franchise.simSpeed == spd
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(7.dp))
                                .background(if (active) (if (spd == 0) WarmGold else MeadowAccent) else Color.Transparent)
                                .clickable { onSetSimSpeed(spd) }
                                .padding(horizontal = if (isCompact) 6.dp else 8.dp, vertical = if (isCompact) 3.dp else 4.dp)
                                .testTag("speed_btn_$spd"),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = lbl,
                                style = if (isCompact) MaterialTheme.typography.labelSmall else MaterialTheme.typography.labelMedium,
                                color = if (active) ForestDeep else HudTextSecondary,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1
                            )
                        }
                    }
                }

                if (!hideParkHubButton) {
                    // Quick Photo Mode Camera Button
                    IconButton(
                        onClick = onEnterPhotoMode,
                        modifier = Modifier
                            .size(if (isCompact) 28.dp else 32.dp)
                            .clip(CircleShape)
                            .background(WarmAmberContainer)
                            .border(1.dp, WarmGold.copy(alpha = 0.65f), CircleShape)
                            .testTag("photo_mode_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.CameraAlt,
                            contentDescription = stringResource(R.string.cd_photo_mode),
                            tint = WarmGold,
                            modifier = Modifier.size(if (isCompact) 14.dp else 16.dp)
                        )
                    }

                    // Park Hub Menu Button (≡) with unified unread/alert badge
                    Box {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(if (isCompact) 10.dp else 12.dp))
                                .background(if (hasCriticalAlert) CoralContainer else ForestPrimary)
                                .border(
                                    1.dp,
                                    if (hasCriticalAlert) CoralAlert else MeadowAccent.copy(alpha = 0.7f),
                                    RoundedCornerShape(if (isCompact) 10.dp else 12.dp)
                                )
                                .clickable(onClick = onOpenParkHub)
                                .padding(horizontal = if (isCompact) 7.dp else 10.dp, vertical = chipVPad)
                                .testTag("park_hub_menu_button"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(if (isCompact) 0.dp else 5.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Menu,
                                contentDescription = stringResource(R.string.cd_park_hub_menu),
                                tint = if (hasCriticalAlert) CoralAlert else MeadowAccent,
                                modifier = Modifier.size(16.dp)
                            )
                            if (!isCompact) {
                                Text(
                                    text = "Park Hub",
                                style = MaterialTheme.typography.labelLarge,
                                color = HudTextPrimary,
                                maxLines = 1
                            )
                        }
                    }
                        if (hubBadgeCount > 0) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .offset(x = 4.dp, y = (-4).dp)
                                    .clip(CircleShape)
                                    .background(if (park.brokenCount > 0) CoralAlert else SkyWater)
                                    .padding(horizontal = 4.dp, vertical = 1.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = if (hubBadgeCount > 9) "9+" else "$hubBadgeCount",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (park.brokenCount > 0) Color.White else ForestDeep,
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

/**
 * Slide-out Park Hub Drawer from the right edge.
 * Houses Installed Inventory, Visitors, Gate Fee, Daily Analytics, BarkFeed,
 * Photo Gallery, Photo Mode, Lighting, Audio, and Save/Backup.
 */
@Composable
fun ParkHubDrawer(
    visible: Boolean,
    franchise: FranchiseState,
    unreadAutoPhotos: Int,
    onDismiss: () -> Unit,
    onOpenInventory: () -> Unit,
    onOpenPrices: () -> Unit,
    onOpenStaffRoster: () -> Unit,
    onOpenFinanceLedger: () -> Unit,
    onOpenBannedGuests: () -> Unit,
    onOpenVisitorDirectory: () -> Unit,
    onOpenEntranceFee: () -> Unit,
    onOpenAnalytics: () -> Unit,
    onOpenSocialFeed: () -> Unit,
    onOpenPhotoGallery: () -> Unit,
    onEnterPhotoMode: () -> Unit,
    onToggleGoldenHour: () -> Unit,
    onToggleMute: () -> Unit,
    onToggleInvertRotation: () -> Unit,
    onSetOneFingerMode: (OneFingerCameraMode) -> Unit,
    onOpenSaveMenu: () -> Unit
) {
    val park = franchise.activePark
    val activeTheme = GameCatalog.parkThemes[park.parkId]!!

    AnimatedVisibility(
        visible = visible,
        enter = fadeIn(),
        exit = fadeOut()
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black.copy(alpha = 0.45f))
                .clickable(onClick = onDismiss)
        )
    }

    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.CenterEnd) {
        AnimatedVisibility(
            visible = visible,
            enter = slideInHorizontally(initialOffsetX = { it }),
            exit = slideOutHorizontally(targetOffsetX = { it })
        ) {
            Surface(
                color = HudCardDark,
                shape = RoundedCornerShape(topStart = 22.dp, bottomStart = 22.dp),
                shadowElevation = 20.dp,
                modifier = Modifier
                    .fillMaxHeight()
                    .width(288.dp)
                    .border(
                        1.5.dp,
                        HudBorder,
                        RoundedCornerShape(topStart = 22.dp, bottomStart = 22.dp)
                    )
                    .clickable(enabled = false) {}
                    .testTag("park_hub_drawer")
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .statusBarsPadding()
                        .navigationBarsPadding()
                        .displayCutoutPadding()
                        .padding(14.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    // Drawer Header
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Park Hub",
                                style = MaterialTheme.typography.titleLarge,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "${activeTheme.name} • Day ${franchise.dayNumber}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MeadowLight
                            )
                        }
                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(ForestSurface)
                                .testTag("close_park_hub_button")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Close,
                                contentDescription = "Close Park Hub",
                                tint = HudTextPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }

                    // Live Park Vitals Mini-Row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        HubMiniStat("Guests", "${park.visitors.size}", WarmGold, Modifier.weight(1f))
                        HubMiniStat("Clean", "${park.cleanliness.toInt()}%", MeadowAccent, Modifier.weight(1f))
                        HubMiniStat("Staff", "${park.staff.size}", SkyWater, Modifier.weight(1f))
                    }

                    HubSectionLabel("PARK MANAGEMENT")

                    HubMenuItem(
                        icon = Icons.Filled.Inventory2,
                        iconTint = MeadowAccent,
                        title = "Installed Inventory",
                        subtitle = "${park.structures.size} placed • Jump, Repair & Upgrade",
                        badgeText = if (park.brokenCount > 0) "${park.brokenCount} broken" else "${park.structures.size}",
                        badgeColor = if (park.brokenCount > 0) CoralAlert else ForestPrimary,
                        badgeTextColor = if (park.brokenCount > 0) Color.White else MeadowLight,
                        testTag = "hub_inventory_btn",
                        onClick = {
                            onDismiss()
                            onOpenInventory()
                        }
                    )

                    HubMenuItem(
                        icon = Icons.Filled.Sell,
                        iconTint = WarmGold,
                        title = "Park Prices",
                        subtitle = "Gate (\$0–\$100), Tiered Rides & Concessions",
                        badgeText = "\$${park.admissionFee}",
                        badgeColor = WarmAmberContainer,
                        badgeTextColor = WarmGold,
                        testTag = "hub_prices_btn",
                        onClick = {
                            onDismiss()
                            onOpenPrices()
                        }
                    )

                    val staffFeedbackUnread = park.unreadStaffFeedbackCount
                    HubMenuItem(
                        icon = Icons.Filled.Badge,
                        iconTint = if (staffFeedbackUnread > 0) WarmGold else SkyWater,
                        title = "Staff & Team Feedback",
                        subtitle = "Manage team, per-employee wages & staff reports",
                        badgeText = if (staffFeedbackUnread > 0) "$staffFeedbackUnread new" else "${park.staff.size} • -\$${park.projectedDailyPayroll()}/d",
                        badgeColor = if (staffFeedbackUnread > 0) CoralAlert else ForestPrimary,
                        badgeTextColor = if (staffFeedbackUnread > 0) Color.White else SkyWater,
                        testTag = "hub_staff_roster_btn",
                        onClick = {
                            onDismiss()
                            onOpenStaffRoster()
                        }
                    )

                    HubMenuItem(
                        icon = Icons.Filled.AccountBalance,
                        iconTint = CashGreen,
                        title = "Finances & Expenses",
                        subtitle = "Staff payroll log, ride tickets & revenue guide",
                        badgeText = "${if (park.finances.monthlyNet >= 0) "+" else ""}\$${park.finances.monthlyNet}",
                        badgeColor = ForestPrimary,
                        badgeTextColor = if (park.finances.monthlyNet >= 0) CashGreen else CoralAlert,
                        testTag = "hub_finance_ledger_btn",
                        onClick = {
                            onDismiss()
                            onOpenFinanceLedger()
                        }
                    )

                    HubMenuItem(
                        icon = Icons.Filled.Pets,
                        iconTint = WarmGold,
                        title = "Visitor Profiles",
                        subtitle = "Inspect dog breeds, traits & owner personas",
                        badgeText = "${park.visitors.size}",
                        badgeColor = WarmAmberContainer,
                        badgeTextColor = WarmGold,
                        testTag = "visitor_profiles_pill",
                        onClick = {
                            onDismiss()
                            onOpenVisitorDirectory()
                        }
                    )

                    val pendingAppeals = park.pendingAppealsCount
                    HubMenuItem(
                        icon = Icons.Filled.Gavel,
                        iconTint = CoralAlert,
                        title = "Banned List & Appeals",
                        subtitle = "Fines, banned guests & fee negotiations",
                        badgeText = when {
                            pendingAppeals > 0 -> "$pendingAppeals appeal${if (pendingAppeals == 1) "" else "s"}"
                            park.bannedGuests.isNotEmpty() -> "${park.bannedGuests.size} banned"
                            else -> null
                        },
                        badgeColor = if (pendingAppeals > 0) CoralAlert else ForestPrimary,
                        badgeTextColor = if (pendingAppeals > 0) Color.White else HudTextSecondary,
                        testTag = "hub_banned_guests_btn",
                        onClick = {
                            onDismiss()
                            onOpenBannedGuests()
                        }
                    )

                    HubMenuItem(
                        icon = Icons.Filled.ConfirmationNumber,
                        iconTint = SkyWater,
                        title = "Gate Admission Fee",
                        subtitle = "Adjust ticket price & move entrance gate",
                        badgeText = "\$${park.admissionFee}",
                        badgeColor = ForestPrimary,
                        badgeTextColor = CashGreen,
                        testTag = "admission_fee_pill",
                        onClick = {
                            onDismiss()
                            onOpenEntranceFee()
                        }
                    )

                    HubMenuItem(
                        icon = Icons.Filled.ShowChart,
                        iconTint = CashGreen,
                        title = "Daily Analytics",
                        subtitle = "7-day revenue, guest & satisfaction trends",
                        badgeText = "7D",
                        badgeColor = ForestPrimary,
                        badgeTextColor = CashGreen,
                        testTag = "daily_analytics_button",
                        onClick = {
                            onDismiss()
                            onOpenAnalytics()
                        }
                    )

                    HubSectionLabel("SOCIAL & PHOTOS")

                    HubMenuItem(
                        icon = Icons.Filled.Forum,
                        iconTint = SkyWater,
                        title = "BarkFeed Social",
                        subtitle = "Visitor reviews, puns & park feedback",
                        badgeText = if (park.unreadSocialCount > 0) "${park.unreadSocialCount} new" else null,
                        badgeColor = CoralAlert,
                        badgeTextColor = Color.White,
                        testTag = "social_feed_button",
                        onClick = {
                            onDismiss()
                            onOpenSocialFeed()
                        }
                    )

                    HubMenuItem(
                        icon = Icons.Filled.PhotoLibrary,
                        iconTint = WarmGold,
                        title = "Park Photo Gallery",
                        subtitle = "Auto-captured BarkCam moments & album",
                        badgeText = if (unreadAutoPhotos > 0) "$unreadAutoPhotos new" else null,
                        badgeColor = MeadowAccent,
                        badgeTextColor = ForestDeep,
                        testTag = "photo_gallery_button",
                        onClick = {
                            onDismiss()
                            onOpenPhotoGallery()
                        }
                    )

                    HubMenuItem(
                        icon = Icons.Filled.CameraAlt,
                        iconTint = WarmGold,
                        title = "Photo Mode",
                        subtitle = "360° scenic viewfinder & filters",
                        badgeText = null,
                        badgeColor = ForestPrimary,
                        badgeTextColor = HudTextPrimary,
                        testTag = "hub_photo_mode_btn",
                        onClick = {
                            onDismiss()
                            onEnterPhotoMode()
                        }
                    )

                    HubSectionLabel("SETTINGS & SAVE")

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        HubQuickToggle(
                            icon = if (franchise.goldenHour) Icons.Outlined.WbTwilight else Icons.Filled.WbSunny,
                            label = if (franchise.goldenHour) "Golden" else "Daylight",
                            active = franchise.goldenHour,
                            accent = WarmGold,
                            testTag = "golden_hour_toggle",
                            onClick = onToggleGoldenHour,
                            modifier = Modifier.weight(1f)
                        )
                        HubQuickToggle(
                            icon = if (franchise.muted) Icons.Filled.VolumeOff else Icons.Filled.VolumeUp,
                            label = if (franchise.muted) "Muted" else "Sound On",
                            active = !franchise.muted,
                            accent = if (franchise.muted) CoralAlert else MeadowAccent,
                            testTag = "audio_mute_toggle",
                            onClick = onToggleMute,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // Camera Controls Settings Card
                    Surface(
                        color = ForestSurface,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, HudBorder, RoundedCornerShape(12.dp))
                    ) {
                        Column(
                            modifier = Modifier.padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("Invert Rotation", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                                    Text("Reverse 360° orbit drag direction", style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                                }
                                Switch(
                                    checked = franchise.invertRotation,
                                    onCheckedChange = { onToggleInvertRotation() },
                                    modifier = Modifier.testTag("invert_rotation_switch")
                                )
                            }

                            HorizontalDivider(color = HudBorder.copy(alpha = 0.5f))

                            Text("1-Finger Drag Behavior", style = MaterialTheme.typography.titleSmall, color = HudTextPrimary)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                for (mode in OneFingerCameraMode.entries) {
                                    val selected = franchise.oneFingerMode == mode
                                    Surface(
                                        color = if (selected) MeadowAccent else ForestDeep,
                                        shape = RoundedCornerShape(9.dp),
                                        modifier = Modifier
                                            .weight(1f)
                                            .border(1.dp, if (selected) MeadowAccent else HudBorder, RoundedCornerShape(9.dp))
                                            .clickable { onSetOneFingerMode(mode) }
                                            .testTag("camera_mode_${mode.id}")
                                    ) {
                                        Text(
                                            text = mode.label,
                                            style = MaterialTheme.typography.labelMedium,
                                            color = if (selected) ForestDeep else HudTextPrimary,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 7.dp)
                                        )
                                    }
                                }
                            }
                            Text(
                                text = franchise.oneFingerMode.hint,
                                style = MaterialTheme.typography.labelSmall,
                                color = MeadowLight
                            )
                        }
                    }

                    HubMenuItem(
                        icon = Icons.Filled.Save,
                        iconTint = HudTextPrimary,
                        title = "Save, Backup & Reset",
                        subtitle = "Export/import JSON or start fresh",
                        badgeText = null,
                        badgeColor = ForestPrimary,
                        badgeTextColor = HudTextPrimary,
                        testTag = "save_menu_button",
                        onClick = {
                            onDismiss()
                            onOpenSaveMenu()
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun HubSectionLabel(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.labelSmall,
        color = HudTextSecondary,
        fontWeight = FontWeight.Bold,
        modifier = Modifier.padding(top = 2.dp)
    )
}

@Composable
private fun HubMiniStat(label: String, value: String, accent: Color, modifier: Modifier = Modifier) {
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(10.dp),
        modifier = modifier.border(1.dp, HudBorder, RoundedCornerShape(10.dp))
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(value, style = MaterialTheme.typography.titleSmall, color = accent)
            Text(label, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
        }
    }
}

@Composable
private fun HubMenuItem(
    icon: ImageVector,
    iconTint: Color,
    title: String,
    subtitle: String,
    badgeText: String?,
    badgeColor: Color,
    badgeTextColor: Color,
    testTag: String,
    onClick: () -> Unit
) {
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, HudBorder, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .testTag(testTag)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(32.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(iconTint.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(18.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall, color = HudTextPrimary, maxLines = 1)
                Text(subtitle, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (badgeText != null) {
                Surface(color = badgeColor, shape = RoundedCornerShape(8.dp)) {
                    Text(
                        text = badgeText,
                        style = MaterialTheme.typography.labelSmall,
                        color = badgeTextColor,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun HubQuickToggle(
    icon: ImageVector,
    label: String,
    active: Boolean,
    accent: Color,
    testTag: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = if (active) accent.copy(alpha = 0.18f) else ForestSurface,
        shape = RoundedCornerShape(12.dp),
        modifier = modifier
            .border(1.dp, if (active) accent.copy(alpha = 0.7f) else HudBorder, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .testTag(testTag)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Icon(icon, contentDescription = label, tint = accent, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(5.dp))
            Text(label, style = MaterialTheme.typography.labelMedium, color = HudTextPrimary)
        }
    }
}
