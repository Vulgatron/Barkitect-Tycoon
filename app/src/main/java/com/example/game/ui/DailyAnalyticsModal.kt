package com.example.game.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.game.model.*
import com.example.ui.theme.*
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Landscape Daily Analytics Report Modal built with a native Jetpack Compose
 * interactive 7-day multi-series line chart showing Park Revenue, Visitors, and Satisfaction
 * for the currently selected park.
 */
@Composable
fun DailyAnalyticsModal(
    park: ParkState,
    currentDay: Int,
    onDismiss: () -> Unit
) {
    val theme = GameCatalog.parkThemes[park.parkId]!!
    val points = remember(park.analyticsHistory, park.finances.todayAdmission, park.finances.todayConcessions, park.todayVisitorsCount, park.todaySatisfactionSamples, currentDay) {
        park.buildLast7DaysSeries(currentDay)
    }

    var showRevenue by remember { mutableStateOf(true) }
    var showVisitors by remember { mutableStateOf(true) }
    var showSatisfaction by remember { mutableStateOf(true) }
    var selectedIdx by remember(points.size) { mutableIntStateOf((points.size - 1).coerceAtLeast(0)) }

    val safeIdx = selectedIdx.coerceIn(0, (points.size - 1).coerceAtLeast(0))
    val selectedPoint = points.getOrNull(safeIdx)

    val totalRev7d = points.sumOf { it.revenue }
    val avgVisitors = if (points.isNotEmpty()) points.map { it.visitors }.average().roundToInt() else 0
    val avgSat = if (points.isNotEmpty()) points.map { it.satisfaction }.average().roundToInt() else 0
    val revDelta = if (points.size >= 2) {
        points.last().revenue - points[points.size - 2].revenue
    } else 0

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
                .widthIn(max = 760.dp)
                .fillMaxHeight(0.88f)
                .border(1.5.dp, HudBorder, RoundedCornerShape(20.dp))
                .testTag("daily_analytics_modal")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Header Row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(ForestPrimary),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Filled.ShowChart, contentDescription = null, tint = CashGreen, modifier = Modifier.size(20.dp))
                        }
                        Column {
                            Text(
                                text = "Daily Analytics — ${theme.name}",
                                style = MaterialTheme.typography.titleMedium,
                                color = HudTextPrimary
                            )
                            Text(
                                text = "Last 7 Days • Revenue, Visitors & Satisfaction Trends",
                                style = MaterialTheme.typography.bodySmall,
                                color = HudTextSecondary
                            )
                        }
                    }

                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier
                            .size(34.dp)
                            .clip(CircleShape)
                            .background(ForestSurface)
                            .testTag("close_analytics_btn")
                    ) {
                        Icon(Icons.Filled.Close, contentDescription = "Close daily analytics", tint = HudTextPrimary, modifier = Modifier.size(18.dp))
                    }
                }

                // 4 Compact KPI Cards
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    AnalyticsKpiCard(
                        label = "7-Day Revenue",
                        value = "\$${String.format(Locale.US, "%,d", totalRev7d)}",
                        accent = CashGreen,
                        modifier = Modifier.weight(1f)
                    )
                    AnalyticsKpiCard(
                        label = "Avg Visitors/Day",
                        value = "$avgVisitors",
                        accent = SkyWater,
                        modifier = Modifier.weight(1f)
                    )
                    AnalyticsKpiCard(
                        label = "Avg Satisfaction",
                        value = "$avgSat%",
                        accent = WarmGold,
                        modifier = Modifier.weight(1f)
                    )
                    AnalyticsKpiCard(
                        label = "Latest Rev Trend",
                        value = if (revDelta >= 0) "+\$$revDelta" else "-\$${-revDelta}",
                        accent = if (revDelta >= 0) CashGreen else CoralAlert,
                        modifier = Modifier.weight(1f)
                    )
                }

                // Interactive Series Filter Chips
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        SeriesToggleChip(
                            label = "Revenue ($)",
                            color = CashGreen,
                            selected = showRevenue,
                            tag = "toggle_series_revenue",
                            onClick = { if (showVisitors || showSatisfaction) showRevenue = !showRevenue }
                        )
                        SeriesToggleChip(
                            label = "Visitors",
                            color = SkyWater,
                            selected = showVisitors,
                            tag = "toggle_series_visitors",
                            onClick = { if (showRevenue || showSatisfaction) showVisitors = !showVisitors }
                        )
                        SeriesToggleChip(
                            label = "Satisfaction (%)",
                            color = WarmGold,
                            selected = showSatisfaction,
                            tag = "toggle_series_satisfaction",
                            onClick = { if (showRevenue || showVisitors) showSatisfaction = !showSatisfaction }
                        )
                    }
                    Text(
                        text = "Tap or scrub chart to inspect day",
                        style = MaterialTheme.typography.labelSmall,
                        color = HudTextSecondary
                    )
                }

                // Native Interactive 7-Day Multi-Series Line Chart Canvas
                Surface(
                    color = ForestDeep,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .border(1.dp, HudBorder, RoundedCornerShape(14.dp))
                ) {
                    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 8.dp)) {
                        SevenDayLineChartCanvas(
                            points = points,
                            showRevenue = showRevenue,
                            showVisitors = showVisitors,
                            showSatisfaction = showSatisfaction,
                            selectedIndex = safeIdx,
                            onSelectIndex = { selectedIdx = it },
                            modifier = Modifier
                                .fillMaxWidth()
                                .weight(1f)
                                .testTag("analytics_line_chart")
                        )

                        Spacer(Modifier.height(4.dp))

                        // X-Axis Day Labels Row
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            points.forEachIndexed { idx, pt ->
                                val isSel = idx == safeIdx
                                Text(
                                    text = if (pt.isLiveToday) "D${pt.day} (Live)" else "Day ${pt.day}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isSel) WarmGold else HudTextSecondary,
                                    fontWeight = if (isSel) FontWeight.Bold else FontWeight.Normal
                                )
                            }
                        }
                    }
                }

                // Selected Day Callout Strip
                if (selectedPoint != null) {
                    Surface(
                        color = ForestSurface,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, WarmGold.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                            .testTag("analytics_selected_callout")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(
                                    imageVector = weatherIcon(selectedPoint.weather),
                                    contentDescription = selectedPoint.weather.label,
                                    tint = weatherTint(selectedPoint.weather),
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = if (selectedPoint.isLiveToday) "Day ${selectedPoint.day} (Today)" else "Day ${selectedPoint.day}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = HudTextPrimary
                                )
                                Text(
                                    text = "• ${selectedPoint.weather.label}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = HudTextSecondary
                                )
                                if (selectedPoint.event != ParkEventType.NONE) {
                                    Surface(color = WarmAmberContainer, shape = RoundedCornerShape(6.dp)) {
                                        Text(
                                            text = selectedPoint.event.title,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = WarmGold,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
                                    }
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                Text(
                                    text = "Rev \$${selectedPoint.revenue}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = CashGreen
                                )
                                Text(
                                    text = "${selectedPoint.visitors} Guests",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = SkyWater
                                )
                                Text(
                                    text = "${selectedPoint.satisfaction.roundToInt()}% Sat",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = WarmGold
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
private fun SevenDayLineChartCanvas(
    points: List<DailyAnalyticsPoint>,
    showRevenue: Boolean,
    showVisitors: Boolean,
    showSatisfaction: Boolean,
    selectedIndex: Int,
    onSelectIndex: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val maxRev = max(50, points.maxOfOrNull { it.revenue } ?: 50).toFloat()
    val maxVis = max(10, points.maxOfOrNull { it.visitors } ?: 10).toFloat()

    fun indexForX(x: Float, width: Float): Int {
        if (points.size <= 1 || width <= 0f) return 0
        val pad = 18f
        val usable = (width - pad * 2f).coerceAtLeast(1f)
        val frac = ((x - pad) / usable).coerceIn(0f, 1f)
        return (frac * (points.size - 1)).roundToInt().coerceIn(0, points.size - 1)
    }

    Canvas(
        modifier = modifier
            .pointerInput(points.size) {
                detectTapGestures { offset ->
                    onSelectIndex(indexForX(offset.x, size.width.toFloat()))
                }
            }
            .pointerInput(points.size) {
                detectHorizontalDragGestures { change, _ ->
                    onSelectIndex(indexForX(change.position.x, size.width.toFloat()))
                }
            }
    ) {
        val padX = 18f
        val padTop = 14f
        val padBot = 10f
        val usableW = (size.width - padX * 2f).coerceAtLeast(1f)
        val usableH = (size.height - padTop - padBot).coerceAtLeast(1f)

        // Subtle horizontal dashed gridlines (25%, 50%, 75%, 100%)
        val dash = PathEffect.dashPathEffect(floatArrayOf(8f, 8f), 0f)
        for (step in 0..4) {
            val y = padTop + usableH * (step / 4f)
            drawLine(
                color = HudBorder.copy(alpha = 0.45f),
                start = Offset(padX, y),
                end = Offset(size.width - padX, y),
                strokeWidth = 1f,
                pathEffect = if (step == 4) null else dash
            )
        }

        if (points.isEmpty()) return@Canvas

        fun xAt(i: Int): Float = if (points.size == 1) {
            size.width * 0.5f
        } else {
            padX + usableW * (i.toFloat() / (points.size - 1))
        }

        fun yForNorm(norm: Float): Float = padTop + usableH * (1f - norm.coerceIn(0f, 1f))

        // Vertical golden selection crosshair
        val selX = xAt(selectedIndex)
        drawLine(
            color = WarmGold.copy(alpha = 0.55f),
            start = Offset(selX, padTop),
            end = Offset(selX, size.height - padBot),
            strokeWidth = 2f,
            pathEffect = dash
        )

        fun drawSeries(values: List<Float>, color: Color, fillArea: Boolean) {
            val offsets = values.mapIndexed { i, v -> Offset(xAt(i), yForNorm(v)) }
            if (offsets.size >= 2) {
                val linePath = Path().apply {
                    moveTo(offsets.first().x, offsets.first().y)
                    for (i in 1 until offsets.size) {
                        val prev = offsets[i - 1]
                        val curr = offsets[i]
                        val midX = (prev.x + curr.x) * 0.5f
                        cubicTo(midX, prev.y, midX, curr.y, curr.x, curr.y)
                    }
                }
                if (fillArea) {
                    val fillPath = Path().apply {
                        addPath(linePath)
                        lineTo(offsets.last().x, size.height - padBot)
                        lineTo(offsets.first().x, size.height - padBot)
                        close()
                    }
                    drawPath(
                        path = fillPath,
                        brush = Brush.verticalGradient(
                            colors = listOf(color.copy(alpha = 0.24f), Color.Transparent),
                            startY = padTop,
                            endY = size.height - padBot
                        )
                    )
                }
                drawPath(
                    path = linePath,
                    color = color,
                    style = Stroke(width = 3.2f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                )
            }
            offsets.forEachIndexed { idx, pt ->
                val isSel = idx == selectedIndex
                if (isSel) {
                    drawCircle(color.copy(alpha = 0.30f), radius = 10f, center = pt)
                }
                drawCircle(ForestDeep, radius = if (isSel) 6f else 4.2f, center = pt)
                drawCircle(color, radius = if (isSel) 4.4f else 3f, center = pt)
            }
        }

        if (showRevenue) {
            drawSeries(points.map { it.revenue / maxRev }, CashGreen, fillArea = true)
        }
        if (showVisitors) {
            drawSeries(points.map { it.visitors / maxVis }, SkyWater, fillArea = false)
        }
        if (showSatisfaction) {
            drawSeries(points.map { it.satisfaction / 100f }, WarmGold, fillArea = false)
        }
    }
}

@Composable
private fun AnalyticsKpiCard(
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
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = HudTextSecondary)
            Text(value, style = MaterialTheme.typography.titleMedium, color = accent)
        }
    }
}

@Composable
private fun SeriesToggleChip(
    label: String,
    color: Color,
    selected: Boolean,
    tag: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) color.copy(alpha = 0.18f) else ForestDeep)
            .border(1.dp, if (selected) color else HudBorder, RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 9.dp, vertical = 5.dp)
            .testTag(tag),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Box(
            modifier = Modifier
                .size(8.dp)
                .clip(CircleShape)
                .background(if (selected) color else HudTextSecondary.copy(alpha = 0.4f))
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = if (selected) HudTextPrimary else HudTextSecondary,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal
        )
    }
}
