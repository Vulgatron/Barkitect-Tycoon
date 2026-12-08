package com.example.game.render

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import com.example.game.engine.IsoMath
import com.example.game.model.*
import com.example.game.render.StructureDrawers.drawEntranceGate
import com.example.game.render.StructureDrawers.drawFenceSegment
import com.example.game.render.StructureDrawers.drawStructure
import com.example.game.render.WeatherRenderer.drawWeatherEffects
import com.example.game.render.WeatherRenderer.drawWeatherSkyTint
import kotlin.math.abs
import kotlin.math.sin

data class GhostPreviewState(
    val hoverTile: GridCoord? = null,
    val hoverEdge: EdgeKey? = null,
    val dragTiles: List<GridCoord> = emptyList(),
    val dragEdges: List<EdgeKey> = emptyList(),
    val itemRotation: Int = 0,
    val isValid: Boolean = true
)

/**
 * Full-bleed 2.5D Isometric Canvas Renderer with smooth 360° camera rotation,
 * up to 4.0x close-up zoom, zoom-scaled foliage/path detail, expressive dogs & staff,
 * painter's algorithm depth sorting, Golden Hour lighting, and atmospheric shading.
 */
object IsoParkRenderer {

    private sealed class RenderItem(val depth: Float) {
        class FenceItem(val seg: FenceSegment, val rule: PaddockRule?, depth: Float) : RenderItem(depth)
        class StructureItem(val s: PlacedStructure, depth: Float) : RenderItem(depth)
        class EntranceItem(val tile: GridCoord, depth: Float) : RenderItem(depth)
        class LitterRenderItem(val item: LitterItem, depth: Float) : RenderItem(depth)
        class VisitorRenderItem(val v: VisitorPair, depth: Float, val ownerOnly: Boolean = false) : RenderItem(depth)
        class StaffRenderItem(val st: StaffEntity, depth: Float) : RenderItem(depth)
    }

    fun DrawScope.renderPark(
        franchise: FranchiseState,
        park: ParkState,
        activeTool: BuildTool,
        ghost: GhostPreviewState,
        selectedTarget: InspectorTarget?,
        showExpansionOverlay: Boolean
    ) {
        val theme = GameCatalog.parkThemes[park.parkId]!!
        val camera = park.camera
        val elapsed = franchise.totalElapsedSec
        val rotDeg = camera.rotationDegrees

        // 1. Sky Atmosphere Backdrop + Weather Sky Tint
        drawRect(
            brush = Brush.verticalGradient(
                colors = if (franchise.goldenHour) {
                    listOf(theme.skyGoldenTop, theme.skyGoldenBottom)
                } else {
                    listOf(theme.skyDayTop, theme.skyDayBottom)
                }
            )
        )
        drawWeatherSkyTint(park.weatherState.current)

        // 2. Render Locked Adjacent Expansion Plots
        drawLockedExpansionParcels(park, theme, camera, showExpansionOverlay)

        // 3. Render Owned Terrain Tiles + Grass Tufts, Wildflowers & Detailed 5-Tier Paths
        val paddockLookup = HashMap<GridCoord, PaddockRule>()
        for (p in park.paddocks) {
            for (t in p.tiles) paddockLookup[t] = p.rule
        }
        drawOwnedGroundAndPaths(park, theme, camera, paddockLookup, selectedTarget, elapsed)

        // 4. Build Depth-Sorted Render Queue (Painter's Algorithm for continuous 0°..360°!)
        val items = ArrayList<RenderItem>(
            park.fences.size + park.structures.size + park.visitors.size + park.staff.size + park.litter.size + 4
        )

        items.add(
            RenderItem.EntranceItem(
                park.entranceTile,
                IsoMath.depthKey(park.entranceTile.x + 0.5f, park.entranceTile.y + 0.7f, rotDeg)
            )
        )

        val gateRuleMap = HashMap<EdgeKey, PaddockRule>()
        for (p in park.paddocks) {
            for (g in p.gateEdges) gateRuleMap[g] = p.rule
        }
        for (seg in park.fences.values) {
            val (ptA, ptB) = IsoMath.edgeEndpoints(seg.edge)
            val (ax, ay) = ptA
            val (bx, by) = ptB
            val d = IsoMath.depthKey((ax + bx) * 0.5f, (ay + by) * 0.5f, rotDeg) - 0.05f
            items.add(RenderItem.FenceItem(seg, gateRuleMap[seg.edge], d))
        }

        val structureIds = HashSet<String>(park.structures.size)
        for (s in park.structures) {
            structureIds.add(s.id)
            val d = IsoMath.depthKey(s.centerFx(), s.centerFy(), rotDeg) + 0.12f
            items.add(RenderItem.StructureItem(s, d))
        }

        val ridersByStructure = HashMap<String, MutableList<VisitorPair>>()
        for (v in park.visitors) {
            val rideId = v.activeRideStructureId
            if (v.activity == VisitorActivity.PLAYING && rideId != null && rideId in structureIds) {
                ridersByStructure.getOrPut(rideId) { ArrayList() }.add(v)
                items.add(
                    RenderItem.VisitorRenderItem(
                        v,
                        IsoMath.depthKey(v.ownerFx, v.ownerFy, rotDeg) + 0.18f,
                        ownerOnly = true
                    )
                )
            } else {
                items.add(RenderItem.VisitorRenderItem(v, IsoMath.depthKey(v.fx, v.fy, rotDeg) + 0.18f, ownerOnly = false))
            }
        }

        for (l in park.litter) {
            items.add(RenderItem.LitterRenderItem(l, IsoMath.depthKey(l.fx, l.fy, rotDeg)))
        }

        for (st in park.staff) {
            items.add(RenderItem.StaffRenderItem(st, IsoMath.depthKey(st.fx, st.fy, rotDeg) + 0.20f))
        }

        items.sortBy { it.depth }

        val selectedVisitorId = (selectedTarget as? InspectorTarget.Visitor)?.visitorId

        for (item in items) {
            when (item) {
                is RenderItem.EntranceItem -> {
                    drawEntranceGate(item.tile, camera, franchise.goldenHour)
                    val gateSelected = (selectedTarget is InspectorTarget.EntranceGate) ||
                        (activeTool is BuildTool.Relocate && activeTool.movingEntranceGate)
                    if (gateSelected) {
                        drawMoveOrSelectionBeacon(
                            item.tile.x.toFloat(), item.tile.y.toFloat(), 1f, 1f,
                            camera, elapsed,
                            isRelocating = activeTool is BuildTool.Relocate && activeTool.movingEntranceGate
                        )
                    }
                }
                is RenderItem.FenceItem -> drawFenceSegment(item.seg, camera, item.rule)
                is RenderItem.StructureItem -> {
                    val isMovingThis = activeTool is BuildTool.Relocate && activeTool.structureId == item.s.id
                    drawStructure(
                        item.s,
                        camera,
                        elapsed,
                        alpha = if (isMovingThis) 0.72f else 1f,
                        goldenHour = franchise.goldenHour,
                        activeRiders = ridersByStructure[item.s.id].orEmpty(),
                        selectedVisitorId = selectedVisitorId
                    )
                    val isSelected = selectedTarget is InspectorTarget.Structure && selectedTarget.structureId == item.s.id
                    if (isMovingThis || isSelected) {
                        drawMoveOrSelectionBeacon(
                            item.s.x.toFloat(), item.s.y.toFloat(),
                            item.s.effectiveWidth().toFloat(), item.s.effectiveHeight().toFloat(),
                            camera, elapsed,
                            isRelocating = isMovingThis
                        )
                    }
                }
                is RenderItem.LitterRenderItem -> drawLitter(item.item, camera, elapsed)
                is RenderItem.VisitorRenderItem -> {
                    val selected = selectedVisitorId == item.v.id
                    drawVisitorPair(item.v, camera, selected, elapsed, ownerOnly = item.ownerOnly)
                }
                is RenderItem.StaffRenderItem -> {
                    val selected = selectedTarget is InspectorTarget.Staff && selectedTarget.staffId == item.st.id
                    drawStaff(item.st, camera, selected, elapsed)
                }
            }
        }

        // 5. Water Splash Particles
        for (p in park.particles) {
            val pos = IsoMath.worldToScreen(p.fx, p.fy, p.z, camera, size.width, size.height)
            drawCircle(p.color.copy(alpha = (1f - p.age / 0.75f).coerceIn(0f, 1f)), radius = 2.6f * camera.zoom, center = pos)
        }

        // 6. Placement Preview Ghosts, Boundary Edge Highlights & Drag Footprints with 4-Way Entry Arrows
        drawToolGhost(activeTool, ghost, park, camera, elapsed)

        // 7. Dynamic 2.5D Weather & Special Event Particle Animations
        drawWeatherEffects(park, elapsed, franchise.goldenHour)

        // 8. Atmospheric Depth Vignette & Golden Hour Warm Sunlight Glow
        drawRect(
            brush = Brush.radialGradient(
                colors = listOf(Color.Transparent, Color(0x1E0A1610)),
                center = Offset(size.width * 0.5f, size.height * 0.5f),
                radius = maxOf(size.width, size.height) * 0.78f
            )
        )
        if (franchise.goldenHour) {
            drawRect(
                brush = Brush.radialGradient(
                    colors = listOf(Color(0x38FFB74D), Color(0x18F97316), Color(0x28311B47)),
                    center = Offset(size.width * 0.85f, size.height * 0.12f),
                    radius = size.width * 0.95f
                )
            )
        }

        // 9. Paddock Gate Signs, Floating Cash Popups, and Visitor Thought Bubbles
        drawPaddockGateSigns(park, camera)
        drawPopupsAndBubbles(park, camera)
    }

