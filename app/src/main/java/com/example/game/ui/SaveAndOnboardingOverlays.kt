package com.example.game.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.theme.*

/**
 * Displayed cleanly whenever the viewport is in portrait orientation,
 * enforcing the widescreen landscape tycoon HUD with a one-tap rotate helper.
 */
@Composable
fun PortraitRotateOverlay(
    onRequestLandscape: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(listOf(ForestDeep, ForestPrimary, ForestDeep))
            )
            .padding(32.dp)
            .testTag("portrait_rotate_overlay"),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            color = HudCardDark,
            shape = RoundedCornerShape(24.dp),
            modifier = Modifier.border(1.5.dp, WarmGold.copy(alpha = 0.6f), RoundedCornerShape(24.dp))
        ) {
            Column(
                modifier = Modifier.padding(28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(72.dp)
                        .clip(CircleShape)
                        .background(WarmAmberContainer),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Filled.ScreenRotation,
                        contentDescription = null,
                        tint = WarmGold,
                        modifier = Modifier.size(38.dp)
                    )
                }
                Text(
                    text = stringResource(R.string.rotate_landscape_title),
                    style = MaterialTheme.typography.headlineSmall,
                    color = HudTextPrimary,
                    textAlign = TextAlign.Center
                )
                Text(
                    text = stringResource(R.string.rotate_landscape_subtitle),
                    style = MaterialTheme.typography.bodyMedium,
                    color = HudTextSecondary,
                    textAlign = TextAlign.Center
                )
                Button(
                    onClick = onRequestLandscape,
                    colors = ButtonDefaults.buttonColors(containerColor = MeadowAccent),
                    modifier = Modifier
                        .height(48.dp)
                        .testTag("rotate_landscape_button")
                ) {
                    Icon(Icons.Filled.StayCurrentLandscape, contentDescription = null, tint = ForestDeep)
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = stringResource(R.string.rotate_landscape_action),
                        style = MaterialTheme.typography.titleSmall,
                        color = ForestDeep
                    )
                }
            }
        }
    }
}

/**
 * Compact onboarding ribbon guiding players through their first Neighborhood Meadow park.
 */
@Composable
fun OnboardingTooltipBanner(
    step: Int,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (step >= 5) return
    val (badge, tip) = when (step) {
        0 -> "Step 1/4" to "Open Fences, drag a fenced yard around grass tiles, and snap a Gate onto one edge to form a Dog Paddock!"
        1 -> "Step 2/4" to "Awesome paddock! Now open Attractions and place a Water Bowl so visiting pups stay hydrated."
        2 -> "Step 3/4" to "Place an Agility A-Frame or Weave Poles inside your paddock to boost Dog Fun and Star Rating!"
        3 -> "Step 4/4" to "Open Staff and hire a Park Ranger or Scoop Crew to keep attractions repaired and grass spotless."
        else -> "Pro Tip" to "Drag with one finger in Inspect mode to orbit 360°, pinch to zoom in close, or open Park Hub (≡) for your Inventory!"
    }

    Surface(
        color = HudScrimDark,
        shape = RoundedCornerShape(14.dp),
        modifier = modifier
            .border(1.dp, WarmGold.copy(alpha = 0.7f), RoundedCornerShape(14.dp))
            .widthIn(max = 460.dp)
            .testTag("onboarding_banner")
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Surface(color = WarmGold, shape = RoundedCornerShape(8.dp)) {
                Text(
                    text = badge,
                    style = MaterialTheme.typography.labelSmall,
                    color = ForestDeep,
                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                )
            }
            Text(
                text = tip,
                style = MaterialTheme.typography.bodySmall,
                color = HudTextPrimary,
                modifier = Modifier.weight(1f)
            )
            Icon(
                imageVector = Icons.Filled.Close,
                contentDescription = "Dismiss guide",
                tint = HudTextSecondary,
                modifier = Modifier
                    .size(18.dp)
                    .clickable(onClick = onDismiss)
            )
        }
    }
}

@Composable
fun SaveBackupDialog(
    onDismiss: () -> Unit,
    onManualSave: () -> Unit,
    onExportJson: () -> String,
    onImportJson: (String) -> Boolean,
    onResetNewGame: () -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var importText by remember { mutableStateOf("") }
    var feedback by remember { mutableStateOf<String?>(null) }
    var confirmReset by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = HudCardDark,
        titleContentColor = HudTextPrimary,
        textContentColor = HudTextSecondary,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Filled.Save, contentDescription = null, tint = WarmGold)
                Text("Franchise Save & Backup", style = MaterialTheme.typography.titleMedium)
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Your multi-park franchise auto-saves locally every 15 seconds. Export or import JSON backups anytime.",
                    style = MaterialTheme.typography.bodySmall,
                    color = HudTextSecondary
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = {
                            onManualSave()
                            feedback = "Saved franchise to device storage!"
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = MeadowAccent),
                        modifier = Modifier.weight(1f).testTag("manual_save_btn")
                    ) {
                        Text("Save Now", color = ForestDeep, style = MaterialTheme.typography.labelLarge)
                    }
                    OutlinedButton(
                        onClick = {
                            val json = onExportJson()
                            clipboard.setText(AnnotatedString(json))
                            importText = json
                            feedback = "Copied full JSON backup to clipboard!"
                        },
                        modifier = Modifier.weight(1f).testTag("export_json_btn")
                    ) {
                        Text("Export JSON", color = WarmGold, style = MaterialTheme.typography.labelLarge)
                    }
                }

                OutlinedTextField(
                    value = importText,
                    onValueChange = { importText = it },
                    label = { Text("Paste Franchise JSON to Import") },
                    maxLines = 3,
                    modifier = Modifier.fillMaxWidth(),
                    textStyle = MaterialTheme.typography.labelSmall
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = {
                            if (importText.isNotBlank()) {
                                val ok = onImportJson(importText.trim())
                                feedback = if (ok) "Imported successfully!" else "Invalid JSON backup."
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = SkyWater),
                        modifier = Modifier.weight(1f).testTag("import_json_btn")
                    ) {
                        Text("Import JSON", color = ForestDeep, style = MaterialTheme.typography.labelLarge)
                    }
                    OutlinedButton(
                        onClick = {
                            if (confirmReset) {
                                onResetNewGame()
                                onDismiss()
                            } else {
                                confirmReset = true
                                feedback = "Tap 'Confirm Reset' again to start fresh."
                            }
                        },
                        modifier = Modifier.weight(1f).testTag("reset_game_btn")
                    ) {
                        Text(
                            if (confirmReset) "Confirm Reset" else "New Game",
                            color = CoralAlert,
                            style = MaterialTheme.typography.labelLarge
                        )
                    }
                }

                feedback?.let {
                    Text(it, style = MaterialTheme.typography.labelSmall, color = CashGreen)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) {
                Text("Done", color = HudTextPrimary)
            }
        }
    )
}
