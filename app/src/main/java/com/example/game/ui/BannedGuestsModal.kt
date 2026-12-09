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
    onSubmitAppealOffer: (profileId: String, requestedFee: Int) -> Unit,
    onDeclineAppeal: (profileId: String) -> Unit,
    onPardonGuest: (profileId: String) -> Unit,
    onDismiss: () -> Unit
) {
    val banned = park.bannedGuests
    val pendingAppeals = remember(banned) { banned.filter { it.activeAppeal != null } }
    val waitingGuests = remember(banned) { banned.filter { it.activeAppeal == null } }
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
                .fillMaxWidth(0.88f)
                .widthIn(max = 780.dp)
                .fillMaxHeight(0.86f)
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
                                text = "Banned List & Appeals — $parkName",
                                style = MaterialTheme.typography.titleMedium,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "\$${GuestEnforcement.LITTER_FINE_AMOUNT} auto-fine for unscooped waste • ${GuestEnforcement.BAN_STRIKE_THRESHOLD} fines in ${GuestEnforcement.BAN_WINDOW_DAYS} days = Ban",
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

                // Summary Strip
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    BannedSummaryStat(
                        label = "Banned Guests",
                        value = "${banned.size}",
                        accent = if (banned.isNotEmpty()) CoralAlert else HudTextPrimary,
                        modifier = Modifier.weight(1f)
                    )
                    BannedSummaryStat(
                        label = "Pending Appeals",
                        value = "${pendingAppeals.size}",
                        accent = if (pendingAppeals.isNotEmpty()) WarmGold else HudTextSecondary,
                        modifier = Modifier.weight(1f)
                    )
                    BannedSummaryStat(
                        label = "Fines & Fees",
                        value = "\$$totalEnforcementIncome",
                        accent = CashGreen,
                        modifier = Modifier.weight(1f)
                    )
                }

                if (banned.isEmpty()) {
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
                                    text = "No Banned Guests Yet",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = HudTextPrimary
                                )
                                Text(
                                    text = "Guests who walk away without cleaning up after their dog are automatically charged \$${GuestEnforcement.LITTER_FINE_AMOUNT}. Anyone fined ${GuestEnforcement.BAN_STRIKE_THRESHOLD} times within a rolling 7-day week is banned and appears here—where they will periodically request re-entry for a negotiable fee.",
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
                                    color = HudTextSecondary,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(top = if (pendingAppeals.isNotEmpty()) 4.dp else 0.dp)
                                )
                            }
                            items(waitingGuests, key = { "banned_${it.profileId}" }) { rec ->
                                BannedWaitingRowCard(
                                    record = rec,
                                    onPardon = { onPardonGuest(rec.profileId) }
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
                        text = "${record.dogBreed} • Banned Day ${record.bannedDay} • ${record.offensesCount} fines in 7d (\$${record.totalFinesPaid} paid)",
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
    onPardon: () -> Unit
) {
    val coatColor = GameCatalog.dogCoatColors[record.coatColorIndex % GameCatalog.dogCoatColors.size]
    val shirtColor = GameCatalog.ownerShirtColors[record.shirtColorIndex % GameCatalog.ownerShirtColors.size]
    val secsLeft = record.appealCooldownSec.roundToInt().coerceAtLeast(1)

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
    ) {
        Row(
            modifier = Modifier.padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            DualGuestAvatar(shirtColor = shirtColor, coatColor = coatColor)
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "${record.ownerName} & ${record.dogName}",
                    style = MaterialTheme.typography.titleSmall,
                    color = HudTextPrimary
                )
                Text(
                    text = "${record.dogBreed} • Banned Day ${record.bannedDay} • ${record.offensesCount} fines (\$${record.totalFinesPaid} paid)",
                    style = MaterialTheme.typography.bodySmall,
                    color = HudTextSecondary
                )
                Text(
                    text = if (secsLeft <= 20) "Preparing a re-entry appeal soon..." else "Cooling off • Next appeal in ~${secsLeft}s",
                    style = MaterialTheme.typography.labelSmall,
                    color = WarmGold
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
