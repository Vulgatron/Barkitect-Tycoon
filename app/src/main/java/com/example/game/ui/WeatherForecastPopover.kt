package com.example.game.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.unit.dp
import com.example.game.model.*
import com.example.ui.theme.*

fun weatherIcon(weather: WeatherType): ImageVector = when (weather) {
    WeatherType.SUNNY -> Icons.Filled.WbSunny
    WeatherType.PARTLY_CLOUDY -> Icons.Filled.Cloud
    WeatherType.BREEZY -> Icons.Filled.Air
    WeatherType.RAINY -> Icons.Filled.WaterDrop
    WeatherType.HEATWAVE -> Icons.Filled.LocalFireDepartment
}

fun weatherTint(weather: WeatherType): Color = when (weather) {
    WeatherType.SUNNY -> WarmGold
    WeatherType.PARTLY_CLOUDY -> Color(0xFFCBD5E1)
    WeatherType.BREEZY -> Color(0xFF6EE7B7)
    WeatherType.RAINY -> SkyWater
    WeatherType.HEATWAVE -> Color(0xFFFB923C)
}

/**
 * Floating 3-Day Weather Forecast & Special Park Event Popover anchored below the Top HUD Bar.
 */
@Composable
fun WeatherForecastPopover(
    parkName: String,
    weatherState: WeatherState,
    currentDay: Int,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = HudCardDark,
        shape = RoundedCornerShape(16.dp),
        shadowElevation = 12.dp,
        modifier = modifier
            .widthIn(max = 460.dp)
            .border(1.5.dp, HudBorder, RoundedCornerShape(16.dp))
            .testTag("weather_forecast_popover")
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(
                        imageVector = weatherIcon(weatherState.current),
                        contentDescription = null,
                        tint = weatherTint(weatherState.current),
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = "3-Day Forecast • $parkName",
                        style = MaterialTheme.typography.titleSmall,
                        color = HudTextPrimary
                    )
                }
                IconButton(
                    onClick = onClose,
                    modifier = Modifier
                        .size(26.dp)
                        .clip(CircleShape)
                        .background(ForestSurface)
                        .testTag("close_forecast_btn")
                ) {
                    Icon(Icons.Filled.Close, contentDescription = "Close forecast", tint = HudTextPrimary, modifier = Modifier.size(14.dp))
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val days = weatherState.forecast.take(3)
                days.forEachIndexed { idx, entry ->
                    val dayTag = when (idx) {
                        0 -> "Today (D$currentDay)"
                        1 -> "Tomorrow (D${entry.day})"
                        else -> "Day ${entry.day}"
                    }
                    Surface(
                        color = if (idx == 0) ForestPrimary else ForestSurface,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .border(
                                1.dp,
                                if (entry.event != ParkEventType.NONE) WarmGold else HudBorder,
                                RoundedCornerShape(12.dp)
                            )
                    ) {
                        Column(
                            modifier = Modifier.padding(8.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                            horizontalAlignment = Alignment.Start
                        ) {
                            Text(dayTag, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(
                                    imageVector = weatherIcon(entry.weather),
                                    contentDescription = entry.weather.label,
                                    tint = weatherTint(entry.weather),
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = entry.weather.label,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = HudTextPrimary
                                )
                            }
                            Text(
                                text = entry.weather.shortEffect,
                                style = MaterialTheme.typography.labelSmall,
                                color = MeadowLight
                            )
                            if (entry.event != ParkEventType.NONE) {
                                Surface(
                                    color = WarmAmberContainer,
                                    shape = RoundedCornerShape(6.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = "★ ${entry.event.title}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = WarmGold,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Compact celebratory ribbon displayed under the Top HUD Bar while a Special Park Event is live.
 */
@Composable
fun ActiveEventBanner(
    event: ParkEventType,
    modifier: Modifier = Modifier
) {
    if (event == ParkEventType.NONE) return
    Surface(
        color = WarmAmberContainer,
        shape = RoundedCornerShape(12.dp),
        modifier = modifier
            .border(1.dp, WarmGold, RoundedCornerShape(12.dp))
            .testTag("active_event_banner")
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(Icons.Filled.Celebration, contentDescription = null, tint = WarmGold, modifier = Modifier.size(16.dp))
            Text(
                text = "${event.title} Live!",
                style = MaterialTheme.typography.labelLarge,
                color = WarmGold
            )
            Text(
                text = "• ${event.shortBonus}",
                style = MaterialTheme.typography.labelSmall,
                color = HudTextPrimary
            )
        }
    }
}