    private fun DrawScope.drawLockedExpansionParcels(
        park: ParkState,
        theme: ParkThemeSpec,
        camera: CameraState,
        highlightExpandable: Boolean
    ) {
        val ps = GameCatalog.PLOT_SIZE
        for (px in 0..2) {
            for (py in 0..2) {
                val plot = PlotCoord(px, py)
                if (plot in park.ownedPlots) continue
                val adjacent = park.ownedPlots.any { abs(it.px - px) + abs(it.py - py) == 1 }
                val x0 = (px * ps).toFloat()
                val y0 = (py * ps).toFloat()
                val x1 = x0 + ps
                val y1 = y0 + ps

                val c0 = IsoMath.worldToScreen(x0, y0, -0.06f, camera, size.width, size.height)
                val c1 = IsoMath.worldToScreen(x1, y0, -0.06f, camera, size.width, size.height)
                val c2 = IsoMath.worldToScreen(x1, y1, -0.06f, camera, size.width, size.height)
                val c3 = IsoMath.worldToScreen(x0, y1, -0.06f, camera, size.width, size.height)

                val poly = Path().apply {
                    moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
                }
                val fillAlpha = when {
                    highlightExpandable && adjacent -> 0.56f
                    adjacent -> 0.34f
                    else -> 0.16f
                }
                drawPath(poly, theme.lockedTint.copy(alpha = fillAlpha))
                val borderCol = if (highlightExpandable && adjacent) Color(0xFFF4B942) else Color(0x55FFFFFF)
                drawPath(poly, borderCol, style = Stroke(width = if (highlightExpandable && adjacent) 2.4f else 1.2f))
            }
        }
    }

