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
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.game.engine.GuestEnforcement
import com.example.game.engine.ParkBalance
import com.example.game.model.*
import com.example.ui.theme.*
import kotlin.math.roundToInt

/**
 * Banned Guests & Re-Entry Appeals Modal.
 * Lists banned repeat litter offenders, surfaces pending re-entry appeals at the top with
 * interactive Slider + +/- fee negotiation and live acceptance odds, and lets the manager
 * accept, counter-offer, decline, or pardon banned guests.
 */
@Composable
fun BannedGuestsModal(
    parkName: String,
    park: ParkState,
    currentDay: Int = 1,
    onSubmitAppealOffer: (profileId: String, requestedFee: Int) -> Unit,
    onDeclineAppeal: (profileId: String) -> Unit,
    onPardonGuest: (profileId: String) -> Unit,
    onDismiss: () -> Unit
) {
    val banned = park.bannedGuests
    val bannedIds = remember(banned) { banned.mapTo(HashSet()) { it.profileId } }
    val inParkProfileIds = remember(park.visitors) { park.visitors.mapTo(HashSet()) { it.profileId } }
    val pendingAppeals = remember(banned) { banned.filter { it.activeAppeal != null } }
    val waitingGuests = remember(banned) { banned.filter { it.activeAppeal == null } }
    val activeWatchlist = remember(park.guestProfiles, bannedIds, currentDay) {
        park.guestProfiles
            .filter { gp -> gp.profileId !in bannedIds && (gp.recentFinesCount(currentDay) > 0 || gp.totalFinesCount > 0) }
            .sortedWith(
                compareByDescending<GuestProfile> { it.recentFinesCount(currentDay) }
                    .thenByDescending { it.totalFinesCount }
                    .thenBy { it.ownerName }
            )
    }
    val totalOffensesLogged = remember(park.guestProfiles, banned) {
        val fromProfiles = park.guestProfiles.sumOf { it.totalFinesCount }
        val orphanBanned = banned.filter { b -> park.guestProfiles.none { it.profileId == b.profileId } }
            .sumOf { it.lifetimeOffensesCount }
        fromProfiles + orphanBanned
    }
    val totalEnforcementIncome = park.totalFinesCollected + park.totalBanFeesCollected

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(20.dp),
            shadowElevation = 16.dp,
            modifier = Modifier
                .fillMaxWidth(0.90f)
                .widthIn(max = 820.dp)
                .fillMaxHeight(0.88f)
                .border(1.5.dp, HudBorder, RoundedCornerShape(20.dp))
                .testTag("banned_guests_modal")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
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
                                .size(36.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(CoralContainer),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Gavel,
                                contentDescription = null,
                                tint = CoralAlert,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Column {
                            Text(
                                text = "Offense Tracker & Banned List — $parkName",
                                style = MaterialTheme.typography.titleMedium,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "\$${GuestEnforcement.LITTER_FINE_AMOUNT} auto-fine per unscooped mess • ${GuestEnforcement.BAN_STRIKE_THRESHOLD} offenses in ${GuestEnforcement.BAN_WINDOW_DAYS} days = Ban",
                                style = MaterialTheme.typography.bodySmall,
                                color = HudTextSecondary
                            )
                        }
                    }

                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .background(ForestSurface)
                            .testTag("close_banned_guests_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Close banned list",
                            tint = HudTextPrimary,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }

                // 4-Metric Live Enforcement & Offense Counter Strip
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    BannedSummaryStat(
                        label = "Total Offenses",
                        value = "$totalOffensesLogged",
                        accent = if (totalOffensesLogged > 0) WarmGold else HudTextPrimary,
                        modifier = Modifier
                            .weight(1f)
                            .testTag("total_offenses_counter")
                    )
                    BannedSummaryStat(
                        label = "Watchlist",
                        value = "${activeWatchlist.size}",
                        accent = if (activeWatchlist.isNotEmpty()) SkyWater else HudTextSecondary,
                        modifier = Modifier.weight(1f)
                    )
                    BannedSummaryStat(
                        label = "Banned",
                        value = "${banned.size}",
                        accent = if (banned.isNotEmpty()) CoralAlert else HudTextSecondary,
                        modifier = Modifier.weight(1f)
                    )
                    BannedSummaryStat(
                        label = "Fines & Fees",
                        value = "\$$totalEnforcementIncome",
                        accent = CashGreen,
                        modifier = Modifier.weight(1f)
                    )
                }

                if (banned.isEmpty() && activeWatchlist.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        contentAlignment = Alignment.Center
                    ) {
                        Surface(
                            color = ForestSurface,
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier
                                .fillMaxWidth(0.88f)
                                .border(1.dp, HudBorder, RoundedCornerShape(16.dp))
                        ) {
                            Column(
                                modifier = Modifier.padding(20.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.VerifiedUser,
                                    contentDescription = null,
                                    tint = MeadowAccent,
                                    modifier = Modifier.size(34.dp)
                                )
                                Text(
                                    text = "Clean Record — Zero Offenses Logged",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = HudTextPrimary
                                )
                                Text(
                                    text = "Every time a guest walks away without scooping after their dog, they are automatically fined \$${GuestEnforcement.LITTER_FINE_AMOUNT} and logged here with a live strike counter. Guests reaching ${GuestEnforcement.BAN_STRIKE_THRESHOLD} offenses in 7 days are automatically banned and can submit negotiable re-entry appeals.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = HudTextSecondary
                                )
                            }
                        }
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        if (pendingAppeals.isNotEmpty()) {
                            item(key = "hdr_appeals") {
                                Text(
                                    text = "PENDING RE-ENTRY APPEALS (${pendingAppeals.size})",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = WarmGold,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            items(pendingAppeals, key = { "appeal_${it.profileId}" }) { rec ->
                                PendingAppealCard(
                                    record = rec,
                                    parkRating = park.rating,
                                    onSubmitOffer = { fee -> onSubmitAppealOffer(rec.profileId, fee) },
                                    onDecline = { onDeclineAppeal(rec.profileId) }
                                )
                            }
                        }

                        if (waitingGuests.isNotEmpty()) {
                            item(key = "hdr_banned_roster") {
                                Text(
                                    text = "CURRENTLY BANNED (${waitingGuests.size})",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = CoralAlert,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(top = if (pendingAppeals.isNotEmpty()) 4.dp else 0.dp)
                                )
                            }
                            items(waitingGuests, key = { "banned_${it.profileId}" }) { rec ->
                                BannedWaitingRowCard(
                                    record = rec,
                                    currentDay = currentDay,
                                    onPardon = { onPardonGuest(rec.profileId) }
                                )
                            }
                        }

                        if (activeWatchlist.isNotEmpty()) {
                            item(key = "hdr_watchlist") {
                                Text(
                                    text = "ACTIVE OFFENSE WATCHLIST (${activeWatchlist.size})",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = SkyWater,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(top = if (banned.isNotEmpty()) 6.dp else 0.dp)
                                )
                            }
                            items(activeWatchlist, key = { "watch_${it.profileId}" }) { profile ->
                                ActiveOffenseWatchlistCard(
                                    profile = profile,
                                    currentDay = currentDay,
                                    isInPark = profile.profileId in inParkProfileIds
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
private fun BannedSummaryStat(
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
        Column(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleMedium,
                color = accent,
                fontWeight = FontWeight.ExtraBold
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = HudTextSecondary
            )
        }
    }
}

@Composable
private fun PendingAppealCard(
    record: BannedGuestRecord,
    parkRating: Float,
    onSubmitOffer: (Int) -> Unit,
    onDecline: () -> Unit
) {
    val appeal = record.activeAppeal ?: return
    val minFee = appeal.baseOffer
    val maxFee = appeal.baseOffer + GuestEnforcement.MAX_EXTRA_REQUEST
    val step = GuestEnforcement.COUNTER_OFFER_STEP
    var requestedFee by remember(appeal.appealId) { mutableIntStateOf(minFee) }

    val odds = GuestEnforcement.calculateAcceptanceOdds(
        baseOffer = appeal.baseOffer,
        requestedFee = requestedFee,
        parkRating = parkRating,
        persona = record.ownerPersona
    )
    val oddsPct = (odds * 100f).roundToInt()
    val oddsColor = when {
        odds >= 0.75f -> CashGreen
        odds >= 0.40f -> WarmGold
        else -> CoralAlert
    }
    val oddsLabel = when {
        requestedFee <= minFee -> "Guaranteed"
        odds >= 0.75f -> "Likely"
        odds >= 0.40f -> "Risky"
        else -> "Long Shot"
    }
    val extraRequested = (requestedFee - minFee).coerceAtLeast(0)

    val coatColor = GameCatalog.dogCoatColors[record.coatColorIndex % GameCatalog.dogCoatColors.size]
    val shirtColor = GameCatalog.ownerShirtColors[record.shirtColorIndex % GameCatalog.ownerShirtColors.size]

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.5.dp, WarmGold.copy(alpha = 0.75f), RoundedCornerShape(16.dp))
            .testTag("appeal_card_${record.profileId}")
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Top identity row
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                DualGuestAvatar(shirtColor = shirtColor, coatColor = coatColor)
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = "${record.ownerName} & ${record.dogName}",
                            style = MaterialTheme.typography.titleSmall,
                            color = HudTextPrimary
                        )
                        Surface(
                            color = record.ownerPersona.badgeColor.copy(alpha = 0.2f),
                            shape = RoundedCornerShape(6.dp)
                        ) {
                            Text(
                                text = record.ownerPersona.title,
                                style = MaterialTheme.typography.labelSmall,
                                color = record.ownerPersona.badgeColor,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                            )
                        }
                    }
                    Text(
                        text = "${record.dogBreed} • Banned Day ${record.bannedDay} • \$${record.totalFinesPaid} paid",
                        style = MaterialTheme.typography.bodySmall,
                        color = HudTextSecondary
                    )
                }
                Surface(
                    color = WarmAmberContainer,
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.border(1.dp, WarmGold.copy(alpha = 0.6f), RoundedCornerShape(8.dp))
                ) {
                    Text(
                        text = "Offers \$${appeal.baseOffer}",
                        style = MaterialTheme.typography.labelMedium,
                        color = WarmGold,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }

            OffenseCounterStrip(
                weeklyStrikes = record.offensesCount,
                lifetimeOffenses = record.lifetimeOffensesCount,
                timesBanned = record.timesBanned,
                offenseDays = record.offenseDays,
                isBanned = true
            )

            // Apology quote
            Surface(
                color = ForestDeep,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "\"${appeal.message}\"",
                    style = MaterialTheme.typography.bodySmall,
                    fontStyle = FontStyle.Italic,
                    color = ParchmentCream,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                )
            }

            // Counter-Offer Negotiation Panel (Slider + +/- + Live Acceptance Odds)
            Surface(
                color = ForestDeep.copy(alpha = 0.85f),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, HudBorder, RoundedCornerShape(12.dp))
            ) {
                Column(
                    modifier = Modifier.padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = if (extraRequested == 0) "Your Reinstatement Fee: \$$requestedFee" else "Counter-Offer: \$$requestedFee (+\$$extraRequested)",
                                style = MaterialTheme.typography.titleSmall,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "Request more money, or accept their offer directly",
                                style = MaterialTheme.typography.labelSmall,
                                color = HudTextSecondary
                            )
                        }
                        Surface(
                            color = oddsColor.copy(alpha = 0.18f),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .border(1.dp, oddsColor.copy(alpha = 0.7f), RoundedCornerShape(10.dp))
                                .testTag("appeal_odds_badge_${record.profileId}")
                        ) {
                            Text(
                                text = "$oddsPct% • $oddsLabel",
                                style = MaterialTheme.typography.labelMedium,
                                color = oddsColor,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                            )
                        }
                    }

                    // Live probability meter bar
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(CircleShape)
                            .background(ForestSurface)
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxHeight()
                                .fillMaxWidth(odds.coerceIn(0.05f, 1f))
                                .clip(CircleShape)
                                .background(oddsColor)
                        )
                    }

                    // Stepper - / Slider / Stepper +
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Surface(
                            color = if (requestedFee > minFee) ForestSurface else ForestSurface.copy(alpha = 0.45f),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .size(48.dp)
                                .border(1.dp, HudBorder, RoundedCornerShape(10.dp))
                                .clickable(enabled = requestedFee > minFee) {
                                    requestedFee = (requestedFee - step).coerceAtLeast(minFee)
                                }
                                .testTag("appeal_minus_btn_${record.profileId}")
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(
                                    text = "-$step",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (requestedFee > minFee) HudTextPrimary else HudTextSecondary,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }

                        Slider(
                            value = requestedFee.toFloat(),
                            onValueChange = { raw ->
                                val snapped = (((raw - minFee) / step).roundToInt() * step + minFee)
                                    .coerceIn(minFee, maxFee)
                                requestedFee = snapped
                            },
                            valueRange = minFee.toFloat()..maxFee.toFloat(),
                            steps = ((maxFee - minFee) / step - 1).coerceAtLeast(0),
                            colors = SliderDefaults.colors(
                                thumbColor = oddsColor,
                                activeTrackColor = oddsColor,
                                inactiveTrackColor = ForestSurface
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("appeal_slider_${record.profileId}")
                        )

                        Surface(
                            color = if (requestedFee < maxFee) ForestSurface else ForestSurface.copy(alpha = 0.45f),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .size(48.dp)
                                .border(1.dp, HudBorder, RoundedCornerShape(10.dp))
                                .clickable(enabled = requestedFee < maxFee) {
                                    requestedFee = (requestedFee + step).coerceAtMost(maxFee)
                                }
                                .testTag("appeal_plus_btn_${record.profileId}")
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(
                                    text = "+$step",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (requestedFee < maxFee) HudTextPrimary else HudTextSecondary,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }

            // Action Buttons Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onDecline,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("appeal_decline_btn_${record.profileId}")
                ) {
                    Icon(Icons.Filled.Block, contentDescription = null, tint = CoralAlert, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Decline", color = CoralAlert, fontWeight = FontWeight.Bold)
                }

                Button(
                    onClick = { onSubmitOffer(requestedFee) },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (extraRequested == 0) MeadowAccent else oddsColor,
                        contentColor = ForestDeep
                    ),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("appeal_submit_btn_${record.profileId}")
                ) {
                    Icon(
                        imageVector = if (extraRequested == 0) Icons.Filled.CheckCircle else Icons.Filled.Handshake,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = if (extraRequested == 0) {
                            "Accept \$$requestedFee & Lift Ban"
                        } else {
                            "Request \$$requestedFee ($oddsPct% odds)"
                        },
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }
        }
    }
}

