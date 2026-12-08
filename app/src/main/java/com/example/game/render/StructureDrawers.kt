package com.example.game.render

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.example.game.engine.IsoMath
import com.example.game.model.*
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * High-Detail Procedural 2.5D Isometric artwork for all 10 structures across Tiers 1..5,
 * 5-tier fences/gates, and the Park Boundary Entrance Gate — engineered to stay crisp
 * from wide park overview (0.5x) all the way into close-up 4.0x inspection zoom and
 * smooth 360° camera rotation.
 */
object StructureDrawers {

    private fun shadeColor(color: Color, factor: Float): Color = Color(
        red = (color.red * factor).coerceIn(0f, 1f),
        green = (color.green * factor).coerceIn(0f, 1f),
        blue = (color.blue * factor).coerceIn(0f, 1f),
        alpha = color.alpha
    )

    /**
     * Renders an unmistakable, expressive visiting dog mounted visibly ON TOP of or INSIDE
     * an attraction or paid dog ride, preserving the dog's real coat color, breed ears, size,
     * collar, wagging tail, and joyful riding sparkle.
     */
    fun DrawScope.drawRidingDog(
        v: VisitorPair,
        pos: Offset,
        z: Float,
        elapsed: Float,
        selected: Boolean,
        scaleMul: Float = 1.16f,
        faceLeft: Boolean = false
    ) {
        val dir = if (faceLeft) -1f else 1f
        val coat = GameCatalog.dogCoatColors[v.coatColorIndex % GameCatalog.dogCoatColors.size]
        val coatAccent = when (v.coatColorIndex % 4) {
            0 -> Color(0xFFFBF7EE)
            1 -> Color(0xFF451A03)
            2 -> Color(0xFFD6C7B2)
            else -> Color(0xFF334155)
        }
        val baseS = if (v.dogSize == DogSize.SMALL) 0.84f else 1.16f
        val s = baseS * scaleMul
        val dY = pos.y

        if (selected) {
            drawCircle(Color(0xFFF4B942), radius = 14.5f * s * z, center = Offset(pos.x, dY - 6f * s * z), style = Stroke(2.4f * z))
        }

        // Crisp dark outline halo behind body so the dog pops brightly against any ride color
        drawOval(
            Color(0x5513261C),
            Offset(pos.x - 8.2f * s * z, dY - 10.6f * s * z),
            Size(16.4f * s * z, 9.2f * s * z)
        )

        // Rapid happy wagging tail!
        val wag = sin(elapsed * 16f + v.fx) * 4.2f * s * z
        drawLine(
            coat,
            Offset(pos.x - dir * 5.8f * s * z, dY - 6.2f * s * z),
            Offset(pos.x - dir * 10.4f * s * z + wag * 0.4f, dY - 12.2f * s * z + wag * 0.25f),
            strokeWidth = 2.8f * s * z,
            cap = StrokeCap.Round
        )

        // Perched front & rear paws gripping the seat/raft/coaster rail
        drawLine(coat, Offset(pos.x - dir * 3.8f * s * z, dY - 3.6f * s * z), Offset(pos.x - dir * 4.4f * s * z, dY + 0.5f * s * z), 2.2f * s * z, StrokeCap.Round)
        drawLine(coat, Offset(pos.x + dir * 3.8f * s * z, dY - 3.6f * s * z), Offset(pos.x + dir * 4.8f * s * z, dY + 0.5f * s * z), 2.2f * s * z, StrokeCap.Round)

        // Body + coat patch
        drawOval(coat, Offset(pos.x - 7.2f * s * z, dY - 9.8f * s * z), Size(14.4f * s * z, 7.8f * s * z))
        drawOval(coatAccent.copy(alpha = 0.78f), Offset(pos.x - 3.0f * s * z, dY - 8.8f * s * z), Size(6.2f * s * z, 4.4f * s * z))

        // Bright collar
        val collarColor = if (v.dogSize == DogSize.SMALL) Color(0xFF38BDF8) else Color(0xFFF59E0B)
        drawLine(
            collarColor,
            Offset(pos.x + dir * 3.2f * s * z, dY - 8.8f * s * z),
            Offset(pos.x + dir * 5.4f * s * z, dY - 5.2f * s * z),
            strokeWidth = 2.4f * z,
            cap = StrokeCap.Round
        )

        // Head + ears flying playfully in the breeze!
        val headCenter = Offset(pos.x + dir * 6.6f * s * z, dY - 10.8f * s * z)
        drawCircle(Color(0x4413261C), radius = 5.4f * s * z, center = headCenter)
        drawCircle(coat, radius = 4.8f * s * z, center = headCenter)
        val perkedEars = (v.dogBreed.hashCode() and 1) == 0
        val earFlutter = sin(elapsed * 14f + v.fy) * 1.1f * s * z
        if (perkedEars) {
            val earPath = Path().apply {
                moveTo(headCenter.x - dir * 2.6f * s * z, headCenter.y - 2.6f * s * z)
                lineTo(headCenter.x - dir * 4.8f * s * z, headCenter.y - 7.4f * s * z + earFlutter)
                lineTo(headCenter.x - dir * 0.4f * s * z, headCenter.y - 3.6f * s * z)
                close()
            }
            drawPath(earPath, coatAccent)
        } else {
            drawOval(
                coatAccent,
                Offset(headCenter.x - dir * 4.8f * s * z - if (faceLeft) 0f else 0f, headCenter.y - 2.4f * s * z + earFlutter * 0.6f),
                Size(3.4f * s * z, 5.4f * s * z)
            )
        }

        // Snout, nose, happy pink tongue & bright eye
        drawCircle(coatAccent.copy(alpha = 0.88f), radius = 2.2f * s * z, center = Offset(headCenter.x + dir * 3.2f * s * z, headCenter.y + 0.8f * s * z))
        drawCircle(Color(0xFF1F2937), radius = 1.3f * s * z, center = Offset(headCenter.x + dir * 4.4f * s * z, headCenter.y + 0.2f * s * z))
        drawCircle(Color(0xFFFB7185), radius = 1.1f * s * z, center = Offset(headCenter.x + dir * 3.4f * s * z, headCenter.y + 2.4f * s * z))
        drawCircle(Color(0xFF111827), radius = 1.15f * s * z, center = Offset(headCenter.x + dir * 1.8f * s * z, headCenter.y - 1.2f * s * z))
        drawCircle(Color.White, radius = 0.48f * s * z, center = Offset(headCenter.x + dir * 2.1f * s * z, headCenter.y - 1.5f * s * z))

        // Joyful floating heart/sparkle above excited riding dog
        val floatUp = ((elapsed * 1.4f + v.fx) % 1f) * 11f * z
        val sparkAlpha = (1f - ((elapsed * 1.4f + v.fx) % 1f)) * 0.92f
        drawCircle(Color(0xFFFB7185).copy(alpha = sparkAlpha), radius = 2.4f * z, center = Offset(headCenter.x, headCenter.y - 8.5f * z - floatUp))
    }

    fun DrawScope.drawIsoBox(
        x0: Float,
        y0: Float,
        x1: Float,
        y1: Float,
        zBottom: Float,
        zTop: Float,
        topColor: Color,
        leftColor: Color,
        rightColor: Color,
        camera: CameraState,
        strokeColor: Color = Color(0x38000000),
        alpha: Float = 1f
    ) {
        val corners = listOf(
            x0 to y0,
            x1 to y0,
            x1 to y1,
            x0 to y1
        )
        val topPts = corners.map { (cx, cy) -> IsoMath.worldToScreen(cx, cy, zTop, camera, size.width, size.height) }
        val botPts = corners.map { (cx, cy) -> IsoMath.worldToScreen(cx, cy, zBottom, camera, size.width, size.height) }

        var frontIdx = 0
        for (i in 1..3) {
            if (botPts[i].y > botPts[frontIdx].y) frontIdx = i
        }
        val prevIdx = (frontIdx + 3) % 4
        val nextIdx = (frontIdx + 1) % 4

        val sideAIsLeft = botPts[prevIdx].x < botPts[nextIdx].x
        // Subtle 360-degree directional sun modulation so rotating feels genuinely 3D
        val sunRad = (camera.rotationDegrees * (PI / 180.0)).toFloat()
        val sunShift = 0.96f + 0.08f * cos(sunRad)
        val leftFaceColor = shadeColor(if (sideAIsLeft) leftColor else rightColor, sunShift)
        val rightFaceColor = shadeColor(if (sideAIsLeft) rightColor else leftColor, 2f - sunShift)

        val face1 = Path().apply {
            moveTo(topPts[frontIdx].x, topPts[frontIdx].y)
            lineTo(topPts[prevIdx].x, topPts[prevIdx].y)
            lineTo(botPts[prevIdx].x, botPts[prevIdx].y)
            lineTo(botPts[frontIdx].x, botPts[frontIdx].y)
            close()
        }
        drawPath(face1, leftFaceColor.copy(alpha = leftFaceColor.alpha * alpha))
        drawPath(face1, strokeColor.copy(alpha = strokeColor.alpha * alpha), style = Stroke(0.9f))

        val face2 = Path().apply {
            moveTo(topPts[frontIdx].x, topPts[frontIdx].y)
            lineTo(topPts[nextIdx].x, topPts[nextIdx].y)
            lineTo(botPts[nextIdx].x, botPts[nextIdx].y)
            lineTo(botPts[frontIdx].x, botPts[frontIdx].y)
            close()
        }
        drawPath(face2, rightFaceColor.copy(alpha = rightFaceColor.alpha * alpha))
        drawPath(face2, strokeColor.copy(alpha = strokeColor.alpha * alpha), style = Stroke(0.9f))

        val topFace = Path().apply {
            moveTo(topPts[0].x, topPts[0].y)
            lineTo(topPts[1].x, topPts[1].y)
            lineTo(topPts[2].x, topPts[2].y)
            lineTo(topPts[3].x, topPts[3].y)
            close()
        }
        drawPath(topFace, topColor.copy(alpha = topColor.alpha * alpha))
        drawPath(topFace, strokeColor.copy(alpha = strokeColor.alpha * alpha), style = Stroke(0.9f))

        // Crisp sunlit rim highlight along top front edges
        if (alpha > 0.85f) {
            drawLine(
                color = Color(0x38FFFFFF),
                start = topPts[prevIdx],
                end = topPts[frontIdx],
                strokeWidth = 1.1f * camera.zoom.coerceIn(0.8f, 2.0f)
            )
            drawLine(
                color = Color(0x24FFFFFF),
                start = topPts[frontIdx],
                end = topPts[nextIdx],
                strokeWidth = 1.0f * camera.zoom.coerceIn(0.8f, 2.0f)
            )
        }
    }