    private fun DrawScope.drawOwnedGroundAndPaths(
        park: ParkState,
        theme: ParkThemeSpec,
        camera: CameraState,
        paddockLookup: Map<GridCoord, PaddockRule>,
        selectedTarget: InspectorTarget?,
        elapsed: Float
    ) {
        val ps = GameCatalog.PLOT_SIZE
        val z = camera.zoom
        val selectedPaddock = (selectedTarget as? InspectorTarget.Paddock)?.let { target ->
            park.paddocks.firstOrNull { it.id == target.paddockId }
        }

        // Layered earth slab skirt underneath each owned plot for rich 2.5D tabletop depth
        for (plot in park.ownedPlots) {
            val x0 = (plot.px * ps).toFloat()
            val y0 = (plot.py * ps).toFloat()
            val x1 = x0 + ps
            val y1 = y0 + ps
            val slabBot = -0.38f
            val corners = listOf(x0 to y0, x1 to y0, x1 to y1, x0 to y1)
            val topPts = corners.map { IsoMath.worldToScreen(it.first, it.second, 0f, camera, size.width, size.height) }
            val botPts = corners.map { IsoMath.worldToScreen(it.first, it.second, slabBot, camera, size.width, size.height) }
            var frontIdx = 0
            for (i in 1..3) if (botPts[i].y > botPts[frontIdx].y) frontIdx = i
            val prevIdx = (frontIdx + 3) % 4
            val nextIdx = (frontIdx + 1) % 4

            val skirt1 = Path().apply {
                moveTo(topPts[frontIdx].x, topPts[frontIdx].y); lineTo(topPts[prevIdx].x, topPts[prevIdx].y)
                lineTo(botPts[prevIdx].x, botPts[prevIdx].y); lineTo(botPts[frontIdx].x, botPts[frontIdx].y); close()
            }
            val skirt2 = Path().apply {
                moveTo(topPts[frontIdx].x, topPts[frontIdx].y); lineTo(topPts[nextIdx].x, topPts[nextIdx].y)
                lineTo(botPts[nextIdx].x, botPts[nextIdx].y); lineTo(botPts[frontIdx].x, botPts[frontIdx].y); close()
            }
            val earthLeft = if (park.parkId == ParkId.DOWNTOWN_ROOFTOP) Color(0xFF475569) else Color(0xFF6B4F35)
            val earthRight = if (park.parkId == ParkId.DOWNTOWN_ROOFTOP) Color(0xFF334155) else Color(0xFF533C27)
            drawPath(skirt1, earthLeft)
            drawPath(skirt2, earthRight)
        }

        val showMicroDetail = z >= 1.05f
        val showCloseDetail = z >= 1.65f
        val cullMargin = 140f * z.coerceAtLeast(1f)

        for (plot in park.ownedPlots) {
            val baseX = plot.px * ps
            val baseY = plot.py * ps
            for (dx in 0 until ps) {
                for (dy in 0 until ps) {
                    val coord = GridCoord(baseX + dx, baseY + dy)
                    val x = coord.x.toFloat()
                    val y = coord.y.toFloat()
                    val c0 = IsoMath.worldToScreen(x, y, 0f, camera, size.width, size.height)
                    val c1 = IsoMath.worldToScreen(x + 1f, y, 0f, camera, size.width, size.height)
                    val c2 = IsoMath.worldToScreen(x + 1f, y + 1f, 0f, camera, size.width, size.height)
                    val c3 = IsoMath.worldToScreen(x, y + 1f, 0f, camera, size.width, size.height)

                    val minX = minOf(c0.x, c1.x, c2.x, c3.x)
                    val maxX = maxOf(c0.x, c1.x, c2.x, c3.x)
                    val minY = minOf(c0.y, c1.y, c2.y, c3.y)
                    val maxY = maxOf(c0.y, c1.y, c2.y, c3.y)
                    if (maxX < -cullMargin || minX > size.width + cullMargin || maxY < -cullMargin || minY > size.height + cullMargin) continue

                    val diamond = Path().apply {
                        moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
                    }

                    val tileHash = (coord.x * 73856093) xor (coord.y * 19349663)
                    val pathTier = park.pathTiles[coord]
                    val tileColor = when {
                        pathTier != null -> GameCatalog.pathTiers[pathTier - 1].topColor
                        park.parkId == ParkId.LAKESIDE_RETREAT && (coord.x + coord.y) % 5 == 0 -> theme.grassDark
                        (coord.x + coord.y) % 2 == 0 -> theme.grassLight
                        else -> theme.grassDark
                    }
                    drawPath(diamond, tileColor)

                    if (pathTier != null) {
                        val accent = GameCatalog.pathTiers[pathTier - 1].accentColor
                        drawPath(diamond, accent.copy(alpha = 0.78f), style = Stroke(width = if (pathTier == 5) 2.2f * z.coerceAtMost(1.8f) else 1.25f))
                        val center = Offset((c0.x + c2.x) * 0.5f, (c0.y + c2.y) * 0.5f)
                        when (pathTier) {
                            1, 2 -> { // Dirt pebbles / gravel grain on close zoom
                                if (showMicroDetail) {
                                    val dotR = (1.1f + (tileHash and 1) * 0.5f) * z.coerceAtMost(2.2f)
                                    drawCircle(accent.copy(alpha = 0.55f), dotR, Offset(center.x - 6f * z, center.y - 1.5f * z))
                                    drawCircle(accent.copy(alpha = 0.45f), dotR * 0.85f, Offset(center.x + 5f * z, center.y + 2f * z))
                                }
                            }
                            3, 4 -> { // Red brick / cobblestone joint lines
                                val midA = Offset((c0.x + c1.x) * 0.5f, (c0.y + c1.y) * 0.5f)
                                val midB = Offset((c2.x + c3.x) * 0.5f, (c2.y + c3.y) * 0.5f)
                                drawLine(accent.copy(alpha = 0.52f), midA, midB, strokeWidth = 1.0f * z.coerceAtMost(1.8f))
                                if (showCloseDetail) {
                                    val midC = Offset((c1.x + c2.x) * 0.5f, (c1.y + c2.y) * 0.5f)
                                    val midD = Offset((c3.x + c0.x) * 0.5f, (c3.y + c0.y) * 0.5f)
                                    drawLine(accent.copy(alpha = 0.38f), midC, midD, strokeWidth = 1.0f * z.coerceAtMost(1.8f))
                                }
                            }
                            else -> { // Heated Marble Plaza with gold inlay diamond
                                val inset = Path().apply {
                                    fun lerp(a: Offset, b: Offset) = Offset(a.x + (b.x - a.x) * 0.16f, a.y + (b.y - a.y) * 0.16f)
                                    val i0 = lerp(c0, center); val i1 = lerp(c1, center)
                                    val i2 = lerp(c2, center); val i3 = lerp(c3, center)
                                    moveTo(i0.x, i0.y); lineTo(i1.x, i1.y); lineTo(i2.x, i2.y); lineTo(i3.x, i3.y); close()
                                }
                                drawPath(inset, Color(0x77D4AF37), style = Stroke(width = 1.2f * z.coerceAtMost(2.0f)))
                            }
                        }
                    } else {
                        drawPath(diamond, theme.grassBorder.copy(alpha = 0.25f), style = Stroke(width = 0.8f))
                        // Deterministic swaying grass tufts & wildflowers revealed at medium/close zoom!
                        if (showMicroDetail && (tileHash and 3) != 0) {
                            val center = Offset((c0.x + c2.x) * 0.5f, (c0.y + c2.y) * 0.5f)
                            val ox = (((tileHash shr 3) and 7) - 3.5f) * 2.2f * z
                            val oy = (((tileHash shr 6) and 7) - 3.5f) * 1.1f * z
                            val sway = sin(elapsed * 2.2f + coord.x * 0.7f + coord.y * 0.5f) * 1.2f * z
                            val gx = center.x + ox
                            val gy = center.y + oy
                            val bladeColor = if (park.parkId == ParkId.DOWNTOWN_ROOFTOP) Color(0x443B7D55) else Color(0x663B7D2E)
                            drawLine(bladeColor, Offset(gx, gy), Offset(gx - 1.6f * z + sway, gy - 4.2f * z), strokeWidth = 1.1f * z.coerceAtMost(2.2f), cap = StrokeCap.Round)
                            drawLine(bladeColor, Offset(gx + 1.5f * z, gy + 0.5f * z), Offset(gx + 2.8f * z + sway, gy - 3.4f * z), strokeWidth = 1.0f * z.coerceAtMost(2.0f), cap = StrokeCap.Round)

                            // Tiny colorful wildflowers on select meadow/lakeside tiles
                            if (showCloseDetail && (tileHash and 15) == 5 && park.parkId != ParkId.DOWNTOWN_ROOFTOP) {
                                val flowerCol = when ((tileHash shr 8) and 3) {
                                    0 -> Color(0xFFFEF08A)
                                    1 -> Color(0xFFFFFFFF)
                                    2 -> Color(0xFFF9A8D4)
                                    else -> Color(0xFF93C5FD)
                                }
                                drawCircle(flowerCol.copy(alpha = 0.9f), radius = 1.7f * z.coerceAtMost(2.6f), center = Offset(gx + 3.5f * z, gy - 1.8f * z))
                                drawCircle(Color(0xFFF59E0B), radius = 0.7f * z.coerceAtMost(1.3f), center = Offset(gx + 3.5f * z, gy - 1.8f * z))
                            }
                        }
                    }

                    // Paddock Zone subtle overlay tint
                    val rule = paddockLookup[coord]
                    if (rule != null) {
                        val tint = when (rule) {
                            PaddockRule.ALL_DOGS -> Color(0x1E4ADE80)
                            PaddockRule.SMALL_ONLY -> Color(0x2438BDF8)
                            PaddockRule.LARGE_ONLY -> Color(0x24F59E0B)
                        }
                        drawPath(diamond, tint)
                        if (selectedPaddock != null && coord in selectedPaddock.tiles) {
                            drawPath(diamond, Color(0x52F4B942))
                        }
                    }
                }
            }
        }
    }