@Composable
private fun BannedWaitingRowCard(
    record: BannedGuestRecord,
    currentDay: Int,
    onPardon: () -> Unit
) {
    val coatColor = GameCatalog.dogCoatColors[record.coatColorIndex % GameCatalog.dogCoatColors.size]
    val shirtColor = GameCatalog.ownerShirtColors[record.shirtColorIndex % GameCatalog.ownerShirtColors.size]
    val secsLeft = record.appealCooldownSec.roundToInt().coerceAtLeast(1)
    val daysLeft = GuestEnforcement.daysUntilAppealEligible(record, currentDay)

    val statusText = when {
        record.sentenceType == BanSentenceType.LIFETIME ->
            "Lifetime Ban • Permanently barred (no appeals)"
        record.sentenceType == BanSentenceType.ONE_YEAR -> {
            val rem = ((record.banExpiresDay ?: (record.bannedDay + ParkBalance.ONE_YEAR_BAN_DAYS)) - currentDay).coerceAtLeast(1)
            "1-Year Ban • $rem days remaining (no appeals)"
        }
        daysLeft > 0 ->
            "1-Week Min Ban • Appeal eligible in $daysLeft day${if (daysLeft == 1) "" else "s"}"
        secsLeft <= 20 -> "Preparing a re-entry appeal soon..."
        else -> "Eligible • Next appeal in ~${secsLeft}s"
    }
    val statusColor = when {
        record.sentenceType == BanSentenceType.LIFETIME -> CoralAlert
        record.sentenceType == BanSentenceType.ONE_YEAR -> WarmGold
        daysLeft > 0 -> SkyWater
        else -> WarmGold
    }

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(
                1.dp,
                if (record.sentenceType == BanSentenceType.LIFETIME) CoralAlert.copy(alpha = 0.65f) else HudBorder,
                RoundedCornerShape(14.dp)
            )
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                DualGuestAvatar(shirtColor = shirtColor, coatColor = coatColor)
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = "${record.ownerName} & ${record.dogName}",
                            style = MaterialTheme.typography.titleSmall,
                            color = HudTextPrimary
                        )
                        if (record.sentenceType != BanSentenceType.STANDARD) {
                            Surface(
                                color = statusColor.copy(alpha = 0.18f),
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text(
                                    text = record.sentenceType.label,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = statusColor,
                                    fontWeight = FontWeight.ExtraBold,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                                )
                            }
                        }
                    }
                    Text(
                        text = "${record.dogBreed} • Banned Day ${record.bannedDay} • \$${record.totalFinesPaid} paid",
                        style = MaterialTheme.typography.bodySmall,
                        color = HudTextSecondary
                    )
                    Text(
                        text = statusText,
                        style = MaterialTheme.typography.labelSmall,
                        color = statusColor,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                OutlinedButton(
                    onClick = onPardon,
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("pardon_guest_btn_${record.profileId}")
                ) {
                    Text("Lift Ban (\$0)", style = MaterialTheme.typography.labelMedium, color = MeadowLight)
                }
            }
            OffenseCounterStrip(
                weeklyStrikes = record.offensesCount,
                lifetimeOffenses = record.lifetimeOffensesCount,
                timesBanned = record.timesBanned,
                offenseDays = record.offenseDays,
                isBanned = true
            )
        }
    }
}