    fun DrawScope.drawFenceSegment(
        seg: FenceSegment,
        camera: CameraState,
        paddockRule: PaddockRule?,
        alpha: Float = 1f
    ) {
        val spec = GameCatalog.fenceTiers[(seg.tier - 1).coerceIn(0, 4)]
        val (ptA, ptB) = IsoMath.edgeEndpoints(seg.edge)
        val (ax, ay) = ptA
        val (bx, by) = ptB
        val h = when (seg.tier) {
            1 -> 0.55f
            2 -> 0.58f
            3 -> 0.62f
            4 -> 0.72f
            else -> 0.78f
        }
        val p0Bot = IsoMath.worldToScreen(ax, ay, 0f, camera, size.width, size.height)
        val p1Bot = IsoMath.worldToScreen(bx, by, 0f, camera, size.width, size.height)
        val p0Top = IsoMath.worldToScreen(ax, ay, h, camera, size.width, size.height)
        val p1Top = IsoMath.worldToScreen(bx, by, h, camera, size.width, size.height)

        val zScale = camera.zoom
        val postColor = spec.postColor.copy(alpha = alpha)
        val railColor = spec.railColor.copy(alpha = alpha)

        // Soft ground contact shadow along fence line
        if (alpha > 0.8f) {
            drawLine(
                color = Color(0x28000000),
                start = Offset(p0Bot.x, p0Bot.y + 1.4f * zScale),
                end = Offset(p1Bot.x, p1Bot.y + 1.4f * zScale),
                strokeWidth = 3.2f * zScale,
                cap = StrokeCap.Round
            )
        }

        if (seg.isGate) {
            val g0Top = IsoMath.worldToScreen(ax, ay, h + 0.36f, camera, size.width, size.height)
            val g1Top = IsoMath.worldToScreen(bx, by, h + 0.36f, camera, size.width, size.height)
            drawLine(postColor, p0Bot, g0Top, strokeWidth = 4.4f * zScale, cap = StrokeCap.Round)
            drawLine(postColor, p1Bot, g1Top, strokeWidth = 4.4f * zScale, cap = StrokeCap.Round)
            drawLine(railColor, g0Top, g1Top, strokeWidth = 3.6f * zScale, cap = StrokeCap.Round)

            // Post finials on close zoom
            if (zScale >= 1.2f) {
                drawCircle(Color(0xFFF4B942).copy(alpha = alpha), radius = 2.4f * zScale, center = g0Top)
                drawCircle(Color(0xFFF4B942).copy(alpha = alpha), radius = 2.4f * zScale, center = g1Top)
            }

            val midTop = Offset((p0Top.x + p1Top.x) * 0.5f, (p0Top.y + p1Top.y) * 0.5f)
            val doorColor = when (paddockRule) {
                PaddockRule.SMALL_ONLY -> Color(0xFF38BDF8)
                PaddockRule.LARGE_ONLY -> Color(0xFFF59E0B)
                else -> Color(0xFF4ADE80)
            }.copy(alpha = 0.88f * alpha)
            drawLine(doorColor, p0Top, Offset(midTop.x, midTop.y - 3f * zScale), strokeWidth = 2.8f * zScale, cap = StrokeCap.Round)
            drawLine(doorColor, p1Top, Offset(midTop.x, midTop.y - 3f * zScale), strokeWidth = 2.8f * zScale, cap = StrokeCap.Round)

            val signCenter = Offset((g0Top.x + g1Top.x) * 0.5f, (g0Top.y + g1Top.y) * 0.5f - 2f * zScale)
            drawCircle(doorColor, radius = 5.5f * zScale, center = signCenter)
            drawCircle(Color(0xFF13261C).copy(alpha = alpha), radius = 3.2f * zScale, center = signCenter)
            return
        }

        when (seg.tier) {
            1 -> { // Chain-Link translucent mesh + steel posts
                val panel = Path().apply {
                    moveTo(p0Bot.x, p0Bot.y); lineTo(p1Bot.x, p1Bot.y)
                    lineTo(p1Top.x, p1Top.y); lineTo(p0Top.x, p0Top.y); close()
                }
                drawPath(panel, Color(0x4494A3B8).copy(alpha = 0.34f * alpha))
                for (i in 1..4) {
                    val f = i / 5f
                    val mb = Offset(p0Bot.x + (p1Bot.x - p0Bot.x) * f, p0Bot.y + (p1Bot.y - p0Bot.y) * f)
                    val mt = Offset(p0Top.x + (p1Top.x - p0Top.x) * f, p0Top.y + (p1Top.y - p0Top.y) * f)
                    drawLine(railColor, mb, mt, strokeWidth = 1.0f * zScale)
                }
                // Diagonal mesh wire hint on close zoom
                if (zScale >= 1.35f) {
                    drawLine(railColor.copy(alpha = 0.45f * alpha), p0Bot, p1Top, strokeWidth = 0.9f * zScale)
                    drawLine(railColor.copy(alpha = 0.45f * alpha), p1Bot, p0Top, strokeWidth = 0.9f * zScale)
                }
                drawLine(postColor, p0Top, p1Top, strokeWidth = 2.2f * zScale)
            }
            2 -> { // Wood Picket vertical cream slats
                val lowRail0 = Offset(p0Bot.x, p0Bot.y + (p0Top.y - p0Bot.y) * 0.35f)
                val lowRail1 = Offset(p1Bot.x, p1Bot.y + (p1Top.y - p1Bot.y) * 0.35f)
                val hiRail0 = Offset(p0Bot.x, p0Bot.y + (p0Top.y - p0Bot.y) * 0.72f)
                val hiRail1 = Offset(p1Bot.x, p1Bot.y + (p1Top.y - p1Bot.y) * 0.72f)
                drawLine(railColor, lowRail0, lowRail1, strokeWidth = 2.0f * zScale)
                drawLine(railColor, hiRail0, hiRail1, strokeWidth = 2.0f * zScale)
                for (i in 0..5) {
                    val f = i / 5f
                    val pb = Offset(p0Bot.x + (p1Bot.x - p0Bot.x) * f, p0Bot.y + (p1Bot.y - p0Bot.y) * f)
                    val pt = Offset(p0Top.x + (p1Top.x - p0Top.x) * f, p0Top.y + (p1Top.y - p0Top.y) * f)
                    drawLine(postColor, pb, pt, strokeWidth = 2.8f * zScale, cap = StrokeCap.Round)
                }
            }
            3 -> { // Split-Rail rustic timber
                for (r in listOf(0.32f, 0.72f)) {
                    val r0 = Offset(p0Bot.x, p0Bot.y + (p0Top.y - p0Bot.y) * r)
                    val r1 = Offset(p1Bot.x, p1Bot.y + (p1Top.y - p1Bot.y) * r)
                    drawLine(railColor, r0, r1, strokeWidth = 3.4f * zScale, cap = StrokeCap.Round)
                }
            }
            4 -> { // Wrought Iron ornate bars + spear tips
                drawLine(postColor, p0Top, p1Top, strokeWidth = 2.6f * zScale)
                for (i in 1..4) {
                    val f = i / 5f
                    val pb = Offset(p0Bot.x + (p1Bot.x - p0Bot.x) * f, p0Bot.y + (p1Bot.y - p0Bot.y) * f)
                    val pt = Offset(p0Top.x + (p1Top.x - p0Top.x) * f, p0Top.y + (p1Top.y - p0Top.y) * f)
                    drawLine(railColor, pb, pt, strokeWidth = 1.6f * zScale)
                    if (zScale >= 1.3f) {
                        drawCircle(Color(0xFFF4B942).copy(alpha = 0.85f * alpha), radius = 1.3f * zScale, center = pt)
                    }
                }
            }
            else -> { // Tier 5 Smart Glass & LED cyan glow!
                val glass = Path().apply {
                    moveTo(p0Bot.x, p0Bot.y); lineTo(p1Bot.x, p1Bot.y)
                    lineTo(p1Top.x, p1Top.y); lineTo(p0Top.x, p0Top.y); close()
                }
                drawPath(glass, Color(0x6638BDF8).copy(alpha = 0.45f * alpha))
                drawLine(Color(0x55FFFFFF).copy(alpha = 0.35f * alpha), p0Bot, p1Top, strokeWidth = 1.6f * zScale)
                drawLine(Color(0xFF67E8F9).copy(alpha = alpha), p0Top, p1Top, strokeWidth = 3.2f * zScale, cap = StrokeCap.Round)
            }
        }
        drawLine(postColor, p0Bot, p0Top, strokeWidth = 3.2f * zScale, cap = StrokeCap.Round)
        drawLine(postColor, p1Bot, p1Top, strokeWidth = 3.2f * zScale, cap = StrokeCap.Round)
    }

