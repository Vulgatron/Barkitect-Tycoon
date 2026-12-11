package com.example.game.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.ThumbDown
import androidx.compose.material.icons.filled.ThumbUp
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.game.model.FeedbackTrendItem
import com.example.game.model.MonthlyGuestSummary
import com.example.game.model.SocialSentiment
import com.example.ui.theme.*
import kotlin.math.roundToInt

/**
 * Consolidated Monthly Guest Feedback Summary Modal (shown at the close of every 30-day month).
 * Cleanly pauses simulation until dismissed, highlighting Top Praise, Recurring Complaints,
 * overall park sentiment, and an actionable Manager Focus tip.
 */
@Composable
fun MonthlySummaryModal(
    parkName: String,
    summary: MonthlyGuestSummary,
    onDismiss: () -> Unit
) {
    BackHandler { onDismiss() }

    val sentimentColor = when (summary.overallSentiment) {
        SocialSentiment.RAVE -> MeadowAccent
        SocialSentiment.MIXED -> WarmGold
        SocialSentiment.COMPLAINT -> CoralAlert
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xB807140E))
            .padding(16.dp)
            .testTag("monthly_summary_modal"),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(22.dp),
            tonalElevation = 10.dp,
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 560.dp)
                .fillMaxHeight(0.88f)
                .border(1.5.dp, sentimentColor.copy(alpha = 0.65f), RoundedCornerShape(22.dp))
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Header
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(sentimentColor.copy(alpha = 0.18f))
                            .border(1.5.dp, sentimentColor.copy(alpha = 0.6f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Filled.CalendarMonth,
                            contentDescription = "Monthly Guest Summary",
                            tint = sentimentColor,
                            modifier = Modifier.size(24.dp)
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Month ${summary.monthNumber} Guest Feedback Report",
                            style = MaterialTheme.typography.titleLarge,
                            color = HudTextPrimary,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "$parkName • Days ${summary.startDay}–${summary.endDay} (Paused)",
                            style = MaterialTheme.typography.bodySmall,
                            color = HudTextSecondary
                        )
                    }
                    Surface(
                        color = sentimentColor.copy(alpha = 0.18f),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.border(1.dp, sentimentColor.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                    ) {
                        Text(
                            text = summary.overallSentiment.label,
                            style = MaterialTheme.typography.labelMedium,
                            color = sentimentColor,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                }

                // Executive Headline & KPIs
                Surface(
                    color = ForestSurface,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = summary.headline,
                            style = MaterialTheme.typography.titleSmall,
                            color = HudTextPrimary,
                            fontWeight = FontWeight.Bold
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            MonthlyKpiChip(
                                label = "Park Rating",
                                value = "★ ${"%.1f".format(summary.avgRating)}",
                                color = WarmGold,
                                modifier = Modifier.weight(1f)
                            )
                            MonthlyKpiChip(
                                label = "Satisfaction",
                                value = "${summary.avgSatisfaction.roundToInt()}%",
                                color = sentimentColor,
                                modifier = Modifier.weight(1f)
                            )
                            MonthlyKpiChip(
                                label = "Monthly Guests",
                                value = "${summary.totalVisitors}",
                                color = SkyWater,
                                modifier = Modifier.weight(1f)
                            )
                            MonthlyKpiChip(
                                label = "Revenue",
                                value = "\$${summary.totalRevenue}",
                                color = CashGreen,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }

                // Scrollable Highlights
                LazyColumn(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item(key = "hdr_praise") {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Filled.ThumbUp, contentDescription = null, tint = MeadowAccent, modifier = Modifier.size(16.dp))
                            Text(
                                text = "TOP GUEST PRAISE",
                                style = MaterialTheme.typography.labelMedium,
                                color = MeadowAccent,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                    items(summary.topPraises.size, key = { "praise_$it" }) { idx ->
                        TrendItemCard(
                            item = summary.topPraises[idx],
                            accent = MeadowAccent
                        )
                    }

                    item(key = "hdr_complaints") {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.padding(top = 4.dp)
                        ) {
                            Icon(Icons.Filled.ThumbDown, contentDescription = null, tint = CoralAlert, modifier = Modifier.size(16.dp))
                            Text(
                                text = "RECURRING COMPLAINTS",
                                style = MaterialTheme.typography.labelMedium,
                                color = CoralAlert,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                    if (summary.topComplaints.isEmpty()) {
                        item(key = "no_complaints") {
                            Surface(
                                color = ForestSurface,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.dp, MeadowAccent.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(Icons.Filled.Star, contentDescription = null, tint = WarmGold, modifier = Modifier.size(18.dp))
                                    Text(
                                        text = "No major recurring complaints this month — your pups and guests are thrilled!",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = HudTextPrimary
                                    )
                                }
                            }
                        }
                    } else {
                        items(summary.topComplaints.size, key = { "comp_$it" }) { idx ->
                            TrendItemCard(
                                item = summary.topComplaints[idx],
                                accent = CoralAlert
                            )
                        }
                    }

                    // Manager Recommendation Box
                    item(key = "manager_rec") {
                        Surface(
                            color = WarmGold.copy(alpha = 0.12f),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 4.dp)
                                .border(1.dp, WarmGold.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Lightbulb,
                                    contentDescription = null,
                                    tint = WarmGold,
                                    modifier = Modifier.size(20.dp)
                                )
                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = "NEXT MONTH FOCUS",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = WarmGold,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                    Text(
                                        text = summary.managerRecommendation,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = HudTextPrimary
                                    )
                                }
                            }
                        }
                    }
                }

                // Dismiss & Resume Button
                Button(
                    onClick = onDismiss,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MeadowAccent,
                        contentColor = ForestDeep
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 50.dp)
                        .testTag("monthly_summary_continue_btn")
                ) {
                    Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "Continue to Month ${summary.monthNumber + 1}",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }
        }
    }
}

@Composable
private fun MonthlyKpiChip(
    label: String,
    value: String,
    color: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        color = ForestDeep.copy(alpha = 0.8f),
        shape = RoundedCornerShape(10.dp),
        modifier = modifier.border(1.dp, HudBorder.copy(alpha = 0.7f), RoundedCornerShape(10.dp))
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = value,
                style = MaterialTheme.typography.titleSmall,
                color = color,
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
private fun TrendItemCard(
    item: FeedbackTrendItem,
    accent: Color
) {
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, accent.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = item.label,
                    style = MaterialTheme.typography.titleSmall,
                    color = HudTextPrimary,
                    fontWeight = FontWeight.Bold
                )
                Surface(
                    color = accent.copy(alpha = 0.16f),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(
                        text = "${item.count}× noted",
                        style = MaterialTheme.typography.labelSmall,
                        color = accent,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                    )
                }
            }
            if (item.sampleQuote.isNotBlank()) {
                Text(
                    text = "“${item.sampleQuote}”",
                    style = MaterialTheme.typography.bodySmall,
                    color = HudTextSecondary
                )
            }
            if (item.actionableTip.isNotBlank()) {
                Text(
                    text = "Tip: ${item.actionableTip}",
                    style = MaterialTheme.typography.labelSmall,
                    color = accent
                )
            }
        }
    }
}
