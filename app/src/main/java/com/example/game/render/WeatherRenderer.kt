package com.example.game.render

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.example.game.model.ParkEventType
import com.example.game.model.ParkState
import com.example.game.model.WeatherType
import kotlin.math.cos
import kotlin.math.sin

/**
 * Zero-allocation atmospheric Weather & Special Event overlay renderer.
 * Pools Path and Stroke instances to avoid per-frame GC spikes while delivering rich
 * visual polish across Sunny, Cloudy, Rainy, Breezy, Heatwave, and festival events.
 */
object WeatherRenderer {

    private val beamPath = Path()
    private val ribbonPath = Path()
    private val puddleStroke = Stroke(width = 1.4f)
    private val puddleInnerStroke = Stroke(width = 0.9f)
    private val windRibbonStroke = Stroke(width = 1.8f, cap = StrokeCap.Round)
    private val leafColors = arrayOf(
        Color(0xD886EFAC),
        Color(0xD8FDE047),
        Color(0xD8FB923C),
        Color(0xD8A7F3D0)
    )
    private val confettiColors = arrayOf(
        Color(0xFFF4B942),
        Color(0xFF4ADE80),
        Color(0xFF38BDF8),
        Color(0xFFFB7185),
        Color(0xFFC084FC)
    )

    fun DrawScope.drawWeatherSkyTint(weather: WeatherType, goldenHour: Boolean) {
        val tint = when {
            goldenHour -> Color(0x18F97316)
            weather == WeatherType.RAINY -> Color(0x300F2744)
            weather == WeatherType.HEATWAVE -> Color(0x22FB923C)
            weather == WeatherType.PARTLY_CLOUDY -> Color(0x1864748B)
            weather == WeatherType.BREEZY -> Color(0x1038BDF8)
            else -> Color.Transparent
        }
        if (tint != Color.Transparent) {
            drawRect(tint)
        }
    }

    fun DrawScope.drawWeatherEffects(park: ParkState, elapsed: Float, goldenHour: Boolean) {
        when (park.weatherState.current) {
            WeatherType.SUNNY -> drawSunnyBeamsAndMotes(elapsed, goldenHour)
            WeatherType.PARTLY_CLOUDY -> drawCloudShadows(elapsed)
            WeatherType.RAINY -> drawRainAndPuddles(elapsed)
            WeatherType.BREEZY -> drawBreezyRibbonsAndLeaves(elapsed)
            WeatherType.HEATWAVE -> drawHeatwaveShimmer(elapsed)
        }

        // Festive floating confetti / balloons / sparkles during Special Events!
        when (park.weatherState.activeEvent) {
            ParkEventType.PUPPY_FESTIVAL -> drawEventConfetti(elapsed, count = 20)
            ParkEventType.AGILITY_CUP -> drawEventSparkles(elapsed, Color(0xFFF4B942), count = 14)
            ParkEventType.SPLASH_GROOM_BASH -> drawEventSparkles(elapsed, Color(0xFF7DD3FC), count = 18)
            ParkEventType.NONE -> Unit
        }
    }

    private fun DrawScope.drawSunnyBeamsAndMotes(elapsed: Float, goldenHour: Boolean) {
        val w = size.width
        val h = size.height
        val rayColor = if (goldenHour) Color(0x1CFFB74D) else Color(0x12FEF9C3)
        val drift = sin(elapsed * 0.4f) * 28f
        for (i in 0 until 4) {
            val xStart = w * (0.12f + i * 0.25f) + drift
            beamPath.reset()
            beamPath.moveTo(xStart, 0f)
            beamPath.lineTo(xStart + 76f, 0f)
            beamPath.lineTo(xStart - 124f, h * 0.78f)
            beamPath.lineTo(xStart - 208f, h * 0.78f)
            beamPath.close()
            drawPath(beamPath, rayColor)
        }
        // Gently drifting illuminated pollen / golden dust motes in sunlit air
        val moteColor = if (goldenHour) Color(0x78FDE68A) else Color(0x55FEF9C3)
        for (i in 0 until 12) {
            val mx = ((i * 113f + elapsed * (11f + (i % 3) * 4f)) % (w + 30f)) - 15f
            val my = ((i * 79f + sin(elapsed * 0.9f + i * 1.3f) * 26f) % (h * 0.85f)).coerceAtLeast(10f)
            val pulse = 0.55f + 0.45f * sin(elapsed * 2.2f + i * 1.7f)
            drawCircle(moteColor.copy(alpha = moteColor.alpha * pulse), radius = 1.6f + (i % 3) * 0.65f, center = Offset(mx, my))
        }
    }