    private fun DrawScope.drawLitter(item: LitterItem, camera: CameraState, elapsed: Float) {
        val pos = IsoMath.worldToScreen(item.fx, item.fy, 0.04f, camera, size.width, size.height)
        val z = camera.zoom
        drawOval(Color(0x48000000), Offset(pos.x - 5f * z, pos.y - 1f * z), Size(10f * z, 4.5f * z))
        drawCircle(Color(0xFF5D3A1A), radius = 3.9f * z, center = pos)
        drawCircle(Color(0xFF7B4D25), radius = 2.6f * z, center = Offset(pos.x, pos.y - 2.2f * z))
        drawCircle(Color(0xFF966235), radius = 1.4f * z, center = Offset(pos.x, pos.y - 3.9f * z))
        // Subtle animated stink lines when zoomed in close
        if (z >= 1.45f) {
            val wispY = ((elapsed * 1.4f + item.fx) % 1f) * 6f * z
            val stinkAlpha = (1f - ((elapsed * 1.4f + item.fx) % 1f)) * 0.55f
            drawCircle(Color(0xFF84CC16).copy(alpha = stinkAlpha), radius = 1.4f * z, center = Offset(pos.x - 2f * z, pos.y - 5f * z - wispY))
            drawCircle(Color(0xFF84CC16).copy(alpha = stinkAlpha), radius = 1.2f * z, center = Offset(pos.x + 2f * z, pos.y - 6.5f * z - wispY))
        }
    }

