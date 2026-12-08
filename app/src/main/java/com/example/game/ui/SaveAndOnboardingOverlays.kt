package com.example.game.ui

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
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
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.theme.*

/**
 * Animated warm-amber pulsing spotlight ring applied to the exact HUD button, side-rail tab,
 * or build dock control that the active tutorial step directs the player to use.
 */
fun Modifier.tutorialSpotlight(
    highlighted: Boolean,
    shape: Shape = RoundedCornerShape(12.dp)
): Modifier = composed {
    if (!highlighted) return@composed this
    val transition = rememberInfiniteTransition(label = "tutorial_spotlight")
    val pulse by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 750),
            repeatMode = RepeatMode.Reverse
        ),
        label = "spotlight_alpha"
    )
    this
        .border(2.5.dp, WarmGold.copy(alpha = pulse), shape)
        .background(WarmGold.copy(alpha = 0.14f * pulse), shape)
}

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

private data class TutorialStepSpec(
    val title: String,
    val instruction: String,
    val targetCashGoal: Int? = null
)

/**
 * Interactive 7-step guided spotlight tutorial card tailored to starting with an empty park and $0.
 * Shows step progress, live cash progress bar when saving for a build, Next, and Skip actions.
 */
@Composable
fun OnboardingTooltipBanner(
    step: Int,
    cash: Int,
    onAdvance: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (step >= 7) return
    val spec = when (step) {
        0 -> TutorialStepSpec(
            title = "Open for Business",
            instruction = "Welcome to your empty meadow! You start at \$0—neighborhood dog walkers pay \$8 gate admission right away. Tap 2x or 3x speed to earn faster!",
            targetCashGoal = 8
        )
        1 -> TutorialStepSpec(
            title = "Explore in 3D",
            instruction = "Drag with one finger to orbit 360° around your park and tilt down to dog eye-level, or tap the glowing 3D Compass controls."
        )
        2 -> TutorialStepSpec(
            title = "Lay Your First Path",
            instruction = "Open the highlighted Paths tab, pick Dirt Trail (\$10), and tap or drag a walkway inside from the entrance gate.",
            targetCashGoal = 10
        )
        3 -> TutorialStepSpec(
            title = "Hydrate Visiting Pups",
            instruction = "Save up from gate admissions, open the highlighted Attractions tab, and place a Water Bowl (\$90) so dogs stay refreshed.",
            targetCashGoal = 90
        )
        4 -> TutorialStepSpec(
            title = "Fence a Dog Paddock",
            instruction = "Open the highlighted Fences tab to enclose a grassy yard and snap a Gate onto one edge to form an off-leash Dog Paddock!"
        )
        5 -> TutorialStepSpec(
            title = "Build Your First Attraction",
            instruction = "Open Attractions and place an Agility A-Frame (\$220) or Weave Poles to boost Dog Fun, Star Rating, and visitor crowds!",
            targetCashGoal = 220
        )
        else -> TutorialStepSpec(
            title = "Hire Park Staff",
            instruction = "Open the highlighted Staff tab and hire a Scoop Crew or Park Ranger to keep lawns spotless and attractions maintained!",
            targetCashGoal = 180
        )
    }

    val goal = spec.targetCashGoal
    val progress = if (goal != null && goal > 0) (cash.toFloat() / goal.toFloat()).coerceIn(0f, 1f) else null

    Surface(
        color = HudScrimDark,
        shape = RoundedCornerShape(15.dp),
        shadowElevation = 8.dp,
        modifier = modifier
            .border(1.5.dp, WarmGold.copy(alpha = 0.85f), RoundedCornerShape(15.dp))
            .widthIn(max = 460.dp)
            .testTag("onboarding_banner")
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Surface(color = WarmGold, shape = RoundedCornerShape(8.dp)) {
                    Text(
                        text = "STEP ${step + 1}/7",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = ForestDeep,
                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                    )
                }
                Text(
                    text = spec.title,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = WarmGold,
                    modifier = Modifier.weight(1f)
                )
                Surface(
                    color = MeadowAccent.copy(alpha = 0.22f),
                    shape = RoundedCornerShape(7.dp),
                    modifier = Modifier
                        .border(1.dp, MeadowAccent.copy(alpha = 0.7f), RoundedCornerShape(7.dp))
                        .clickable(onClick = onAdvance)
                        .testTag("tutorial_next_btn")
                ) {
                    Text(
                        text = if (step == 6) "Finish" else "Next",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = MeadowAccent,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
                Text(
                    text = "Skip",
                    style = MaterialTheme.typography.labelSmall,
                    color = HudTextSecondary,
                    modifier = Modifier
                        .clickable(onClick = onDismiss)
                        .padding(horizontal = 4.dp, vertical = 3.dp)
                        .testTag("tutorial_skip_btn")
                )
            }

            Text(
                text = spec.instruction,
                style = MaterialTheme.typography.bodySmall,
                color = HudTextPrimary
            )

            if (goal != null && progress != null) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(6.dp)
                            .clip(CircleShape)
                            .background(ForestDeep)
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxHeight()
                                .fillMaxWidth(progress)
                                .clip(CircleShape)
                                .background(if (cash >= goal) MeadowAccent else WarmGold)
                        )
                    }
                    Text(
                        text = if (cash >= goal) "Ready (\$$cash)" else "\$$cash / \$$goal",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (cash >= goal) MeadowAccent else WarmGold
                    )
                }
            }
        }
    }
}

@Composable
fun SaveBackupDialog(
    onDismiss: () -> Unit,
    onManualSave: () -> Unit,
    onExportJson: () -> String,
    onImportJson: (String) -> Boolean,
    onResetNewGame: () -> Unit,
    onReplayTutorial: () -> Unit = {}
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
                Text("Franchise Save & Tutorial", style = MaterialTheme.typography.titleMedium)
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Your multi-park franchise auto-saves locally every 15 seconds. Replay the interactive tutorial or manage JSON backups anytime.",
                    style = MaterialTheme.typography.bodySmall,
                    color = HudTextSecondary
                )

                OutlinedButton(
                    onClick = {
                        onReplayTutorial()
                        onDismiss()
                    },
                    modifier = Modifier.fillMaxWidth().testTag("replay_tutorial_btn")
                ) {
                    Icon(Icons.Filled.School, contentDescription = null, tint = WarmGold, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Replay Interactive Tutorial", color = WarmGold, style = MaterialTheme.typography.labelLarge)
                }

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
                                feedback = "Tap 'Confirm Reset' again to start fresh at \$0."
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