    private fun DrawScope.drawCloudShadows(elapsed: Float) {
        val w = size.width
        val h = size.height
        // Soft multi-layered volumetric drifting cloud shadows across park grounds
        for (i in 0 until 5) {
            val speed = 13f + (i % 3) * 6f
            val cx = ((elapsed * speed + i * 270f) % (w + 420f)) - 210f
            val cy = h * (0.18f + (i % 4) * 0.20f)
            val rx = 250f + (i % 3) * 65f
            val ry = 100f + (i % 2) * 32f
            drawOval(
                color = Color(0x130F172A),
                topLeft = Offset(cx - rx * 0.5f, cy - ry * 0.5f),
                size = Size(rx, ry)
            )
            drawOval(
                color = Color(0x0D0F172A),
                topLeft = Offset(cx - rx * 0.32f, cy - ry * 0.34f),
                size = Size(rx * 0.70f, ry * 0.68f)
            )
        }
    }

    private fun DrawScope.drawRainAndPuddles(elapsed: Float) {
        val w = size.width
        val h = size.height
        // Distant fine atmospheric rain curtain (parallax background layer)
        val farColor = Color(0x4CBADAF8)
        for (i in 0 until 26) {
            val seed = (i * 197 + 41)
            val x = ((seed * 19f - elapsed * 135f) % (w + 140f) + (w + 140f)) % (w + 140f) - 40f
            val y = ((seed * 29f + elapsed * 390f) % (h + 100f)) - 50f
            drawLine(
                color = farColor,
                start = Offset(x, y),
                end = Offset(x - 6f, y + 17f),
                strokeWidth = 1.1f,
                cap = StrokeCap.Round
            )
        }
        // Foreground crisp slanted rain streaks
        val nearColor = Color(0x98BAE6FD)
        for (i in 0 until 32) {
            val seed = (i * 137 + 29)
            val x = ((seed * 23f - elapsed * 245f) % (w + 160f) + (w + 160f)) % (w + 160f) - 40f
            val y = ((seed * 31f + elapsed * 610f) % (h + 120f)) - 60f
            drawLine(
                color = nearColor,
                start = Offset(x, y),
                end = Offset(x - 11f, y + 28f),
                strokeWidth = 1.75f,
                cap = StrokeCap.Round
            )
        }
        // Expanding double-ring splash ripples on wet ground
        for (i in 0 until 14) {
            val p = ((elapsed * 1.45f + i * 0.27f) % 1f)
            val px = ((i * 97f + 55f) % (w * 0.86f)) + w * 0.07f
            val py = ((i * 131f + 95f) % (h * 0.68f)) + h * 0.22f
            val r = 4f + p * 16f
            val a = (1f - p) * 0.56f
            drawOval(
                color = Color(0xFFBAE6FD).copy(alpha = a),
                topLeft = Offset(px - r, py - r * 0.45f),
                size = Size(r * 2f, r * 0.9f),
                style = puddleStroke
            )
            if (p > 0.25f) {
                val r2 = (p - 0.25f) * 14f
                drawOval(
                    color = Color(0xFFE0F2FE).copy(alpha = a * 0.7f),
                    topLeft = Offset(px - r2, py - r2 * 0.45f),
                    size = Size(r2 * 2f, r2 * 0.9f),
                    style = puddleInnerStroke
                )
            }
        }
    }