    fun DrawScope.drawEntranceGate(
        tile: GridCoord,
        camera: CameraState,
        goldenHour: Boolean = false,
        alpha: Float = 1f
    ) {
        val x = tile.x.toFloat()
        val y = tile.y.toFloat()
        val z = camera.zoom
        // Ground welcome mat
        val mat = Path().apply {
            val c0 = IsoMath.worldToScreen(x + 0.14f, y + 0.35f, 0.01f, camera, size.width, size.height)
            val c1 = IsoMath.worldToScreen(x + 0.86f, y + 0.35f, 0.01f, camera, size.width, size.height)
            val c2 = IsoMath.worldToScreen(x + 0.86f, y + 0.94f, 0.01f, camera, size.width, size.height)
            val c3 = IsoMath.worldToScreen(x + 0.14f, y + 0.94f, 0.01f, camera, size.width, size.height)
            moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
        }
        drawPath(mat, Color(0xFF8C7B68).copy(alpha = alpha))
        // Two masonry pillars + capstones
        drawIsoBox(x + 0.04f, y + 0.54f, x + 0.30f, y + 0.86f, 0f, 1.32f, Color(0xFFD6C7B2), Color(0xFFB5A48C), Color(0xFF91806A), camera, alpha = alpha)
        drawIsoBox(x + 0.70f, y + 0.54f, x + 0.96f, y + 0.86f, 0f, 1.32f, Color(0xFFD6C7B2), Color(0xFFB5A48C), Color(0xFF91806A), camera, alpha = alpha)
        // Archway timber signboard
        drawIsoBox(x + 0.01f, y + 0.50f, x + 0.99f, y + 0.90f, 1.32f, 1.70f, Color(0xFF24573B), Color(0xFF173626), Color(0xFF1D432E), camera, alpha = alpha)
        drawIsoBox(x + 0.04f, y + 0.53f, x + 0.96f, y + 0.87f, 1.70f, 1.78f, Color(0xFFF4B942), Color(0xFFC5891B), Color(0xFF9A670E), camera, alpha = alpha)

        // Golden paw medallion on crest
        val emblem = IsoMath.worldToScreen(x + 0.5f, y + 0.70f, 1.88f, camera, size.width, size.height)
        drawCircle(Color(0xFFF4B942).copy(alpha = alpha), radius = 6.2f * z, center = emblem)
        drawCircle(Color(0xFF173626).copy(alpha = alpha), radius = 3.2f * z, center = emblem)

        // Pillar lanterns (glow warmly during Golden Hour!)
        for (lx in listOf(x + 0.17f, x + 0.83f)) {
            val lPos = IsoMath.worldToScreen(lx, y + 0.70f, 1.36f, camera, size.width, size.height)
            if (goldenHour && alpha > 0.85f) {
                drawCircle(Color(0x44FBBF24), radius = 14f * z, center = lPos)
            }
            drawCircle(Color(0xFFFEF08A).copy(alpha = alpha), radius = 3.0f * z, center = lPos)
        }
    }

