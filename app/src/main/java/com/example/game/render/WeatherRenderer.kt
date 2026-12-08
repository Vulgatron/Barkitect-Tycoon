package com.example.game.render

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.example.game.engine.IsoMath
import com.example.game.model.*
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * Procedural 2.5D Weather & Special Event Canvas Renderer.
 * Renders dynamic animated rain streaks & puddle ripples, drifting cloud shadows,
 * breeze ribbons & tumbling leaves, sunlit beams, heatwave shimmer, muddy paws,
 * and celebratory festival confetti using deterministic phase math (zero GC churn!).
 */
object WeatherRenderer {

    fun DrawScope.drawWeatherSkyTint(weather: WeatherType) {
        when (weather) {
            WeatherType.RAINY -> {
                drawRect(
                    brush = Brush.verticalGradient(
                        listOf(Color(0x5A1E293B), Color(0x3D334155))
                    )
                )
            }
            WeatherType.PARTLY_CLOUDY -> {
                drawRect(Color(0x1E64748B))
            }
            WeatherType.HEATWAVE -> {
                drawRect(
                    brush = Brush.verticalGradient(
                        listOf(Color(0x3DF59E0B), Color(0x1EF97316))
                    )
                )
            }
            WeatherType.BREEZY -> {
                drawRect(Color(0x12E0F2FE))
            }
            WeatherType.SUNNY -> Unit
        }
    }

    fun DrawScope.drawWeatherEffects(
        park: ParkState,
        elapsedSec: Float,
        goldenHour: Boolean
    ) {
        val weather = park.weatherState.current
        val event = park.weatherState.activeEvent
        val w = size.width
        val h = size.height
        if (w <= 0f || h <= 0f) return

        when (weather) {
            WeatherType.SUNNY -> drawSunnyBeams(w, h, elapsedSec, goldenHour)
            WeatherType.PARTLY_CLOUDY -> drawCloudShadows(w, h, elapsedSec)
            WeatherType.BREEZY -> drawBreezyWindAndLeaves(w, h, elapsedSec)
            WeatherType.RAINY -> {
                drawRainAndPuddles(w, h, elapsedSec)
                drawMuddyPaws(park)
            }
            WeatherType.HEATWAVE -> drawHeatwaveShimmer(w, h, elapsedSec)
        }

        if (event != ParkEventType.NONE) {
            drawFestivalConfetti(w, h, elapsedSec, event)
        }
    }

    private fun DrawScope.drawSunnyBeams(w: Float, h: Float, t: Float, goldenHour: Boolean) {
        val beamColor = if (goldenHour) Color(0x20FBBF24) else Color(0x18FEF08A)
        for (i in 0 until 4) {
            val baseX = w * (0.18f + i * 0.22f) + sin(t * 0.35f + i) * 28f
            val path = Path().apply {
                moveTo(baseX, 0f)
                lineTo(baseX + 75f, 0f)
                lineTo(baseX - 140f, h)
                lineTo(baseX - 230f, h)
                close()
            }
            drawPath(path, beamColor)
        }
        // Drifting golden dust motes
        for (i in 0 until 14) {
            val px = ((i * 197.3f + t * (16f + (i % 4) * 5f)) % (w + 60f)) - 30f
            val py = ((i * 113.7f + sin(t * 0.9f + i) * 35f) % h).let { if (it < 0f) it + h else it }
            val alpha = 0.25f + 0.2f * sin(t * 2f + i)
            drawCircle(Color(0xFFFDE68A).copy(alpha = alpha), radius = 2.2f + (i % 2), center = Offset(px, py))
        }
    }

    private fun DrawScope.drawCloudShadows(w: Float, h: Float, t: Float) {
        for (i in 0 until 5) {
            val speed = 22f + (i % 3) * 9f
            val cx = ((i * 310f + t * speed) % (w + 420f)) - 210f
            val cy = h * (0.16f + (i % 4) * 0.20f)
            val rx = 140f + (i % 3) * 45f
            val ry = 55f + (i % 2) * 22f
            drawOval(
                color = Color(0x200F172A),
                topLeft = Offset(cx - rx, cy - ry),
                size = Size(rx * 2f, ry * 2f)
            )
            drawOval(
                color = Color(0x180F172A),
                topLeft = Offset(cx - rx * 0.65f + 40f, cy - ry * 0.7f - 18f),
                size = Size(rx * 1.4f, ry * 1.4f)
            )
        }
    }

    private fun DrawScope.drawBreezyWindAndLeaves(w: Float, h: Float, t: Float) {
        // Sweeping wind ribbons
        for (i in 0 until 6) {
            val cycle = (t * 0.42f + i * 0.29f) % 1.4f
            if (cycle > 1.0f) continue
            val startX = cycle * (w + 200f) - 180f
            val y = h * (0.14f + (i * 0.14f)) + sin(cycle * PI * 2f + i).toFloat() * 18f
            val alpha = sin(cycle * PI).toFloat() * 0.35f
            drawLine(
                color = Color(0xFFE0F2FE).copy(alpha = alpha),
                start = Offset(startX, y),
                end = Offset(startX + 95f, y - 8f),
                strokeWidth = 2.2f,
                cap = StrokeCap.Round
            )
        }
        // Tumbling leaves
        val leafPalette = listOf(Color(0xFF4ADE80), Color(0xFF84CC16), Color(0xFFF59E0B), Color(0xFF34D399))
        for (i in 0 until 18) {
            val speed = 95f + (i % 5) * 26f
            val lx = ((i * 151f + t * speed) % (w + 80f)) - 40f
            val ly = ((i * 89f + t * 28f + sin(t * 3.2f + i) * 26f) % (h + 40f)) - 20f
            val rot = t * 4f + i
            val leafCol = leafPalette[i % leafPalette.size].copy(alpha = 0.82f)
            val dx = cos(rot) * 5.5f
            val dy = sin(rot) * 3.5f
            drawLine(leafCol, Offset(lx - dx, ly - dy), Offset(lx + dx, ly + dy), strokeWidth = 3.6f, cap = StrokeCap.Round)
        }
    }

