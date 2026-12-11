package com.example.game.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.game.engine.ParkBalance
import com.example.game.engine.ParkEconomy
import com.example.game.engine.PriceValueFeedback
import com.example.game.engine.RidePricingBreakdown
import com.example.game.engine.RidePricingEngine
import com.example.game.engine.ValueRating
import com.example.game.model.ParkState
import com.example.game.model.StructureType
import com.example.ui.theme.*
import java.util.Locale

/**
 * Dedicated Android Prices Management Modal.
 * Centralizes Gate Admission ($0-$100), Automatic Tier-Based Ride Pricing,
 * Automatic Tier-Based Concession Pricing (identical Tier 1-5 proportional syncing),
 * and actionable guest value feedback across every pricing card.
 */
@Composable
fun PricesModal(
    parkName: String,
    park: ParkState,
    onSetAdmissionFee: (Int) -> Unit,
    onSetRideReferencePrice: (StructureType, Int) -> Unit,
    onSetConcessionPrice: (StructureType, Int) -> Unit,
    onDismiss: () -> Unit
) {
    val admissionFeedback = remember(park.admissionFee, park.rating, park.structures, park.parkId) {
        ParkEconomy.evaluateAdmissionFeedback(park)
    }
    val rideBreakdowns = remember(park.structures, park.ridePricePolicies) {
        RidePricingEngine.ownedRideBreakdowns(park)
    }
    val concessionBreakdowns = remember(park.structures, park.concessionPricePolicies, park.concessionPrices) {
        RidePricingEngine.ownedConcessionBreakdowns(park)
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.62f))
            .clickable(onClick = onDismiss)
            .statusBarsPadding()
            .navigationBarsPadding()
            .displayCutoutPadding()
            .padding(14.dp),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(22.dp),
            shadowElevation = 20.dp,
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 640.dp)
                .fillMaxHeight(0.90f)
                .border(1.5.dp, HudBorder, RoundedCornerShape(22.dp))
                .clickable(enabled = false) {}
                .testTag("prices_modal")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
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
                                .clip(CircleShape)
                                .background(WarmAmberContainer)
                                .border(1.dp, WarmGold.copy(alpha = 0.55f), CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Sell,
                                contentDescription = "Park Prices",
                                tint = WarmGold,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Column {
                            Text(
                                text = "Park Prices",
                                style = MaterialTheme.typography.titleLarge,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "$parkName • Admission, Tiered Rides & Tiered Concessions",
                                style = MaterialTheme.typography.bodySmall,
                                color = MeadowLight
                            )
                        }
                    }
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier
                            .size(48.dp)
                            .clip(CircleShape)
                            .background(ForestSurface)
                            .testTag("close_prices_modal_btn")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Close Prices",
                            tint = HudTextPrimary
                        )
                    }
                }

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    contentPadding = PaddingValues(bottom = 8.dp)
                ) {
                    // --- SECTION A: GATE ADMISSION ($0 - $100) ---
                    item(key = "section_gate") {
                        GateAdmissionPricingCard(
                            admissionFee = park.admissionFee,
                            rating = park.rating,
                            feedback = admissionFeedback,
                            onSetAdmissionFee = onSetAdmissionFee
                        )
                    }

                    // --- SECTION B: AUTOMATIC TIER-BASED RIDE PRICING ---
                    item(key = "header_rides") {
                        SectionTitleBar(
                            title = "Ride Ticket Pricing",
                            subtitle = "Edit max-tier reference price • Lower tiers scale proportionally",
                            badge = "${rideBreakdowns.size} owned"
                        )
                    }

                    if (rideBreakdowns.isEmpty()) {
                        item(key = "empty_rides") {
                            EmptyPricingHint(
                                text = "No paid dog rides built yet. Build a Puppy Slide, Bark Carousel, Splash Flume, or Paw-Coaster to configure tiered tickets."
                            )
                        }
                    } else {
                        items(rideBreakdowns, key = { "ride_${it.type.id}" }) { breakdown ->
                            val valueFeedback = ParkEconomy.evaluateRideValue(
                                park = park,
                                type = breakdown.type,
                                tier = breakdown.referenceTier,
                                price = breakdown.referencePrice
                            )
                            TieredStructurePricingCard(
                                breakdown = breakdown,
                                valueFeedback = valueFeedback,
                                tagPrefix = "prices_ride",
                                unitLabel = "built",
                                onSetReferencePrice = { price -> onSetRideReferencePrice(breakdown.type, price) }
                            )
                        }
                    }

                    // --- SECTION C: AUTOMATIC TIER-BASED CONCESSION PRICING ---
                    item(key = "header_concessions") {
                        SectionTitleBar(
                            title = "Concession Tier Pricing",
                            subtitle = "Edit max-tier reference price • All stall tiers sync proportionally",
                            badge = "${concessionBreakdowns.size} owned"
                        )
                    }

                    if (concessionBreakdowns.isEmpty()) {
                        item(key = "empty_concessions") {
                            EmptyPricingHint(
                                text = "No concession stalls built yet. Build a Treat Stand, Barista Coffee Cart, or Dog Wash Spa to manage tiered stall prices."
                            )
                        }
                    } else {
                        items(concessionBreakdowns, key = { "con_${it.type.id}" }) { breakdown ->
                            val valueFeedback = ParkEconomy.evaluateConcessionValue(
                                park = park,
                                type = breakdown.type,
                                tier = breakdown.referenceTier,
                                price = breakdown.referencePrice
                            )
                            TieredStructurePricingCard(
                                breakdown = breakdown,
                                valueFeedback = valueFeedback,
                                tagPrefix = "prices_concession",
                                unitLabel = "stalls",
                                onSetReferencePrice = { price -> onSetConcessionPrice(breakdown.type, price) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ValueRatingPill(rating: ValueRating, modifier: Modifier = Modifier) {
    val (bg, fg) = when (rating) {
        ValueRating.GREAT_VALUE -> ForestPrimary to CashGreen
        ValueRating.FAIR -> ForestDeep to MeadowLight
        ValueRating.SLIGHTLY_PRICEY -> WarmAmberContainer to WarmGold
        ValueRating.OVERPRICED -> CoralContainer to CoralAlert
    }
    Surface(
        color = bg,
        shape = RoundedCornerShape(8.dp),
        modifier = modifier.border(1.dp, fg.copy(alpha = 0.55f), RoundedCornerShape(8.dp))
    ) {
        Text(
            text = rating.label,
            style = MaterialTheme.typography.labelSmall,
            color = fg,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

@Composable
private fun GateAdmissionPricingCard(
    admissionFee: Int,
    rating: Float,
    feedback: com.example.game.engine.AdmissionPriceFeedback,
    onSetAdmissionFee: (Int) -> Unit
) {
    var textValue by remember(admissionFee) { mutableStateOf(admissionFee.toString()) }

    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, WarmGold.copy(alpha = 0.45f), RoundedCornerShape(16.dp))
            .testTag("prices_gate_card")
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Gate Admission",
                            style = MaterialTheme.typography.titleMedium,
                            color = HudTextPrimary
                        )
                        ValueRatingPill(feedback.rating)
                    }
                    Text(
                        text = "Allowed: \$${ParkBalance.MIN_ADMISSION_FEE}–\$${ParkBalance.MAX_ADMISSION_FEE} • Fair value ~\$${feedback.fairPrice}",
                        style = MaterialTheme.typography.labelSmall,
                        color = HudTextSecondary
                    )
                }
                Text(
                    text = "\$$admissionFee",
                    style = MaterialTheme.typography.headlineSmall,
                    color = WarmGold,
                    fontWeight = FontWeight.ExtraBold,
                    modifier = Modifier.testTag("prices_gate_value")
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                StepperButton(
                    icon = Icons.Filled.Remove,
                    contentDescription = "Decrease gate admission",
                    enabled = admissionFee > ParkBalance.MIN_ADMISSION_FEE,
                    testTag = "prices_gate_minus_btn",
                    onClick = { onSetAdmissionFee(admissionFee - 1) }
                )
                OutlinedTextField(
                    value = textValue,
                    onValueChange = { raw ->
                        val digits = raw.filter { it.isDigit() }.take(3)
                        textValue = digits
                        digits.toIntOrNull()?.let { parsed ->
                            onSetAdmissionFee(ParkEconomy.clampAdmissionFee(parsed))
                        }
                    },
                    singleLine = true,
                    prefix = { Text("$", color = WarmGold) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    textStyle = MaterialTheme.typography.titleMedium.copy(
                        color = HudTextPrimary,
                        textAlign = TextAlign.Center
                    ),
                    modifier = Modifier
                        .width(96.dp)
                        .testTag("prices_gate_input")
                )
                StepperButton(
                    icon = Icons.Filled.Add,
                    contentDescription = "Increase gate admission",
                    enabled = admissionFee < ParkBalance.MAX_ADMISSION_FEE,
                    testTag = "prices_gate_plus_btn",
                    onClick = { onSetAdmissionFee(admissionFee + 1) }
                )
                Spacer(Modifier.weight(1f))
                TextButton(
                    onClick = { onSetAdmissionFee(feedback.fairPrice.coerceIn(ParkBalance.MIN_ADMISSION_FEE, ParkBalance.MAX_ADMISSION_FEE)) },
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("prices_gate_set_fair_btn")
                ) {
                    Text("Set Fair (\$${feedback.fairPrice})", color = MeadowAccent)
                }
            }

            Slider(
                value = admissionFee.toFloat(),
                onValueChange = { onSetAdmissionFee(it.toInt()) },
                valueRange = ParkBalance.MIN_ADMISSION_FEE.toFloat()..ParkBalance.MAX_ADMISSION_FEE.toFloat(),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("prices_gate_slider")
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = feedback.message,
                    style = MaterialTheme.typography.bodySmall,
                    color = when (feedback.rating) {
                        ValueRating.OVERPRICED -> CoralAlert
                        ValueRating.SLIGHTLY_PRICEY -> WarmGold
                        else -> MeadowLight
                    },
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "${String.format(Locale.US, "%.1f", rating)}★ • ${feedback.workingAttractions} rides",
                    style = MaterialTheme.typography.labelSmall,
                    color = HudTextSecondary
                )
            }
        }
    }
}

@Composable
private fun TieredStructurePricingCard(
    breakdown: RidePricingBreakdown,
    valueFeedback: PriceValueFeedback,
    tagPrefix: String,
    unitLabel: String,
    onSetReferencePrice: (Int) -> Unit
) {
    Surface(
        color = ForestSurface,
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, HudBorder, RoundedCornerShape(16.dp))
            .testTag("${tagPrefix}_card_${breakdown.type.id}")
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = breakdown.type.displayName,
                            style = MaterialTheme.typography.titleMedium,
                            color = HudTextPrimary
                        )
                        ValueRatingPill(valueFeedback.rating)
                    }
                    Text(
                        text = "${breakdown.ownedCount} $unitLabel • Highest owned: Tier ${breakdown.highestOwnedTier} • Fair T${breakdown.referenceTier} ~\$${valueFeedback.fairPrice}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MeadowLight
                    )
                }
                Surface(
                    color = WarmAmberContainer,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.border(1.dp, WarmGold.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                ) {
                    Text(
                        text = "T${breakdown.referenceTier} Ref: \$${breakdown.referencePrice}",
                        style = MaterialTheme.typography.labelLarge,
                        color = WarmGold,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                    )
                }
            }

            // Editable Reference Price Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                StepperButton(
                    icon = Icons.Filled.Remove,
                    contentDescription = "Decrease ${breakdown.type.shortName} reference price",
                    enabled = breakdown.referencePrice > breakdown.minReferencePrice,
                    testTag = "${tagPrefix}_minus_${breakdown.type.id}",
                    onClick = { onSetReferencePrice(breakdown.referencePrice - 1) }
                )
                Slider(
                    value = breakdown.referencePrice.toFloat(),
                    onValueChange = { onSetReferencePrice(it.toInt()) },
                    valueRange = breakdown.minReferencePrice.toFloat()..breakdown.maxReferencePrice.toFloat(),
                    modifier = Modifier
                        .weight(1f)
                        .testTag("${tagPrefix}_slider_${breakdown.type.id}")
                )
                StepperButton(
                    icon = Icons.Filled.Add,
                    contentDescription = "Increase ${breakdown.type.shortName} reference price",
                    enabled = breakdown.referencePrice < breakdown.maxReferencePrice,
                    testTag = "${tagPrefix}_plus_${breakdown.type.id}",
                    onClick = { onSetReferencePrice(breakdown.referencePrice + 1) }
                )
            }

            // Actionable Guest Value Guidance + One-Tap Fair Button
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(ForestDeep.copy(alpha = 0.72f))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = valueFeedback.reason,
                    style = MaterialTheme.typography.labelSmall,
                    color = when (valueFeedback.rating) {
                        ValueRating.OVERPRICED -> CoralAlert
                        ValueRating.SLIGHTLY_PRICEY -> WarmGold
                        else -> MeadowLight
                    },
                    modifier = Modifier.weight(1f)
                )
                TextButton(
                    onClick = { onSetReferencePrice(valueFeedback.fairPrice) },
                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                    modifier = Modifier
                        .heightIn(min = 36.dp)
                        .testTag("${tagPrefix}_fair_${breakdown.type.id}")
                ) {
                    Text(
                        text = "Fair \$${valueFeedback.fairPrice}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MeadowAccent,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            // Read-Only Auto-Calculated Tier 1-5 Pricing Breakdown
            Text(
                text = "Auto-calculated tier prices (read-only)",
                style = MaterialTheme.typography.labelSmall,
                color = HudTextSecondary
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                for (tier in 1..ParkBalance.MAX_STRUCTURE_TIER) {
                    val price = breakdown.tierPrices[tier] ?: 0
                    val isOwned = tier in breakdown.ownedTiers
                    val isRef = tier == breakdown.referenceTier
                    Surface(
                        color = when {
                            isRef -> WarmAmberContainer
                            isOwned -> ForestPrimary
                            else -> ForestDeep
                        },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .weight(1f)
                            .border(
                                width = if (isRef || isOwned) 1.dp else 0.5.dp,
                                color = when {
                                    isRef -> WarmGold
                                    isOwned -> MeadowAccent.copy(alpha = 0.65f)
                                    else -> HudBorder
                                },
                                shape = RoundedCornerShape(10.dp)
                            )
                            .testTag("${tagPrefix}_${breakdown.type.id}_tier_$tier")
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 6.dp, horizontal = 4.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = if (isRef) "T$tier★" else "T$tier",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (isRef) WarmGold else if (isOwned) MeadowLight else HudTextSecondary
                            )
                            Text(
                                text = "\$$price",
                                style = MaterialTheme.typography.labelLarge,
                                color = if (isRef) WarmGold else if (isOwned) CashGreen else HudTextSecondary,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StepperButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    contentDescription: String,
    enabled: Boolean,
    testTag: String,
    onClick: () -> Unit
) {
    FilledTonalIconButton(
        onClick = onClick,
        enabled = enabled,
        colors = IconButtonDefaults.filledTonalIconButtonColors(
            containerColor = ForestPrimary,
            contentColor = HudTextPrimary,
            disabledContainerColor = ForestDeep,
            disabledContentColor = HudTextSecondary.copy(alpha = 0.45f)
        ),
        modifier = Modifier
            .size(48.dp)
            .testTag(testTag)
    ) {
        Icon(icon, contentDescription = contentDescription, modifier = Modifier.size(20.dp))
    }
}

@Composable
private fun SectionTitleBar(title: String, subtitle: String, badge: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = HudTextPrimary)
            Text(subtitle, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
        }
        Surface(
            color = ForestPrimary,
            shape = RoundedCornerShape(8.dp)
        ) {
            Text(
                text = badge,
                style = MaterialTheme.typography.labelSmall,
                color = MeadowLight,
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
            )
        }
    }
}

@Composable
private fun EmptyPricingHint(text: String) {
    Surface(
        color = ForestDeep,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.bodySmall,
            color = HudTextSecondary,
            modifier = Modifier.padding(14.dp)
        )
    }
}