    private fun DrawScope.drawVisitorPair(
        v: VisitorPair,
        camera: CameraState,
        selected: Boolean,
        elapsed: Float,
        ownerOnly: Boolean = false
    ) {
        val z = camera.zoom
        val ownerPos = IsoMath.worldToScreen(v.ownerFx, v.ownerFy, 0f, camera, size.width, size.height)
        val dogPos = IsoMath.worldToScreen(v.fx, v.fy, 0f, camera, size.width, size.height)
        val bounce = abs(sin(v.animPhase)) * 3.5f * z

        if (!ownerOnly && (v.activity == VisitorActivity.ENTERING || v.activity == VisitorActivity.LEAVING)) {
            drawLine(
                Color(0xBB475569),
                Offset(ownerPos.x, ownerPos.y - 11f * z),
                Offset(dogPos.x, dogPos.y - 5.5f * z),
                strokeWidth = 1.15f * z
            )
        }

        if (selected) {
            drawCircle(Color(0xFFF4B942), radius = 15f * z, center = if (ownerOnly) ownerPos else dogPos, style = Stroke(2.2f * z))
        }

        // --- Detailed Owner ---
        val shirt = GameCatalog.ownerShirtColors[v.shirtColorIndex % GameCatalog.ownerShirtColors.size]
        val hairColors = listOf(Color(0xFF292524), Color(0xFF78350F), Color(0xFFD97706), Color(0xFF451A03), Color(0xFF1E293B))
        val hairCol = hairColors[v.shirtColorIndex % hairColors.size]
        val cheerHop = if (ownerOnly) abs(sin(elapsed * 5.2f + v.ownerFx)) * 2.2f * z else 0f
        drawOval(Color(0x3D000000), Offset(ownerPos.x - 6.5f * z, ownerPos.y - 2.6f * z), Size(13f * z, 5.2f * z))

        val legSwing = if (ownerOnly) 0f else sin(v.animPhase) * 2.5f * z
        drawLine(Color(0xFF334155), Offset(ownerPos.x - 2f * z, ownerPos.y - 8f * z), Offset(ownerPos.x - 2f * z + legSwing, ownerPos.y), 2.3f * z, StrokeCap.Round)
        drawLine(Color(0xFF334155), Offset(ownerPos.x + 2f * z, ownerPos.y - 8f * z), Offset(ownerPos.x + 2f * z - legSwing, ownerPos.y), 2.3f * z, StrokeCap.Round)

        // Torso + subtle collar highlight
        drawRoundRect(
            color = shirt,
            topLeft = Offset(ownerPos.x - 5.0f * z, ownerPos.y - 17.2f * z - bounce * 0.4f - cheerHop),
            size = Size(10.0f * z, 10.2f * z),
            cornerRadius = CornerRadius(3.2f * z, 3.2f * z)
        )
        // Raised cheering arm when watching their dog ride!
        if (ownerOnly) {
            val wave = sin(elapsed * 8f + v.ownerFy) * 2.2f * z
            drawLine(
                shirt,
                Offset(ownerPos.x + 4.5f * z, ownerPos.y - 15.2f * z - cheerHop),
                Offset(ownerPos.x + 8.0f * z + wave, ownerPos.y - 22.5f * z - cheerHop),
                strokeWidth = 2.2f * z,
                cap = StrokeCap.Round
            )
        }
        // Head + hair cap
        val oHeadY = ownerPos.y - 21.2f * z - bounce * 0.4f - cheerHop
        drawCircle(Color(0xFFF5CBA7), radius = 4.3f * z, center = Offset(ownerPos.x, oHeadY))
        drawArc(
            color = hairCol,
            startAngle = 185f,
            sweepAngle = 170f,
            useCenter = true,
            topLeft = Offset(ownerPos.x - 4.4f * z, oHeadY - 4.6f * z),
            size = Size(8.8f * z, 6.2f * z)
        )

        if (ownerOnly) return

        // --- Expressive Detailed Dog ---
        val coat = GameCatalog.dogCoatColors[v.coatColorIndex % GameCatalog.dogCoatColors.size]
        val coatAccent = when (v.coatColorIndex % 4) {
            0 -> Color(0xFFFBF7EE) // Cream chest/belly
            1 -> Color(0xFF451A03) // Dark patches
            2 -> Color(0xFFD6C7B2) // Tan muzzle/paws
            else -> Color(0xFF334155) // Saddle mark
        }
        val s = if (v.dogSize == DogSize.SMALL) 0.80f else 1.16f
        val playLeap = if (v.activity == VisitorActivity.PLAYING) abs(sin(v.animPhase * 1.4f)) * 5.2f * s * z else 0f
        val dY = dogPos.y - bounce * 0.65f - playLeap

        // Soft ground shadow (shrinks slightly when leaping!)
        val shScale = (1f - playLeap / (28f * z.coerceAtLeast(1f))).coerceIn(0.65f, 1f)
        drawOval(
            Color(0x42000000),
            Offset(dogPos.x - 7.5f * s * z * shScale, dogPos.y - 3f * s * z * shScale),
            Size(15f * s * z * shScale, 6f * s * z * shScale)
        )

        // 4 Animated trotting legs
        val pawStep = sin(v.animPhase * 1.4f) * 2.8f * s * z
        drawLine(coat, Offset(dogPos.x - 4.5f * s * z, dY - 4f * s * z), Offset(dogPos.x - 4.5f * s * z + pawStep, dY + playLeap * 0.35f), 2.0f * s * z, StrokeCap.Round)
        drawLine(coat, Offset(dogPos.x - 2.2f * s * z, dY - 4f * s * z), Offset(dogPos.x - 2.2f * s * z - pawStep * 0.8f, dY + playLeap * 0.35f), 1.8f * s * z, StrokeCap.Round)
        drawLine(coat, Offset(dogPos.x + 3.2f * s * z, dY - 4f * s * z), Offset(dogPos.x + 3.2f * s * z - pawStep, dY + playLeap * 0.35f), 2.0f * s * z, StrokeCap.Round)
        drawLine(coat, Offset(dogPos.x + 5.0f * s * z, dY - 4f * s * z), Offset(dogPos.x + 5.0f * s * z + pawStep * 0.8f, dY + playLeap * 0.35f), 1.8f * s * z, StrokeCap.Round)

        // Fluffy wagging tail (faster wag when fun is high!)
        val wagFreq = if (v.dogFun > 65f) 4.2f else 2.6f
        val wag = sin(v.animPhase * wagFreq) * 4.0f * s * z
        drawLine(
            coat,
            Offset(dogPos.x - 6.2f * s * z, dY - 6.5f * s * z),
            Offset(dogPos.x - 10.2f * s * z + wag * 0.45f, dY - 11.8f * s * z + wag * 0.25f),
            strokeWidth = 2.6f * s * z,
            cap = StrokeCap.Round
        )

        // Body + coat pattern patch
        drawOval(coat, Offset(dogPos.x - 7.2f * s * z, dY - 9.8f * s * z), Size(14.4f * s * z, 7.8f * s * z))
        drawOval(coatAccent.copy(alpha = 0.72f), Offset(dogPos.x - 3.2f * s * z, dY - 8.8f * s * z), Size(6.4f * s * z, 4.4f * s * z))

        // Muddy speckles when coat cleanliness is low
        if (v.dogCleanliness < 70f) {
            drawCircle(Color(0xAA5D4037), radius = 1.7f * s * z, center = Offset(dogPos.x - 2f * s * z, dY - 4.2f * s * z))
            drawCircle(Color(0xAA5D4037), radius = 1.4f * s * z, center = Offset(dogPos.x + 2.5f * s * z, dY - 4.5f * s * z))
        }

        // Collar & golden tag
        val collarColor = if (v.dogSize == DogSize.SMALL) Color(0xFF38BDF8) else Color(0xFFF59E0B)
        drawLine(collarColor, Offset(dogPos.x + 3.2f * s * z, dY - 8.8f * s * z), Offset(dogPos.x + 5.6f * s * z, dY - 5.4f * s * z), 2.3f * z, StrokeCap.Round)
        if (z >= 1.5f) {
            drawCircle(Color(0xFFF4B942), radius = 1.2f * s * z, center = Offset(dogPos.x + 5.8f * s * z, dY - 5.2f * s * z))
        }

        // Head + ears (perked vs floppy based on breed hash) + expressive eye, snout & DRINKING dip!
        val isDrinking = v.activity == VisitorActivity.DRINKING
        val drinkBob = if (isDrinking) 4.4f * s * z + sin(elapsed * 12f + v.fx) * 1.15f * s * z else 0f
        val headCenter = Offset(
            dogPos.x + (if (isDrinking) 8.0f else 6.8f) * s * z,
            dY - 10.6f * s * z + drinkBob
        )
        drawCircle(coat, radius = 4.6f * s * z, center = headCenter)
        val perkedEars = (v.dogBreed.hashCode() and 1) == 0
        if (perkedEars) {
            val earPath = Path().apply {
                moveTo(headCenter.x - 2.8f * s * z, headCenter.y - 2.6f * s * z)
                lineTo(headCenter.x - 4.0f * s * z, headCenter.y - 6.8f * s * z)
                lineTo(headCenter.x - 0.5f * s * z, headCenter.y - 3.6f * s * z)
                close()
            }
            drawPath(earPath, coatAccent)
        } else {
            drawOval(
                coatAccent,
                Offset(headCenter.x - 4.4f * s * z, headCenter.y - 2.0f * s * z),
                Size(3.2f * s * z, 5.4f * s * z)
            )
        }
        // Snout + dark nose + eye sparkle
        drawCircle(coatAccent.copy(alpha = 0.85f), radius = 2.1f * s * z, center = Offset(headCenter.x + 3.2f * s * z, headCenter.y + 0.8f * s * z))
        drawCircle(Color(0xFF1F2937), radius = 1.25f * s * z, center = Offset(headCenter.x + 4.3f * s * z, headCenter.y + 0.3f * s * z))
        drawCircle(Color(0xFF111827), radius = 1.05f * s * z, center = Offset(headCenter.x + 1.8f * s * z, headCenter.y - 1.2f * s * z))
        if (z >= 1.7f) {
            drawCircle(Color.White, radius = 0.42f * s * z, center = Offset(headCenter.x + 2.1f * s * z, headCenter.y - 1.5f * s * z))
        }

        // Explicit dog drinking visual: animated pink lapping tongue + expanding water ripples + droplets!
        if (isDrinking) {
            val lapPulse = (sin(elapsed * 14f + v.fx) + 1f) * 0.5f
            val tongueLen = (1.8f + lapPulse * 2.2f) * s * z
            val snoutBase = Offset(headCenter.x + 3.6f * s * z, headCenter.y + 1.7f * s * z)
            drawLine(
                color = Color(0xFFFB7185),
                start = snoutBase,
                end = Offset(snoutBase.x + 0.8f * s * z, snoutBase.y + tongueLen),
                strokeWidth = 1.9f * s * z,
                cap = StrokeCap.Round
            )
            // Expanding water lap ripple right below the dog's snout
            val lapCenter = Offset(snoutBase.x + 1.0f * s * z, snoutBase.y + 3.2f * s * z)
            val rp = (elapsed * 2.2f + v.fy) % 1f
            drawOval(
                color = Color(0xFF7DD3FC).copy(alpha = (1f - rp) * 0.85f),
                topLeft = Offset(lapCenter.x - (2.8f + rp * 6.5f) * z, lapCenter.y - (1.4f + rp * 3.2f) * z),
                size = Size((5.6f + rp * 13f) * z, (2.8f + rp * 6.4f) * z),
                style = Stroke(1.25f * z)
            )
            // Sparkling hydration droplets rising gently beside snout
            val dropRise = ((elapsed * 1.9f + v.fx) % 1f) * 7f * z
            val dropAlpha = (1f - ((elapsed * 1.9f + v.fx) % 1f)) * 0.92f
            drawCircle(Color(0xFF38BDF8).copy(alpha = dropAlpha), radius = 1.8f * z, center = Offset(lapCenter.x - 2.2f * z, lapCenter.y - 2f * z - dropRise))
            drawCircle(Color(0xFFE0F2FE).copy(alpha = dropAlpha), radius = 1.4f * z, center = Offset(lapCenter.x + 2.8f * z, lapCenter.y - 3.5f * z - dropRise * 0.85f))
        }

        // Joyful sparkle / heart cue when actively playing
        if (v.activity == VisitorActivity.PLAYING && z >= 1.1f) {
            val floatUp = ((elapsed * 1.2f + v.fx) % 1f) * 10f * z
            val sparkAlpha = (1f - ((elapsed * 1.2f + v.fx) % 1f)) * 0.9f
            drawCircle(Color(0xFFFB7185).copy(alpha = sparkAlpha), radius = 2.2f * z, center = Offset(headCenter.x, headCenter.y - 8f * z - floatUp))
        }
    }