@Composable
private fun ActiveOffenseWatchlistCard(
    profile: GuestProfile,
    currentDay: Int,
    isInPark: Boolean
) {
    val weeklyStrikes = profile.recentFinesCount(currentDay)
    val coatColor = GameCatalog.dogCoatColors[profile.coatColorIndex % GameCatalog.dogCoatColors.size]
    val shirtColor = GameCatalog.ownerShirtColors[profile.shirtColorIndex % GameCatalog.ownerShirtColors.size]
    val borderColor = when {
        weeklyStrikes >= 3 -> CoralAlert.copy(alpha = 0.7f)
        weeklyStrikes >= 2 -> WarmGold.copy(alpha = 0.6f)
        else -> HudBorder
    }

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, borderColor, RoundedCornerShape(14.dp))
            .testTag("watchlist_card_${profile.profileId}")
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                DualGuestAvatar(shirtColor = shirtColor, coatColor = coatColor)
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = "${profile.ownerName} & ${profile.dogName}",
                            style = MaterialTheme.typography.titleSmall,
                            color = HudTextPrimary
                        )
                        if (isInPark) {
                            Surface(
                                color = MeadowAccent.copy(alpha = 0.2f),
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text(
                                    text = "In Park",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MeadowAccent,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp)
                                )
                            }
                        }
                    }
                    Text(
                        text = "${profile.dogBreed} • \$${profile.totalFinesPaid} in fines paid",
                        style = MaterialTheme.typography.bodySmall,
                        color = HudTextSecondary
                    )
                }
                Surface(
                    color = (if (weeklyStrikes >= 3) CoralAlert else WarmGold).copy(alpha = 0.16f),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(
                        text = "$weeklyStrikes/${GuestEnforcement.BAN_STRIKE_THRESHOLD} this week",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (weeklyStrikes >= 3) CoralAlert else WarmGold,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }
            OffenseCounterStrip(
                weeklyStrikes = weeklyStrikes,
                lifetimeOffenses = profile.totalFinesCount,
                timesBanned = profile.timesBanned,
                offenseDays = profile.offenseDays.ifEmpty { profile.fineDays },
                isBanned = false
            )
        }
    }
}