    private fun DrawScope.drawRainAndPuddles(w: Float, h: Float, t: Float) {
        // Layered slanted raindrop streaks
        val rainColor = Color(0xFFBAE6FD)
        for (i in 0 until 68) {
            val speed = 460f + (i % 5) * 75f
            val startSeedX = ((i * 73.1f) % (w + 260f))
            val fall = (t * speed + i * 59f) % (h + 120f)
            val rx = (startSeedX - fall * 0.24f).let { x ->
                val span = w + 260f
                ((x % span) + span) % span - 60f
            }
            val ry = fall - 40f
            val len = 14f + (i % 3) * 6f
            val alpha = 0.26f + (i % 4) * 0.08f
            drawLine(
                color = rainColor.copy(alpha = alpha),
                start = Offset(rx, ry),
                end = Offset(rx - len * 0.24f, ry + len),
                strokeWidth = 1.6f,
                cap = StrokeCap.Round
            )
        }

        // Animated rain puddle splash rings across lower ground area
        for (i in 0 until 14) {
            val phase = (t * 1.6f + i * 0.37f) % 1f
            val px = w * (0.10f + ((i * 0.193f) % 0.80f))
            val py = h * (0.28f + ((i * 0.271f) % 0.56f))
            val rx = 4f + phase * 14f
            val ry = 2f + phase * 7f
            drawOval(
                color = Color(0xFF7DD3FC).copy(alpha = (1f - phase) * 0.45f),
                topLeft = Offset(px - rx, py - ry),
                size = Size(rx * 2f, ry * 2f),
                style = Stroke(1.3f)
            )
        }
    }

    private fun DrawScope.drawMuddyPaws(park: ParkState) {
        val cam = park.camera
        val z = cam.zoom
        for (v in park.visitors) {
            if (v.dogCleanliness < 84f) {
                // Subtle muddy paw prints trailing just behind wet dogs
                val p1 = IsoMath.worldToScreen(v.fx - 0.18f, v.fy + 0.12f, 0.01f, cam, size.width, size.height)
                val p2 = IsoMath.worldToScreen(v.fx - 0.34f, v.fy + 0.22f, 0.01f, cam, size.width, size.height)
                drawCircle(Color(0x665D4037), radius = 2.6f * z, center = p1)
                drawCircle(Color(0x445D4037), radius = 2.2f * z, center = p2)
            }
        }
    }

    private fun DrawScope.drawHeatwaveShimmer(w: Float, h: Float, t: Float) {
        val pulse = 0.22f + 0.08f * sin(t * 2.2f)
        drawRect(
            brush = Brush.radialGradient(
                colors = listOf(Color(0xFFF59E0B).copy(alpha = pulse), Color(0x00F97316)),
                center = Offset(w * 0.5f, h * 0.05f),
                radius = w * 0.72f
            )
        )
        // Subtle wavy heat-haze ribbons
        for (i in 0 until 5) {
            val y = h * (0.22f + i * 0.14f)
            val shift = sin(t * 2.8f + i * 1.4f) * 26f
            drawLine(
                color = Color(0x1FFDE68A),
                start = Offset(w * 0.15f + shift, y),
                end = Offset(w * 0.85f + shift, y),
                strokeWidth = 3f,
                cap = StrokeCap.Round
            )
        }
    }

    private fun DrawScope.drawFestivalConfetti(w: Float, h: Float, t: Float, event: ParkEventType) {
        val palette = when (event) {
            ParkEventType.PUPPY_FESTIVAL -> listOf(Color(0xFFF4B942), Color(0xFFEC4899), Color(0xFF4ADE80), Color(0xFF38BDF8))
            ParkEventType.AGILITY_CUP -> listOf(Color(0xFFF4B942), Color(0xFFEF4444), Color(0xFFFFFFFF), Color(0xFF3B82F6))
            ParkEventType.SPLASH_GROOM_BASH -> listOf(Color(0xFF38BDF8), Color(0xFF67E8F9), Color(0xFFF4B942), Color(0xFF4ADE80))
            ParkEventType.NONE -> return
        }
        for (i in 0 until 22) {
            val x = ((i * 127f + sin(t * 1.8f + i) * 32f) % w).let { if (it < 0f) it + w else it }
            val y = ((i * 83f + t * (42f + (i % 4) * 14f)) % (h + 40f)) - 20f
            val col = palette[i % palette.size].copy(alpha = 0.80f)
            drawRect(
                color = col,
                topLeft = Offset(x, y),
                size = Size(5f, 3.2f)
            )
        }
    }
}