    private fun DrawScope.drawBreezyRibbonsAndLeaves(elapsed: Float) {
        val w = size.width
        val h = size.height
        // Soft curved translucent wind gusts
        for (i in 0 until 4) {
            val baseX = ((elapsed * (115f + i * 18f) + i * 240f) % (w + 260f)) - 130f
            val baseY = h * (0.18f + i * 0.19f) + sin(elapsed * 2.1f + i) * 14f
            ribbonPath.reset()
            ribbonPath.moveTo(baseX, baseY)
            ribbonPath.cubicTo(
                baseX + 36f, baseY - 14f,
                baseX + 74f, baseY + 12f,
                baseX + 112f, baseY - 6f
            )
            drawPath(ribbonPath, Color(0x2EE0F2FE), style = windRibbonStroke)
        }
        // Tumbling dual-tone meadow leaves
        for (i in 0 until 18) {
            val x = ((elapsed * (92f + (i % 4) * 20f) + i * 115f) % (w + 90f)) - 45f
            val y = ((i * 79f + sin(elapsed * 2.6f + i) * 34f + elapsed * 24f) % (h + 60f)) - 30f
            val spin = cos(elapsed * 5.2f + i * 1.4f)
            val leafW = (7.2f + (i % 3) * 2f) * (0.45f + 0.55f * kotlin.math.abs(spin))
            val leafH = 4.4f + (i % 2) * 1.4f
            drawOval(
                color = leafColors[i % leafColors.size],
                topLeft = Offset(x, y),
                size = Size(leafW, leafH)
            )
        }
    }

    private fun DrawScope.drawHeatwaveShimmer(elapsed: Float) {
        val w = size.width
        val h = size.height
        val pulse = 0.08f + 0.045f * sin(elapsed * 2.8f)
        drawRect(
            brush = Brush.verticalGradient(
                colors = listOf(
                    Color(0xFFF59E0B).copy(alpha = pulse),
                    Color(0xFFFB923C).copy(alpha = pulse * 0.45f),
                    Color.Transparent
                ),
                startY = 0f,
                endY = h * 0.60f
            )
        )
        // Subtle shimmering heat mirage bands near horizon
        for (i in 0 until 3) {
            val y = h * (0.14f + i * 0.08f) + sin(elapsed * 4.2f + i * 1.9f) * 4f
            drawLine(
                color = Color(0x1AFDE68A),
                start = Offset(w * 0.1f, y),
                end = Offset(w * 0.9f, y),
                strokeWidth = 2.4f
            )
        }
    }

    private fun DrawScope.drawEventConfetti(elapsed: Float, count: Int) {
        val w = size.width
        val h = size.height
        for (i in 0 until count) {
            val x = ((i * 97f + sin(elapsed * 2.2f + i) * 28f) % w + w) % w
            val y = ((elapsed * (52f + (i % 3) * 18f) + i * 71f) % h)
            drawCircle(
                color = confettiColors[i % confettiColors.size].copy(alpha = 0.78f),
                radius = 3.5f + (i % 2) * 1.3f,
                center = Offset(x, y)
            )
        }
    }

    private fun DrawScope.drawEventSparkles(elapsed: Float, color: Color, count: Int) {
        val w = size.width
        val h = size.height
        for (i in 0 until count) {
            val p = (elapsed * 0.85f + i * 0.19f) % 1f
            val x = ((i * 113f + 40f) % (w * 0.9f)) + w * 0.05f
            val y = h * 0.82f - p * h * 0.55f
            val a = sin(p * Math.PI).toFloat().coerceIn(0f, 1f) * 0.72f
            drawCircle(color.copy(alpha = a), radius = 3.2f, center = Offset(x, y))
        }
    }
}
