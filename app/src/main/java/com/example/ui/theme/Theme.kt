package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val BarkitectColorScheme = darkColorScheme(
    primary = MeadowAccent,
    onPrimary = ForestDeep,
    primaryContainer = ForestPrimary,
    onPrimaryContainer = MeadowLight,
    secondary = WarmGold,
    onSecondary = ForestDeep,
    secondaryContainer = WarmAmberContainer,
    onSecondaryContainer = WarmGold,
    tertiary = SkyWater,
    onTertiary = ForestDeep,
    background = ForestDeep,
    onBackground = HudTextPrimary,
    surface = HudCardDark,
    onSurface = HudTextPrimary,
    surfaceVariant = ForestSurface,
    onSurfaceVariant = HudTextSecondary,
    outline = HudBorder,
    error = CoralAlert,
    onError = ParchmentCream,
    errorContainer = CoralContainer,
    onErrorContainer = CoralAlert
)

@Composable
fun BarkitectTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = BarkitectColorScheme,
        typography = BarkitectTypography,
        content = content
    )
}