    private fun DrawScope.drawStaff(st: StaffEntity, camera: CameraState, selected: Boolean, elapsed: Float) {
        val z = camera.zoom
        val pos = IsoMath.worldToScreen(st.fx, st.fy, 0f, camera, size.width, size.height)
        val bounce = abs(sin(st.animPhase)) * 2.5f * z

        if (selected) {
            drawCircle(Color(0xFF38BDF8), radius = 16f * z, center = pos, style = Stroke(2.4f * z))
        }

        drawOval(Color(0x40000000), Offset(pos.x - 6.8f * z, pos.y - 3f * z), Size(13.6f * z, 5.6f * z))

        // Animated legs
        val legSwing = sin(st.animPhase) * 2.4f * z
        drawLine(Color(0xFF1E293B), Offset(pos.x - 2f * z, pos.y - 7f * z), Offset(pos.x - 2f * z + legSwing, pos.y), 2.3f * z, StrokeCap.Round)
        drawLine(Color(0xFF1E293B), Offset(pos.x + 2f * z, pos.y - 7f * z), Offset(pos.x + 2f * z - legSwing, pos.y), 2.3f * z, StrokeCap.Round)

        // Uniform Torso
        drawRoundRect(
            color = st.role.uniformColor,
            topLeft = Offset(pos.x - 5.6f * z, pos.y - 18.2f * z - bounce),
            size = Size(11.2f * z, 11.8f * z),
            cornerRadius = CornerRadius(3.5f * z, 3.5f * z)
        )

        // Role-specific uniform detail & held prop!
        when (st.role) {
            StaffRole.SCOOPER -> {
                // High-vis reflective lime stripe on sanitation vest + long-handle pooper scooper!
                drawLine(
                    Color(0xFFD9F99D),
                    Offset(pos.x - 4.8f * z, pos.y - 12.2f * z - bounce),
                    Offset(pos.x + 4.8f * z, pos.y - 12.2f * z - bounce),
                    strokeWidth = 2.0f * z
                )
                val scoopSwing = sin(elapsed * 5f + st.fx) * 2.2f * z
                drawLine(
                    Color(0xFFE2E8F0),
                    Offset(pos.x + 5.5f * z, pos.y - 14f * z - bounce),
                    Offset(pos.x + 9.5f * z + scoopSwing, pos.y - 2f * z),
                    strokeWidth = 1.8f * z,
                    cap = StrokeCap.Round
                )
                drawRoundRect(
                    color = Color(0xFF047857),
                    topLeft = Offset(pos.x + 7.5f * z + scoopSwing, pos.y - 4.2f * z),
                    size = Size(4.2f * z, 3.2f * z),
                    cornerRadius = CornerRadius(1f * z, 1f * z)
                )
            }
            StaffRole.CLEANER -> {
                // Ranger utility belt + duty badge dot + silver wrench!
                drawLine(
                    Color(0xFF78350F),
                    Offset(pos.x - 5.2f * z, pos.y - 10f * z - bounce),
                    Offset(pos.x + 5.2f * z, pos.y - 10f * z - bounce),
                    strokeWidth = 1.9f * z
                )
                val dutyColor = when (st.duty) {
                    RangerDuty.REPAIRS -> Color(0xFFF59E0B)
                    RangerDuty.CLEANING -> Color(0xFF38BDF8)
                    RangerDuty.FLOATING -> Color(0xFF4ADE80)
                }
                drawCircle(dutyColor, radius = 2.2f * z, center = Offset(pos.x, pos.y - 14.5f * z - bounce))
                // Wrench prop in hand
                drawLine(
                    Color(0xFFCBD5E1),
                    Offset(pos.x + 5.2f * z, pos.y - 13f * z - bounce),
                    Offset(pos.x + 8.5f * z, pos.y - 17f * z - bounce),
                    strokeWidth = 2.1f * z,
                    cap = StrokeCap.Round
                )
            }
            StaffRole.ATTENDANT -> {
                // Cream barista/treat apron
                drawRoundRect(
                    color = Color(0xFFFBF7EE),
                    topLeft = Offset(pos.x - 3.6f * z, pos.y - 13.5f * z - bounce),
                    size = Size(7.2f * z, 6.8f * z),
                    cornerRadius = CornerRadius(1.5f * z, 1.5f * z)
                )
            }
            StaffRole.TRAINER -> {
                // Whistle lanyard + clipboard
                drawLine(
                    Color(0xFFF4B942),
                    Offset(pos.x - 2f * z, pos.y - 17.5f * z - bounce),
                    Offset(pos.x, pos.y - 13.2f * z - bounce),
                    strokeWidth = 1.2f * z
                )
                drawCircle(Color(0xFFF4B942), radius = 1.5f * z, center = Offset(pos.x, pos.y - 13.0f * z - bounce))
            }
        }

        // Head
        drawCircle(Color(0xFFF5CBA7), radius = 4.4f * z, center = Offset(pos.x, pos.y - 22.2f * z - bounce))

        // Distinct role cap / wide ranger hat
        if (st.role == StaffRole.CLEANER) {
            drawLine(
                Color(0xFF1B5E20),
                Offset(pos.x - 7.5f * z, pos.y - 25.0f * z - bounce),
                Offset(pos.x + 7.5f * z, pos.y - 25.0f * z - bounce),
                strokeWidth = 2.4f * z,
                cap = StrokeCap.Round
            )
            drawRoundRect(
                color = Color(0xFF2E7D32),
                topLeft = Offset(pos.x - 4.2f * z, pos.y - 28.5f * z - bounce),
                size = Size(8.4f * z, 4.2f * z),
                cornerRadius = CornerRadius(2f * z, 2f * z)
            )
        } else {
            drawArc(
                color = st.role.uniformColor,
                startAngle = 180f,
                sweepAngle = 180f,
                useCenter = true,
                topLeft = Offset(pos.x - 5.2f * z, pos.y - 27.6f * z - bounce),
                size = Size(10.4f * z, 7.2f * z)
            )
        }
    }