    fun DrawScope.drawStructure(
        s: PlacedStructure,
        camera: CameraState,
        elapsedSec: Float,
        alpha: Float = 1f,
        goldenHour: Boolean = false,
        activeRiders: List<VisitorPair> = emptyList(),
        selectedVisitorId: String? = null
    ) {
        val x0 = s.x.toFloat()
        val y0 = s.y.toFloat()
        val w = s.effectiveWidth().toFloat()
        val h = s.effectiveHeight().toFloat()
        val tier = s.tier
        val z = camera.zoom

        // Grounded soft ambient-occlusion shadow
        val pad = 0.04f
        val shadow = Path().apply {
            val c0 = IsoMath.worldToScreen(x0 + pad, y0 + pad, 0f, camera, size.width, size.height)
            val c1 = IsoMath.worldToScreen(x0 + w - pad, y0 + pad, 0f, camera, size.width, size.height)
            val c2 = IsoMath.worldToScreen(x0 + w - pad, y0 + h - pad, 0f, camera, size.width, size.height)
            val c3 = IsoMath.worldToScreen(x0 + pad, y0 + h - pad, 0f, camera, size.width, size.height)
            moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
        }
        drawPath(shadow, Color(0x36000000).copy(alpha = 0.28f * alpha))

        val tierAccent = when (tier) {
            1 -> Color(0xFF94A3B8)
            2 -> Color(0xFF4ADE80)
            3 -> Color(0xFF38BDF8)
            4 -> Color(0xFFF59E0B)
            else -> Color(0xFFC084FC)
        }

        when (s.type) {
            StructureType.WATER_BOWL -> {
                // Ground-hugging dog-height drinking basin (stays low even at Tier 5!)
                val baseH = 0.13f + tier * 0.02f
                val rimTopColor = when (tier) {
                    1 -> Color(0xFFD6D3D1)
                    2 -> Color(0xFFE2E8F0)
                    3 -> Color(0xFFCBD5E1)
                    4 -> Color(0xFFF1ECE1)
                    else -> Color(0xFFE0F2FE)
                }
                // Wide shallow stone/steel ground rim
                drawIsoBox(
                    x0 + 0.12f, y0 + 0.12f, x0 + 0.88f, y0 + 0.88f,
                    0f, baseH,
                    rimTopColor, shadeColor(rimTopColor, 0.85f), shadeColor(rimTopColor, 0.72f),
                    camera, alpha = alpha
                )
                // Inner basin water pool flush with dog snout level
                val waterCenter = IsoMath.worldToScreen(x0 + 0.5f, y0 + 0.5f, baseH + 0.015f, camera, size.width, size.height)
                drawOval(
                    color = Color(0xFF0284C7).copy(alpha = alpha),
                    topLeft = Offset(waterCenter.x - 16f * z, waterCenter.y - 8.2f * z),
                    size = Size(32f * z, 16.4f * z)
                )
                drawOval(
                    color = Color(0xFF38BDF8).copy(alpha = 0.88f * alpha),
                    topLeft = Offset(waterCenter.x - 13f * z, waterCenter.y - 6.4f * z),
                    size = Size(26f * z, 12.8f * z)
                )
                // Animated concentric hydration ripple
                if (!s.isBroken && alpha > 0.9f) {
                    val rp = (elapsedSec * 1.15f + s.x * 0.4f) % 1f
                    drawOval(
                        color = Color(0xFFE0F2FE).copy(alpha = (1f - rp) * 0.78f),
                        topLeft = Offset(waterCenter.x - (4.5f + rp * 10f) * z, waterCenter.y - (2.2f + rp * 5f) * z),
                        size = Size((9f + rp * 20f) * z, (4.4f + rp * 10f) * z),
                        style = Stroke(1.25f * z)
                    )
                }
                // Low dog-accessible bubbler spout at back corner for T3-T5 (never a tall pedestal!)
                if (tier >= 3) {
                    val spoutH = baseH + 0.15f + (tier - 3) * 0.03f
                    drawIsoBox(
                        x0 + 0.22f, y0 + 0.22f, x0 + 0.36f, y0 + 0.36f,
                        baseH, spoutH,
                        tierAccent, Color(0xFF64748B), Color(0xFF475569),
                        camera, alpha = alpha
                    )
                    if (!s.isBroken && alpha > 0.9f) {
                        // Gentle arching water stream from low spigot into center of low basin
                        val nozzle = IsoMath.worldToScreen(x0 + 0.32f, y0 + 0.32f, spoutH, camera, size.width, size.height)
                        val midArc = IsoMath.worldToScreen(x0 + 0.41f, y0 + 0.41f, spoutH + 0.08f + sin(elapsedSec * 7f) * 0.02f, camera, size.width, size.height)
                        drawLine(Color(0xCCBAE6FD), nozzle, midArc, strokeWidth = 1.8f * z, cap = StrokeCap.Round)
                        drawLine(Color(0xAA7DD3FC), midArc, waterCenter, strokeWidth = 1.6f * z, cap = StrokeCap.Round)
                        drawCircle(Color(0xFFE0F2FE), radius = 2.0f * z, center = midArc)
                    }
                }
            }

            StructureType.AGILITY_RAMP -> {
                val peakH = 0.78f + tier * 0.10f
                val primary = when (tier) {
                    1 -> Color(0xFFD97706)
                    2 -> Color(0xFFE11D48)
                    3 -> Color(0xFF2563EB)
                    4 -> Color(0xFF7C3AED)
                    else -> Color(0xFF0EA5E9)
                }
                drawIsoBox(x0 + 0.10f, y0 + 0.12f, x0 + w - 0.10f, y0 + h - 0.12f, 0f, 0.28f, primary, shadeColor(primary, 0.85f), shadeColor(primary, 0.70f), camera, alpha = alpha)
                drawIsoBox(x0 + 0.26f, y0 + 0.18f, x0 + w - 0.26f, y0 + h - 0.18f, 0.28f, peakH, Color(0xFFFDE68A), primary, shadeColor(primary, 0.78f), camera, alpha = alpha)
                // Contact-zone yellow grip rungs on close zoom
                if (z >= 1.15f && alpha > 0.8f) {
                    for (stepIdx in 1..3) {
                        val f = stepIdx / 4f
                        val s0 = IsoMath.worldToScreen(x0 + 0.28f + f * (w - 0.56f), y0 + 0.20f, peakH + 0.01f, camera, size.width, size.height)
                        val s1 = IsoMath.worldToScreen(x0 + 0.28f + f * (w - 0.56f), y0 + h - 0.20f, peakH + 0.01f, camera, size.width, size.height)
                        drawLine(Color(0xAA78350F), s0, s1, strokeWidth = 1.4f * z)
                    }
                }
                if (tier >= 3) {
                    // Fluttering agility pennant flags
                    val flutter = sin(elapsedSec * 6f + s.x) * 3.5f * z
                    val poleB = IsoMath.worldToScreen(x0 + 0.16f, y0 + 0.16f, 0.28f, camera, size.width, size.height)
                    val poleT = IsoMath.worldToScreen(x0 + 0.16f, y0 + 0.16f, peakH + 0.35f, camera, size.width, size.height)
                    drawLine(Color(0xFFF8FAFC).copy(alpha = alpha), poleB, poleT, strokeWidth = 2f * z)
                    val flag = Path().apply {
                        moveTo(poleT.x, poleT.y)
                        lineTo(poleT.x + 11f * z, poleT.y + 2f * z + flutter * 0.4f)
                        lineTo(poleT.x, poleT.y + 6f * z)
                        close()
                    }
                    drawPath(flag, Color(0xFFF4B942).copy(alpha = alpha))
                }
                if (tier >= 4) {
                    drawIsoBox(x0 + w * 0.44f, y0 + 0.16f, x0 + w * 0.56f, y0 + h - 0.16f, peakH, peakH + 0.18f, Color(0xFFF4B942), Color(0xFFC5891B), Color(0xFF9A670E), camera, alpha = alpha)
                }
                // Active dogs visibly bounding across the top of the agility A-frame ramp!
                if (alpha > 0.9f && activeRiders.isNotEmpty()) {
                    for ((idx, rider) in activeRiders.take(3).withIndex()) {
                        val phase = (elapsedSec * 0.72f + idx * 0.34f + s.x * 0.13f) % 1f
                        val prog = if (phase < 0.5f) phase * 2f else (1f - phase) * 2f
                        val rx = if (w >= h) x0 + 0.24f + prog * (w - 0.48f) else x0 + w * 0.5f
                        val ry = if (w >= h) y0 + h * 0.5f else y0 + 0.24f + prog * (h - 0.48f)
                        val rampZ = 0.28f + sin(prog * PI).toFloat() * (peakH - 0.24f) + abs(sin(elapsedSec * 9f + idx)) * 0.08f
                        val rPos = IsoMath.worldToScreen(rx, ry, rampZ + 0.06f, camera, size.width, size.height)
                        drawRidingDog(rider, rPos, z, elapsedSec, rider.id == selectedVisitorId, scaleMul = 1.08f, faceLeft = phase >= 0.5f)
                    }
                }
            }

            StructureType.WEAVE_POLES -> {
                drawIsoBox(x0 + 0.08f, y0 + 0.32f, x0 + w - 0.08f, y0 + h - 0.32f, 0f, 0.11f, Color(0xFFE2E8F0), Color(0xFF94A3B8), Color(0xFF64748B), camera, alpha = alpha)
                val count = 4 + tier.coerceAtMost(2)
                for (i in 0 until count) {
                    val f = (i + 0.5f) / count
                    val px = if (w >= h) x0 + 0.12f + f * (w - 0.24f) else x0 + 0.5f
                    val py = if (w >= h) y0 + 0.5f else y0 + 0.12f + f * (h - 0.24f)
                    val sway = if (!s.isBroken) sin(elapsedSec * 3.2f + i * 0.9f) * 1.4f * z else 0f
                    val pBot = IsoMath.worldToScreen(px, py, 0.11f, camera, size.width, size.height)
                    val pTopRaw = IsoMath.worldToScreen(px, py, 0.90f + tier * 0.06f, camera, size.width, size.height)
                    val pTop = Offset(pTopRaw.x + sway, pTopRaw.y)
                    val c = if (i % 2 == 0) tierAccent else Color(0xFFF8FAFC)
                    drawLine(c.copy(alpha = alpha), pBot, pTop, strokeWidth = 3.6f * z, cap = StrokeCap.Round)
                    // Striped mid-band + cap ball
                    val mid = Offset((pBot.x + pTop.x) * 0.5f, (pBot.y + pTop.y) * 0.5f)
                    drawCircle((if (i % 2 == 0) Color(0xFFF8FAFC) else tierAccent).copy(alpha = alpha), radius = 2.0f * z, center = mid)
                    drawCircle(Color(0xFFF4B942).copy(alpha = alpha), radius = 2.1f * z, center = pTop)
                }
                if (alpha > 0.9f && activeRiders.isNotEmpty()) {
                    for ((idx, rider) in activeRiders.take(3).withIndex()) {
                        val phase = (elapsedSec * 0.65f + idx * 0.35f) % 1f
                        val prog = if (phase < 0.5f) phase * 2f else (1f - phase) * 2f
                        val weave = sin(prog * count * PI).toFloat() * 0.24f
                        val rx = if (w >= h) x0 + 0.16f + prog * (w - 0.32f) else x0 + 0.5f + weave
                        val ry = if (w >= h) y0 + 0.5f + weave else y0 + 0.16f + prog * (h - 0.32f)
                        val rPos = IsoMath.worldToScreen(rx, ry, 0.14f + abs(sin(elapsedSec * 10f + idx)) * 0.07f, camera, size.width, size.height)
                        drawRidingDog(rider, rPos, z, elapsedSec, rider.id == selectedVisitorId, scaleMul = 1.06f, faceLeft = phase >= 0.5f)
                    }
                }
            }

            StructureType.BALL_LAUNCHER -> {
                drawIsoBox(x0 + 0.20f, y0 + 0.20f, x0 + 0.80f, y0 + 0.80f, 0f, 0.54f + tier * 0.08f, tierAccent, Color(0xFF334155), Color(0xFF1E293B), camera, alpha = alpha)
                // Hopper filled with lime tennis balls on top
                val hop = IsoMath.worldToScreen(x0 + 0.50f, y0 + 0.50f, 0.58f + tier * 0.08f, camera, size.width, size.height)
                drawCircle(Color(0xFF1E293B).copy(alpha = alpha), radius = 6.5f * z, center = hop)
                drawCircle(Color(0xFFBEF264).copy(alpha = alpha), radius = 2.6f * z, center = Offset(hop.x - 2.2f * z, hop.y - 1f * z))
                drawCircle(Color(0xFFD9F99D).copy(alpha = alpha), radius = 2.6f * z, center = Offset(hop.x + 2.2f * z, hop.y + 0.5f * z))
                if (!s.isBroken && alpha > 0.9f) {
                    val phase = (elapsedSec * 1.4f + s.x * 0.7f) % 1f
                    val (fdx, fdy) = IsoMath.facingVector(s.rotation)
                    val bx = x0 + 0.5f + fdx * phase * 1.65f
                    val by = y0 + 0.5f + fdy * phase * 1.65f
                    val bz = 0.65f + sin(phase * PI).toFloat() * 1.2f
                    val bPos = IsoMath.worldToScreen(bx, by, bz, camera, size.width, size.height)
                    // Subtle arc trail
                    val prevPhase = (phase - 0.12f).coerceAtLeast(0f)
                    val tPos = IsoMath.worldToScreen(
                        x0 + 0.5f + fdx * prevPhase * 1.65f,
                        y0 + 0.5f + fdy * prevPhase * 1.65f,
                        0.65f + sin(prevPhase * PI).toFloat() * 1.2f,
                        camera, size.width, size.height
                    )
                    drawCircle(Color(0x66D9F99D), radius = 2.4f * z, center = tPos)
                    drawCircle(Color(0xFFD9F99D), radius = 4.0f * z, center = bPos)
                    drawCircle(Color(0xFFFFFFFF), radius = 1.4f * z, center = Offset(bPos.x - 1f * z, bPos.y - 1f * z))
                }
                if (alpha > 0.9f && activeRiders.isNotEmpty()) {
                    val (fdx, fdy) = IsoMath.facingVector(s.rotation)
                    for ((idx, rider) in activeRiders.take(2).withIndex()) {
                        val leap = abs(sin(elapsedSec * 6.5f + idx * 1.7f)) * 0.22f
                        val rx = x0 + 0.5f + fdx * (0.42f + idx * 0.18f)
                        val ry = y0 + 0.5f + fdy * (0.42f + idx * 0.18f)
                        val rPos = IsoMath.worldToScreen(rx, ry, 0.10f + leap, camera, size.width, size.height)
                        drawRidingDog(rider, rPos, z, elapsedSec, rider.id == selectedVisitorId, scaleMul = 1.08f)
                    }
                }
            }

            StructureType.SPLASH_PAD -> {
                val rimColor = if (tier >= 4) Color(0xFFF1ECE1) else Color(0xFFCBD5E1)
                drawIsoBox(x0 + 0.06f, y0 + 0.06f, x0 + w - 0.06f, y0 + h - 0.06f, 0f, 0.22f, rimColor, Color(0xFF94A3B8), Color(0xFF64748B), camera, alpha = alpha)
                val waterPoly = Path().apply {
                    val c0 = IsoMath.worldToScreen(x0 + 0.18f, y0 + 0.18f, 0.23f, camera, size.width, size.height)
                    val c1 = IsoMath.worldToScreen(x0 + w - 0.18f, y0 + 0.18f, 0.23f, camera, size.width, size.height)
                    val c2 = IsoMath.worldToScreen(x0 + w - 0.18f, y0 + h - 0.18f, 0.23f, camera, size.width, size.height)
                    val c3 = IsoMath.worldToScreen(x0 + 0.18f, y0 + h - 0.18f, 0.23f, camera, size.width, size.height)
                    moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
                }
                drawPath(waterPoly, Color(0xFF0EA5E9).copy(alpha = 0.90f * alpha))

                // Dual-phase animated concentric ripples + sunlit water glints
                val center = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, 0.24f, camera, size.width, size.height)
                for (waveIdx in 0..1) {
                    val rWave = ((elapsedSec * 0.85f + waveIdx * 0.5f) % 1f)
                    drawOval(
                        color = Color(0xFFBAE6FD).copy(alpha = (1f - rWave) * 0.72f * alpha),
                        topLeft = Offset(center.x - (9f + rWave * 28f) * z, center.y - (4.5f + rWave * 14f) * z),
                        size = Size((18f + rWave * 56f) * z, (9f + rWave * 28f) * z),
                        style = Stroke(1.7f * z)
                    )
                }
                if (!s.isBroken && alpha > 0.9f) {
                    // 4 animated corner jet arcs spraying toward center
                    val jetCorners = listOf(
                        (x0 + 0.30f) to (y0 + 0.30f),
                        (x0 + w - 0.30f) to (y0 + 0.30f),
                        (x0 + w - 0.30f) to (y0 + h - 0.30f),
                        (x0 + 0.30f) to (y0 + h - 0.30f)
                    )
                    for ((idx, pt) in jetCorners.withIndex()) {
                        val jetBase = IsoMath.worldToScreen(pt.first, pt.second, 0.24f, camera, size.width, size.height)
                        val pulse = 0.55f + 0.25f * sin(elapsedSec * 5f + idx)
                        val jetApex = IsoMath.worldToScreen((pt.first + x0 + w * 0.5f) * 0.5f, (pt.second + y0 + h * 0.5f) * 0.5f, pulse, camera, size.width, size.height)
                        drawLine(Color(0x99E0F2FE), jetBase, jetApex, strokeWidth = 1.6f * z, cap = StrokeCap.Round)
                        drawCircle(Color(0xCCFFFFFF), radius = 2.0f * z, center = jetApex)
                    }
                }
                if (tier >= 3) {
                    drawIsoBox(x0 + w * 0.44f, y0 + h * 0.44f, x0 + w * 0.56f, y0 + h * 0.56f, 0.22f, 0.68f + tier * 0.12f, tierAccent, Color(0xFF0284C7), Color(0xFF0369A1), camera, alpha = alpha)
                }
                if (alpha > 0.9f && activeRiders.isNotEmpty()) {
                    for ((idx, rider) in activeRiders.take(4).withIndex()) {
                        val ang = elapsedSec * 1.2f + idx * (2f * PI.toFloat() / activeRiders.take(4).size.coerceAtLeast(1))
                        val rx = x0 + w * 0.5f + cos(ang) * (w * 0.28f)
                        val ry = y0 + h * 0.5f + sin(ang) * (h * 0.28f)
                        val leap = abs(sin(elapsedSec * 7f + idx * 1.4f)) * 0.18f
                        val rPos = IsoMath.worldToScreen(rx, ry, 0.26f + leap, camera, size.width, size.height)
                        drawRidingDog(rider, rPos, z, elapsedSec, rider.id == selectedVisitorId, scaleMul = 1.08f, faceLeft = sin(ang) < 0f)
                    }
                }
            }

            StructureType.BENCH -> {
                // Detailed timber bench with iron side supports
                drawIsoBox(x0 + 0.16f, y0 + 0.28f, x0 + 0.84f, y0 + 0.72f, 0.08f, 0.28f, Color(0xFFB45309), Color(0xFF92400E), Color(0xFF78350F), camera, alpha = alpha)
                drawIsoBox(x0 + 0.16f, y0 + 0.22f, x0 + 0.84f, y0 + 0.35f, 0.28f, 0.58f, Color(0xFFD97706), Color(0xFF92400E), Color(0xFF78350F), camera, alpha = alpha)
                // Dark iron bench legs
                for ((lx, ly) in listOf(0.20f to 0.32f, 0.80f to 0.32f, 0.20f to 0.68f, 0.80f to 0.68f)) {
                    val b = IsoMath.worldToScreen(x0 + lx, y0 + ly, 0f, camera, size.width, size.height)
                    val t = IsoMath.worldToScreen(x0 + lx, y0 + ly, 0.18f, camera, size.width, size.height)
                    drawLine(Color(0xFF1F2937).copy(alpha = alpha), b, t, strokeWidth = 2.0f * z)
                }
                if (tier >= 2) {
                    val roofH = if (tier >= 4) 1.26f else 1.06f
                    val poleBot = IsoMath.worldToScreen(x0 + 0.5f, y0 + 0.5f, 0.28f, camera, size.width, size.height)
                    val poleTop = IsoMath.worldToScreen(x0 + 0.5f, y0 + 0.5f, roofH, camera, size.width, size.height)
                    drawLine(Color(0xFF78350F).copy(alpha = alpha), poleBot, poleTop, strokeWidth = 2.8f * z)
                    drawIsoBox(x0 + 0.06f, y0 + 0.06f, x0 + 0.94f, y0 + 0.94f, roofH, roofH + 0.20f, tierAccent, shadeColor(tierAccent, 0.82f), shadeColor(tierAccent, 0.68f), camera, alpha = alpha)
                    if (goldenHour && alpha > 0.9f) {
                        val lamp = IsoMath.worldToScreen(x0 + 0.5f, y0 + 0.5f, roofH - 0.05f, camera, size.width, size.height)
                        drawCircle(Color(0x40FBBF24), radius = 14f * z, center = lamp)
                        drawCircle(Color(0xFFFEF08A), radius = 2.6f * z, center = lamp)
                    }
                }
            }

            StructureType.WASTE_STATION -> {
                drawIsoBox(x0 + 0.26f, y0 + 0.26f, x0 + 0.74f, y0 + 0.74f, 0f, 0.68f + tier * 0.06f, Color(0xFF15803D), Color(0xFF166534), Color(0xFF14532D), camera, alpha = alpha)
                drawIsoBox(x0 + 0.22f, y0 + 0.22f, x0 + 0.78f, y0 + 0.78f, 0.68f + tier * 0.06f, 0.82f + tier * 0.06f, tierAccent, Color(0xFF14532D), Color(0xFF0F3D21), camera, alpha = alpha)
                // Green bag roll & paw emblem detail on close zoom
                val badge = IsoMath.worldToScreen(x0 + 0.5f, y0 + 0.76f, 0.45f, camera, size.width, size.height)
                drawCircle(Color(0xFF86EFAC).copy(alpha = alpha), radius = 3.2f * z, center = badge)
            }

            StructureType.TREAT_STAND -> {
                drawIsoBox(x0 + 0.10f, y0 + 0.10f, x0 + 0.90f, y0 + 0.90f, 0f, 0.74f, Color(0xFFFDE68A), Color(0xFFD97706), Color(0xFFB45309), camera, alpha = alpha)
                // Display biscuit jars on counter
                if (z >= 1.15f && alpha > 0.85f) {
                    val jar1 = IsoMath.worldToScreen(x0 + 0.35f, y0 + 0.52f, 0.80f, camera, size.width, size.height)
                    val jar2 = IsoMath.worldToScreen(x0 + 0.65f, y0 + 0.52f, 0.80f, camera, size.width, size.height)
                    drawCircle(Color(0xCCFFFFFF), radius = 3.4f * z, center = jar1)
                    drawCircle(Color(0xFFD97706), radius = 2.0f * z, center = jar1)
                    drawCircle(Color(0xCCFFFFFF), radius = 3.4f * z, center = jar2)
                    drawCircle(Color(0xFFEC4899), radius = 2.0f * z, center = jar2)
                }
                drawIsoBox(x0 + 0.04f, y0 + 0.04f, x0 + 0.96f, y0 + 0.96f, 1.06f, 1.34f + tier * 0.06f, Color(0xFFEF4444), Color(0xFFDC2626), Color(0xFFB91C1C), camera, alpha = alpha)
                // Cream bakery roof trim stripe
                drawIsoBox(x0 + 0.06f, y0 + 0.06f, x0 + 0.94f, y0 + 0.94f, 1.02f, 1.08f, Color(0xFFFEF3C7), Color(0xFFFDE68A), Color(0xFFF59E0B), camera, alpha = alpha)
                for ((px, py) in listOf(0.12f to 0.12f, 0.88f to 0.12f, 0.12f to 0.88f, 0.88f to 0.88f)) {
                    val b = IsoMath.worldToScreen(x0 + px, y0 + py, 0.74f, camera, size.width, size.height)
                    val t = IsoMath.worldToScreen(x0 + px, y0 + py, 1.06f, camera, size.width, size.height)
                    drawLine(Color(0xFF78350F).copy(alpha = alpha), b, t, strokeWidth = 2.2f * z)
                }
                if (goldenHour && alpha > 0.9f) {
                    val glow = IsoMath.worldToScreen(x0 + 0.5f, y0 + 0.5f, 1.0f, camera, size.width, size.height)
                    drawCircle(Color(0x3AFBBF24), radius = 16f * z, center = glow)
                }
            }

            StructureType.COFFEE_CART -> {
                drawIsoBox(x0 + 0.08f, y0 + 0.12f, x0 + w - 0.08f, y0 + h - 0.12f, 0f, 0.78f, Color(0xFF92400E), Color(0xFF78350F), Color(0xFF5C280B), camera, alpha = alpha)
                // Chrome espresso unit on counter
                drawIsoBox(x0 + 0.25f, y0 + 0.26f, x0 + 0.65f, y0 + 0.62f, 0.78f, 1.02f, Color(0xFFE2E8F0), Color(0xFF94A3B8), Color(0xFF64748B), camera, alpha = alpha)
                for ((px, py) in listOf(0.12f to 0.16f, (w - 0.12f) to 0.16f, 0.12f to (h - 0.16f), (w - 0.12f) to (h - 0.16f))) {
                    val b = IsoMath.worldToScreen(x0 + px, y0 + py, 0.78f, camera, size.width, size.height)
                    val t = IsoMath.worldToScreen(x0 + px, y0 + py, 1.16f, camera, size.width, size.height)
                    drawLine(Color(0xFF451A03).copy(alpha = alpha), b, t, strokeWidth = 2.2f * z)
                }
                drawIsoBox(x0 + 0.04f, y0 + 0.08f, x0 + w - 0.04f, y0 + h - 0.08f, 1.16f, 1.44f + tier * 0.06f, Color(0xFF1F6F4A), Color(0xFF155236), Color(0xFF0E3B26), camera, alpha = alpha)
                // Coffee cup topper + animated rising espresso steam wisps!
                val cupTopZ = 1.56f + tier * 0.06f
                val cup = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, cupTopZ, camera, size.width, size.height)
                drawCircle(Color(0xFFFBF7EE).copy(alpha = alpha), radius = 5.8f * z, center = cup)
                drawCircle(Color(0xFF78350F).copy(alpha = alpha), radius = 3.4f * z, center = cup)
                if (!s.isBroken && alpha > 0.9f) {
                    for (si in 0..1) {
                        val sp = (elapsedSec * 0.75f + si * 0.5f) % 1f
                        val sPos = IsoMath.worldToScreen(
                            x0 + w * 0.5f + sin(elapsedSec * 2.5f + si) * 0.08f,
                            y0 + h * 0.5f,
                            cupTopZ + 0.12f + sp * 0.45f,
                            camera, size.width, size.height
                        )
                        drawCircle(Color(0xFFFFFFFF).copy(alpha = (1f - sp) * 0.52f), radius = (2.2f + sp * 2.8f) * z, center = sPos)
                    }
                }
            }