@Composable
private fun OffenseCounterStrip(
    weeklyStrikes: Int,
    lifetimeOffenses: Int,
    timesBanned: Int,
    offenseDays: List<Int>,
    isBanned: Boolean
) {
    val strikeColor = when {
        isBanned || weeklyStrikes >= GuestEnforcement.BAN_STRIKE_THRESHOLD -> CoralAlert
        weeklyStrikes >= 3 -> CoralAlert
        weeklyStrikes >= 2 -> WarmGold
        else -> SkyWater
    }
    Surface(
        color = ForestDeep.copy(alpha = 0.78f),
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, HudBorder.copy(alpha = 0.7f), RoundedCornerShape(10.dp))
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "7-Day Strikes:",
                        style = MaterialTheme.typography.labelSmall,
                        color = HudTextSecondary
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        for (i in 1..GuestEnforcement.BAN_STRIKE_THRESHOLD) {
                            val filled = i <= weeklyStrikes
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .clip(CircleShape)
                                    .background(if (filled) strikeColor else ForestSurface)
                                    .border(1.dp, if (filled) strikeColor else HudBorder, CircleShape)
                            )
                        }
                    }
                    Text(
                        text = "$weeklyStrikes/${GuestEnforcement.BAN_STRIKE_THRESHOLD}",
                        style = MaterialTheme.typography.labelSmall,
                        color = strikeColor,
                        fontWeight = FontWeight.Bold
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Surface(
                        color = ForestSurface,
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = "Offenses: $lifetimeOffenses",
                            style = MaterialTheme.typography.labelSmall,
                            color = HudTextPrimary,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                    if (timesBanned > 0) {
                        Surface(
                            color = CoralAlert.copy(alpha = 0.16f),
                            shape = RoundedCornerShape(6.dp)
                        ) {
                            Text(
                                text = "Bans: ${timesBanned}x",
                                style = MaterialTheme.typography.labelSmall,
                                color = CoralAlert,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
            }

            if (offenseDays.isNotEmpty()) {
                val recentLog = offenseDays.takeLast(6)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "Logged:",
                        style = MaterialTheme.typography.labelSmall,
                        color = HudTextSecondary
                    )
                    recentLog.forEachIndexed { idx, day ->
                        Surface(
                            color = strikeColor.copy(alpha = 0.14f),
                            shape = RoundedCornerShape(5.dp)
                        ) {
                            Text(
                                text = "#${offenseDays.size - recentLog.size + idx + 1} D$day",
                                style = MaterialTheme.typography.labelSmall,
                                color = strikeColor,
                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DualGuestAvatar(shirtColor: Color, coatColor: Color) {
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
}
