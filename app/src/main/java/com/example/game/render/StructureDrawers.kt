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

    private val pooledEarPath = Path()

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
            pooledEarPath.reset()
            pooledEarPath.moveTo(headCenter.x - dir * 2.6f * s * z, headCenter.y - 2.6f * s * z)
            pooledEarPath.lineTo(headCenter.x - dir * 4.8f * s * z, headCenter.y - 7.4f * s * z + earFlutter)
            pooledEarPath.lineTo(headCenter.x - dir * 0.4f * s * z, headCenter.y - 3.6f * s * z)
            pooledEarPath.close()
            drawPath(pooledEarPath, coatAccent)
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
        scaleMul: Float = 1.12f,
        isSitting: Boolean = true,
        isMoving: Boolean = false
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
            animPhase = if (isMoving) elapsed * 5.2f + rider.animPhase else rider.animPhase,
            elapsed = elapsed,
            isMoving = isMoving,
            isRiding = isSitting,
            castShadow = false,
            perkedEars = (rider.dogBreed.hashCode() and 1) == 0,
            breed = rider.dogBreed,
            isSitting = isSitting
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
        val gateBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)

        // Cobblestone welcome apron
        gateBuf.addBox(x + 0.5f, y + 0.65f, 0f, 0.86f, 0.64f, 0.04f, Color(0xFFD6CFC4), topColor = Color(0xFFE7DFD3), alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.STONE)

        // Two dressed masonry pillars with carved stone plinths, tapered columns & lantern capstones
        for (px in listOf(x + 0.16f, x + 0.84f)) {
            gateBuf.addBox(px, y + 0.70f, 0f, 0.30f, 0.34f, 0.16f, Color(0xFFC2B29C), topColor = Color(0xFFD6C7B2), alpha = alpha, strokeAlpha = 0.05f, material = SurfaceMaterial.STONE)
            gateBuf.addBox(px, y + 0.70f, 0.16f, 0.24f, 0.28f, 1.16f, Color(0xFFD6C7B2), topColor = Color(0xFFE8DDCC), alpha = alpha, strokeAlpha = 0.05f, material = SurfaceMaterial.BRICK)
            gateBuf.addBox(px, y + 0.70f, 1.32f, 0.30f, 0.34f, 0.09f, Color(0xFFB5A48C), topColor = Color(0xFFDED2BF), alpha = alpha, strokeAlpha = 0.05f, material = SurfaceMaterial.STONE)
            // Wrought-iron lantern housing
            gateBuf.addCylinder(px, y + 0.70f, 1.41f, 0.075f, 0.09f, 0.16f, 6, Color(0xFFFEF08A), topColor = Color(0xFF1F2937), alpha = alpha, gloss = 0.42f)
            gateBuf.addCone(px, y + 0.70f, 1.57f, 0.11f, 0.11f, 6, Color(0xFF1F2937), alpha = alpha, strokeAlpha = 0f, gloss = 0.30f)
        }

        // Curved wrought-iron & cedar-timber arched park entry sign
        val archPts = (0..10).map { i ->
            val t = i / 10f
            val ax = x + 0.16f + t * 0.68f
            val az = 1.34f + sin(t * PI).toFloat() * 0.34f
            LowPoly3D.Vec3(ax, y + 0.70f, az)
        }
        gateBuf.addSweptTube(archPts, 0.055f, 8, Color(0xFF24573B), alpha = alpha, gloss = 0.28f, material = SurfaceMaterial.WOOD)
        val crestPts = (0..10).map { i ->
            val t = i / 10f
            val ax = x + 0.16f + t * 0.68f
            val az = 1.44f + sin(t * PI).toFloat() * 0.36f
            LowPoly3D.Vec3(ax, y + 0.70f, az)
        }
        gateBuf.addSweptTube(crestPts, 0.026f, 6, Color(0xFFF4B942), alpha = alpha, gloss = 0.46f)
        // Central carved timber welcome plaque + brass paw medallion
        gateBuf.addBox(x + 0.50f, y + 0.70f, 1.38f, 0.54f, 0.12f, 0.26f, Color(0xFF1D432E), topColor = Color(0xFF2B6244), alpha = alpha, strokeAlpha = 0.06f, material = SurfaceMaterial.WOOD)
        gateBuf.addEllipsoid(x + 0.50f, y + 0.70f, 1.82f, 0.12f, 0.06f, 0.12f, 5, 8, Color(0xFFF4B942), alpha = alpha, gloss = 0.48f)
        gateBuf.flush(this)

        // Warm pillar lantern halos during Golden Hour
        for (lx in listOf(x + 0.16f, x + 0.84f)) {
            val lPos = IsoMath.worldToScreen(lx, y + 0.70f, 1.48f, camera, size.width, size.height)
            if (goldenHour && alpha > 0.85f) {
                drawCircle(Color(0x48FBBF24), radius = 15f * z, center = lPos)
            }
            drawCircle(Color(0xFFFEF08A).copy(alpha = alpha), radius = 2.8f * z, center = lPos)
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
                // Sculpted 3D round dressed-stone park dog drinking fountain with curved chrome bubbler
                val cx = x0 + 0.5f
                val cy = y0 + 0.5f
                val rimCol = if (tier >= 4) Color(0xFFF5EFE6) else Color(0xFFCBD5E1)
                val waterBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                waterBuf.addCylinder(cx, cy, 0f, 0.44f, 0.42f, 0.10f, 14, Color(0xFF94A3B8), topColor = rimCol, alpha = alpha, strokeAlpha = 0.03f, gloss = 0.18f, material = SurfaceMaterial.STONE)
                waterBuf.addCylinder(cx, cy, 0.09f, 0.34f, 0.36f, 0.18f, 14, rimCol, topColor = Color(0xFFE2E8F0), alpha = alpha, strokeAlpha = 0.03f, gloss = 0.24f, material = SurfaceMaterial.STONE)
                waterBuf.addTorus(cx, cy, 0.26f, 0.32f, 0.055f, 16, 7, rimCol, topColor = Color(0xFFF8FAFC), alpha = alpha, gloss = 0.28f)
                waterBuf.addCylinder(cx, cy, 0.21f, 0.29f, 0.29f, 0.05f, 14, Color(0xFF0284C7), topColor = Color(0xFF38BDF8), yawOffset = elapsedSec * 0.2f, alpha = alpha, gloss = 0.44f, material = SurfaceMaterial.WATER)
                if (tier >= 2) {
                    val spoutPts = listOf(
                        LowPoly3D.Vec3(cx - 0.24f, cy, 0.25f),
                        LowPoly3D.Vec3(cx - 0.22f, cy, 0.48f),
                        LowPoly3D.Vec3(cx - 0.12f, cy, 0.56f),
                        LowPoly3D.Vec3(cx - 0.03f, cy, 0.51f)
                    )
                    waterBuf.addSweptTube(spoutPts, 0.028f, 6, Color(0xFFE2E8F0), alpha = alpha, gloss = 0.52f)
                    if (!s.isBroken && alpha > 0.9f) {
                        val jetPts = (0..6).map { i ->
                            val t = i / 6f
                            val jz = 0.50f - t * 0.24f + sin(t * PI).toFloat() * (0.08f + abs(sin(elapsedSec * 4.2f + s.x)) * 0.05f)
                            LowPoly3D.Vec3(cx - 0.03f + t * 0.08f, cy, jz)
                        }
                        waterBuf.addSweptTube(jetPts, 0.018f, 5, Color(0xFFBAE6FD), alpha = 0.80f * alpha, gloss = 0.48f)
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
                // Sculpted Real-Life Timber & Steel Dog Park A-Frame Agility Ramp + Running 3D Dogs!
                val peakH = 0.86f + tier * 0.09f
                val primary = when (tier) {
                    1 -> Color(0xFFD97706)
                    2 -> Color(0xFFE11D48)
                    3 -> Color(0xFF2563EB)
                    4 -> Color(0xFF7C3AED)
                    else -> Color(0xFF0EA5E9)
                }
                val rotSwap = h > w
                val length = maxOf(w, h)
                val span = minOf(w, h)
                fun pt(u: Float, v: Float): Pair<Float, Float> = if (rotSwap) (x0 + v) to (y0 + u) else (x0 + u) to (y0 + v)
                val rampBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)

                // Soft cedar woodchip safety mat underneath
                rampBuf.addBox(x0 + w * 0.5f, y0 + h * 0.5f, 0f, w - 0.08f, h - 0.08f, 0.05f, Color(0xFF6B4423), topColor = Color(0xFF8C5A34), alpha = alpha, strokeAlpha = 0.03f, material = SurfaceMaterial.WOOD)

                // Continuous sloped timber A-frame planks (two angled climbing slopes + rounded apex hinge)
                val rampV0 = 0.18f
                val rampV1 = span - 0.18f
                val halfLen = length * 0.5f
                val stepsPerSide = 6
                fun rampZAt(u: Float): Float {
                    val norm = (1f - abs(u - halfLen) / (halfLen - 0.12f)).coerceIn(0f, 1f)
                    return 0.06f + norm * (peakH - 0.06f)
                }
                for (seg in 0 until stepsPerSide * 2) {
                    val u0 = 0.12f + (seg.toFloat() / (stepsPerSide * 2)) * (length - 0.24f)
                    val u1 = 0.12f + ((seg + 1).toFloat() / (stepsPerSide * 2)) * (length - 0.24f)
                    val z0 = rampZAt(u0)
                    val z1 = rampZAt(u1)
                    val isContactZone = seg <= 1 || seg >= stepsPerSide * 2 - 2
                    val plankCol = if (isContactZone) Color(0xFFFACC15) else primary
                    val (a0x, a0y) = pt(u0, rampV0)
                    val (a1x, a1y) = pt(u0, rampV1)
                    val (b0x, b0y) = pt(u1, rampV0)
                    val (b1x, b1y) = pt(u1, rampV1)
                    // Top textured grip plank
                    rampBuf.addPoly(
                        listOf(
                            LowPoly3D.Vec3(a0x, a0y, z0),
                            LowPoly3D.Vec3(b0x, b0y, z1),
                            LowPoly3D.Vec3(b1x, b1y, z1),
                            LowPoly3D.Vec3(a1x, a1y, z0)
                        ),
                        baseColor = plankCol, alpha = alpha, cullBackFace = false, strokeAlpha = 0.04f, gloss = 0.16f, material = SurfaceMaterial.WOOD
                    )
                    // Side fascia rails
                    rampBuf.addPoly(
                        listOf(
                            LowPoly3D.Vec3(a0x, a0y, z0),
                            LowPoly3D.Vec3(a0x, a0y, (z0 - 0.09f).coerceAtLeast(0.03f)),
                            LowPoly3D.Vec3(b0x, b0y, (z1 - 0.09f).coerceAtLeast(0.03f)),
                            LowPoly3D.Vec3(b0x, b0y, z1)
                        ),
                        baseColor = Color(0xFF78350F), alpha = alpha, cullBackFace = false, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD
                    )
                    rampBuf.addPoly(
                        listOf(
                            LowPoly3D.Vec3(a1x, a1y, z0),
                            LowPoly3D.Vec3(b1x, b1y, z1),
                            LowPoly3D.Vec3(b1x, b1y, (z1 - 0.09f).coerceAtLeast(0.03f)),
                            LowPoly3D.Vec3(a1x, a1y, (z0 - 0.09f).coerceAtLeast(0.03f))
                        ),
                        baseColor = Color(0xFF78350F), alpha = alpha, cullBackFace = false, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD
                    )
                    // Raised anti-slip grip cleats across ramp
                    val (cl0x, cl0y) = pt((u0 + u1) * 0.5f, rampV0 + 0.04f)
                    val (cl1x, cl1y) = pt((u0 + u1) * 0.5f, rampV1 - 0.04f)
                    val clZ = (z0 + z1) * 0.5f + 0.015f
                    rampBuf.addCapsule(cl0x, cl0y, clZ, cl1x, cl1y, clZ, 0.016f, 0.016f, 5, Color(0xFFFEF3C7), alpha = alpha, gloss = 0.14f)
                }

                // Galvanized steel A-frame support struts & apex hinge tube
                val (ap0x, ap0y) = pt(halfLen, rampV0)
                val (ap1x, ap1y) = pt(halfLen, rampV1)
                rampBuf.addCapsule(ap0x, ap0y, peakH - 0.02f, ap1x, ap1y, peakH - 0.02f, 0.038f, 0.038f, 7, Color(0xFFCBD5E1), alpha = alpha, gloss = 0.44f)
                for (sv in listOf(rampV0 + 0.04f, rampV1 - 0.04f)) {
                    val (legAx, legAy) = pt(halfLen, sv)
                    val (legBx, legBy) = pt(halfLen - 0.35f, sv)
                    val (legCx, legCy) = pt(halfLen + 0.35f, sv)
                    rampBuf.addCapsule(legAx, legAy, peakH - 0.04f, legBx, legBy, 0.04f, 0.028f, 0.028f, 6, Color(0xFF475569), alpha = alpha, gloss = 0.34f)
                    rampBuf.addCapsule(legAx, legAy, peakH - 0.04f, legCx, legCy, 0.04f, 0.028f, 0.028f, 6, Color(0xFF475569), alpha = alpha, gloss = 0.34f)
                }

                // Agility championship pennants on Tier 3+
                if (tier >= 3) {
                    val (flx, fly) = pt(halfLen, rampV0 - 0.04f)
                    rampBuf.addCylinder(flx, fly, 0.04f, 0.022f, 0.018f, peakH + 0.42f, 6, Color(0xFFE2E8F0), alpha = alpha, gloss = 0.42f)
                    val flt = sin(elapsedSec * 6f + s.x) * 0.06f
                    rampBuf.addPoly(
                        listOf(
                            LowPoly3D.Vec3(flx, fly, peakH + 0.44f),
                            LowPoly3D.Vec3(flx + 0.28f, fly + flt, peakH + 0.34f),
                            LowPoly3D.Vec3(flx, fly, peakH + 0.22f)
                        ),
                        baseColor = Color(0xFFF4B942), alpha = alpha, cullBackFace = false, strokeAlpha = 0f
                    )
                }

                // Active 3D dogs energetically RUNNING & BOUNDING over the A-frame (NOT sitting!)
                if (alpha > 0.9f && activeRiders.isNotEmpty()) {
                    for ((idx, rider) in activeRiders.take(3).withIndex()) {
                        val phase = (elapsedSec * 0.62f + idx * 0.34f + s.x * 0.13f) % 1f
                        val goingForward = phase < 0.5f
                        val prog = if (goingForward) phase * 2f else (1f - phase) * 2f
                        val u = 0.22f + prog * (length - 0.44f)
                        val (rx, ry) = pt(u, span * 0.5f + (idx - 1) * 0.08f)
                        val rz = rampZAt(u) + 0.02f + abs(sin(elapsedSec * 8.5f + idx)) * 0.05f
                        val uNext = (u + (if (goingForward) 0.12f else -0.12f)).coerceIn(0.12f, length - 0.12f)
                        val (nx, ny) = pt(uNext, span * 0.5f)
                        val yaw = kotlin.math.atan2((ny - ry).toDouble(), (nx - rx).toDouble()).toFloat()
                        addRiderTo3DBuffer(rampBuf, rider, rx, ry, rz, yaw, elapsedSec, scaleMul = 1.04f, isSitting = false, isMoving = true)
                    }
                }
                rampBuf.flush(this)
            }

            StructureType.WEAVE_POLES -> {
                // Sculpted 3D Competition Agility Weave Poles + 3D Slalom Running Dogs!
                val wpBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val rotSwap = h > w
                val length = maxOf(w, h)
                val span = minOf(w, h)
                fun pt(u: Float, v: Float): Pair<Float, Float> = if (rotSwap) (x0 + v) to (y0 + u) else (x0 + u) to (y0 + v)

                // Low beveled steel & stone base channel
                wpBuf.addBox(x0 + w * 0.5f, y0 + h * 0.5f, 0f, if (rotSwap) 0.24f else length - 0.16f, if (rotSwap) length - 0.16f else 0.24f, 0.08f, Color(0xFF94A3B8), topColor = Color(0xFFE2E8F0), alpha = alpha, strokeAlpha = 0.04f, gloss = 0.30f, material = SurfaceMaterial.STONE)
                val count = 4 + tier.coerceAtMost(2)
                for (i in 0 until count) {
                    val f = (i + 0.5f) / count
                    val u = 0.14f + f * (length - 0.28f)
                    val (px, py) = pt(u, span * 0.5f)
                    val sway = if (!s.isBroken) sin(elapsedSec * 3.4f + i * 0.9f) * 0.045f else 0f
                    val poleH = 0.92f + tier * 0.06f
                    val colA = if (i % 2 == 0) tierAccent else Color(0xFFF8FAFC)
                    val colB = if (i % 2 == 0) Color(0xFFF8FAFC) else tierAccent
                    wpBuf.addCylinder(px, py, 0.07f, 0.065f, 0.045f, 0.06f, 8, Color(0xFF334155), alpha = alpha, gloss = 0.34f)
                    wpBuf.addCapsule(px, py, 0.11f, px + sway * 0.5f, py + sway * 0.4f, poleH * 0.52f, 0.032f, 0.028f, 7, colA, alpha = alpha, gloss = 0.38f)
                    wpBuf.addCapsule(px + sway * 0.5f, py + sway * 0.4f, poleH * 0.52f, px + sway, py + sway * 0.8f, poleH, 0.028f, 0.024f, 7, colB, alpha = alpha, gloss = 0.38f)
                    wpBuf.addEllipsoid(px + sway, py + sway * 0.8f, poleH + 0.025f, 0.038f, 0.038f, 0.038f, 4, 6, Color(0xFFF4B942), alpha = alpha, gloss = 0.46f)
                }

                // Active 3D dogs weaving swiftly in slalom arcs through the poles (RUNNING!)
                if (alpha > 0.9f && activeRiders.isNotEmpty()) {
                    for ((idx, rider) in activeRiders.take(3).withIndex()) {
                        val phase = (elapsedSec * 0.58f + idx * 0.35f) % 1f
                        val forward = phase < 0.5f
                        val prog = if (forward) phase * 2f else (1f - phase) * 2f
                        val u = 0.16f + prog * (length - 0.32f)
                        val weave = sin(prog * count * PI).toFloat() * 0.28f
                        val (rx, ry) = pt(u, span * 0.5f + weave)
                        val progN = (prog + (if (forward) 0.04f else -0.04f)).coerceIn(0f, 1f)
                        val uN = 0.16f + progN * (length - 0.32f)
                        val weaveN = sin(progN * count * PI).toFloat() * 0.28f
                        val (nx, ny) = pt(uN, span * 0.5f + weaveN)
                        val yaw = kotlin.math.atan2((ny - ry).toDouble(), (nx - rx).toDouble()).toFloat()
                        addRiderTo3DBuffer(wpBuf, rider, rx, ry, 0.04f, yaw, elapsedSec, scaleMul = 1.04f, isSitting = false, isMoving = true)
                    }
                }
                wpBuf.flush(this)
            }

            StructureType.BALL_LAUNCHER -> {
                // Sculpted 3D Automatic Tennis Ball Launcher + 3D Bounding Fetch Dogs!
                val blBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + 0.5f
                val cy = y0 + 0.5f
                val (fdx, fdy) = IsoMath.facingVector(s.rotation)
                val yawFace = kotlin.math.atan2(fdy.toDouble(), fdx.toDouble()).toFloat()
                val bodyH = 0.52f + tier * 0.07f

                // Round stone base + sculpted cylindrical enamel turret + angled launch cannon + hopper funnel
                blBuf.addCylinder(cx, cy, 0f, 0.38f, 0.34f, 0.10f, 12, Color(0xFF475569), topColor = Color(0xFF64748B), alpha = alpha, material = SurfaceMaterial.STONE)
                blBuf.addCylinder(cx, cy, 0.10f, 0.26f, 0.23f, bodyH, 12, Color(0xFF1E293B), topColor = tierAccent, alpha = alpha, gloss = 0.34f)
                blBuf.addTorus(cx, cy, 0.10f + bodyH, 0.23f, 0.045f, 12, 6, tierAccent, topColor = Color(0xFFF8FAFC), alpha = alpha, gloss = 0.42f)
                // Hopper tennis balls nestled inside
                blBuf.addEllipsoid(cx - 0.06f, cy - 0.04f, 0.10f + bodyH + 0.03f, 0.065f, 0.065f, 0.065f, 4, 6, Color(0xFFBEF264), alpha = alpha, gloss = 0.20f)
                blBuf.addEllipsoid(cx + 0.07f, cy + 0.03f, 0.10f + bodyH + 0.04f, 0.065f, 0.065f, 0.065f, 4, 6, Color(0xFFD9F99D), alpha = alpha, gloss = 0.20f)
                // Angled tubular steel launch barrel
                blBuf.addCapsule(cx, cy, 0.28f + tier * 0.04f, cx + fdx * 0.42f, cy + fdy * 0.42f, 0.56f + tier * 0.05f, 0.075f, 0.062f, 8, Color(0xFF94A3B8), alpha = alpha, gloss = 0.48f)

                // Launched glowing tennis ball arcing in true 3D
                if (!s.isBroken && alpha > 0.9f) {
                    val phase = (elapsedSec * 1.35f + s.x * 0.7f) % 1f
                    val bx = cx + fdx * (0.42f + phase * 1.35f)
                    val by = cy + fdy * (0.42f + phase * 1.35f)
                    val bz = 0.58f + sin(phase * PI).toFloat() * 1.15f
                    blBuf.addEllipsoid(bx, by, bz, 0.068f, 0.068f, 0.068f, 4, 6, Color(0xFFD9F99D), alpha = alpha, gloss = 0.26f)
                }

                // Active 3D dogs leaping & running excitedly to catch the tennis ball!
                if (alpha > 0.9f && activeRiders.isNotEmpty()) {
                    for ((idx, rider) in activeRiders.take(2).withIndex()) {
                        val leap = abs(sin(elapsedSec * 5.8f + idx * 1.7f)) * 0.22f
                        val chase = sin(elapsedSec * 2.8f + idx * 2.1f) * 0.24f
                        val rx = cx + fdx * (0.62f + chase) - fdy * (idx * 0.22f - 0.10f)
                        val ry = cy + fdy * (0.62f + chase) + fdx * (idx * 0.22f - 0.10f)
                        addRiderTo3DBuffer(blBuf, rider, rx, ry, 0.02f + leap, yawFace + PI.toFloat(), elapsedSec, scaleMul = 1.05f, isSitting = false, isMoving = true)
                    }
                }
                blBuf.flush(this)
            }

            StructureType.SPLASH_PAD -> {
                // Sculpted Circular Dressed-Stone Splash Pad with Sparkling Caustic Water & 3D Parabolic Spray Jets!
                val spBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                val outerR = min(w, h) * 0.48f
                val poolR = outerR - 0.14f
                val rimColor = if (tier >= 4) Color(0xFFF5EFE6) else Color(0xFFCBD5E1)

                // Circular dressed-stone coping rim + rolled bullnose torus lip + photographic caustic water
                spBuf.addCylinder(cx, cy, 0f, outerR, outerR, 0.18f, 18, Color(0xFF94A3B8), topColor = rimColor, alpha = alpha, strokeAlpha = 0.03f, material = SurfaceMaterial.STONE)
                spBuf.addTorus(cx, cy, 0.19f, outerR - 0.05f, 0.06f, 18, 7, rimColor, topColor = Color(0xFFF8FAFC), alpha = alpha, gloss = 0.26f)
                spBuf.addCylinder(cx, cy, 0.14f, poolR, poolR, 0.07f, 18, Color(0xFF0284C7), topColor = Color(0xFF38BDF8), yawOffset = elapsedSec * 0.15f, alpha = 0.94f * alpha, gloss = 0.48f, material = SurfaceMaterial.WATER)

                // Sculpted tiered central fountain column + brass spray ring
                val obeliskH = 0.54f + tier * 0.12f
                spBuf.addCylinder(cx, cy, 0.19f, 0.22f, 0.14f, obeliskH * 0.55f, 12, rimColor, topColor = Color(0xFFE2E8F0), alpha = alpha, material = SurfaceMaterial.STONE)
                spBuf.addTorus(cx, cy, 0.19f + obeliskH * 0.55f, 0.20f, 0.042f, 12, 6, tierAccent, topColor = Color(0xFFF8FAFC), alpha = alpha, gloss = 0.42f)
                spBuf.addCylinder(cx, cy, 0.19f + obeliskH * 0.55f, 0.12f, 0.07f, obeliskH * 0.45f, 10, tierAccent, topColor = Color(0xFFE0F2FE), alpha = alpha, gloss = 0.42f)

                // 4 smooth 3D parabolic water spray arcs arching from rim jets toward center
                if (!s.isBroken && alpha > 0.9f) {
                    for (ji in 0 until 4) {
                        val ang = ji * (PI.toFloat() * 0.5f) + 0.785f
                        val jx0 = cx + cos(ang) * (poolR * 0.84f)
                        val jy0 = cy + sin(ang) * (poolR * 0.84f)
                        val pulse = 0.52f + 0.18f * sin(elapsedSec * 5f + ji)
                        val arcPts = (0..7).map { k ->
                            val t = k / 7f
                            val ax = jx0 + (cx - jx0) * t * 0.78f
                            val ay = jy0 + (cy - jy0) * t * 0.78f
                            val az = 0.22f + sin(t * PI).toFloat() * pulse
                            LowPoly3D.Vec3(ax, ay, az)
                        }
                        spBuf.addSweptTube(arcPts, 0.020f, 5, Color(0xFFE0F2FE), alpha = 0.80f * alpha, gloss = 0.52f)
                    }
                }

                // Active 3D dogs splashing & running joyously around the pool (RUNNING!)
                if (alpha > 0.9f && activeRiders.isNotEmpty()) {
                    val count = activeRiders.take(4).size
                    for ((idx, rider) in activeRiders.take(4).withIndex()) {
                        val ang = elapsedSec * 1.15f + idx * (2f * PI.toFloat() / count.coerceAtLeast(1))
                        val rx = cx + cos(ang) * (poolR * 0.56f)
                        val ry = cy + sin(ang) * (poolR * 0.56f)
                        val leap = abs(sin(elapsedSec * 6.5f + idx * 1.4f)) * 0.14f
                        addRiderTo3DBuffer(spBuf, rider, rx, ry, 0.21f + leap, ang + PI.toFloat() * 0.5f, elapsedSec, scaleMul = 1.05f, isSitting = false, isMoving = true)
                    }
                }
                spBuf.flush(this)

                // Concentric water shimmer ripples
                val center = IsoMath.worldToScreen(cx, cy, 0.22f, camera, size.width, size.height)
                for (waveIdx in 0..1) {
                    val rWave = ((elapsedSec * 0.85f + waveIdx * 0.5f) % 1f)
                    drawOval(
                        color = Color(0xFFBAE6FD).copy(alpha = (1f - rWave) * 0.72f * alpha),
                        topLeft = Offset(center.x - (9f + rWave * 28f) * z, center.y - (4.5f + rWave * 14f) * z),
                        size = Size((18f + rWave * 56f) * z, (9f + rWave * 28f) * z),
                        style = Stroke(1.7f * z)
                    )
                }
            }

            StructureType.BENCH -> {
                // Sculpted Real-Life Cedar-Slat & Cast-Iron Park Bench (+ Market Umbrella at Tier 2+)
                val bBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + 0.5f
                val cy = y0 + 0.5f
                val cedar = Color(0xFFB8763C)
                val cedarHi = Color(0xFFD49354)
                val iron = Color(0xFF1F2937)

                // 3 contoured seat slats + 2 angled backrest slats in real wood texture
                for (si in 0..2) {
                    bBuf.addBox(cx, y0 + 0.36f + si * 0.13f, 0.20f, 0.72f, 0.10f, 0.045f, cedar, topColor = cedarHi, alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD)
                }
                for (bi in 0..1) {
                    bBuf.addBox(cx, y0 + 0.27f - bi * 0.03f, 0.34f + bi * 0.13f, 0.72f, 0.055f, 0.095f, cedar, tiltPitchRad = -0.22f, topColor = cedarHi, alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD)
                }
                // Curved wrought-iron side frames & armrests
                for (sx in listOf(x0 + 0.18f, x0 + 0.82f)) {
                    bBuf.addCapsule(sx, y0 + 0.32f, 0f, sx, y0 + 0.32f, 0.24f, 0.024f, 0.024f, 5, iron, alpha = alpha, gloss = 0.34f)
                    bBuf.addCapsule(sx, y0 + 0.66f, 0f, sx, y0 + 0.66f, 0.24f, 0.024f, 0.024f, 5, iron, alpha = alpha, gloss = 0.34f)
                    val armPts = listOf(
                        LowPoly3D.Vec3(sx, y0 + 0.26f, 0.52f),
                        LowPoly3D.Vec3(sx, y0 + 0.34f, 0.36f),
                        LowPoly3D.Vec3(sx, y0 + 0.62f, 0.34f),
                        LowPoly3D.Vec3(sx, y0 + 0.66f, 0.22f)
                    )
                    bBuf.addSweptTube(armPts, 0.022f, 5, iron, alpha = alpha, gloss = 0.36f)
                }
                if (tier >= 2) {
                    val roofH = if (tier >= 4) 1.24f else 1.06f
                    bBuf.addCylinder(cx, cy, 0.20f, 0.032f, 0.028f, roofH - 0.14f, 8, Color(0xFF78350F), alpha = alpha, material = SurfaceMaterial.WOOD)
                    bBuf.addCone(cx, cy, roofH, 0.56f, 0.28f, 10, tierAccent, Color(0xFFFBF7EE), alpha = alpha, strokeAlpha = 0.04f, gloss = 0.20f)
                    bBuf.addEllipsoid(cx, cy, roofH + 0.29f, 0.045f, 0.045f, 0.045f, 4, 6, Color(0xFFF4B942), alpha = alpha, gloss = 0.45f)
                }
                bBuf.flush(this)
                if (tier >= 2 && goldenHour && alpha > 0.9f) {
                    val roofH = if (tier >= 4) 1.24f else 1.06f
                    val lamp = IsoMath.worldToScreen(cx, cy, roofH - 0.05f, camera, size.width, size.height)
                    drawCircle(Color(0x40FBBF24), radius = 14f * z, center = lamp)
                    drawCircle(Color(0xFFFEF08A), radius = 2.6f * z, center = lamp)
                }
            }

            StructureType.WASTE_STATION -> {
                // Sculpted 3D Cylindrical Park Waste Receptacle & Bag Dispenser Post
                val wBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + 0.5f
                val cy = y0 + 0.5f
                val binH = 0.62f + tier * 0.05f
                wBuf.addCylinder(cx - 0.10f, cy, 0f, 0.22f, 0.24f, binH, 12, Color(0xFF166534), topColor = Color(0xFF15803D), alpha = alpha, gloss = 0.26f)
                wBuf.addEllipsoid(cx - 0.10f, cy, binH, 0.24f, 0.24f, 0.16f, 5, 10, tierAccent, alpha = alpha, gloss = 0.34f)
                // Timber bag-dispenser post next to bin
                wBuf.addCylinder(cx + 0.22f, cy, 0f, 0.042f, 0.038f, binH + 0.34f, 7, Color(0xFF78350F), alpha = alpha, material = SurfaceMaterial.WOOD)
                wBuf.addBox(cx + 0.22f, cy, binH + 0.02f, 0.16f, 0.12f, 0.24f, Color(0xFF15803D), topColor = Color(0xFF4ADE80), alpha = alpha, strokeAlpha = 0.05f)
                wBuf.flush(this)
            }

            StructureType.TREAT_STAND -> {
                // Sculpted 3D Artisanal Cedar Treat Kiosk with Glass Biscuit Jars & Curved Striped Awning
                val tBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + 0.5f
                val cy = y0 + 0.5f
                tBuf.addBox(cx, cy, 0f, 0.80f, 0.80f, 0.72f, Color(0xFFB46930), topColor = Color(0xFFFDE68A), alpha = alpha, strokeAlpha = 0.05f, material = SurfaceMaterial.WOOD)
                // Glass biscuit jars on counter
                tBuf.addCylinder(x0 + 0.34f, y0 + 0.54f, 0.72f, 0.08f, 0.08f, 0.16f, 8, Color(0xFFD97706), topColor = Color(0xFFF8FAFC), alpha = alpha, gloss = 0.44f)
                tBuf.addCylinder(x0 + 0.66f, y0 + 0.54f, 0.72f, 0.08f, 0.08f, 0.16f, 8, Color(0xFFEC4899), topColor = Color(0xFFF8FAFC), alpha = alpha, gloss = 0.44f)
                for ((px, py) in listOf(0.14f to 0.14f, 0.86f to 0.14f, 0.14f to 0.86f, 0.86f to 0.86f)) {
                    tBuf.addCylinder(x0 + px, y0 + py, 0.72f, 0.032f, 0.028f, 0.42f, 6, Color(0xFF78350F), alpha = alpha, material = SurfaceMaterial.WOOD)
                }
                // Scalloped red & cream pitched fabric canopy (10-sided smooth tent, zero blocky boxes!)
                tBuf.addTorus(cx, cy, 1.14f, 0.50f, 0.045f, 12, 6, Color(0xFFFEF3C7), alpha = alpha, gloss = 0.18f)
                tBuf.addCone(cx, cy, 1.14f, 0.58f, 0.34f + tier * 0.05f, 10, Color(0xFFEF4444), Color(0xFFFDF8EE), alpha = alpha, strokeAlpha = 0.03f, gloss = 0.18f)
                tBuf.addEllipsoid(cx, cy, 1.48f + tier * 0.05f, 0.06f, 0.06f, 0.06f, 4, 6, Color(0xFFF4B942), alpha = alpha, gloss = 0.46f)
                tBuf.flush(this)
                if (goldenHour && alpha > 0.9f) {
                    val glow = IsoMath.worldToScreen(cx, cy, 1.0f, camera, size.width, size.height)
                    drawCircle(Color(0x3AFBBF24), radius = 16f * z, center = glow)
                }
            }

            StructureType.COFFEE_CART -> {
                // Sculpted 3D Artisanal Cedar Espresso Cart with Spoked Wheels, Curved Striped Canopy & 3D Porcelain Mug Topper
                val cBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                cBuf.addBox(cx, cy, 0.08f, w - 0.18f, h - 0.24f, 0.70f, Color(0xFF8C5327), topColor = Color(0xFFD6A068), alpha = alpha, strokeAlpha = 0.05f, material = SurfaceMaterial.WOOD)
                // Chrome espresso machine + boiler dome
                cBuf.addBox(x0 + 0.46f, cy, 0.78f, 0.38f, 0.34f, 0.24f, Color(0xFF94A3B8), topColor = Color(0xFFE2E8F0), alpha = alpha, gloss = 0.52f)
                cBuf.addCylinder(x0 + 0.46f, cy, 1.00f, 0.09f, 0.07f, 0.10f, 8, Color(0xFFF4B942), alpha = alpha, gloss = 0.56f)
                for ((px, py) in listOf(0.14f to 0.18f, (w - 0.14f) to 0.18f, 0.14f to (h - 0.18f), (w - 0.14f) to (h - 0.18f))) {
                    cBuf.addCylinder(x0 + px, y0 + py, 0.78f, 0.032f, 0.028f, 0.44f, 6, Color(0xFF451A03), alpha = alpha, material = SurfaceMaterial.WOOD)
                }
                // Arched barrel-vault forest-green & cream café awning (zero blocky bricks!)
                val stripeCount = 6
                val sw = (w - 0.08f) / stripeCount
                for (si in 0 until stripeCount) {
                    val u0 = x0 + 0.04f + si * sw
                    val u1 = u0 + sw
                    val col = if (si % 2 == 0) Color(0xFF1F6F4A) else Color(0xFFF3EFE6)
                    for (ay in 0 until 6) {
                        val t0 = ay / 6f
                        val t1 = (ay + 1) / 6f
                        val vy0 = y0 + 0.06f + t0 * (h - 0.12f)
                        val vy1 = y0 + 0.06f + t1 * (h - 0.12f)
                        val vz0 = 1.20f + sin(t0 * PI).toFloat() * (0.28f + tier * 0.04f)
                        val vz1 = 1.20f + sin(t1 * PI).toFloat() * (0.28f + tier * 0.04f)
                        cBuf.addPoly(
                            listOf(
                                LowPoly3D.Vec3(u0, vy0, vz0),
                                LowPoly3D.Vec3(u1, vy0, vz0),
                                LowPoly3D.Vec3(u1, vy1, vz1),
                                LowPoly3D.Vec3(u0, vy1, vz1)
                            ),
                            baseColor = col, alpha = alpha, cullBackFace = false, strokeAlpha = 0.02f, gloss = 0.16f
                        )
                    }
                }
                // Sculpted 3D porcelain coffee cup topper
                val cupBaseZ = 1.48f + tier * 0.04f
                cBuf.addCylinder(cx, cy, cupBaseZ, 0.13f, 0.16f, 0.22f, 12, Color(0xFFFBF7EE), topColor = Color(0xFF6B3E1E), alpha = alpha, gloss = 0.36f)
                cBuf.flush(this)

                if (!s.isBroken && alpha > 0.9f) {
                    for (si in 0..2) {
                        val sp = (elapsedSec * 0.75f + si * 0.33f) % 1f
                        val sPos = IsoMath.worldToScreen(
                            cx + sin(elapsedSec * 2.5f + si) * 0.08f,
                            cy,
                            cupBaseZ + 0.26f + sp * 0.48f,
                            camera, size.width, size.height
                        )
                        drawCircle(Color(0xFFFFFFFF).copy(alpha = (1f - sp) * 0.56f), radius = (2.2f + sp * 2.9f) * z, center = sPos)
                    }
                }
            }

            StructureType.DOG_WASH -> {
                // Sculpted 3D Fiberglass Dog Spa Tub with Rolled Rim, Sparkling Water, Arched Chrome Sprayer & Curved Glass Canopy
                val dBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                val rx = w * 0.42f
                val ry = h * 0.38f

                // Stone spa tile plinth + rounded molded porcelain tub + rolled torus rim + caustic spa water
                dBuf.addBox(cx, cy, 0f, w - 0.08f, h - 0.08f, 0.10f, Color(0xFFCBD5E1), topColor = Color(0xFFF1F5F9), alpha = alpha, strokeAlpha = 0.03f, material = SurfaceMaterial.STONE)
                dBuf.addCylinder(cx, cy, 0.10f, min(rx, ry), min(rx, ry) * 1.04f, 0.54f, 16, Color(0xFFBAE6FD), topColor = Color(0xFFE0F2FE), alpha = alpha, gloss = 0.40f)
                dBuf.addTorus(cx, cy, 0.64f, min(rx, ry) * 0.98f, 0.065f, 16, 7, Color(0xFFE0F2FE), topColor = Color(0xFFFFFFFF), alpha = alpha, gloss = 0.48f)
                dBuf.addCylinder(cx, cy, 0.54f, min(rx, ry) * 0.88f, min(rx, ry) * 0.88f, 0.08f, 14, Color(0xFF0284C7), topColor = Color(0xFF38BDF8), alpha = 0.90f * alpha, gloss = 0.48f, material = SurfaceMaterial.WATER)

                // Arched chrome overhead hose & showerhead
                val hosePts = (0..8).map { i ->
                    val t = i / 8f
                    val hx = cx - rx * 0.72f + t * rx * 0.72f
                    val hz = 0.64f + sin(t * PI * 0.82).toFloat() * 0.74f
                    LowPoly3D.Vec3(hx, cy, hz)
                }
                dBuf.addSweptTube(hosePts, 0.028f, 6, Color(0xFFE2E8F0), alpha = alpha, gloss = 0.58f)
                dBuf.addCone(cx, cy, 1.04f, 0.10f, 0.10f, 8, Color(0xFFCBD5E1), alpha = alpha, gloss = 0.54f)

                // Curved spa canopy on corner chrome posts
                for ((px, py) in listOf(0.14f to 0.14f, (w - 0.14f) to 0.14f, 0.14f to (h - 0.14f), (w - 0.14f) to (h - 0.14f))) {
                    dBuf.addCylinder(x0 + px, y0 + py, 0.10f, 0.032f, 0.030f, 1.16f, 6, Color(0xFF94A3B8), alpha = alpha, gloss = 0.46f)
                }
                dBuf.addCone(cx, cy, 1.24f, min(w, h) * 0.54f, 0.28f + tier * 0.05f, 12, Color(0xFF0284C7), Color(0xFF38BDF8), alpha = alpha, strokeAlpha = 0.02f, gloss = 0.32f)
                dBuf.flush(this)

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

                // 1. Textured woodchip safety bed + real cedar timber landscape edging
                slideBuf.addBox(x0 + w * 0.5f, y0 + h * 0.5f, 0f, w - 0.06f, h - 0.06f, 0.085f, Color(0xFF5A3B24), topColor = Color(0xFF704A2E), alpha = alpha, strokeAlpha = 0.03f, material = SurfaceMaterial.WOOD)
                val (cn0x, cn0y) = pt(length * 0.5f, 0.06f)
                val (cn1x, cn1y) = pt(length * 0.5f, span - 0.06f)
                val (cw0x, cw0y) = pt(0.06f, span * 0.5f)
                val (ce0x, ce0y) = pt(length - 0.06f, span * 0.5f)
                slideBuf.addBox(cn0x, cn0y, 0f, if (rotSwap) 0.08f else length - 0.04f, if (rotSwap) length - 0.04f else 0.08f, 0.11f, Color(0xFF8C5A34), alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD)
                slideBuf.addBox(cn1x, cn1y, 0f, if (rotSwap) 0.08f else length - 0.04f, if (rotSwap) length - 0.04f else 0.08f, 0.11f, Color(0xFF8C5A34), alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD)
                slideBuf.addBox(cw0x, cw0y, 0f, if (rotSwap) span - 0.04f else 0.08f, if (rotSwap) 0.08f else span - 0.04f, 0.11f, Color(0xFF8C5A34), alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD)
                slideBuf.addBox(ce0x, ce0y, 0f, if (rotSwap) span - 0.04f else 0.08f, if (rotSwap) 0.08f else span - 0.04f, 0.11f, Color(0xFF8C5A34), alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD)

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

                // 9. Real 3D visiting dogs SITTING happily as they slide down the sculpted S-wave U-trough!
                if (!s.isBroken && alpha > 0.9f && activeRiders.isNotEmpty()) {
                    val riders = activeRiders.take(4)
                    riders.forEachIndexed { idx, rider ->
                        val f = (elapsedSec * 0.42f + idx * (1f / riders.size) + s.x * 0.17f) % 1f
                        val (rx, ry, rz) = slidePoint(f)
                        val (nx, ny, _) = slidePoint((f + 0.04f).coerceAtMost(1f))
                        val yaw = kotlin.math.atan2((ny - ry).toDouble(), (nx - rx).toDouble()).toFloat()
                        addRiderTo3DBuffer(slideBuf, rider, rx, ry, rz + 0.03f, yaw, elapsedSec, scaleMul = 1.10f, isSitting = true, isMoving = false)
                    }
                }
                slideBuf.flush(this)
            }

            StructureType.BARK_CAROUSEL -> {
                // Sculpted Grand Circular Bark Carousel (3x3): 18-seg cedar deck, brass trim torus,
                // contoured curved fiberglass dog seats (zero boxes!), 18-seg striped canopy & SITTING 3D dogs!
                val carBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val deckH = 0.28f
                val canopyBottom = 1.98f
                val canopyTop = 2.74f + tier * 0.07f
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                val deckR = min(w, h) * 0.47f
                val orbitR = min(w, h) * 0.34f
                val spinAngle = if (!s.isBroken) elapsedSec * 1.10f + s.x else 0f

                // Smooth 18-sided circular cedar turntable deck + brass curb molding
                carBuf.addCylinder(cx, cy, 0f, deckR, deckR * 0.99f, deckH, 18, Color(0xFFB46B2E), Color(0xFFE0B47B), yawOffset = spinAngle * 0.5f, alpha = alpha, strokeAlpha = 0.02f, gloss = 0.22f, material = SurfaceMaterial.WOOD)
                carBuf.addTorus(cx, cy, deckH, deckR * 0.96f, 0.045f, 18, 6, Color(0xFFF4B942), topColor = Color(0xFFFEF08A), alpha = alpha, gloss = 0.48f)
                carBuf.addCylinder(cx, cy, deckH, deckR * 0.76f, deckR * 0.76f, 0.025f, 18, Color(0xFFDC2626), Color(0xFFEF4444), yawOffset = spinAngle * 0.5f, alpha = alpha, strokeAlpha = 0f)
                // Turned gilded central brass column
                carBuf.addCylinder(cx, cy, deckH, 0.26f, 0.20f, canopyBottom - deckH, 14, Color(0xFFD97706), Color(0xFFF4B942), yawOffset = spinAngle, alpha = alpha, strokeAlpha = 0f, gloss = 0.48f)
                carBuf.addTorus(cx, cy, deckH + 0.14f, 0.26f, 0.055f, 14, 6, Color(0xFFF4B942), alpha = alpha, gloss = 0.52f)
                carBuf.addTorus(cx, cy, canopyBottom - 0.12f, 0.22f, 0.055f, 14, 6, Color(0xFFF4B942), alpha = alpha, gloss = 0.52f)

                // 6 orbiting sculpted fiberglass carriage bucket seats on turned brass poles + SITTING 3D dogs!
                val seatColors = listOf(Color(0xFFEF4444), Color(0xFF38BDF8), Color(0xFF4ADE80), Color(0xFFA855F7), Color(0xFFF97316), Color(0xFFEC4899))
                for (i in 0 until 6) {
                    val ang = spinAngle + i * (2f * PI.toFloat() / 6f)
                    val sx = cx + cos(ang) * orbitR
                    val sy = cy + sin(ang) * orbitR
                    val bob = if (!s.isBroken) 0.15f * sin(elapsedSec * 3.4f + i * 1.1f) else 0f
                    val seatZ = deckH + 0.36f + bob
                    val seatYaw = ang + PI.toFloat() * 0.5f
                    val seatCol = seatColors[i % seatColors.size]
                    carBuf.addCylinder(sx, sy, deckH, 0.032f, 0.032f, canopyBottom - deckH, 7, Color(0xFFF4B942), alpha = alpha, strokeAlpha = 0f, gloss = 0.52f)
                    // Contoured rounded fiberglass bucket carriage + plush backrest shell
                    carBuf.addEllipsoid(sx, sy, seatZ + 0.05f, 0.24f, 0.18f, 0.09f, 5, 10, seatCol, yawRad = seatYaw, topColor = Color(0xFFFBF7EE), alpha = alpha, gloss = 0.38f)
                    carBuf.addTorus(sx, sy, seatZ + 0.08f, 0.19f, 0.042f, 12, 6, seatCol, topColor = Color(0xFFF8FAFC), alpha = alpha, gloss = 0.42f)
                    val bx = sx - cos(seatYaw) * 0.16f
                    val by = sy - sin(seatYaw) * 0.16f
                    carBuf.addEllipsoid(bx, by, seatZ + 0.17f, 0.08f, 0.16f, 0.14f, 4, 8, seatCol, yawRad = seatYaw, alpha = alpha, gloss = 0.38f)
                    val rider = activeRiders.getOrNull(i)
                    if (alpha > 0.9f && rider != null) {
                        addRiderTo3DBuffer(carBuf, rider, sx + cos(seatYaw) * 0.02f, sy + sin(seatYaw) * 0.02f, seatZ + 0.09f, seatYaw, elapsedSec, scaleMul = 1.12f, isSitting = true, isMoving = false)
                    }
                }

                // Smooth 18-sided scalloped striped circus canopy + golden crown finial
                carBuf.addTorus(cx, cy, canopyBottom + 0.04f, deckR * 1.02f, 0.065f, 18, 7, Color(0xFFDC2626), topColor = Color(0xFFF4B942), alpha = alpha, gloss = 0.36f)
                carBuf.addCylinder(cx, cy, canopyBottom, deckR * 1.03f, deckR * 1.03f, 0.14f, 18, Color(0xFFDC2626), Color(0xFFFEF3C7), yawOffset = spinAngle * 0.25f, alpha = alpha, strokeAlpha = 0f, gloss = 0.24f)
                carBuf.addCone(cx, cy, canopyBottom + 0.14f, deckR * 1.04f, canopyTop - canopyBottom - 0.14f, 18, Color(0xFFEF4444), Color(0xFFFBF7EE), yawOffset = spinAngle * 0.25f, alpha = alpha, strokeAlpha = 0f, gloss = 0.22f)
                carBuf.addCylinder(cx, cy, canopyTop, 0.05f, 0.02f, 0.34f, 8, Color(0xFFF4B942), Color(0xFFFEF08A), alpha = alpha, gloss = 0.54f)
                carBuf.addEllipsoid(cx, cy, canopyTop + 0.34f, 0.08f, 0.08f, 0.08f, 4, 7, Color(0xFFF4B942), alpha = alpha, gloss = 0.56f)
                carBuf.flush(this)

                // Warm carnival festoon string lights around canopy edge
                if (alpha > 0.9f) {
                    val lightAlpha = if (goldenHour) 0.98f else 0.84f
                    val bulbPts = ArrayList<Pair<Offset, Float>>(12)
                    for (i in 0 until 12) {
                        val a = spinAngle * 0.25f + (i / 12f) * (2f * PI.toFloat())
                        val lx = cx + cos(a) * (deckR * 1.04f)
                        val ly = cy + sin(a) * (deckR * 1.04f)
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
                // Sculpted Photorealistic 3D Splash Flume (3x2): stone lagoon + caustic water,
                // cedar launch tower, continuous swept fiberglass U-trough water chute (ZERO boxes!),
                // inflatable yellow torus inner-tube rafts & SITTING 3D dogs!
                val flumeBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val poolRim = if (tier >= 4) Color(0xFFF5EFE6) else Color(0xFFCBD5E1)
                flumeBuf.addBox(x0 + w * 0.5f, y0 + h * 0.5f, 0f, w - 0.10f, h - 0.10f, 0.24f, Color(0xFF94A3B8), topColor = poolRim, alpha = alpha, strokeAlpha = 0.03f, material = SurfaceMaterial.STONE)
                flumeBuf.addBox(x0 + w * 0.5f, y0 + h * 0.5f, 0.21f, w - 0.30f, h - 0.30f, 0.06f, Color(0xFF0284C7), topColor = Color(0xFF38BDF8), alpha = 0.94f * alpha, strokeAlpha = 0f, gloss = 0.48f, material = SurfaceMaterial.WATER)

                // Rustic cedar timber launch tower + pitched aqua pavilion roof
                val flumeH = 1.52f + tier * 0.09f
                flumeBuf.addBox(x0 + 0.54f, y0 + 0.52f, 0.24f, 0.76f, 0.72f, flumeH - 0.24f, Color(0xFF8C5327), topColor = Color(0xFFB8763C), alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.WOOD)
                flumeBuf.addCone(x0 + 0.54f, y0 + 0.52f, flumeH + 0.38f, 0.64f, 0.44f, 8, Color(0xFF0EA5E9), Color(0xFF7DD3FC), alpha = alpha, strokeAlpha = 0.02f, gloss = 0.28f)
                for ((px, py) in listOf(0.22f to 0.22f, 0.84f to 0.22f, 0.22f to 0.82f, 0.84f to 0.82f)) {
                    flumeBuf.addCylinder(x0 + px, y0 + py, flumeH, 0.042f, 0.038f, 0.40f, 7, Color(0xFF6B3E1E), alpha = alpha, material = SurfaceMaterial.WOOD)
                }

                fun flumePoint(f: Float): Triple<Float, Float, Float> {
                    val fx = x0 + 0.62f + f * (w - 1.16f) + sin(f * PI).toFloat() * 0.42f
                    val fy = y0 + 0.52f + f * (h - 0.98f) - sin(f * PI).toFloat() * 0.26f
                    val fz = 0.30f + (flumeH - 0.30f) * kotlin.math.exp(kotlin.math.ln((1f - f).coerceAtLeast(1e-4f)) * 1.38f)
                    return Triple(fx, fy, fz)
                }

                // Continuous sculpted swept U-trough aqua fiberglass water chute + cylindrical timber trestles
                flumeBuf.addSculptedSlideChute(::flumePoint, steps = 20, baseHalfW = 0.27f, baseWallH = 0.24f, color = Color(0xFF0EA5E9), alpha = alpha)
                for (ti in listOf(0.24f, 0.48f, 0.72f)) {
                    val (tx, ty, tz) = flumePoint(ti)
                    if (tz > 0.38f) {
                        flumeBuf.addCylinder(tx, ty, 0.22f, 0.052f, 0.044f, (tz - 0.26f).coerceAtLeast(0.08f), 8, Color(0xFF78350F), alpha = alpha, material = SurfaceMaterial.WOOD)
                    }
                }

                // Inflatable 3D Yellow Inner-Tube Rafts (addTorus!) carrying SITTING 3D dogs!
                val (endX, endY, _) = flumePoint(1f)
                if (!s.isBroken && alpha > 0.9f) {
                    if (activeRiders.isNotEmpty()) {
                        val riders = activeRiders.take(3)
                        riders.forEachIndexed { idx, rider ->
                            val f = (elapsedSec * 0.48f + idx * (1f / riders.size) + s.y * 0.19f) % 1f
                            val (rx, ry, rz) = flumePoint(f)
                            val (nx, ny, _) = flumePoint((f + 0.05f).coerceAtMost(1f))
                            val yaw = kotlin.math.atan2((ny - ry).toDouble(), (nx - rx).toDouble()).toFloat()
                            flumeBuf.addTorus(rx, ry, rz + 0.09f, 0.20f, 0.085f, 14, 7, Color(0xFFEAB308), topColor = Color(0xFFFEF08A), alpha = alpha, gloss = 0.44f)
                            flumeBuf.addCylinder(rx, ry, rz + 0.03f, 0.17f, 0.17f, 0.05f, 10, Color(0xFFCA8A04), alpha = alpha)
                            addRiderTo3DBuffer(flumeBuf, rider, rx, ry, rz + 0.07f, yaw, elapsedSec, scaleMul = 1.08f, isSitting = true, isMoving = false)
                        }
                    } else {
                        val bob = sin(elapsedSec * 2.5f) * 0.04f
                        flumeBuf.addTorus(endX, endY, 0.30f + bob, 0.20f, 0.085f, 14, 7, Color(0xFFEAB308), topColor = Color(0xFFFEF08A), alpha = alpha, gloss = 0.44f)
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
                // Sculpted Real-Life Grand Paw-Coaster (4x3): stone plaza, brick/cedar station,
                // TWIN CONTINUOUS TUBULAR STEEL RAILS (addSweptTube — zero blocky segments!),
                // tapered steel pylons, sculpted rounded coaster cars & SITTING 3D dogs!
                val coastBuf = LowPoly3D.SceneBuffer(camera, size.width, size.height, goldenHour)
                val cx = x0 + w * 0.5f
                val cy = y0 + h * 0.5f
                val rx = w * 0.40f
                val ry = h * 0.37f

                // Stone plaza deck + brick & timber boarding station house with pitched roof
                coastBuf.addBox(cx, cy, 0f, w - 0.10f, h - 0.10f, 0.15f, Color(0xFF64748B), topColor = Color(0xFF94A3B8), alpha = alpha, strokeAlpha = 0.03f, material = SurfaceMaterial.STONE)
                coastBuf.addBox(x0 + 0.58f, y0 + 0.48f, 0.15f, 0.86f, 0.66f, 0.62f, Color(0xFFC85A46), topColor = Color(0xFFFDE68A), alpha = alpha, strokeAlpha = 0.04f, material = SurfaceMaterial.BRICK)
                coastBuf.addCone(x0 + 0.58f, y0 + 0.48f, 0.77f, 0.66f, 0.38f, 4, tierAccent, Color(0xFFFBF7EE), yawOffset = 0.785f, alpha = alpha, strokeAlpha = 0.04f)

                val trackSteps = 32
                fun trackPointAtAngle(ang: Float): Triple<Float, Float, Float> {
                    val tx = cx + cos(ang) * rx
                    val ty = cy + sin(ang) * ry
                    val hillH = 0.56f + 0.66f * ((sin(ang * 2f) + 1f) * 0.5f) + tier * 0.07f
                    return Triple(tx, ty, hillH)
                }

                val railColor = when (tier) {
                    1 -> Color(0xFFEF4444)
                    2 -> Color(0xFFF97316)
                    3 -> Color(0xFF0EA5E9)
                    4 -> Color(0xFFA855F7)
                    else -> Color(0xFFF4B942)
                }

                // Compute smooth continuous inner/outer rail polylines + central steel spine tube
                val leftRailPts = ArrayList<LowPoly3D.Vec3>(trackSteps)
                val rightRailPts = ArrayList<LowPoly3D.Vec3>(trackSteps)
                val spinePts = ArrayList<LowPoly3D.Vec3>(trackSteps)
                for (i in 0 until trackSteps) {
                    val a = (i.toFloat() / trackSteps) * (2f * PI.toFloat())
                    val (ax, ay, az) = trackPointAtAngle(a)
                    val (nx, ny, _) = trackPointAtAngle(a + 0.05f)
                    val dx = nx - ax
                    val dy = ny - ay
                    val len = kotlin.math.hypot(dx.toDouble(), dy.toDouble()).toFloat().coerceAtLeast(1e-4f)
                    val latX = -dy / len
                    val latY = dx / len
                    leftRailPts.add(LowPoly3D.Vec3(ax - latX * 0.125f, ay - latY * 0.125f, az))
                    rightRailPts.add(LowPoly3D.Vec3(ax + latX * 0.125f, ay + latY * 0.125f, az))
                    spinePts.add(LowPoly3D.Vec3(ax, ay, az - 0.10f))

                    // Tapered steel support pylons & wooden crosstie sleepers
                    if (i % 4 == 0) {
                        coastBuf.addCylinder(ax, ay, 0.15f, 0.062f, 0.044f, (az - 0.24f).coerceAtLeast(0.10f), 8, Color(0xFF94A3B8), topColor = Color(0xFFE2E8F0), alpha = alpha, gloss = 0.42f)
                        coastBuf.addCylinder(ax, ay, 0.15f, 0.11f, 0.08f, 0.08f, 8, Color(0xFF475569), alpha = alpha, material = SurfaceMaterial.STONE)
                    }
                    if (i % 2 == 0) {
                        val yaw = kotlin.math.atan2(dy.toDouble(), dx.toDouble()).toFloat()
                        coastBuf.addBox(ax, ay, az - 0.08f, 0.07f, 0.30f, 0.045f, Color(0xFF78350F), yawRad = yaw, topColor = Color(0xFF9C6233), alpha = alpha, strokeAlpha = 0f, material = SurfaceMaterial.WOOD)
                    }
                }
                // Swept continuous tubular steel track rails & backbone spine
                coastBuf.addSweptTube(spinePts, 0.052f, 6, railColor, closed = true, alpha = alpha, gloss = 0.44f)
                coastBuf.addSweptTube(leftRailPts, 0.030f, 6, Color(0xFFF8FAFC), closed = true, alpha = alpha, gloss = 0.56f)
                coastBuf.addSweptTube(rightRailPts, 0.030f, 6, Color(0xFFF8FAFC), closed = true, alpha = alpha, gloss = 0.56f)

                // Sculpted Aerodynamic Rounded Paw-Coaster Cars carrying SITTING 3D dogs!
                if (!s.isBroken && alpha > 0.9f) {
                    val baseAng = (elapsedSec * 1.75f + s.x) % (2f * PI.toFloat())
                    val carColors = listOf(Color(0xFFF4B942), Color(0xFFEF4444), Color(0xFF38BDF8))
                    val trainCount = if (activeRiders.size > 3) 2 else 1
                    for (tIdx in 0 until trainCount) {
                        val tAng = baseAng + tIdx * PI.toFloat()
                        for (carIdx in 0 until 3) {
                            val ang = tAng - carIdx * 0.28f
                            val (tx, ty, tz) = trackPointAtAngle(ang)
                            val (nx, ny, _) = trackPointAtAngle(ang + 0.12f)
                            val yaw = kotlin.math.atan2((ny - ty).toDouble(), (nx - tx).toDouble()).toFloat()
                            val carCol = carColors[carIdx]
                            // Rounded fiberglass coaster nose/tub + dark interior cushion + glossy safety lap bar
                            coastBuf.addEllipsoid(tx, ty, tz + 0.12f, if (carIdx == 0) 0.29f else 0.24f, 0.19f, 0.11f, 5, 10, carCol, yawRad = yaw, topColor = carCol, alpha = alpha, gloss = 0.46f)
                            coastBuf.addEllipsoid(tx, ty, tz + 0.16f, 0.17f, 0.14f, 0.05f, 4, 8, Color(0xFF1E293B), yawRad = yaw, alpha = alpha, gloss = 0.18f)
                            val barX = tx + cos(yaw) * 0.10f
                            val barY = ty + sin(yaw) * 0.10f
                            val latX = -sin(yaw) * 0.14f
                            val latY = cos(yaw) * 0.14f
                            coastBuf.addCapsule(barX - latX, barY - latY, tz + 0.25f, barX + latX, barY + latY, tz + 0.25f, 0.020f, 0.020f, 5, Color(0xFFE2E8F0), alpha = alpha, gloss = 0.56f)
                            val rider = activeRiders.getOrNull(tIdx * 3 + carIdx)
                            if (rider != null) {
                                addRiderTo3DBuffer(coastBuf, rider, tx, ty, tz + 0.15f, yaw, elapsedSec, scaleMul = 1.08f, isSitting = true, isMoving = false)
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