            StructureType.DOG_WASH -> {
                drawIsoBox(x0 + 0.08f, y0 + 0.10f, x0 + w - 0.08f, y0 + h - 0.10f, 0f, 0.65f, Color(0xFFE0F2FE), Color(0xFF7DD3FC), Color(0xFF38BDF8), camera, alpha = alpha)
                // Blue spa tub water surface
                val tubCenter = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, 0.67f, camera, size.width, size.height)
                drawOval(
                    color = Color(0xFF38BDF8).copy(alpha = 0.85f * alpha),
                    topLeft = Offset(tubCenter.x - 16f * z, tubCenter.y - 7.5f * z),
                    size = Size(32f * z, 15f * z)
                )
                drawIsoBox(x0 + 0.04f, y0 + 0.06f, x0 + w - 0.04f, y0 + h - 0.06f, 1.18f, 1.46f + tier * 0.06f, Color(0xFF0284C7), Color(0xFF0369A1), Color(0xFF075985), camera, alpha = alpha)
                if (!s.isBroken && alpha > 0.9f) {
                    // Rising multi-bubble soap foam puffs
                    for (bi in 0..2) {
                        val bPhase = (elapsedSec * 0.72f + bi * 0.33f) % 1f
                        val bx = x0 + w * (0.35f + bi * 0.15f) + sin(elapsedSec * 3f + bi) * 0.05f
                        val by = y0 + h * 0.5f
                        val bPos = IsoMath.worldToScreen(bx, by, 0.72f + bPhase * 0.55f, camera, size.width, size.height)
                        val r = (2.6f + (1f - bPhase) * 2.6f) * z
                        drawCircle(Color(0xFFFFFFFF).copy(alpha = (1f - bPhase) * 0.82f), radius = r, center = bPos)
                        drawCircle(Color(0xFFBAE6FD).copy(alpha = (1f - bPhase) * 0.65f), radius = r, center = bPos, style = Stroke(0.9f * z))
                    }
                }
            }
            StructureType.PUPPY_SLIDE -> {
                // Enlarged 3x2 Spiral Puppy Slide: bright play deck + stepped climb tower + wide open spiral chute!
                drawIsoBox(x0 + 0.06f, y0 + 0.06f, x0 + w - 0.06f, y0 + h - 0.06f, 0f, 0.16f, Color(0xFF86EFAC), Color(0xFF4ADE80), Color(0xFF22C55E), camera, alpha = alpha)
                // Climb stair tower on back-left corner
                val towerH = 1.48f + tier * 0.10f
                drawIsoBox(x0 + 0.14f, y0 + 0.14f, x0 + 0.96f, y0 + 0.94f, 0.16f, towerH, Color(0xFFFDE68A), Color(0xFFF59E0B), Color(0xFFD97706), camera, alpha = alpha)
                // Playful turret canopy high above launch deck so climbing dogs stay visible
                drawIsoBox(x0 + 0.08f, y0 + 0.08f, x0 + 1.02f, y0 + 1.00f, towerH + 0.48f, towerH + 0.64f, Color(0xFFEC4899), Color(0xFFDB2777), Color(0xFFBE185D), camera, alpha = alpha)
                for ((px, py) in listOf(0.18f to 0.18f, 0.92f to 0.18f, 0.18f to 0.90f, 0.92f to 0.90f)) {
                    val b = IsoMath.worldToScreen(x0 + px, y0 + py, towerH, camera, size.width, size.height)
                    val t = IsoMath.worldToScreen(x0 + px, y0 + py, towerH + 0.48f, camera, size.width, size.height)
                    drawLine(Color(0xFF92400E).copy(alpha = alpha), b, t, strokeWidth = 2.2f * z)
                }
                // Plush turquoise landing mat at wide slide exit
                drawIsoBox(x0 + w - 1.06f, y0 + h - 0.94f, x0 + w - 0.14f, y0 + h - 0.14f, 0.16f, 0.28f, Color(0xFF38BDF8), Color(0xFF0284C7), Color(0xFF0369A1), camera, alpha = alpha)

                // Wide sweeping open spiral slide chute curving across the enlarged 3x2 footprint
                val chuteCol = when (tier) {
                    1 -> Color(0xFFF97316)
                    2 -> Color(0xFFEC4899)
                    3 -> Color(0xFF38BDF8)
                    4 -> Color(0xFFA855F7)
                    else -> Color(0xFFF4B942)
                }
                fun slidePoint(f: Float): Triple<Float, Float, Float> {
                    val ang = -0.85f + f * 4.15f
                    val radX = w * 0.28f
                    val radY = h * 0.34f
                    val sx = x0 + w * 0.56f + cos(ang) * radX
                    val sy = y0 + h * 0.52f + sin(ang) * radY
                    val sz = towerH * (1f - f) + 0.22f
                    return Triple(sx, sy, sz)
                }
                val steps = 16
                var prevPt: Offset? = null
                for (i in 0..steps) {
                    val f = i / steps.toFloat()
                    val (sx, sy, sz) = slidePoint(f)
                    val pt = IsoMath.worldToScreen(sx, sy, sz, camera, size.width, size.height)
                    if (prevPt != null) {
                        drawLine(shadeColor(chuteCol, 0.70f).copy(alpha = alpha), prevPt, pt, strokeWidth = 14.0f * z, cap = StrokeCap.Round)
                        drawLine(chuteCol.copy(alpha = alpha), prevPt, pt, strokeWidth = 10.2f * z, cap = StrokeCap.Round)
                        drawLine(Color(0x99FFFFFF).copy(alpha = alpha), prevPt, pt, strokeWidth = 2.0f * z, cap = StrokeCap.Round)
                    }
                    prevPt = pt
                }
                // Real visiting dogs visibly gliding down the open spiral chute!
                if (!s.isBroken && alpha > 0.9f && activeRiders.isNotEmpty()) {
                    val riders = activeRiders.take(4)
                    val riderPosList = riders.mapIndexed { idx, rider ->
                        val f = (elapsedSec * 0.42f + idx * (1f / riders.size) + s.x * 0.17f) % 1f
                        val (rx, ry, rz) = slidePoint(f)
                        val (nx, ny, _) = slidePoint((f + 0.04f).coerceAtMost(1f))
                        val curPt = IsoMath.worldToScreen(rx, ry, rz + 0.14f, camera, size.width, size.height)
                        val nextPt = IsoMath.worldToScreen(nx, ny, rz + 0.14f, camera, size.width, size.height)
                        Triple(rider, curPt, nextPt.x < curPt.x)
                    }.sortedBy { it.second.y }
                    for ((rider, pt, faceLeft) in riderPosList) {
                        drawRidingDog(rider, pt, z, elapsedSec, rider.id == selectedVisitorId, scaleMul = 1.18f, faceLeft = faceLeft)
                    }
                }
            }

            StructureType.BARK_CAROUSEL -> {
                // Enlarged 3x3 Bark Carousel with high-clearance lifted canopy so riding dogs are 100% visible!
                val deckH = 0.28f
                val canopyBottom = 1.98f
                val canopyTop = 2.38f + tier * 0.06f
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                val orbitR = min(w, h) * 0.34f
                drawIsoBox(x0 + 0.08f, y0 + 0.08f, x0 + w - 0.08f, y0 + h - 0.08f, 0f, deckH, Color(0xFFFDE68A), Color(0xFFD97706), Color(0xFFB45309), camera, alpha = alpha)
                // Inner crimson carpet ring on carousel deck
                val carpet = Path().apply {
                    val c0 = IsoMath.worldToScreen(x0 + 0.32f, y0 + 0.32f, deckH + 0.01f, camera, size.width, size.height)
                    val c1 = IsoMath.worldToScreen(x0 + w - 0.32f, y0 + 0.32f, deckH + 0.01f, camera, size.width, size.height)
                    val c2 = IsoMath.worldToScreen(x0 + w - 0.32f, y0 + h - 0.32f, deckH + 0.01f, camera, size.width, size.height)
                    val c3 = IsoMath.worldToScreen(x0 + 0.32f, y0 + h - 0.32f, deckH + 0.01f, camera, size.width, size.height)
                    moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
                }
                drawPath(carpet, Color(0xFFDC2626).copy(alpha = 0.42f * alpha))

                // Depth-sort 6 orbiting seats + center golden pillar so back seats draw behind the pillar & front seats in front!
                val spinAngle = if (!s.isBroken) elapsedSec * 1.15f + s.x else 0f
                val seatColors = listOf(Color(0xFFEF4444), Color(0xFF38BDF8), Color(0xFF4ADE80), Color(0xFFA855F7), Color(0xFFF97316), Color(0xFFEC4899))
                val pillarCenterY = IsoMath.worldToScreen(cx, cy, deckH, camera, size.width, size.height).y

                data class CarouselSeatDraw(
                    val idx: Int,
                    val screenY: Float,
                    val poleBot: Offset,
                    val poleTop: Offset,
                    val seatPt: Offset,
                    val dogPt: Offset,
                    val faceLeft: Boolean,
                    val rider: VisitorPair?
                )

                val seats = (0 until 6).map { i ->
                    val ang = spinAngle + i * (2f * PI.toFloat() / 6f)
                    val sx = cx + cos(ang) * orbitR
                    val sy = cy + sin(ang) * orbitR
                    val bob = if (!s.isBroken) 0.16f * sin(elapsedSec * 3.6f + i * 1.1f) else 0f
                    val seatZ = deckH + 0.42f + bob
                    val poleBot = IsoMath.worldToScreen(sx, sy, deckH, camera, size.width, size.height)
                    val poleTop = IsoMath.worldToScreen(sx, sy, canopyBottom, camera, size.width, size.height)
                    val seatPt = IsoMath.worldToScreen(sx, sy, seatZ, camera, size.width, size.height)
                    val dogPt = IsoMath.worldToScreen(sx, sy, seatZ + 0.10f, camera, size.width, size.height)
                    val nextPt = IsoMath.worldToScreen(cx + cos(ang + 0.15f) * orbitR, cy + sin(ang + 0.15f) * orbitR, seatZ, camera, size.width, size.height)
                    CarouselSeatDraw(i, poleBot.y, poleBot, poleTop, seatPt, dogPt, nextPt.x < seatPt.x, activeRiders.getOrNull(i))
                }.sortedBy { it.screenY }

                fun drawSeat(sd: CarouselSeatDraw) {
                    drawLine(Color(0xFFF4B942).copy(alpha = alpha), sd.poleBot, sd.poleTop, strokeWidth = 2.2f * z)
                    // Colorful saddle seat platform
                    drawOval(
                        seatColors[sd.idx % seatColors.size].copy(alpha = alpha),
                        Offset(sd.seatPt.x - 8.5f * z, sd.seatPt.y - 4.5f * z),
                        Size(17f * z, 9.0f * z)
                    )
                    drawOval(
                        Color(0xFFFBF7EE).copy(alpha = 0.78f * alpha),
                        Offset(sd.seatPt.x - 5.2f * z, sd.seatPt.y - 2.6f * z),
                        Size(10.4f * z, 5.2f * z)
                    )
                    if (alpha > 0.9f && sd.rider != null) {
                        drawRidingDog(sd.rider, sd.dogPt, z, elapsedSec, sd.rider.id == selectedVisitorId, scaleMul = 1.16f, faceLeft = sd.faceLeft)
                    }
                }

                // Back seats behind center column
                for (sd in seats) if (sd.screenY <= pillarCenterY) drawSeat(sd)
                // Slim gilded center column
                drawIsoBox(cx - 0.20f, cy - 0.20f, cx + 0.20f, cy + 0.20f, deckH, canopyBottom, Color(0xFFF4B942), Color(0xFFD97706), Color(0xFFB45309), camera, alpha = alpha)
                // Front seats cleanly in front of center column
                for (sd in seats) if (sd.screenY > pillarCenterY) drawSeat(sd)

                // Lifted high-clearance striped circus canopy roof + golden finial peak
                drawIsoBox(x0 + 0.04f, y0 + 0.04f, x0 + w - 0.04f, y0 + h - 0.04f, canopyBottom, canopyBottom + 0.16f, Color(0xFFFEF3C7), Color(0xFFEF4444), Color(0xFFDC2626), camera, alpha = alpha)
                drawIsoBox(x0 + 0.34f, y0 + 0.34f, x0 + w - 0.34f, y0 + h - 0.34f, canopyBottom + 0.16f, canopyTop, Color(0xFFEF4444), Color(0xFFFBF7EE), Color(0xFFDC2626), camera, alpha = alpha)
                val finial = IsoMath.worldToScreen(cx, cy, canopyTop + 0.32f, camera, size.width, size.height)
                val roofPeak = IsoMath.worldToScreen(cx, cy, canopyTop, camera, size.width, size.height)
                drawLine(Color(0xFFF4B942).copy(alpha = alpha), roofPeak, finial, strokeWidth = 3.0f * z, cap = StrokeCap.Round)
                drawCircle(Color(0xFFF4B942).copy(alpha = alpha), radius = 4.6f * z, center = finial)

                // Warm carnival rim lights around canopy edge
                if (alpha > 0.9f) {
                    val lightAlpha = if (goldenHour) 0.95f else 0.76f
                    for ((lx, ly) in listOf(
                        0.16f to 0.16f, (w * 0.5f) to 0.12f, (w - 0.16f) to 0.16f,
                        (w - 0.12f) to (h * 0.5f), (w - 0.16f) to (h - 0.16f),
                        (w * 0.5f) to (h - 0.12f), 0.16f to (h - 0.16f), 0.12f to (h * 0.5f)
                    )) {
                        val lp = IsoMath.worldToScreen(x0 + lx, y0 + ly, canopyBottom + 0.06f, camera, size.width, size.height)
                        if (goldenHour) drawCircle(Color(0x44FBBF24), radius = 10f * z, center = lp)
                        drawCircle(Color(0xFFFEF08A).copy(alpha = lightAlpha), radius = 2.6f * z, center = lp)
                    }
                }
            }

            StructureType.SPLASH_FLUME -> {
                // Enlarged 3x2 Splash Flume: wide turquoise lagoon + elevated timber launch tower + sweeping open water chute + yellow paw-rafts!
                val poolRim = if (tier >= 4) Color(0xFFF1ECE1) else Color(0xFFCBD5E1)
                drawIsoBox(x0 + 0.06f, y0 + 0.06f, x0 + w - 0.06f, y0 + h - 0.06f, 0f, 0.24f, poolRim, Color(0xFF94A3B8), Color(0xFF64748B), camera, alpha = alpha)
                val waterPoly = Path().apply {
                    val c0 = IsoMath.worldToScreen(x0 + 0.16f, y0 + 0.16f, 0.25f, camera, size.width, size.height)
                    val c1 = IsoMath.worldToScreen(x0 + w - 0.16f, y0 + 0.16f, 0.25f, camera, size.width, size.height)
                    val c2 = IsoMath.worldToScreen(x0 + w - 0.16f, y0 + h - 0.16f, 0.25f, camera, size.width, size.height)
                    val c3 = IsoMath.worldToScreen(x0 + 0.16f, y0 + h - 0.16f, 0.25f, camera, size.width, size.height)
                    moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
                }
                drawPath(waterPoly, Color(0xFF0284C7).copy(alpha = 0.92f * alpha))

                // Elevated launch deck tower on back corner
                val flumeH = 1.48f + tier * 0.09f
                drawIsoBox(x0 + 0.16f, y0 + 0.16f, x0 + 0.92f, y0 + 0.88f, 0.24f, flumeH, Color(0xFF92400E), Color(0xFF78350F), Color(0xFF5C280B), camera, alpha = alpha)
                drawIsoBox(x0 + 0.12f, y0 + 0.12f, x0 + 0.96f, y0 + 0.92f, flumeH + 0.44f, flumeH + 0.58f, Color(0xFF0EA5E9), Color(0xFF0284C7), Color(0xFF0369A1), camera, alpha = alpha)
                for ((px, py) in listOf(0.20f to 0.20f, 0.88f to 0.20f, 0.20f to 0.84f, 0.88f to 0.84f)) {
                    val b = IsoMath.worldToScreen(x0 + px, y0 + py, flumeH, camera, size.width, size.height)
                    val t = IsoMath.worldToScreen(x0 + px, y0 + py, flumeH + 0.44f, camera, size.width, size.height)
                    drawLine(Color(0xFF5C280B).copy(alpha = alpha), b, t, strokeWidth = 2.0f * z)
                }

                // Sweeping wide aqua water-slide flume spanning the full 3x2 footprint
                fun flumePoint(f: Float): Triple<Float, Float, Float> {
                    val fx = x0 + 0.62f + f * (w - 1.18f) + sin(f * PI).toFloat() * 0.38f
                    val fy = y0 + 0.52f + f * (h - 1.00f) - sin(f * PI).toFloat() * 0.24f
                    val fz = flumeH * (1f - f * f) + 0.28f
                    return Triple(fx, fy, fz)
                }
                val segs = 14
                var prev: Offset? = null
                for (i in 0..segs) {
                    val f = i / segs.toFloat()
                    val (fx, fy, fz) = flumePoint(f)
                    val pt = IsoMath.worldToScreen(fx, fy, fz, camera, size.width, size.height)
                    if (prev != null) {
                        drawLine(Color(0xFF0369A1).copy(alpha = alpha), prev, pt, strokeWidth = 15.0f * z, cap = StrokeCap.Round)
                        drawLine(Color(0xFF38BDF8).copy(alpha = alpha), prev, pt, strokeWidth = 10.6f * z, cap = StrokeCap.Round)
                        drawLine(Color(0xBBFFFFFF).copy(alpha = alpha), prev, pt, strokeWidth = 2.2f * z, cap = StrokeCap.Round)
                    }
                    prev = pt
                }

                // Animated splash ripples at lagoon entry + yellow paw-rafts carrying real riding dogs!
                if (!s.isBroken && alpha > 0.9f) {
                    val (endX, endY, _) = flumePoint(1f)
                    val splashPt = IsoMath.worldToScreen(endX, endY, 0.26f, camera, size.width, size.height)
                    val rp = (elapsedSec * 1.3f + s.y) % 1f
                    drawOval(
                        color = Color(0xFFE0F2FE).copy(alpha = (1f - rp) * 0.88f),
                        topLeft = Offset(splashPt.x - (6f + rp * 22f) * z, splashPt.y - (3f + rp * 11f) * z),
                        size = Size((12f + rp * 44f) * z, (6f + rp * 22f) * z),
                        style = Stroke(2.0f * z)
                    )
                    if (activeRiders.isNotEmpty()) {
                        val riders = activeRiders.take(3)
                        for ((idx, rider) in riders.withIndex()) {
                            val f = (elapsedSec * 0.50f + idx * (1f / riders.size) + s.y * 0.19f) % 1f
                            val (rx, ry, rz) = flumePoint(f)
                            val (nx, ny, _) = flumePoint((f + 0.04f).coerceAtMost(1f))
                            val raftPt = IsoMath.worldToScreen(rx, ry, rz + 0.06f, camera, size.width, size.height)
                            val nextPt = IsoMath.worldToScreen(nx, ny, rz + 0.06f, camera, size.width, size.height)
                            // Bright inflatable yellow paw-raft
                            drawOval(Color(0xFFEAB308), Offset(raftPt.x - 10.5f * z, raftPt.y - 5.8f * z), Size(21f * z, 11.6f * z))
                            drawOval(Color(0xFFFDE047), Offset(raftPt.x - 8.5f * z, raftPt.y - 4.6f * z), Size(17f * z, 9.2f * z))
                            drawOval(Color(0xFF0284C7), Offset(raftPt.x - 5.2f * z, raftPt.y - 2.6f * z), Size(10.4f * z, 5.2f * z))
                            // Real dog riding visibly INSIDE the yellow raft!
                            drawRidingDog(rider, Offset(raftPt.x, raftPt.y + 1.0f * z), z, elapsedSec, rider.id == selectedVisitorId, scaleMul = 1.15f, faceLeft = nextPt.x < raftPt.x)
                            // Splash spray droplets at bottom of chute
                            if (f > 0.82f) {
                                drawCircle(Color(0xFFE0F2FE), radius = 3.2f * z, center = Offset(raftPt.x - 9f * z, raftPt.y - 5f * z))
                                drawCircle(Color(0xFFBAE6FD), radius = 2.8f * z, center = Offset(raftPt.x + 9f * z, raftPt.y - 6f * z))
                            }
                        }
                    } else {
                        // Gentle floating empty yellow raft bobbing in the splashdown lagoon when idle
                        val bob = sin(elapsedSec * 2.5f) * 2f * z
                        drawOval(Color(0xFFEAB308), Offset(splashPt.x - 9.5f * z, splashPt.y - 5f * z + bob), Size(19f * z, 10f * z))
                        drawOval(Color(0xFFFDE047), Offset(splashPt.x - 7.5f * z, splashPt.y - 3.8f * z + bob), Size(15f * z, 7.6f * z))
                        drawOval(Color(0xFF0284C7), Offset(splashPt.x - 4.5f * z, splashPt.y - 2.2f * z + bob), Size(9f * z, 4.4f * z))
                    }
                }
            }

            StructureType.PAW_COASTER -> {
                // Enlarged 4x3 Grand Paw-Coaster Track: wide plaza + boarding station + banked undulating loop + open coaster cars with riding dogs!
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                val rx = w * 0.40f
                val ry = h * 0.37f
                // Coaster plaza deck
                drawIsoBox(x0 + 0.06f, y0 + 0.06f, x0 + w - 0.06f, y0 + h - 0.06f, 0f, 0.16f, Color(0xFF475569), Color(0xFF334155), Color(0xFF1E293B), camera, alpha = alpha)
                // Coaster boarding station booth on corner
                drawIsoBox(x0 + 0.16f, y0 + 0.16f, x0 + 0.96f, y0 + 0.78f, 0.16f, 0.78f, Color(0xFFFDE68A), Color(0xFFEF4444), Color(0xFFB91C1C), camera, alpha = alpha)
                drawIsoBox(x0 + 0.10f, y0 + 0.10f, x0 + 1.02f, y0 + 0.84f, 0.78f, 0.98f, tierAccent, shadeColor(tierAccent, 0.80f), shadeColor(tierAccent, 0.65f), camera, alpha = alpha)

                val trackSteps = 32
                fun trackPointAtAngle(ang: Float): Triple<Float, Float, Float> {
                    val tx = cx + cos(ang) * rx
                    val ty = cy + sin(ang) * ry
                    val hillH = 0.56f + 0.58f * ((sin(ang * 2f) + 1f) * 0.5f) + tier * 0.07f
                    return Triple(tx, ty, hillH)
                }

                // Draw support pillars first
                for (i in 0 until trackSteps step 4) {
                    val ang = (i.toFloat() / trackSteps) * (2f * PI.toFloat())
                    val (tx, ty, tz) = trackPointAtAngle(ang)
                    val pBot = IsoMath.worldToScreen(tx, ty, 0.16f, camera, size.width, size.height)
                    val pTop = IsoMath.worldToScreen(tx, ty, tz, camera, size.width, size.height)
                    drawLine(Color(0xFF94A3B8).copy(alpha = alpha), pBot, pTop, strokeWidth = 2.4f * z)
                }

                // Draw wide double banked steel rails
                val railColor = when (tier) {
                    1 -> Color(0xFFEF4444)
                    2 -> Color(0xFFF97316)
                    3 -> Color(0xFF0EA5E9)
                    4 -> Color(0xFFA855F7)
                    else -> Color(0xFFF4B942)
                }
                for (i in 0 until trackSteps) {
                    val a0 = (i.toFloat() / trackSteps) * (2f * PI.toFloat())
                    val a1 = (((i + 1) % trackSteps).toFloat() / trackSteps) * (2f * PI.toFloat())
                    val (ax, ay, az) = trackPointAtAngle(a0)
                    val (bx, by, bz) = trackPointAtAngle(a1)
                    val pa = IsoMath.worldToScreen(ax, ay, az, camera, size.width, size.height)
                    val pb = IsoMath.worldToScreen(bx, by, bz, camera, size.width, size.height)
                    drawLine(shadeColor(railColor, 0.68f).copy(alpha = alpha), pa, pb, strokeWidth = 6.8f * z, cap = StrokeCap.Round)
                    drawLine(railColor.copy(alpha = alpha), pa, pb, strokeWidth = 3.8f * z, cap = StrokeCap.Round)
                }

                // Open 3-car Paw-Coaster train (plus a 2nd train when >3 dogs ride!) with real visible dogs seated INSIDE each car!
                if (!s.isBroken && alpha > 0.9f) {
                    val baseAng = (elapsedSec * 1.85f + s.x) % (2f * PI.toFloat())
                    val carColors = listOf(Color(0xFFF4B942), Color(0xFFEF4444), Color(0xFF38BDF8))
                    val trainCount = if (activeRiders.size > 3) 2 else 1

                    data class CoasterCarDraw(
                        val screenY: Float,
                        val pt: Offset,
                        val faceLeft: Boolean,
                        val color: Color,
                        val isLead: Boolean,
                        val rider: VisitorPair?
                    )

                    val cars = ArrayList<CoasterCarDraw>(trainCount * 3)
                    for (tIdx in 0 until trainCount) {
                        val tAng = baseAng + tIdx * PI.toFloat()
                        for (carIdx in 0 until 3) {
                            val ang = tAng - carIdx * 0.28f
                            val (tx, ty, tz) = trackPointAtAngle(ang)
                            val (nx, ny, nz) = trackPointAtAngle(ang + 0.12f)
                            val cPt = IsoMath.worldToScreen(tx, ty, tz + 0.16f, camera, size.width, size.height)
                            val nPt = IsoMath.worldToScreen(nx, ny, nz + 0.16f, camera, size.width, size.height)
                            val riderIdx = tIdx * 3 + carIdx
                            cars.add(
                                CoasterCarDraw(
                                    screenY = cPt.y,
                                    pt = cPt,
                                    faceLeft = nPt.x < cPt.x,
                                    color = carColors[carIdx],
                                    isLead = carIdx == 0,
                                    rider = activeRiders.getOrNull(riderIdx)
                                )
                            )
                        }
                    }
                    cars.sortBy { it.screenY }

                    for (car in cars) {
                        val cw = (if (car.isLead) 18.5f else 16.0f) * z
                        val ch = (if (car.isLead) 11.2f else 9.8f) * z
                        // Open coaster car body
                        drawOval(Color(0xFF1E293B), Offset(car.pt.x - cw * 0.54f, car.pt.y - ch * 0.48f), Size(cw * 1.08f, ch * 1.08f))
                        drawOval(car.color, Offset(car.pt.x - cw * 0.5f, car.pt.y - ch * 0.5f), Size(cw, ch))
                        drawOval(Color(0xFF0F172A), Offset(car.pt.x - cw * 0.30f, car.pt.y - ch * 0.28f), Size(cw * 0.60f, ch * 0.54f))
                        if (car.rider != null) {
                            drawRidingDog(car.rider, Offset(car.pt.x, car.pt.y + 0.5f * z), z, elapsedSec, car.rider.id == selectedVisitorId, scaleMul = 1.15f, faceLeft = car.faceLeft)
                        }
                    }
                }
            }
        }

        if (alpha < 0.9f) return

        // Tier star pips above roof
        val pipZ = when {
            s.type == StructureType.WATER_BOWL -> 0.85f
            s.type == StructureType.BARK_CAROUSEL -> 2.75f
            s.type.isPaidRide -> 2.38f
            else -> 1.78f
        }
        val badgePos = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, pipZ, camera, size.width, size.height)
        for (t in 0 until tier) {
            val px = badgePos.x - ((tier - 1) * 4f * z) + t * 8f * z
            drawCircle(Color(0xFF13261C), radius = 3.2f * z, center = Offset(px, badgePos.y))
            drawCircle(Color(0xFFF4B942), radius = 2.3f * z, center = Offset(px, badgePos.y))
        }

        // Wear smoke wisps if damaged (<55% condition) or sparking broken alert
        if (s.isBroken) {
            val pulse = 0.72f + 0.28f * sin(elapsedSec * 7.5f)
            val warn = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, 1.48f, camera, size.width, size.height)
            // Rising dark smoke puff
            val smokeP = (elapsedSec * 0.9f) % 1f
            val smkPos = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, 1.0f + smokeP * 0.9f, camera, size.width, size.height)
            drawCircle(Color(0xFF334155).copy(alpha = (1f - smokeP) * 0.55f), radius = (5f + smokeP * 7f) * z, center = smkPos)
            // Red alert beacon
            drawCircle(Color(0xFFE85D56).copy(alpha = pulse), radius = 9.5f * z, center = warn)
            drawCircle(Color(0xFFFFFFFF), radius = 3.2f * z, center = warn)
        } else if (s.condition < 50f) {
            val smokeP = (elapsedSec * 0.65f + s.x) % 1f
            val smkPos = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, 0.95f + smokeP * 0.6f, camera, size.width, size.height)
            drawCircle(Color(0xFF94A3B8).copy(alpha = (1f - smokeP) * 0.35f), radius = (3.5f + smokeP * 4f) * z, center = smkPos)
        } else if (s.type.requiresAttendant && s.assignedAttendantId == null) {
            val warn = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, 1.50f, camera, size.width, size.height)
            drawCircle(Color(0xFFF59E0B), radius = 8.2f * z, center = warn)
            drawCircle(Color(0xFF13261C), radius = 2.8f * z, center = warn)
        }
    }
}