    private fun DrawScope.drawMoveOrSelectionBeacon(
        x: Float,
        y: Float,
        w: Float,
        h: Float,
        camera: CameraState,
        elapsed: Float,
        isRelocating: Boolean
    ) {
        val pulse = 0.65f + 0.35f * sin(elapsed * 6.5f)
        val mainCol = if (isRelocating) Color(0xFFFACC15) else Color(0xFFF4B942)
        drawSelectionDiamond(x, y, w, h, camera, mainCol)
        if (isRelocating) {
            // Secondary bright pulsing outer rim + floating overhead golden selection chevron!
            val z = camera.zoom.coerceIn(0.8f, 2.2f)
            val pad = 0.08f
            val c0 = IsoMath.worldToScreen(x - pad, y - pad, 0.05f, camera, size.width, size.height)
            val c1 = IsoMath.worldToScreen(x + w + pad, y - pad, 0.05f, camera, size.width, size.height)
            val c2 = IsoMath.worldToScreen(x + w + pad, y + h + pad, 0.05f, camera, size.width, size.height)
            val c3 = IsoMath.worldToScreen(x - pad, y + h + pad, 0.05f, camera, size.width, size.height)
            val outer = Path().apply {
                moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
            }
            drawPath(outer, Color(0xFFFEF08A).copy(alpha = 0.25f * pulse))
            drawPath(outer, Color(0xFFFACC15).copy(alpha = pulse), style = Stroke(width = 3.6f * z))

            val bob = sin(elapsed * 6f) * 0.14f
            val apex = IsoMath.worldToScreen(x + w * 0.5f, y + h * 0.5f, 2.15f + bob, camera, size.width, size.height)
            val arrow = Path().apply {
                moveTo(apex.x, apex.y + 11f * z)
                lineTo(apex.x - 9f * z, apex.y - 3f * z)
                lineTo(apex.x + 9f * z, apex.y - 3f * z)
                close()
            }
            drawPath(arrow, Color(0xFF13261C))
            drawPath(arrow, Color(0xFFFACC15), style = Stroke(width = 2.4f * z))
            drawCircle(Color(0xFFFEF08A), radius = 3.6f * z, center = Offset(apex.x, apex.y + 2f * z))
        }
    }

    private fun DrawScope.drawSelectionDiamond(
        x: Float,
        y: Float,
        w: Float,
        h: Float,
        camera: CameraState,
        color: Color
    ) {
        val c0 = IsoMath.worldToScreen(x, y, 0.03f, camera, size.width, size.height)
        val c1 = IsoMath.worldToScreen(x + w, y, 0.03f, camera, size.width, size.height)
        val c2 = IsoMath.worldToScreen(x + w, y + h, 0.03f, camera, size.width, size.height)
        val c3 = IsoMath.worldToScreen(x, y + h, 0.03f, camera, size.width, size.height)
        val p = Path().apply {
            moveTo(c0.x, c0.y); lineTo(c1.x, c1.y); lineTo(c2.x, c2.y); lineTo(c3.x, c3.y); close()
        }
        drawPath(p, color.copy(alpha = 0.25f))
        drawPath(p, color, style = Stroke(width = 2.6f * camera.zoom.coerceAtMost(2.2f)))
    }

