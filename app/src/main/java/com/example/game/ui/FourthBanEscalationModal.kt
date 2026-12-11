package com.example.game.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.EventBusy
import androidx.compose.material.icons.filled.Gavel
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.game.engine.ParkBalance
import com.example.game.model.BanSentenceType
import com.example.game.model.BannedGuestRecord
import com.example.ui.theme.*

/**
 * Repeat-Offender Escalation Modal triggered when a guest receives their 4th+ ban.
 * Simulation stays cleanly paused until the park manager chooses between:
 *  - 1-Year Ban (365 in-game days, no appeals during term)
 *  - Lifetime Ban (permanent exclusion, never eligible for appeals)
 */
@Composable
fun FourthBanEscalationModal(
    record: BannedGuestRecord,
    onChooseSentence: (BanSentenceType) -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xC808110D))
            .padding(18.dp)
            .testTag("fourth_ban_escalation_modal"),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(22.dp),
            tonalElevation = 12.dp,
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 480.dp)
                .border(1.8.dp, CoralAlert.copy(alpha = 0.8f), RoundedCornerShape(22.dp))
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .clip(CircleShape)
                            .background(CoralAlert.copy(alpha = 0.2f))
                            .border(1.5.dp, CoralAlert, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Gavel,
                            contentDescription = "Repeat Offender Escalation",
                            tint = CoralAlert,
                            modifier = Modifier.size(26.dp)
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Repeat Offender — Ban #${record.timesBanned}!",
                            style = MaterialTheme.typography.titleLarge,
                            color = CoralAlert,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "Park Enforcement Escalation (Paused)",
                            style = MaterialTheme.typography.bodySmall,
                            color = HudTextSecondary
                        )
                    }
                }

                Surface(
                    color = ForestSurface,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = "${record.ownerName} & ${record.dogName} (${record.dogBreed})",
                            style = MaterialTheme.typography.titleMedium,
                            color = HudTextPrimary,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "This guest has now been banned ${record.timesBanned} times after ${record.lifetimeOffensesCount} total unscooped waste violations (\$${record.totalFinesPaid} in fines).",
                            style = MaterialTheme.typography.bodySmall,
                            color = HudTextSecondary
                        )
                        Text(
                            text = "Standard 1-week bans are no longer working. Choose their escalated sentence:",
                            style = MaterialTheme.typography.bodySmall,
                            color = WarmGold,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }

                // Option 1: 1-Year Ban
                Button(
                    onClick = { onChooseSentence(BanSentenceType.ONE_YEAR) },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = WarmGold,
                        contentColor = ForestDeep
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 54.dp)
                        .testTag("choose_one_year_ban_btn")
                ) {
                    Icon(Icons.Filled.EventBusy, contentDescription = null, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "1-Year Ban (${ParkBalance.ONE_YEAR_BAN_DAYS} Days)",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "No appeals allowed for a full in-game year; lifts automatically on Day ${record.bannedDay + ParkBalance.ONE_YEAR_BAN_DAYS}.",
                            style = MaterialTheme.typography.labelSmall,
                            color = ForestDeep.copy(alpha = 0.85f)
                        )
                    }
                }

                // Option 2: Lifetime Ban
                Button(
                    onClick = { onChooseSentence(BanSentenceType.LIFETIME) },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = CoralAlert,
                        contentColor = Color.White
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 54.dp)
                        .testTag("choose_lifetime_ban_btn")
                ) {
                    Icon(Icons.Filled.Block, contentDescription = null, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Lifetime Ban (Permanent)",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "Permanently barred from entering the park with zero future re-entry appeals.",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White.copy(alpha = 0.9f)
                        )
                    }
                }
            }
        }
    }
}
