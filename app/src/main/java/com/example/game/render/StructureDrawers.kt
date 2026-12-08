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
        val buf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour = false)
        buf.addBox(
            cx = (x0 + x1) * 0.5f,
            cy = (y0 + y1) * 0.5f,
            zBottom = zBottom,
            widthX = (x1 - x0).coerceAtLeast(0.02f),
            depthY = (y1 - y0).coerceAtLeast(0.02f),
            heightZ = (zTop - zBottom).coerceAtLeast(0.02f),
            color = leftColor,
            topColor = topColor,
            alpha = alpha,
            strokeAlpha = strokeColor.alpha
        )
        buf.flush(this)
    }

    private fun addRiderTo3DBuffer(
        buf: LowPoly3D.SceneBuffer,
        rider: VisitorPair,
        fx: Float,
        fy: Float,
        zBase: Float,
        yawRad: Float,
        elapsed: Float,
        scaleMul: Float = 1.12f
    ) {
        val coat = GameCatalog.dogCoatColors[rider.coatColorIndex % GameCatalog.dogCoatColors.size]
        val accent = when (rider.coatColorIndex % 4) {
            0 -> Color(0xFFFBF7EE)
            1 -> Color(0xFF451A03)
            2 -> Color(0xFFD6C7B2)
            else -> Color(0xFF334155)
        }
        val scale = (if (rider.dogSize == DogSize.SMALL) 0.84f else 1.14f) * scaleMul
        buf.addLowPolyDog(
            fx = fx,
            fy = fy,
            zBase = zBase,
            yawRad = yawRad,
            coatColor = coat,
            accentColor = accent,
            scale = scale,
            animPhase = rider.animPhase,
            elapsed = elapsed,
            isMoving = false,
            isRiding = true,
            castShadow = false,
            perkedEars = (rider.dogBreed.hashCode() and 1) == 0,
            breed = rider.dogBreed
        )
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
        // Two dressed masonry pillars + carved stone plinths & capstones
        drawIsoBox(x + 0.01f, y + 0.51f, x + 0.33f, y + 0.89f, 0f, 0.14f, Color(0xFFC2B29C), Color(0xFF9F8E78), Color(0xFF7D6D59), camera, alpha = alpha)
        drawIsoBox(x + 0.67f, y + 0.51f, x + 0.99f, y + 0.89f, 0f, 0.14f, Color(0xFFC2B29C), Color(0xFF9F8E78), Color(0xFF7D6D59), camera, alpha = alpha)
        drawIsoBox(x + 0.04f, y + 0.54f, x + 0.30f, y + 0.86f, 0.14f, 1.32f, Color(0xFFD6C7B2), Color(0xFFB5A48C), Color(0xFF91806A), camera, alpha = alpha)
        drawIsoBox(x + 0.70f, y + 0.54f, x + 0.96f, y + 0.86f, 0.14f, 1.32f, Color(0xFFD6C7B2), Color(0xFFB5A48C), Color(0xFF91806A), camera, alpha = alpha)
        // Archway timber signboard + gilded crest rail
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
                // Smooth 3D round dressed-stone fountain basin (1-to-1 with WebGL!)
                val cx = x0 + 0.5f
                val cy = y0 + 0.5f
                val rimCol = if (tier >= 4) Color(0xFFF5EFE6) else Color(0xFFCBD5E1)
                val waterBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                waterBuf.addBox(cx, cy, 0f, 0.84f, 0.84f, 0.12f, rimCol, topColor = Color(0xFFF1F5F9), alpha = alpha, strokeAlpha = 0.08f)
                waterBuf.addCylinder(cx, cy, 0.10f, 0.34f, 0.36f, 0.16f, 10, rimCol, topColor = Color(0xFFE2E8F0), alpha = alpha, gloss = 0.22f)
                waterBuf.addCylinder(cx, cy, 0.21f, 0.28f, 0.28f, 0.05f, 10, Color(0xFF0284C7), topColor = Color(0xFF38BDF8), yawOffset = elapsedSec * 0.2f, alpha = alpha, gloss = 0.38f)
                if (tier >= 2) {
                    waterBuf.addCylinder(cx, cy, 0.24f, 0.06f, 0.04f, 0.24f, 6, Color(0xFF94A3B8), topColor = tierAccent, alpha = alpha, gloss = 0.32f)
                    if (!s.isBroken && alpha > 0.9f) {
                        val jetH = 0.16f + abs(sin(elapsedSec * 4.2f + s.x)) * 0.10f
                        waterBuf.addCylinder(cx, cy, 0.46f, 0.03f, 0.065f, jetH, 6, Color(0xFF7DD3FC), topColor = Color(0xFFFFFFFF), alpha = 0.72f * alpha, gloss = 0.4f)
                    }
                }
                waterBuf.flush(this)
                if (!s.isBroken && alpha > 0.9f) {
                    val waterCenter = IsoMath.worldToScreen(cx, cy, 0.265f, camera, size.width, size.height)
                    val rp = (elapsedSec * 1.15f + s.x * 0.4f) % 1f
                    drawOval(
                        color = Color(0xFFE0F2FE).copy(alpha = (1f - rp) * 0.76f),
                        topLeft = Offset(waterCenter.x - (3.5f + rp * 8.5f) * z, waterCenter.y - (1.8f + rp * 4.2f) * z),
                        size = Size((7f + rp * 17f) * z, (3.6f + rp * 8.4f) * z),
                        style = Stroke(1.15f * z)
                    )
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
                // Central fountain obelisk (grows grander at higher tiers, matches WebGL 1-to-1)
                val obeliskH = 0.54f + tier * 0.12f
                drawIsoBox(x0 + w * 0.43f, y0 + h * 0.43f, x0 + w * 0.57f, y0 + h * 0.57f, 0.22f, obeliskH, tierAccent, Color(0xFF0284C7), Color(0xFF0369A1), camera, alpha = alpha)
                if (!s.isBroken && alpha > 0.9f) {
                    val crown = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, obeliskH + 0.06f, camera, size.width, size.height)
                    drawCircle(Color(0xCCE0F2FE), radius = (3.4f + sin(elapsedSec * 7f) * 0.9f) * z, center = crown)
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
                if (z >= 1.05f && alpha > 0.85f) {
                    val jar1 = IsoMath.worldToScreen(x0 + 0.35f, y0 + 0.52f, 0.80f, camera, size.width, size.height)
                    val jar2 = IsoMath.worldToScreen(x0 + 0.65f, y0 + 0.52f, 0.80f, camera, size.width, size.height)
                    drawCircle(Color(0xCCFFFFFF), radius = 3.4f * z, center = jar1)
                    drawCircle(Color(0xFFD97706), radius = 2.0f * z, center = jar1)
                    drawCircle(Color(0xCCFFFFFF), radius = 3.4f * z, center = jar2)
                    drawCircle(Color(0xFFEC4899), radius = 2.0f * z, center = jar2)
                }
                for ((px, py) in listOf(0.12f to 0.12f, 0.88f to 0.12f, 0.12f to 0.88f, 0.88f to 0.88f)) {
                    val b = IsoMath.worldToScreen(x0 + px, y0 + py, 0.74f, camera, size.width, size.height)
                    val t = IsoMath.worldToScreen(x0 + px, y0 + py, 1.06f, camera, size.width, size.height)
                    drawLine(Color(0xFF78350F).copy(alpha = alpha), b, t, strokeWidth = 2.2f * z)
                }
                // Cream valance trim + Striped Red & Cream Fabric Awning (1-to-1 with WebGL!)
                drawIsoBox(x0 + 0.06f, y0 + 0.06f, x0 + 0.94f, y0 + 0.94f, 1.02f, 1.08f, Color(0xFFFEF3C7), Color(0xFFFDE68A), Color(0xFFF59E0B), camera, alpha = alpha)
                val roofTop = 1.34f + tier * 0.06f
                val stripeCount = 5
                val sw = 0.92f / stripeCount
                for (si in 0 until stripeCount) {
                    val sx0 = x0 + 0.04f + si * sw
                    val sx1 = sx0 + sw
                    val isRed = si % 2 == 0
                    val topC = if (isRed) Color(0xFFEF4444) else Color(0xFFFDF8EE)
                    val leftC = if (isRed) Color(0xFFDC2626) else Color(0xFFE7DFCF)
                    val rightC = if (isRed) Color(0xFFB91C1C) else Color(0xFFD6CCB8)
                    drawIsoBox(sx0, y0 + 0.04f, sx1, y0 + 0.96f, 1.06f, roofTop, topC, leftC, rightC, camera, alpha = alpha)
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
                // Striped Forest-Green & Cream Fabric Awning (1-to-1 with WebGL!)
                val roofTop = 1.44f + tier * 0.06f
                val stripeCount = 6
                val sw = (w - 0.08f) / stripeCount
                for (si in 0 until stripeCount) {
                    val sx0 = x0 + 0.04f + si * sw
                    val sx1 = sx0 + sw
                    val isGreen = si % 2 == 0
                    val topC = if (isGreen) Color(0xFF1F6F4A) else Color(0xFFF3EFE6)
                    val leftC = if (isGreen) Color(0xFF155236) else Color(0xFFDED7C8)
                    val rightC = if (isGreen) Color(0xFF0E3B26) else Color(0xFFC9C0AE)
                    drawIsoBox(sx0, y0 + 0.08f, sx1, y0 + h - 0.08f, 1.16f, roofTop, topC, leftC, rightC, camera, alpha = alpha)
                }
                // Coffee cup topper + animated rising espresso steam wisps!
                val cupTopZ = 1.56f + tier * 0.06f
                val cup = IsoMath.worldToScreen(x0 + w * 0.5f, y0 + h * 0.5f, cupTopZ, camera, size.width, size.height)
                drawCircle(Color(0xFFFBF7EE).copy(alpha = alpha), radius = 6.0f * z, center = cup)
                drawCircle(Color(0xFF78350F).copy(alpha = alpha), radius = 3.5f * z, center = cup)
                if (!s.isBroken && alpha > 0.9f) {
                    for (si in 0..2) {
                        val sp = (elapsedSec * 0.75f + si * 0.33f) % 1f
                        val sPos = IsoMath.worldToScreen(
                            x0 + w * 0.5f + sin(elapsedSec * 2.5f + si) * 0.08f,
                            y0 + h * 0.5f,
                            cupTopZ + 0.12f + sp * 0.48f,
                            camera, size.width, size.height
                        )
                        drawCircle(Color(0xFFFFFFFF).copy(alpha = (1f - sp) * 0.56f), radius = (2.2f + sp * 2.9f) * z, center = sPos)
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
                // Translucent blue glass enclosure panels + metallic corner posts + diagonal glass glare (1-to-1 with WebGL!)
                val g00b = IsoMath.worldToScreen(x0 + 0.10f, y0 + 0.12f, 0.65f, camera, size.width, size.height)
                val g10b = IsoMath.worldToScreen(x0 + w - 0.10f, y0 + 0.12f, 0.65f, camera, size.width, size.height)
                val g11b = IsoMath.worldToScreen(x0 + w - 0.10f, y0 + h - 0.12f, 0.65f, camera, size.width, size.height)
                val g01b = IsoMath.worldToScreen(x0 + 0.10f, y0 + h - 0.12f, 0.65f, camera, size.width, size.height)
                val g00t = IsoMath.worldToScreen(x0 + 0.10f, y0 + 0.12f, 1.18f, camera, size.width, size.height)
                val g10t = IsoMath.worldToScreen(x0 + w - 0.10f, y0 + 0.12f, 1.18f, camera, size.width, size.height)
                val g11t = IsoMath.worldToScreen(x0 + w - 0.10f, y0 + h - 0.12f, 1.18f, camera, size.width, size.height)
                val g01t = IsoMath.worldToScreen(x0 + 0.10f, y0 + h - 0.12f, 1.18f, camera, size.width, size.height)
                for ((bA, bB, tB, tA) in listOf(
                    listOf(g01b, g11b, g11t, g01t),
                    listOf(g10b, g11b, g11t, g10t)
                )) {
                    val gp = Path().apply {
                        moveTo(bA.x, bA.y); lineTo(bB.x, bB.y); lineTo(tB.x, tB.y); lineTo(tA.x, tA.y); close()
                    }
                    drawPath(gp, Color(0xFF38BDF8).copy(alpha = 0.28f * alpha))
                    drawLine(Color(0x55FFFFFF).copy(alpha = 0.42f * alpha), bA, tB, strokeWidth = 1.4f * z)
                }
                for ((b, t) in listOf(g00b to g00t, g10b to g10t, g11b to g11t, g01b to g01t)) {
                    drawLine(Color(0xFF94A3B8).copy(alpha = alpha), b, t, strokeWidth = 2.0f * z)
                }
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
                // Real-Life Molded Fiberglass Playground Slide (1-to-1 with WebGL):
                // Dark rubber mulch bed, perforated dark steel stairs & platform, bright cobalt-blue steel
                // posts & picket railings, glossy red arched entry hood, continuous S-wave U-trough chute,
                // flared exit scoop, cylindrical red pedestal base, and active 3D riding dogs!
                val rotSwap = h > w
                val length = maxOf(w, h)
                val span = minOf(w, h)
                fun pt(u: Float, v: Float): Pair<Float, Float> = if (rotSwap) (x0 + v) to (y0 + u) else (x0 + u) to (y0 + v)

                val platH = 1.38f + (tier - 1) * 0.06f
                val chuteCol = when (tier) {
                    1 -> Color(0xFFEF4444)
                    2 -> Color(0xFFF43F5E)
                    3 -> Color(0xFFF97316)
                    4 -> Color(0xFF0EA5E9)
                    else -> Color(0xFFC026D3)
                }
                val railCol = when (tier) {
                    1 -> Color(0xFF0284C7)
                    2 -> Color(0xFF0EA5E9)
                    3 -> Color(0xFF1D4ED8)
                    4 -> Color(0xFFEAB308)
                    else -> Color(0xFF38BDF8)
                }
                val steelDark = Color(0xFF1F1C1A)
                val steelTop = Color(0xFF322D29)
                val slideBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)

                // 1. Dark rubber mulch / woodchip safety bed + low timber landscape edging
                slideBuf.addBox(x0 + w * 0.5f, y0 + h * 0.5f, 0f, w - 0.06f, h - 0.06f, 0.085f, Color(0xFF3B271B), topColor = Color(0xFF4A3122), alpha = alpha, strokeAlpha = 0.04f)
                val (cn0x, cn0y) = pt(length * 0.5f, 0.06f)
                val (cn1x, cn1y) = pt(length * 0.5f, span - 0.06f)
                val (cw0x, cw0y) = pt(0.06f, span * 0.5f)
                val (ce0x, ce0y) = pt(length - 0.06f, span * 0.5f)
                slideBuf.addBox(cn0x, cn0y, 0f, if (rotSwap) 0.08f else length - 0.04f, if (rotSwap) length - 0.04f else 0.08f, 0.11f, Color(0xFF6B4423), alpha = alpha, strokeAlpha = 0.06f)
                slideBuf.addBox(cn1x, cn1y, 0f, if (rotSwap) 0.08f else length - 0.04f, if (rotSwap) length - 0.04f else 0.08f, 0.11f, Color(0xFF6B4423), alpha = alpha, strokeAlpha = 0.06f)
                slideBuf.addBox(cw0x, cw0y, 0f, if (rotSwap) span - 0.04f else 0.08f, if (rotSwap) 0.08f else span - 0.04f, 0.11f, Color(0xFF6B4423), alpha = alpha, strokeAlpha = 0.06f)
                slideBuf.addBox(ce0x, ce0y, 0f, if (rotSwap) span - 0.04f else 0.08f, if (rotSwap) 0.08f else span - 0.04f, 0.11f, Color(0xFF6B4423), alpha = alpha, strokeAlpha = 0.06f)

                // 2. Dark perforated steel staircase (8 treads + sloped side stringer beams)
                val stairV0 = 0.28f
                val stairV1 = 0.84f
                val stairVc = 0.56f
                val stairU0 = 0.20f
                val stairU1 = 1.08f
                for (st in 0 until 8) {
                    val frac = (st + 0.5f) / 8f
                    val su = stairU0 + frac * (stairU1 - stairU0)
                    val sz = 0.10f + frac * (platH - 0.16f)
                    val (tx, ty) = pt(su, stairVc)
                    slideBuf.addBox(tx, ty, sz, if (rotSwap) 0.54f else 0.13f, if (rotSwap) 0.13f else 0.54f, 0.042f, steelDark, topColor = steelTop, alpha = alpha, strokeAlpha = 0.05f)
                }
                for (sv in listOf(stairV0, stairV1)) {
                    val (s0x, s0y) = pt(stairU0 - 0.03f, sv)
                    val (s1x, s1y) = pt(stairU1 + 0.02f, sv)
                    slideBuf.addCapsule(s0x, s0y, 0.10f, s1x, s1y, platH - 0.04f, 0.042f, 0.042f, 6, steelDark, alpha = alpha, gloss = 0.18f)
                }

                // 3. Elevated dark perforated steel top platform
                val (plX, plY) = pt(1.31f, stairVc)
                slideBuf.addBox(plX, plY, platH - 0.085f, if (rotSwap) 0.62f else 0.54f, if (rotSwap) 0.54f else 0.62f, 0.085f, steelDark, topColor = steelTop, alpha = alpha, strokeAlpha = 0.06f)

                // 4. Tall cobalt-blue powder-coated cylindrical steel support posts
                for ((pu, pv) in listOf(1.08f to stairV0, 1.52f to stairV0, 1.08f to stairV1, 1.52f to stairV1)) {
                    val (px, py) = pt(pu, pv)
                    slideBuf.addCylinder(px, py, 0.07f, 0.044f, 0.044f, platH + 0.48f, 8, railCol, topColor = Color(0xFF38BDF8), alpha = alpha, gloss = 0.34f)
                }

                // 5. Bright cobalt-blue tubular steel stair & deck handrails with vertical picket balusters
                for (sv in listOf(stairV0, stairV1)) {
                    val (b0x, b0y) = pt(stairU0, sv)
                    val (b1x, b1y) = pt(stairU1, sv)
                    val (p2x, p2y) = pt(1.52f, sv)
                    slideBuf.addCapsule(b0x, b0y, 0.08f, b0x, b0y, 0.68f, 0.026f, 0.026f, 6, railCol, alpha = alpha, gloss = 0.34f)
                    slideBuf.addCapsule(b0x, b0y, 0.22f, b1x, b1y, platH + 0.04f, 0.026f, 0.026f, 6, railCol, alpha = alpha, gloss = 0.34f)
                    slideBuf.addCapsule(b0x, b0y, 0.68f, b1x, b1y, platH + 0.54f, 0.028f, 0.028f, 6, railCol, alpha = alpha, gloss = 0.34f)
                    for (pk in 1..6) {
                        val f = pk / 7f
                        val (pkX, pkY) = pt(stairU0 + f * (stairU1 - stairU0), sv)
                        val zLo = 0.22f + f * (platH - 0.18f)
                        slideBuf.addCapsule(pkX, pkY, zLo, pkX, pkY, zLo + 0.46f, 0.017f, 0.017f, 5, railCol, alpha = alpha, gloss = 0.30f)
                    }
                    slideBuf.addCapsule(b1x, b1y, platH + 0.04f, p2x, p2y, platH + 0.04f, 0.024f, 0.024f, 5, railCol, alpha = alpha, gloss = 0.30f)
                    slideBuf.addCapsule(b1x, b1y, platH + 0.54f, p2x, p2y, platH + 0.54f, 0.028f, 0.028f, 6, railCol, alpha = alpha, gloss = 0.34f)
                    for (pk in 1..3) {
                        val (pkX, pkY) = pt(1.08f + pk * 0.11f, sv)
                        slideBuf.addCapsule(pkX, pkY, platH + 0.04f, pkX, pkY, platH + 0.54f, 0.017f, 0.017f, 5, railCol, alpha = alpha, gloss = 0.30f)
                    }
                }

                // 6. Glossy red molded fiberglass arched entry hood at top of slide
                val hoodU = 1.54f
                for (sv in listOf(stairV0 + 0.04f, stairV1 - 0.04f)) {
                    val (hx, hy) = pt(hoodU, sv)
                    slideBuf.addCapsule(hx, hy, platH - 0.02f, hx, hy, platH + 0.56f, 0.072f, 0.068f, 7, chuteCol, alpha = alpha, gloss = 0.38f)
                }
                for (ai in 0..4) {
                    val a = (ai / 4f) * PI.toFloat()
                    val av = stairVc - cos(a) * 0.24f
                    val az = platH + 0.46f + sin(a) * 0.20f
                    val (ax, ay) = pt(hoodU + 0.02f, av)
                    slideBuf.addEllipsoid(ax, ay, az, 0.095f, 0.095f, 0.088f, 4, 7, chuteCol, alpha = alpha, gloss = 0.38f)
                }

                // 7. Continuous Swept 3D S-Wave Molded Fiberglass U-Trough Chute
                fun slidePoint(f: Float): Triple<Float, Float, Float> {
                    val u = 1.55f + f * 0.96f + sin(f * PI.toFloat() * 1.85f) * 0.27f
                    val v = stairVc + kotlin.math.exp(kotlin.math.ln(f.coerceAtLeast(1e-4f)) * 1.15f) * 0.94f - sin(f * PI.toFloat() * 2.0f) * 0.25f
                    val z = 0.40f + (platH - 0.40f) * kotlin.math.exp(kotlin.math.ln((1f - f).coerceAtLeast(1e-4f)) * 1.28f) + sin(f * PI.toFloat()) * 0.07f
                    val (wx, wy) = pt(u, v)
                    return Triple(wx, wy, z)
                }
                slideBuf.addSculptedSlideChute(::slidePoint, 22, 0.23f, 0.23f, chuteCol, alpha)

                // 8. Dark steel mid-chute support strut + Cylindrical Molded Red Exit Pedestal Base
                val (midX, midY, midZ) = slidePoint(0.46f)
                slideBuf.addCapsule(midX, midY, 0.08f, midX, midY, midZ - 0.06f, 0.042f, 0.036f, 6, steelDark, alpha = alpha, gloss = 0.20f)
                val (pedX, pedY, pedZ) = slidePoint(0.94f)
                if (alpha > 0.9f) {
                    slideBuf.addCastShadow(pedX + 0.06f, pedY + 0.06f, 0.34f, 0.30f, strength = 0.32f, z = 0.092f)
                }
                slideBuf.addCylinder(pedX, pedY, 0.08f, 0.24f, 0.21f, (pedZ - 0.08f).coerceAtLeast(0.24f), 12, chuteCol, topColor = chuteCol, alpha = alpha, gloss = 0.36f)

                // 9. Real 3D visiting dogs visibly sliding down the sculpted S-wave U-trough!
                if (!s.isBroken && alpha > 0.9f && activeRiders.isNotEmpty()) {
                    val riders = activeRiders.take(4)
                    riders.forEachIndexed { idx, rider ->
                        val f = (elapsedSec * 0.42f + idx * (1f / riders.size) + s.x * 0.17f) % 1f
                        val (rx, ry, rz) = slidePoint(f)
                        val (nx, ny, _) = slidePoint((f + 0.04f).coerceAtMost(1f))
                        val yaw = kotlin.math.atan2((ny - ry).toDouble(), (nx - rx).toDouble()).toFloat()
                        addRiderTo3DBuffer(slideBuf, rider, rx, ry, rz + 0.04f, yaw, elapsedSec, scaleMul = 1.12f)
                    }
                }
                slideBuf.flush(this)
            }

            StructureType.BARK_CAROUSEL -> {
                // Full Low-Poly 3D Bark Carousel (3x3) with octagonal turntable, 3D striped circus cone canopy & 3D riding dogs!
                val carBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val deckH = 0.28f
                val canopyBottom = 1.96f
                val canopyTop = 2.68f + tier * 0.07f
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                val orbitR = min(w, h) * 0.34f
                val spinAngle = if (!s.isBroken) elapsedSec * 1.15f + s.x else 0f

                // Octagonal rotating base deck + crimson ring
                carBuf.addCylinder(cx, cy, 0f, min(w, h) * 0.47f, min(w, h) * 0.46f, deckH, 8, Color(0xFFD97706), Color(0xFFFDE68A), yawOffset = spinAngle * 0.5f, alpha = alpha)
                carBuf.addCylinder(cx, cy, deckH, min(w, h) * 0.36f, min(w, h) * 0.36f, 0.03f, 8, Color(0xFFDC2626), Color(0xFFEF4444), yawOffset = spinAngle * 0.5f, alpha = alpha)
                // Gilded octagonal center pillar
                carBuf.addCylinder(cx, cy, deckH, 0.24f, 0.20f, canopyBottom - deckH, 8, Color(0xFFD97706), Color(0xFFF4B942), yawOffset = spinAngle, alpha = alpha)

                // 6 orbiting 3D brass poles, colorful 3D saddle seats & visible 3D riding dogs!
                val seatColors = listOf(Color(0xFFEF4444), Color(0xFF38BDF8), Color(0xFF4ADE80), Color(0xFFA855F7), Color(0xFFF97316), Color(0xFFEC4899))
                for (i in 0 until 6) {
                    val ang = spinAngle + i * (2f * PI.toFloat() / 6f)
                    val sx = cx + cos(ang) * orbitR
                    val sy = cy + sin(ang) * orbitR
                    val bob = if (!s.isBroken) 0.16f * sin(elapsedSec * 3.6f + i * 1.1f) else 0f
                    val seatZ = deckH + 0.38f + bob
                    carBuf.addCylinder(sx, sy, deckH, 0.035f, 0.035f, canopyBottom - deckH, 5, Color(0xFFF4B942), alpha = alpha)
                    carBuf.addBox(sx, sy, seatZ, 0.42f, 0.24f, 0.14f, seatColors[i % seatColors.size], yawRad = ang + PI.toFloat() * 0.5f, topColor = Color(0xFFFBF7EE), alpha = alpha)
                    val rider = activeRiders.getOrNull(i)
                    if (alpha > 0.9f && rider != null) {
                        addRiderTo3DBuffer(carBuf, rider, sx, sy, seatZ + 0.14f, ang + PI.toFloat() * 0.5f, elapsedSec, scaleMul = 1.14f)
                    }
                }

                // High-clearance 10-sided alternating red & cream striped 3D cone canopy + golden finial!
                carBuf.addCylinder(cx, cy, canopyBottom, min(w, h) * 0.49f, min(w, h) * 0.49f, 0.14f, 10, Color(0xFFDC2626), Color(0xFFFEF3C7), yawOffset = spinAngle * 0.25f, alpha = alpha)
                carBuf.addCone(cx, cy, canopyBottom + 0.14f, min(w, h) * 0.49f, canopyTop - canopyBottom - 0.14f, 10, Color(0xFFEF4444), Color(0xFFFBF7EE), yawOffset = spinAngle * 0.25f, alpha = alpha)
                carBuf.addCylinder(cx, cy, canopyTop, 0.05f, 0.02f, 0.34f, 6, Color(0xFFF4B942), Color(0xFFFEF08A), alpha = alpha)
                carBuf.flush(this)

                // Warm carnival festoon string lights around canopy edge (1-to-1 with WebGL!)
                if (alpha > 0.9f) {
                    val lightAlpha = if (goldenHour) 0.98f else 0.84f
                    val bulbPts = ArrayList<Pair<Offset, Float>>(12)
                    for (i in 0 until 12) {
                        val a = spinAngle * 0.25f + (i / 12f) * (2f * PI.toFloat())
                        val lx = cx + cos(a) * (min(w, h) * 0.49f)
                        val ly = cy + sin(a) * (min(w, h) * 0.49f)
                        val lp = IsoMath.worldToScreen(lx, ly, canopyBottom + 0.04f, camera, size.width, size.height)
                        val pz = IsoMath.perspectiveScale(lx, ly, canopyBottom, camera).coerceIn(0.5f, 4f)
                        bulbPts.add(lp to pz)
                    }
                    for (i in 0 until 12) {
                        val (pA, pzA) = bulbPts[i]
                        val (pB, _) = bulbPts[(i + 1) % 12]
                        drawLine(Color(0xAA3F2A1A), pA, pB, strokeWidth = 1.1f * pzA)
                    }
                    for ((lp, pz) in bulbPts) {
                        drawCircle(Color(0x38FBBF24), radius = (if (goldenHour) 9.5f else 5.5f) * pz, center = lp)
                        drawCircle(Color(0xFFFEF08A).copy(alpha = lightAlpha), radius = 2.6f * pz, center = lp)
                    }
                }
            }

            StructureType.SPLASH_FLUME -> {
                // Full Low-Poly 3D Splash Flume (3x2) with turquoise lagoon, timber tower, 3D water chute & 3D rafts with riding dogs!
                val flumeBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val poolRim = if (tier >= 4) Color(0xFFF1ECE1) else Color(0xFFCBD5E1)
                flumeBuf.addBox(x0 + w * 0.5f, y0 + h * 0.5f, 0f, w - 0.12f, h - 0.12f, 0.24f, Color(0xFF94A3B8), topColor = poolRim, alpha = alpha)
                flumeBuf.addBox(x0 + w * 0.5f, y0 + h * 0.5f, 0.22f, w - 0.34f, h - 0.34f, 0.06f, Color(0xFF0284C7), topColor = Color(0xFF38BDF8), alpha = alpha)

                // Timber launch tower + pitched aqua roof
                val flumeH = 1.48f + tier * 0.09f
                flumeBuf.addBox(x0 + 0.54f, y0 + 0.52f, 0.24f, 0.78f, 0.74f, flumeH - 0.24f, Color(0xFF78350F), topColor = Color(0xFF92400E), alpha = alpha)
                flumeBuf.addCone(x0 + 0.54f, y0 + 0.52f, flumeH + 0.36f, 0.62f, 0.42f, 4, Color(0xFF0EA5E9), Color(0xFF38BDF8), yawOffset = 0.785f, alpha = alpha)
                for ((px, py) in listOf(0.22f to 0.22f, 0.84f to 0.22f, 0.22f to 0.82f, 0.84f to 0.82f)) {
                    flumeBuf.addCylinder(x0 + px, y0 + py, flumeH, 0.04f, 0.04f, 0.38f, 5, Color(0xFF5C280B), alpha = alpha)
                }

                fun flumePoint(f: Float): Triple<Float, Float, Float> {
                    val fx = x0 + 0.62f + f * (w - 1.18f) + sin(f * PI).toFloat() * 0.38f
                    val fy = y0 + 0.52f + f * (h - 1.00f) - sin(f * PI).toFloat() * 0.24f
                    val fz = flumeH * (1f - f * f) + 0.28f
                    return Triple(fx, fy, fz)
                }

                // 3D curved aqua water-slide chute segments + timber trestle supports
                val segs = 14
                for (i in 0 until segs) {
                    val f0 = i / segs.toFloat()
                    val f1 = (i + 1) / segs.toFloat()
                    val (ax, ay, az) = flumePoint(f0)
                    val (bx, by, bz) = flumePoint(f1)
                    val mx = (ax + bx) * 0.5f
                    val my = (ay + by) * 0.5f
                    val mz = (az + bz) * 0.5f
                    val yaw = kotlin.math.atan2((by - ay).toDouble(), (bx - ax).toDouble()).toFloat()
                    val segLen = kotlin.math.hypot((bx - ax).toDouble(), (by - ay).toDouble()).toFloat().coerceAtLeast(0.16f) + 0.08f
                    flumeBuf.addBox(mx, my, mz - 0.08f, segLen, 0.46f, 0.14f, Color(0xFF0369A1), yawRad = yaw, topColor = Color(0xFF38BDF8), alpha = alpha)
                    if (i % 3 == 1 && mz > 0.42f) {
                        flumeBuf.addCylinder(mx, my, 0.24f, 0.045f, 0.045f, (mz - 0.28f).coerceAtLeast(0.08f), 5, Color(0xFF78350F), alpha = alpha)
                    }
                }

                // 3D Yellow Paw-Rafts carrying real 3D dogs!
                val (endX, endY, _) = flumePoint(1f)
                if (!s.isBroken && alpha > 0.9f) {
                    if (activeRiders.isNotEmpty()) {
                        val riders = activeRiders.take(3)
                        riders.forEachIndexed { idx, rider ->
                            val f = (elapsedSec * 0.50f + idx * (1f / riders.size) + s.y * 0.19f) % 1f
                            val (rx, ry, rz) = flumePoint(f)
                            val (nx, ny, _) = flumePoint((f + 0.05f).coerceAtMost(1f))
                            val yaw = kotlin.math.atan2((ny - ry).toDouble(), (nx - rx).toDouble()).toFloat()
                            flumeBuf.addCylinder(rx, ry, rz + 0.04f, 0.26f, 0.26f, 0.11f, 8, Color(0xFFEAB308), Color(0xFFFDE047), alpha = alpha)
                            addRiderTo3DBuffer(flumeBuf, rider, rx, ry, rz + 0.14f, yaw, elapsedSec, scaleMul = 1.12f)
                        }
                    } else {
                        val bob = sin(elapsedSec * 2.5f) * 0.04f
                        flumeBuf.addCylinder(endX, endY, 0.26f + bob, 0.25f, 0.25f, 0.10f, 8, Color(0xFFEAB308), Color(0xFFFDE047), alpha = alpha)
                    }
                }
                flumeBuf.flush(this)

                if (!s.isBroken && alpha > 0.9f) {
                    val splashPt = IsoMath.worldToScreen(endX, endY, 0.28f, camera, size.width, size.height)
                    val pz = IsoMath.perspectiveScale(endX, endY, 0.28f, camera).coerceIn(0.5f, 4f)
                    val rp = (elapsedSec * 1.3f + s.y) % 1f
                    drawOval(
                        color = Color(0xFFE0F2FE).copy(alpha = (1f - rp) * 0.88f),
                        topLeft = Offset(splashPt.x - (6f + rp * 20f) * pz, splashPt.y - (3f + rp * 10f) * pz),
                        size = Size((12f + rp * 40f) * pz, (6f + rp * 20f) * pz),
                        style = Stroke(2.0f * pz)
                    )
                }
            }

            StructureType.PAW_COASTER -> {
                // Full Low-Poly 3D Grand Paw-Coaster (4x3) with 3D truss supports, banked 3D rails & pitched 3D cars carrying visible 3D dogs!
                val coastBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                val rx = w * 0.40f
                val ry = h * 0.37f

                // Coaster plaza deck + boarding station house with pitched 3D roof
                coastBuf.addBox(cx, cy, 0f, w - 0.12f, h - 0.12f, 0.16f, Color(0xFF334155), topColor = Color(0xFF475569), alpha = alpha)
                coastBuf.addBox(x0 + 0.56f, y0 + 0.48f, 0.16f, 0.82f, 0.64f, 0.64f, Color(0xFFEF4444), topColor = Color(0xFFFDE68A), alpha = alpha)
                coastBuf.addCone(x0 + 0.56f, y0 + 0.48f, 0.80f, 0.62f, 0.34f, 4, tierAccent, Color(0xFFFBF7EE), yawOffset = 0.785f, alpha = alpha)

                val trackSteps = 28
                fun trackPointAtAngle(ang: Float): Triple<Float, Float, Float> {
                    val tx = cx + cos(ang) * rx
                    val ty = cy + sin(ang) * ry
                    val hillH = 0.56f + 0.62f * ((sin(ang * 2f) + 1f) * 0.5f) + tier * 0.07f
                    return Triple(tx, ty, hillH)
                }

                val railColor = when (tier) {
                    1 -> Color(0xFFEF4444)
                    2 -> Color(0xFFF97316)
                    3 -> Color(0xFF0EA5E9)
                    4 -> Color(0xFFA855F7)
                    else -> Color(0xFFF4B942)
                }

                // 3D support columns, wooden crossties & faceted banked steel track segments (1-to-1 with WebGL!)
                for (i in 0 until trackSteps) {
                    val a0 = (i.toFloat() / trackSteps) * (2f * PI.toFloat())
                    val a1 = (((i + 1) % trackSteps).toFloat() / trackSteps) * (2f * PI.toFloat())
                    val (ax, ay, az) = trackPointAtAngle(a0)
                    val (bx, by, bz) = trackPointAtAngle(a1)
                    if (i % 3 == 0) {
                        coastBuf.addCylinder(ax, ay, 0.16f, 0.055f, 0.045f, (az - 0.18f).coerceAtLeast(0.1f), 5, Color(0xFF94A3B8), alpha = alpha)
                    }
                    val mx = (ax + bx) * 0.5f
                    val my = (ay + by) * 0.5f
                    val mz = (az + bz) * 0.5f
                    val yaw = kotlin.math.atan2((by - ay).toDouble(), (bx - ax).toDouble()).toFloat()
                    val segLen = kotlin.math.hypot((bx - ax).toDouble(), (by - ay).toDouble()).toFloat() + 0.06f
                    coastBuf.addBox(mx, my, mz - 0.06f, segLen, 0.24f, 0.09f, railColor, yawRad = yaw, topColor = Color(0xFFF8FAFC), alpha = alpha)
                    // Dark timber crosstie sleeper bar
                    coastBuf.addBox(mx, my, mz - 0.08f, 0.09f, 0.36f, 0.05f, Color(0xFF78350F), yawRad = yaw, topColor = Color(0xFF92400E), alpha = alpha)
                }

                // Articulated 3D Paw-Coaster trains carrying real visible 3D dogs!
                if (!s.isBroken && alpha > 0.9f) {
                    val baseAng = (elapsedSec * 1.85f + s.x) % (2f * PI.toFloat())
                    val carColors = listOf(Color(0xFFF4B942), Color(0xFFEF4444), Color(0xFF38BDF8))
                    val trainCount = if (activeRiders.size > 3) 2 else 1
                    for (tIdx in 0 until trainCount) {
                        val tAng = baseAng + tIdx * PI.toFloat()
                        for (carIdx in 0 until 3) {
                            val ang = tAng - carIdx * 0.28f
                            val (tx, ty, tz) = trackPointAtAngle(ang)
                            val (nx, ny, nz) = trackPointAtAngle(ang + 0.12f)
                            val yaw = kotlin.math.atan2((ny - ty).toDouble(), (nx - tx).toDouble()).toFloat()
                            coastBuf.addBox(
                                cx = tx,
                                cy = ty,
                                zBottom = tz + 0.04f,
                                widthX = if (carIdx == 0) 0.52f else 0.44f,
                                depthY = 0.34f,
                                heightZ = 0.20f,
                                color = carColors[carIdx],
                                yawRad = yaw,
                                topColor = Color(0xFF1E293B),
                                alpha = alpha
                            )
                            val rider = activeRiders.getOrNull(tIdx * 3 + carIdx)
                            if (rider != null) {
                                addRiderTo3DBuffer(coastBuf, rider, tx, ty, tz + 0.20f, yaw, elapsedSec, scaleMul = 1.12f)
                            }
                        }
                    }
                }
                coastBuf.flush(this)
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