    private fun DrawScope.drawToolGhost(
        tool: BuildTool,
        ghost: GhostPreviewState,
        park: ParkState,
        camera: CameraState,
        elapsed: Float
    ) {
        val tint = if (ghost.isValid) Color(0xFF4ADE80) else Color(0xFFE85D56)
        when (tool) {
            is BuildTool.PlacePath -> {
                val tiles = if (ghost.dragTiles.isNotEmpty()) ghost.dragTiles else listOfNotNull(ghost.hoverTile)
                for (t in tiles) {
                    drawSelectionDiamond(t.x.toFloat(), t.y.toFloat(), 1f, 1f, camera, tint)
                }
            }
            is BuildTool.PlaceFence -> {
                val edges = if (ghost.dragEdges.isNotEmpty()) ghost.dragEdges else listOfNotNull(ghost.hoverEdge)
                for (e in edges) {
                    drawFenceSegment(FenceSegment(e, tool.tier, tool.isGate), camera, null, alpha = 0.65f)
                }
            }
            is BuildTool.PlaceStructure -> {
                val t = ghost.hoverTile ?: return
                val fake = PlacedStructure("ghost", tool.type, t.x, t.y, ghost.itemRotation, tool.tier)
                drawSelectionDiamond(t.x.toFloat(), t.y.toFloat(), fake.effectiveWidth().toFloat(), fake.effectiveHeight().toFloat(), camera, tint)
                drawStructure(fake, camera, elapsed, alpha = 0.62f)
                val (fdx, fdy) = IsoMath.facingVector(ghost.itemRotation)
                val cx = fake.centerFx()
                val cy = fake.centerFy()
                val start = IsoMath.worldToScreen(cx, cy, 0.08f, camera, size.width, size.height)
                val tip = IsoMath.worldToScreen(cx + fdx * 0.85f, cy + fdy * 0.85f, 0.08f, camera, size.width, size.height)
                drawLine(Color(0xFFF4B942), start, tip, strokeWidth = 3.8f * camera.zoom.coerceAtMost(2.2f), cap = StrokeCap.Round)
                drawCircle(Color(0xFFF4B942), radius = 4.5f * camera.zoom.coerceAtMost(2.2f), center = tip)
            }
            is BuildTool.Relocate -> {
                if (tool.movingEntranceGate) {
                    // Highlight all valid outer boundary edge tiles in soft pulsing emerald!
                    val pulse = 0.35f + 0.25f * sin(elapsed * 4.5f)
                    val ps = GameCatalog.PLOT_SIZE
                    for (plot in park.ownedPlots) {
                        val bx = plot.px * ps
                        val by = plot.py * ps
                        for (dx in 0 until ps) {
                            for (dy in 0 until ps) {
                                val coord = GridCoord(bx + dx, by + dy)
                                if (park.isBoundaryEdgeTile(coord) && park.structureAt(coord) == null) {
                                    drawSelectionDiamond(
                                        coord.x.toFloat(), coord.y.toFloat(), 1f, 1f,
                                        camera, Color(0xFF4ADE80).copy(alpha = pulse)
                                    )
                                }
                            }
                        }
                    }
                    val t = ghost.hoverTile ?: return
                    drawSelectionDiamond(t.x.toFloat(), t.y.toFloat(), 1f, 1f, camera, tint)
                    drawEntranceGate(t, camera, alpha = 0.65f)
                } else if (tool.structureId != null) {
                    val t = ghost.hoverTile ?: return
                    val orig = park.structures.firstOrNull { it.id == tool.structureId } ?: return
                    val preview = orig.copy(x = t.x, y = t.y, rotation = ghost.itemRotation)
                    drawSelectionDiamond(
                        t.x.toFloat(), t.y.toFloat(),
                        preview.effectiveWidth().toFloat(), preview.effectiveHeight().toFloat(),
                        camera, tint
                    )
                    drawStructure(preview, camera, elapsed, alpha = 0.62f)
                }
            }
            is BuildTool.Bulldoze -> {
                val t = ghost.hoverTile ?: return
                drawSelectionDiamond(t.x.toFloat(), t.y.toFloat(), 1f, 1f, camera, Color(0xFFE85D56))
            }
            BuildTool.Inspect -> Unit
        }
    }

    private fun DrawScope.drawPaddockGateSigns(park: ParkState, camera: CameraState) {
        val textPaint = Paint().apply {
            isAntiAlias = true
            textAlign = Paint.Align.CENTER
            textSize = 22f * camera.zoom.coerceIn(0.65f, 1.35f)
            typeface = Typeface.DEFAULT_BOLD
            color = android.graphics.Color.WHITE
        }
        val bgPaint = Paint().apply {
            isAntiAlias = true
            style = Paint.Style.FILL
        }
        for (p in park.paddocks) {
            val edge = p.gateEdges.firstOrNull() ?: continue
            val (ptA, ptB) = IsoMath.edgeEndpoints(edge)
            val (ax, ay) = ptA
            val (bx, by) = ptB
            val pos = IsoMath.worldToScreen((ax + bx) * 0.5f, (ay + by) * 0.5f, 1.35f, camera, size.width, size.height)
            bgPaint.color = when (p.rule) {
                PaddockRule.ALL_DOGS -> Color(0xDD15803D).toArgb()
                PaddockRule.SMALL_ONLY -> Color(0xDD0284C7).toArgb()
                PaddockRule.LARGE_ONLY -> Color(0xDDD97706).toArgb()
            }
            val label = p.rule.badge
            val w = textPaint.measureText(label) + 18f
            val h = textPaint.textSize + 10f
            drawContext.canvas.nativeCanvas.drawRoundRect(
                pos.x - w * 0.5f, pos.y - h, pos.x + w * 0.5f, pos.y, 10f, 10f, bgPaint
            )
            drawContext.canvas.nativeCanvas.drawText(label, pos.x, pos.y - 7f, textPaint)
        }
    }

    private fun DrawScope.drawPopupsAndBubbles(park: ParkState, camera: CameraState) {
        val popupPaint = Paint().apply {
            isAntiAlias = true
            textAlign = Paint.Align.CENTER
            textSize = 26f * camera.zoom.coerceIn(0.75f, 1.3f)
            typeface = Typeface.DEFAULT_BOLD
        }
        val shadowPaint = Paint(popupPaint).apply {
            color = android.graphics.Color.argb(180, 10, 20, 14)
        }

        for (p in park.popups) {
            val progress = (p.age / p.maxAge).coerceIn(0f, 1f)
            val alpha = ((1f - progress) * 255).toInt().coerceIn(0, 255)
            val pos = IsoMath.worldToScreen(p.fx, p.fy, 1.1f + progress * 1.4f, camera, size.width, size.height)
            popupPaint.color = when (p.kind) {
                PopupKind.CASH -> android.graphics.Color.argb(alpha, 74, 222, 128)
                PopupKind.ALERT -> android.graphics.Color.argb(alpha, 248, 113, 113)
                PopupKind.RATING -> android.graphics.Color.argb(alpha, 250, 204, 21)
                PopupKind.THOUGHT -> android.graphics.Color.argb(alpha, 255, 251, 235)
            }
            shadowPaint.alpha = (alpha * 0.75f).toInt()
            drawContext.canvas.nativeCanvas.drawText(p.text, pos.x + 2f, pos.y + 2f, shadowPaint)
            drawContext.canvas.nativeCanvas.drawText(p.text, pos.x, pos.y, popupPaint)
        }

        val bubbleTextPaint = Paint().apply {
            isAntiAlias = true
            textAlign = Paint.Align.CENTER
            textSize = 21f * camera.zoom.coerceIn(0.7f, 1.2f)
            typeface = Typeface.DEFAULT_BOLD
            color = android.graphics.Color.rgb(23, 54, 38)
        }
        val bubbleBg = Paint().apply {
            isAntiAlias = true
            color = android.graphics.Color.argb(235, 251, 247, 238)
        }
        var shown = 0
        for (v in park.visitors) {
            val msg = v.activeBubble ?: continue
            if (shown >= 3) break
            shown++
            val pos = IsoMath.worldToScreen(v.fx, v.fy, 1.55f, camera, size.width, size.height)
            val textW = bubbleTextPaint.measureText(msg) + 22f
            val h = bubbleTextPaint.textSize + 14f
            drawContext.canvas.nativeCanvas.drawRoundRect(
                pos.x - textW * 0.5f, pos.y - h, pos.x + textW * 0.5f, pos.y, 12f, 12f, bubbleBg
            )
            drawContext.canvas.nativeCanvas.drawText(msg, pos.x, pos.y - 9f, bubbleTextPaint)
        }
    }
}
