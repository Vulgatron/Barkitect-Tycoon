package com.example.game.render

import android.graphics.Paint
import android.graphics.Path as AndroidPath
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

    private var pooledSceneBuffer: LowPoly3D.SceneBuffer? = null
    private val pooledTilePath by lazy(LazyThreadSafetyMode.NONE) { Path() }
    private val pooledInsetPath by lazy(LazyThreadSafetyMode.NONE) { Path() }
    private val pooledNativeTilePath by lazy(LazyThreadSafetyMode.NONE) { AndroidPath() }
    private val pooledSelectionPath by lazy(LazyThreadSafetyMode.NONE) { Path() }
    private val pooledArrowPath by lazy(LazyThreadSafetyMode.NONE) { Path() }
    private val pooledDefaultPathStroke by lazy(LazyThreadSafetyMode.NONE) { Stroke(width = 1.25f) }
    private val butterflyColors = arrayOf(
        Color(0xFFFBBF24), Color(0xFFFB923C), Color(0xFF38BDF8), Color(0xFFF472B6), Color(0xFFFEF08A)
    )
    private val gateTextPaint by lazy(LazyThreadSafetyMode.NONE) {
        Paint().apply {
            isAntiAlias = true
            textAlign = Paint.Align.CENTER
            typeface = Typeface.DEFAULT_BOLD
            color = android.graphics.Color.WHITE
        }
    }
    private val gateBgPaint by lazy(LazyThreadSafetyMode.NONE) {
        Paint().apply {
            isAntiAlias = true
            style = Paint.Style.FILL
        }
    }
    private val popupTextPaint by lazy(LazyThreadSafetyMode.NONE) {
        Paint().apply {
            isAntiAlias = true
            textAlign = Paint.Align.CENTER
            typeface = Typeface.DEFAULT_BOLD
        }
    }
    private val popupShadowPaint by lazy(LazyThreadSafetyMode.NONE) {
        Paint().apply {
            isAntiAlias = true
            textAlign = Paint.Align.CENTER
            typeface = Typeface.DEFAULT_BOLD
            color = android.graphics.Color.argb(180, 10, 20, 14)
        }
    }
    private val bubbleTextPaint by lazy(LazyThreadSafetyMode.NONE) {
        Paint().apply {
            isAntiAlias = true
            textAlign = Paint.Align.CENTER
            typeface = Typeface.DEFAULT_BOLD
            color = android.graphics.Color.rgb(15, 23, 42)
        }
    }
    private val bubbleShadowPaint by lazy(LazyThreadSafetyMode.NONE) {
        Paint().apply {
            isAntiAlias = true
            color = android.graphics.Color.argb(56, 11, 31, 22)
        }
    }
    private val bubbleBgPaint by lazy(LazyThreadSafetyMode.NONE) {
        Paint().apply {
            isAntiAlias = true
            color = android.graphics.Color.argb(245, 255, 255, 255)
        }
    }
    private val bubbleBorderPaint by lazy(LazyThreadSafetyMode.NONE) {
        Paint().apply {
            isAntiAlias = true
            style = Paint.Style.STROKE
            strokeWidth = 1.6f
            color = android.graphics.Color.argb(38, 15, 23, 42)
        }
    }

    private fun DrawScope.isWorldPointNearViewport(
        fx: Float,
        fy: Float,
        camera: CameraState,
        marginPx: Float = 220f
    ): Boolean {
        val pt = IsoMath.worldToScreen(fx, fy, 0.4f, camera, size.width, size.height)
        return pt.x >= -marginPx && pt.x <= size.width + marginPx &&
            pt.y >= -marginPx && pt.y <= size.height + marginPx
    }

    private fun acquireSceneBuffer(
        camera: CameraState,
        width: Float,
        height: Float,
        goldenHour: Boolean
    ): LowPoly3D.SceneBuffer {
        val existing = pooledSceneBuffer
        if (existing != null) {
            existing.reset(camera, width, height, goldenHour)
            return existing
        }
        return LowPoly3D.SceneBuffer(camera, width, height, goldenHour).also { pooledSceneBuffer = it }
    }

    fun DrawScope.renderPark(
        franchise: FranchiseState,
        park: ParkState,
        activeTool: BuildTool,
        ghost: GhostPreviewState,
        selectedTarget: InspectorTarget?,
        showExpansionOverlay: Boolean
    ) {
        val renderStartNs = System.nanoTime()
        FrameProfiler.beginRenderFrame()
        val theme = GameCatalog.parkThemes[park.parkId]!!
        val camera = park.camera
        val elapsed = franchise.totalElapsedSec
        val rotDeg = camera.rotationDegrees

        // 1. Full 3D Horizon Sky Atmosphere, Sunbeams, Cumulus Clouds & Park-Specific 360° Vistas
        with(LowPoly3D) {
            draw3DHorizonSky(theme, camera, franchise.goldenHour, elapsed, park.parkId)
        }
        drawWeatherSkyTint(park.weatherState.current, franchise.goldenHour)

        // 1B. Park-Specific Real-Life 3D Surrounding World (visible even in default 38° isometric view!)
        drawParkSurroundingWorld(park, camera, franchise.goldenHour, elapsed)

        // 2. Render Locked Adjacent Expansion Plots
        drawLockedExpansionParcels(park, theme, camera, showExpansionOverlay, elapsed)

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
                is RenderItem.LitterRenderItem -> {
                    if (isWorldPointNearViewport(item.item.fx, item.item.fy, camera, 100f)) {
                        drawLitter(item.item, camera, elapsed)
                    }
                }
                is RenderItem.VisitorRenderItem -> {
                    val checkX = if (item.ownerOnly) item.v.ownerFx else item.v.fx
                    val checkY = if (item.ownerOnly) item.v.ownerFy else item.v.fy
                    if (isWorldPointNearViewport(checkX, checkY, camera, 180f)) {
                        val selected = selectedVisitorId == item.v.id
                        drawVisitorPair(item.v, camera, selected, elapsed, franchise.goldenHour, ownerOnly = item.ownerOnly)
                    }
                }
                is RenderItem.StaffRenderItem -> {
                    if (isWorldPointNearViewport(item.st.fx, item.st.fy, camera, 180f)) {
                        val selected = selectedTarget is InspectorTarget.Staff && selectedTarget.staffId == item.st.id
                        drawStaff(item.st, camera, selected, elapsed, franchise.goldenHour)
                    }
                }
            }
        }

        // 5. Water Splash Particles & Sunlit Meadow Butterflies (1-to-1 with WebGL!)
        for (p in park.particles) {
            val pos = IsoMath.worldToScreen(p.fx, p.fy, p.z, camera, size.width, size.height)
            drawCircle(p.color.copy(alpha = (1f - p.age / 0.75f).coerceIn(0f, 1f)), radius = 2.6f * camera.zoom, center = pos)
        }
        if (park.weatherState.current == WeatherType.SUNNY) {
            val bBuf = acquireSceneBuffer(camera, size.width, size.height, franchise.goldenHour)
            val firstPlot = park.ownedPlots.firstOrNull() ?: PlotCoord(1, 1)
            val baseX = (firstPlot.px + 0.5f) * GameCatalog.PLOT_SIZE
            val baseY = (firstPlot.py + 0.5f) * GameCatalog.PLOT_SIZE
            for (bi in 0 until 6) {
                val t = elapsed * (0.42f + (bi % 3) * 0.11f) + bi * 2.1f
                val bx = baseX + kotlin.math.cos(t) * (2.6f + (bi % 3) * 1.1f) + sin(t * 2.3f) * 0.6f
                val by = baseY + sin(t * 0.85f) * (2.4f + (bi % 2) * 1.2f) + kotlin.math.cos(t * 1.9f) * 0.5f
                val bz = 0.55f + sin(elapsed * 2.6f + bi * 1.7f) * 0.22f + (bi % 2) * 0.18f
                val flap = sin(elapsed * 16.0f + bi * 3.1f) * 0.055f
                val dir = kotlin.math.atan2(kotlin.math.cos(t * 0.85f).toDouble(), (-sin(t)).toDouble()).toFloat()
                val bc = kotlin.math.cos(dir)
                val bs = sin(dir)
                val col = butterflyColors[bi % butterflyColors.size]
                bBuf.addEllipsoid(bx - bs * 0.055f, by + bc * 0.055f, bz + flap, 0.042f, 0.028f, 0.010f, 2, 4, col, yawRad = dir, gloss = 0.18f)
                bBuf.addEllipsoid(bx + bs * 0.055f, by - bc * 0.055f, bz + flap, 0.042f, 0.028f, 0.010f, 2, 4, col, yawRad = dir, gloss = 0.18f)
            }
            bBuf.flush(this)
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
        } else if (park.weatherState.current == WeatherType.SUNNY) {
            // Soft sunlit miniature rim bloom from upper-right sun (1-to-1 with WebGL PWA)
            drawRect(
                brush = Brush.radialGradient(
                    colors = listOf(Color(0x1CFFF8DC), Color(0x08FFF3C7), Color.Transparent),
                    center = Offset(size.width * 0.86f, size.height * 0.08f),
                    radius = size.width * 0.72f
                )
            )
        }

        // 9. Paddock Gate Signs, Floating Cash Popups, and Visitor Thought Bubbles
        drawPaddockGateSigns(park, camera)
        drawPopupsAndBubbles(park, camera)
        FrameProfiler.recordRenderFrameNs(System.nanoTime() - renderStartNs)
    }

    internal data class GroundQuadSpec(
        val id: String,
        val x0: Float,
        val y0: Float,
        val x1: Float,
        val y1: Float,
        val z: Float,
        val depthBias: Float,
        val material: SurfaceMaterial
    )

    /**
     * Authoritative non-overlapping surrounding ground geometry for Park 1 (Neighborhood Meadow).
     * Grass regions are strictly clipped outside the sidewalk/street corridor (y = 38.2..45.2)
     * and layered with monotonic depthBias (larger = further back) to prevent angle-dependent bleed.
     */
    internal fun neighborhoodGroundLayout(): List<GroundQuadSpec> = listOf(
        GroundQuadSpec("meadow_outer_north", -24f, -24f, 60f, 38.2f, -0.22f, 1.95f, SurfaceMaterial.GRASS),
        GroundQuadSpec("meadow_outer_south", -24f, 45.2f, 60f, 58f, -0.22f, 1.95f, SurfaceMaterial.GRASS),
        GroundQuadSpec("meadow_border", -6f, -6f, 42f, 38.2f, -0.18f, 1.78f, SurfaceMaterial.GRASS),
        GroundQuadSpec("asphalt_street", -24f, 40.0f, 60f, 44.6f, -0.14f, 1.50f, SurfaceMaterial.NONE),
        GroundQuadSpec("south_curb", -24f, 44.6f, 60f, 45.2f, -0.13f, 1.44f, SurfaceMaterial.NONE),
        GroundQuadSpec("concrete_sidewalk", -24f, 38.2f, 60f, 40.0f, -0.12f, 1.42f, SurfaceMaterial.NONE)
    )

    private fun DrawScope.drawParkSurroundingWorld(
        park: ParkState,
        camera: CameraState,
        goldenHour: Boolean,
        elapsed: Float
    ) {
        val envBuf = acquireSceneBuffer(camera, size.width, size.height, goldenHour)

        fun addGroundQuad(
            x0: Float,
            y0: Float,
            x1: Float,
            y1: Float,
            z: Float,
            col: Color,
            material: SurfaceMaterial = SurfaceMaterial.NONE,
            depthBias: Float = 1.6f
        ) {
            val spanX = x1 - x0
            val spanY = y1 - y0
            val step = 6f
            // Subdivide ALL wide ground planes (including asphalt roads & sidewalks) into ~6-tile quads
            // so Painter's Algorithm sorting and near-plane clipping remain rock-solid at every angle & zoom.
            if (spanX > step + 0.5f || spanY > step + 0.5f) {
                val nx = kotlin.math.ceil((spanX / step).toDouble()).toInt().coerceAtLeast(1)
                val ny = kotlin.math.ceil((spanY / step).toDouble()).toInt().coerceAtLeast(1)
                val dx = spanX / nx
                val dy = spanY / ny
                for (ix in 0 until nx) {
                    val ax = x0 + ix * dx
                    val bx = if (ix == nx - 1) x1 else ax + dx
                    for (iy in 0 until ny) {
                        val ay = y0 + iy * dy
                        val by = if (iy == ny - 1) y1 else ay + dy
                        envBuf.addPoly(
                            verts = listOf(
                                LowPoly3D.Vec3(ax, ay, z),
                                LowPoly3D.Vec3(bx, ay, z),
                                LowPoly3D.Vec3(bx, by, z),
                                LowPoly3D.Vec3(ax, by, z)
                            ),
                            baseColor = col,
                            cullBackFace = false,
                            flatColor = false,
                            strokeAlpha = 0f,
                            depthBias = depthBias,
                            material = material
                        )
                    }
                }
            } else {
                envBuf.addPoly(
                    verts = listOf(
                        LowPoly3D.Vec3(x0, y0, z),
                        LowPoly3D.Vec3(x1, y0, z),
                        LowPoly3D.Vec3(x1, y1, z),
                        LowPoly3D.Vec3(x0, y1, z)
                    ),
                    baseColor = col,
                    cullBackFace = false,
                    flatColor = false,
                    strokeAlpha = 0f,
                    depthBias = depthBias,
                    material = material
                )
            }
        }

        when (park.parkId) {
            ParkId.LAKESIDE_RETREAT -> {
                // Vast shimmering alpine lake wrapping North, West, and East around the lakeside park
                val waterDeep = if (goldenHour) Color(0xFF2E7996) else Color(0xFF2896BE)
                val waterMid = if (goldenHour) Color(0xFF3A8DA8) else Color(0xFF38A9D0)
                val waterShore = if (goldenHour) Color(0xFF56A6BE) else Color(0xFF5CC3E0)
                val sandCol = if (goldenHour) Color(0xFFD6B588) else Color(0xFFE3CEA8)

                // Large lake expanse with real photographic water texture
                addGroundQuad(-24f, -24f, 60f, 1.5f, -0.18f, waterDeep, SurfaceMaterial.WATER)
                addGroundQuad(-24f, 1.5f, 1.2f, 44f, -0.18f, waterDeep, SurfaceMaterial.WATER)
                addGroundQuad(34.8f, 1.5f, 60f, 44f, -0.18f, waterMid, SurfaceMaterial.WATER)
                addGroundQuad(-24f, 35f, 60f, 54f, -0.22f, Color(0xFF4D7E54), SurfaceMaterial.GRASS) // South pine forest approach

                // Turquoise shallow water + warm sandy shore rim bordering the park peninsula
                addGroundQuad(-4.5f, -4.5f, 40.5f, 0.2f, -0.15f, waterShore, SurfaceMaterial.WATER)
                addGroundQuad(-4.5f, 0.2f, 0.2f, 36.2f, -0.15f, waterShore, SurfaceMaterial.WATER)
                addGroundQuad(35.8f, 0.2f, 40.5f, 36.2f, -0.15f, waterShore, SurfaceMaterial.WATER)
                addGroundQuad(-1.8f, -1.8f, 37.8f, 0.4f, -0.12f, sandCol)
                addGroundQuad(-1.8f, 0.4f, 0.4f, 36.2f, -0.12f, sandCol)
                addGroundQuad(35.6f, 0.4f, 37.8f, 36.2f, -0.12f, sandCol)

                // Animated sunlit wave shimmer ribbons on the lake
                val glintCol = if (goldenHour) Color(0x99FDE68A) else Color(0x88E0F7FF)
                val waveCoords = listOf(
                    4f to -7f, 14f to -12f, 26f to -8f, 33f to -14f,
                    -9f to 6f, -12f to 19f, -7f to 29f,
                    43f to 8f, 46f to 22f, 42f to 31f
                )
                for ((idx, pt) in waveCoords.withIndex()) {
                    val drift = sin((elapsed * 1.4f + idx * 1.2f).toDouble()).toFloat() * 0.65f
                    val wx = pt.first + drift
                    val wy = pt.second
                    envBuf.addPoly(
                        verts = listOf(
                            LowPoly3D.Vec3(wx - 1.5f, wy - 0.16f, -0.13f),
                            LowPoly3D.Vec3(wx + 1.5f, wy - 0.16f, -0.13f),
                            LowPoly3D.Vec3(wx + 1.5f, wy + 0.16f, -0.13f),
                            LowPoly3D.Vec3(wx - 1.5f, wy + 0.16f, -0.13f)
                        ),
                        baseColor = glintCol,
                        cullBackFace = false,
                        flatColor = true,
                        strokeAlpha = 0f,
                        depthBias = 1.4f
                    )
                }

                // Weathered Cedar Wooden Lakeside Pier / Dock jutting north into the lake
                val woodDeck = Color(0xFFB58654)
                val woodPost = Color(0xFF7B5230)
                envBuf.addBox(17.5f, -4.6f, -0.05f, 3.0f, 8.8f, 0.18f, woodDeck, topColor = Color(0xFFD1A06C), strokeAlpha = 0.08f, material = SurfaceMaterial.WOOD)
                envBuf.addBox(17.5f, -9.2f, -0.05f, 5.2f, 2.2f, 0.18f, woodDeck, topColor = Color(0xFFD1A06C), strokeAlpha = 0.08f, material = SurfaceMaterial.WOOD)
                for (py in listOf(-1.5f, -4.5f, -7.5f, -9.8f)) {
                    envBuf.addCylinder(16.2f, py, -0.35f, 0.14f, 0.13f, 0.85f, 8, woodPost, woodDeck, material = SurfaceMaterial.WOOD)
                    envBuf.addCylinder(18.8f, py, -0.35f, 0.14f, 0.13f, 0.85f, 8, woodPost, woodDeck, material = SurfaceMaterial.WOOD)
                }

                // Gently Bobbing 3D Sailboats out on the lake!
                val boats = listOf(
                    Triple(7.5f, -9.5f, Color(0xFFEF4444)),
                    Triple(27.5f, -11.0f, Color(0xFF2563EB)),
                    Triple(-9.5f, 14.0f, Color(0xFFF59E0B)),
                    Triple(44.0f, 15.5f, Color(0xFF0EA5E9))
                )
                for ((idx, b) in boats.withIndex()) {
                    val bob = sin((elapsed * 1.8f + idx * 1.7f).toDouble()).toFloat() * 0.08f
                    val bx = b.first + sin((elapsed * 0.25f + idx).toDouble()).toFloat() * 0.6f
                    val by = b.second
                    val yaw = idx * 0.7f - 0.3f
                    // Hull + cabin
                    envBuf.addBox(bx, by, -0.12f + bob, 2.2f, 0.86f, 0.34f, Color(0xFFF8FAFC), yawRad = yaw, topColor = b.third, strokeAlpha = 0.12f)
                    // Mast
                    envBuf.addCylinder(bx, by, 0.20f + bob, 0.05f, 0.04f, 2.35f, 5, Color(0xFF78350F))
                    // Crisp white triangular mainsail
                    envBuf.addPoly(
                        verts = listOf(
                            LowPoly3D.Vec3(bx - 0.1f, by, 0.45f + bob),
                            LowPoly3D.Vec3(bx + 1.25f, by + 0.18f, 0.48f + bob),
                            LowPoly3D.Vec3(bx, by, 2.48f + bob)
                        ),
                        baseColor = Color(0xFFFAF8F5),
                        cullBackFace = false,
                        strokeAlpha = 0.10f
                    )
                    // Accent jib sail
                    envBuf.addPoly(
                        verts = listOf(
                            LowPoly3D.Vec3(bx - 0.12f, by, 0.52f + bob),
                            LowPoly3D.Vec3(bx - 0.95f, by - 0.14f, 0.48f + bob),
                            LowPoly3D.Vec3(bx, by, 2.18f + bob)
                        ),
                        baseColor = b.third.copy(alpha = 0.92f),
                        cullBackFace = false,
                        strokeAlpha = 0.10f
                    )
                }

                // Shoreline Evergreen Pine Groves framing the south-west & south-east headlands
                val pinePts = listOf(
                    -3.5f to 38.5f, 4.5f to 39.5f, 11.5f to 40.5f, 24.5f to 39.8f,
                    31.5f to 39.0f, 38.5f to 38.2f, -3.2f to 34.0f, 38.2f to 33.5f
                )
                for ((i, pt) in pinePts.withIndex()) {
                    val sw = sin((elapsed * 1.2f + i * 1.4f).toDouble()).toFloat()
                    envBuf.addLowPolyTree(pt.first, pt.second, scale = 1.25f + (i % 3) * 0.18f, foliageColor = Color(0xFF156B45), sway = sw, deciduous = false)
                }
            }

            ParkId.DOWNTOWN_ROOFTOP -> {
                // Deep city canyon street base far below the rooftop terrace
                addGroundQuad(-26f, -26f, 62f, 62f, -7.2f, Color(0xFF1E293B))
                // Architectural concrete rooftop terrace deck apron + safety glass parapet around the park perimeter
                addGroundQuad(-1.8f, -1.8f, 37.8f, 37.8f, -0.14f, Color(0xFF64748B))
                val parapetCol = Color(0xFF94A3B8)
                val glassCol = Color(0x887DD3FC)
                // North, South, West, East rooftop parapet ledges + glass guardrails
                envBuf.addBox(18f, -1.5f, -0.14f, 39.4f, 0.55f, 0.52f, parapetCol, topColor = Color(0xFFCBD5E1), strokeAlpha = 0.10f)
                envBuf.addBox(18f, 37.5f, -0.14f, 39.4f, 0.55f, 0.52f, parapetCol, topColor = Color(0xFFCBD5E1), strokeAlpha = 0.10f)
                envBuf.addBox(-1.5f, 18f, -0.14f, 0.55f, 39.4f, 0.52f, parapetCol, topColor = Color(0xFFCBD5E1), strokeAlpha = 0.10f)
                envBuf.addBox(37.5f, 18f, -0.14f, 0.55f, 39.4f, 0.52f, parapetCol, topColor = Color(0xFFCBD5E1), strokeAlpha = 0.10f)
                envBuf.addBox(18f, -1.5f, 0.38f, 39.0f, 0.12f, 0.52f, glassCol, alpha = 0.55f, strokeAlpha = 0.08f)
                envBuf.addBox(18f, 37.5f, 0.38f, 39.0f, 0.12f, 0.52f, glassCol, alpha = 0.55f, strokeAlpha = 0.08f)
                envBuf.addBox(-1.5f, 18f, 0.38f, 0.12f, 39.0f, 0.52f, glassCol, alpha = 0.55f, strokeAlpha = 0.08f)
                envBuf.addBox(37.5f, 18f, 0.38f, 0.12f, 39.0f, 0.52f, glassCol, alpha = 0.55f, strokeAlpha = 0.08f)

                // Towering neighboring 3D glass & brick skyscrapers surrounding the rooftop!
                data class Tower(val x: Float, val y: Float, val w: Float, val d: Float, val topZ: Float, val col: Color, val winCol: Color, val hasWaterTower: Boolean)
                val glassBlue = if (goldenHour) Color(0xFF4C5F7A) else Color(0xFF4E7896)
                val glassTeal = if (goldenHour) Color(0xFF475569) else Color(0xFF3E6B84)
                val brickWarm = if (goldenHour) Color(0xFF8C4A3B) else Color(0xFF9C5544)
                val stoneGray = if (goldenHour) Color(0xFF6B6570) else Color(0xFF7B8591)
                val winSun = if (goldenHour) Color(0xFFFDE68A) else Color(0xFFB8E2F8)
                val towers = listOf(
                    Tower(3f, -10.5f, 7.5f, 6.8f, 7.8f, glassBlue, winSun, false),
                    Tower(14f, -12.0f, 8.2f, 7.2f, 10.6f, glassTeal, winSun, false),
                    Tower(25.5f, -10.0f, 6.8f, 6.4f, 5.4f, brickWarm, winSun, true),
                    Tower(35.5f, -11.5f, 7.8f, 7.0f, 8.8f, stoneGray, winSun, false),
                    Tower(-10.5f, 5.5f, 6.6f, 8.0f, 6.4f, brickWarm, winSun, true),
                    Tower(-11.5f, 19.5f, 7.4f, 8.8f, 9.4f, glassBlue, winSun, false),
                    Tower(-9.5f, 32.5f, 6.4f, 7.2f, 4.6f, stoneGray, winSun, true),
                    Tower(46.0f, 6.5f, 7.2f, 8.2f, 8.2f, glassTeal, winSun, false),
                    Tower(47.0f, 20.5f, 6.8f, 7.8f, 5.8f, brickWarm, winSun, true),
                    Tower(45.5f, 33.5f, 7.6f, 7.4f, 7.0f, glassBlue, winSun, false)
                )
                for (t in towers) {
                    val baseZ = -7.0f
                    envBuf.addBox(t.x, t.y, baseZ, t.w, t.d, t.topZ - baseZ, t.col, topColor = Color(0xFF475569), strokeAlpha = 0.14f)
                    // Reflective horizontal window bands near upper stories
                    var wz = 0.6f
                    while (wz < t.topZ - 0.8f) {
                        envBuf.addBox(t.x, t.y, wz, t.w + 0.08f, t.d + 0.08f, 0.36f, t.winCol, alpha = 0.72f, strokeAlpha = 0f)
                        wz += 1.45f
                    }
                    // Mechanical penthouse or classic NYC wooden rooftop water tower
                    if (t.hasWaterTower) {
                        envBuf.addCylinder(t.x + 1.2f, t.y - 0.8f, t.topZ, 0.12f, 0.12f, 0.95f, 4, Color(0xFF334155))
                        envBuf.addCylinder(t.x + 1.2f, t.y - 0.8f, t.topZ + 0.90f, 0.82f, 0.78f, 1.35f, 8, Color(0xFF8C5A34), Color(0xFF784A28))
                        envBuf.addCone(t.x + 1.2f, t.y - 0.8f, t.topZ + 2.25f, 0.92f, 0.68f, 8, Color(0xFF5A371E))
                    } else {
                        envBuf.addBox(t.x, t.y, t.topZ, t.w * 0.55f, t.d * 0.52f, 1.1f, Color(0xFF334155), topColor = Color(0xFF64748B), strokeAlpha = 0.12f)
                        if (t.topZ > 8.5f) {
                            envBuf.addCylinder(t.x, t.y, t.topZ + 1.1f, 0.08f, 0.03f, 2.4f, 5, Color(0xFFCBD5E1))
                        }
                    }
                }
            }

            ParkId.NEIGHBORHOOD_MEADOW -> {
                // Non-overlapping sunlit suburban meadow lawn, concrete sidewalks, and asphalt street
                val meadowOuter = if (goldenHour) Color(0xFF7D9C66) else Color(0xFF8EC27A)
                val meadowBorder = if (goldenHour) Color(0xFF8CAD72) else Color(0xFF9BCE86)
                val sidewalkCol = if (goldenHour) Color(0xFFD8D4C8) else Color(0xFFCBD5E1)
                val curbCol = if (goldenHour) Color(0xFFC2BFB4) else Color(0xFF94A3B8)
                val asphaltCol = if (goldenHour) Color(0xFF474E59) else Color(0xFF475569)

                for (quad in neighborhoodGroundLayout()) {
                    val col = when (quad.id) {
                        "meadow_outer_north", "meadow_outer_south" -> meadowOuter
                        "meadow_border" -> meadowBorder
                        "asphalt_street" -> asphaltCol
                        "south_curb" -> curbCol
                        else -> sidewalkCol
                    }
                    addGroundQuad(quad.x0, quad.y0, quad.x1, quad.y1, quad.z, col, quad.material, quad.depthBias)
                }
                for (dx in -20..56 step 5) {
                    addGroundQuad(
                        x0 = dx.toFloat(),
                        y0 = 42.1f,
                        x1 = dx + 2.4f,
                        y1 = 42.45f,
                        z = -0.10f,
                        col = Color(0xFFFDE68A),
                        material = SurfaceMaterial.NONE,
                        depthBias = 1.25f
                    )
                }

                // Charming 3D Suburban Neighborhood Cottages with pitched roofs, windows & chimneys
                data class House(val x: Float, val y: Float, val w: Float, val d: Float, val wall: Color, val roof: Color, val yaw: Float)
                val houses = listOf(
                    House(6f, -6.5f, 4.2f, 3.4f, Color(0xFFF5EFE6), Color(0xFF9A3412), 0f),
                    House(18f, -7.2f, 4.6f, 3.6f, Color(0xFFE0ECDE), Color(0xFF475569), 0f),
                    House(30f, -6.4f, 4.0f, 3.3f, Color(0xFFFEF3C7), Color(0xFF7C2D12), 0f),
                    House(-7.2f, 7.5f, 3.6f, 4.4f, Color(0xFFE2E8F0), Color(0xFF6B3E26), 0f),
                    House(-7.5f, 23.0f, 3.8f, 4.2f, Color(0xFFFDE8D7), Color(0xFF334155), 0f),
                    House(43.2f, 8.5f, 3.8f, 4.4f, Color(0xFFF5EFE6), Color(0xFF883C2C), 0f),
                    House(43.5f, 25.0f, 3.6f, 4.2f, Color(0xFFDBEAFE), Color(0xFF475569), 0f)
                )
                for (h in houses) {
                    envBuf.addCastShadow(h.x, h.y, h.w * 0.62f, h.d * 0.62f, 0.24f)
                    // Main cottage body
                    envBuf.addBox(h.x, h.y, -0.16f, h.w, h.d, 2.05f, h.wall, yawRad = h.yaw, strokeAlpha = 0.12f)
                    // Pitched shingled hip roof
                    envBuf.addCone(h.x, h.y, 1.88f, maxOf(h.w, h.d) * 0.72f, 1.45f, 4, h.roof, yawOffset = (Math.PI * 0.25).toFloat(), strokeAlpha = 0.14f)
                    // Brick chimney
                    envBuf.addBox(h.x + h.w * 0.24f, h.y - h.d * 0.16f, 2.1f, 0.55f, 0.55f, 1.25f, Color(0xFF991B1B), strokeAlpha = 0.12f)
                    // Warm sunlit windows & wooden front door
                    val winCol = if (goldenHour) Color(0xFFFDE047) else Color(0xFF93C5FD)
                    envBuf.addBox(h.x - h.w * 0.24f, h.y + h.d * 0.50f, 0.65f, 0.72f, 0.08f, 0.72f, winCol, strokeAlpha = 0.10f)
                    envBuf.addBox(h.x + h.w * 0.24f, h.y + h.d * 0.50f, 0.65f, 0.72f, 0.08f, 0.72f, winCol, strokeAlpha = 0.10f)
                    envBuf.addBox(h.x, h.y + h.d * 0.50f, -0.14f, 0.68f, 0.09f, 1.22f, Color(0xFF78350F), strokeAlpha = 0.10f)
                }

                // Neighborhood Oak & Maple Trees framing the yards around the meadow
                val oakPts = listOf(
                    -3.5f to -3.8f, 12.2f to -4.8f, 24.0f to -4.6f, 38.8f to -3.5f,
                    -4.2f to 15.2f, -4.4f to 31.0f, 39.6f to 16.5f, 39.4f to 32.0f,
                    5.5f to 36.8f, 30.5f to 36.8f
                )
                for ((i, pt) in oakPts.withIndex()) {
                    val sw = sin((elapsed * 1.15f + i * 1.3f).toDouble()).toFloat()
                    val fol = if (i % 3 == 0) Color(0xFF3E8948) else if (i % 3 == 1) Color(0xFF2D7A43) else Color(0xFF569C44)
                    envBuf.addLowPolyTree(pt.first, pt.second, scale = 1.18f + (i % 3) * 0.16f, foliageColor = fol, sway = sw, deciduous = true)
                }
            }
        }

        envBuf.flush(this)
    }

    private fun DrawScope.drawLockedExpansionParcels(
        park: ParkState,
        theme: ParkThemeSpec,
        camera: CameraState,
        highlightExpandable: Boolean,
        elapsed: Float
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

                // Lifelike 3D perimeter trees & flowering shrubs framing the park on adjacent locked plots
                if (adjacent && park.parkId != ParkId.DOWNTOWN_ROOFTOP) {
                    val treeBuf = acquireSceneBuffer(camera, size.width, size.height, goldenHour = false)
                    val sway = sin(elapsed * 1.3f + px * 1.7f + py * 2.3f)
                    val isPine = park.parkId == ParkId.LAKESIDE_RETREAT
                    val treeCol = if (isPine) Color(0xFF1A6F46) else Color(0xFF2F8046)
                    val altCol = if (isPine) Color(0xFF238252) else Color(0xFF47964A)
                    treeBuf.addLowPolyTree(x0 + 2.2f, y0 + 2.4f, scale = 1.08f, foliageColor = treeCol, sway = sway, deciduous = !isPine)
                    treeBuf.addLowPolyTree(x0 + 9.4f, y0 + 3.1f, scale = 0.92f, foliageColor = altCol, sway = -sway, deciduous = !isPine)
                    treeBuf.addLowPolyTree(x0 + 5.8f, y0 + 8.9f, scale = 1.15f, foliageColor = treeCol, sway = sway * 0.6f, deciduous = !isPine)
                    treeBuf.addParkShrub(x0 + 3.8f, y0 + 3.4f, scale = 0.95f, flowerColor = Color(0xFFFDE047))
                    treeBuf.addParkShrub(x0 + 7.6f, y0 + 7.9f, scale = 0.85f, flowerColor = Color(0xFFF9A8D4))
                    treeBuf.flush(this)
                }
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

        val showMicroDetail = z >= 0.82f
        val showCloseDetail = z >= 1.45f
        val isRainy = park.weatherState.current == WeatherType.RAINY
        val cullMargin = 140f * z.coerceAtLeast(1f)
        val nativePath = pooledNativeTilePath
        val diamond = pooledTilePath
        val marbleStroke = Stroke(width = 2.2f * z.coerceAtMost(1.8f))
        val marbleInsetStroke = Stroke(width = 1.35f * z.coerceAtMost(2.1f))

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

                    diamond.reset()
                    diamond.moveTo(c0.x, c0.y)
                    diamond.lineTo(c1.x, c1.y)
                    diamond.lineTo(c2.x, c2.y)
                    diamond.lineTo(c3.x, c3.y)
                    diamond.close()

                    val tileHash = (coord.x * 73856093) xor (coord.y * 19349663)
                    val pathTier = park.pathTiles[coord]
                    val tileColor = when {
                        pathTier != null -> GameCatalog.pathTiers[pathTier - 1].topColor
                        park.parkId == ParkId.DOWNTOWN_ROOFTOP -> {
                            if ((coord.x + coord.y) % 2 == 0) theme.grassLight else theme.grassDark
                        }
                        else -> {
                            // Natural mowed park lawn bands + subtle organic turf variation (no harsh checkerboard)
                            val stripe = (coord.x / 2) % 2 == 0
                            val base = if (stripe) theme.grassLight else theme.grassDark
                            val jitter = (((tileHash shr 5) and 7) - 3.5f) * 0.008f
                            Color(
                                (base.red + jitter).coerceIn(0f, 1f),
                                (base.green + jitter * 1.2f).coerceIn(0f, 1f),
                                (base.blue + jitter * 0.5f).coerceIn(0f, 1f),
                                1f
                            )
                        }
                    }

                    // World-locked photorealistic texture shader for grass lawns & brick/stone walkways
                    val tileMaterial = when (pathTier) {
                        null -> SurfaceMaterial.GRASS
                        1 -> SurfaceMaterial.STONE
                        2 -> SurfaceMaterial.STONE
                        3 -> SurfaceMaterial.BRICK
                        4 -> SurfaceMaterial.STONE
                        else -> SurfaceMaterial.STONE
                    }
                    val repeatScale = when (pathTier) {
                        null -> 2.8f
                        3 -> 1.45f
                        else -> 1.65f
                    }
                    val texTint = when (pathTier) {
                        null -> {
                            val stripeMul = if ((coord.x / 2) % 2 == 0) 1.0f else 0.94f
                            val jitter = (((tileHash shr 5) and 7) - 3.5f) * 0.007f
                            when (park.parkId) {
                                ParkId.DOWNTOWN_ROOFTOP -> Color(
                                    (0.76f * stripeMul + jitter).coerceIn(0f, 1f),
                                    (0.95f * stripeMul + jitter).coerceIn(0f, 1f),
                                    (0.84f * stripeMul).coerceIn(0f, 1f),
                                    1f
                                )
                                ParkId.LAKESIDE_RETREAT -> Color(
                                    (0.84f * stripeMul + jitter).coerceIn(0f, 1f),
                                    (0.97f * stripeMul + jitter).coerceIn(0f, 1f),
                                    (0.86f * stripeMul).coerceIn(0f, 1f),
                                    1f
                                )
                                else -> Color(
                                    (0.94f * stripeMul + jitter).coerceIn(0f, 1f),
                                    (1.00f * stripeMul + jitter).coerceIn(0f, 1f),
                                    (0.88f * stripeMul).coerceIn(0f, 1f),
                                    1f
                                )
                            }
                        }
                        1 -> Color(0xFFD6B995) // Warm packed earth trail
                        2 -> Color(0xFFD8DFE6) // Crisp pea gravel
                        3 -> Color(0xFFF6E7DC) // Sunlit red terracotta park brick
                        4 -> Color(0xFFE5EAF0) // Dressed granite cobblestone
                        else -> Color(0xFFFAF6EC) // Warm cream marble plaza
                    }
                    val worldPaint = ParkTextureAtlas.getWorldQuadTexturedPaint(
                        mat = tileMaterial,
                        tintColor = texTint,
                        tileX = x,
                        tileY = y,
                        tileW = 1f,
                        tileH = 1f,
                        c0 = c0,
                        c1 = c1,
                        c2 = c2,
                        c3 = c3,
                        tilesPerRepeat = repeatScale
                    )
                    if (worldPaint != null) {
                        nativePath.rewind()
                        nativePath.moveTo(c0.x, c0.y)
                        nativePath.lineTo(c1.x, c1.y)
                        nativePath.lineTo(c2.x, c2.y)
                        nativePath.lineTo(c3.x, c3.y)
                        nativePath.close()
                        drawContext.canvas.nativeCanvas.drawPath(nativePath, worldPaint)
                    } else {
                        drawPath(diamond, tileColor)
                    }

                    if (pathTier != null) {
                        val accent = GameCatalog.pathTiers[pathTier - 1].accentColor
                        drawPath(diamond, accent.copy(alpha = 0.78f), style = if (pathTier == 5) marbleStroke else pooledDefaultPathStroke)
                        if (isRainy) {
                            // Subtle wet-stone sky reflection sheen during rainy weather
                            drawPath(diamond, Color(0x1EBAE6FD))
                        }
                        val center = Offset((c0.x + c2.x) * 0.5f, (c0.y + c2.y) * 0.5f)
                        when (pathTier) {
                            1 -> { // Dirt Trail sandy pebbles & earth flecks
                                if (showMicroDetail) {
                                    val dotR = (1.2f + (tileHash and 1) * 0.5f) * z.coerceAtMost(2.2f)
                                    drawCircle(accent.copy(alpha = 0.62f), dotR, Offset(center.x - 6f * z, center.y - 1.5f * z))
                                    drawCircle(Color(0x66F5E6D3), dotR * 0.8f, Offset(center.x + 1.5f * z, center.y - 3f * z))
                                    drawCircle(accent.copy(alpha = 0.50f), dotR * 0.9f, Offset(center.x + 5.5f * z, center.y + 2f * z))
                                }
                            }
                            2 -> { // Pea Gravel speckled aggregate + clean stone curb
                                if (showMicroDetail) {
                                    val dotR = 1.05f * z.coerceAtMost(2.0f)
                                    drawCircle(Color(0x77475569), dotR, Offset(center.x - 5.5f * z, center.y - 1.8f * z))
                                    drawCircle(Color(0xAAFFFFFF), dotR * 0.85f, Offset(center.x + 2.2f * z, center.y - 2.6f * z))
                                    drawCircle(Color(0x6664748B), dotR * 0.9f, Offset(center.x + 5.2f * z, center.y + 2.1f * z))
                                    drawCircle(Color(0x88E2E8F0), dotR * 0.8f, Offset(center.x - 1.5f * z, center.y + 3.0f * z))
                                }
                            }
                            3 -> { // Park Brick running-bond terracotta mortar lines
                                val midA = Offset((c0.x + c1.x) * 0.5f, (c0.y + c1.y) * 0.5f)
                                val midB = Offset((c2.x + c3.x) * 0.5f, (c2.y + c3.y) * 0.5f)
                                val q1A = Offset(c0.x + (c1.x - c0.x) * 0.25f, c0.y + (c1.y - c0.y) * 0.25f)
                                val q1B = Offset(c3.x + (c2.x - c3.x) * 0.25f, c3.y + (c2.y - c3.y) * 0.25f)
                                drawLine(Color(0x77E7D3BE), midA, midB, strokeWidth = 1.15f * z.coerceAtMost(1.8f))
                                if (showMicroDetail) {
                                    val midC = Offset((c1.x + c2.x) * 0.5f, (c1.y + c2.y) * 0.5f)
                                    val midD = Offset((c3.x + c0.x) * 0.5f, (c3.y + c0.y) * 0.5f)
                                    drawLine(Color(0x55E7D3BE), midC, midD, strokeWidth = 1.0f * z.coerceAtMost(1.8f))
                                    drawLine(Color(0x448F3F30), q1A, q1B, strokeWidth = 0.85f * z.coerceAtMost(1.6f))
                                }
                            }
                            4 -> { // Cobblestone rounded pavers + specular stone glints
                                val midA = Offset((c0.x + c1.x) * 0.5f, (c0.y + c1.y) * 0.5f)
                                val midB = Offset((c2.x + c3.x) * 0.5f, (c2.y + c3.y) * 0.5f)
                                val midC = Offset((c1.x + c2.x) * 0.5f, (c1.y + c2.y) * 0.5f)
                                val midD = Offset((c3.x + c0.x) * 0.5f, (c3.y + c0.y) * 0.5f)
                                drawLine(accent.copy(alpha = 0.62f), midA, midB, strokeWidth = 1.25f * z.coerceAtMost(1.8f))
                                drawLine(accent.copy(alpha = 0.56f), midC, midD, strokeWidth = 1.25f * z.coerceAtMost(1.8f))
                                if (showMicroDetail) {
                                    drawCircle(Color(0x38FFFFFF), 2.0f * z.coerceAtMost(2.5f), Offset(center.x - 4f * z, center.y - 1.5f * z))
                                    drawCircle(Color(0x30FFFFFF), 1.8f * z.coerceAtMost(2.3f), Offset(center.x + 4f * z, center.y + 1.2f * z))
                                }
                            }
                            else -> { // Heated Marble Plaza with warm stone veining & inlaid double gold frame
                                pooledInsetPath.reset()
                                pooledInsetPath.moveTo(c0.x + (center.x - c0.x) * 0.16f, c0.y + (center.y - c0.y) * 0.16f)
                                pooledInsetPath.lineTo(c1.x + (center.x - c1.x) * 0.16f, c1.y + (center.y - c1.y) * 0.16f)
                                pooledInsetPath.lineTo(c2.x + (center.x - c2.x) * 0.16f, c2.y + (center.y - c2.y) * 0.16f)
                                pooledInsetPath.lineTo(c3.x + (center.x - c3.x) * 0.16f, c3.y + (center.y - c3.y) * 0.16f)
                                pooledInsetPath.close()
                                drawPath(pooledInsetPath, Color(0xAAD4AF37), style = marbleInsetStroke)
                                if (showMicroDetail) {
                                    drawLine(
                                        Color(0x30B4A58C),
                                        Offset(c0.x + (center.x - c0.x) * 0.45f, c0.y + (center.y - c0.y) * 0.45f),
                                        Offset(c2.x + (center.x - c2.x) * 0.35f, c2.y + (center.y - c2.y) * 0.35f),
                                        strokeWidth = 1.0f * z.coerceAtMost(1.8f)
                                    )
                                }
                            }
                        }
                    } else {
                        // Seamless natural meadow turf (no artificial square tile grid border!)
                        // Deterministic swaying grass tufts & wildflowers revealed at medium/close zoom!
                        if (showMicroDetail && (tileHash and 3) != 0) {
                            val center = Offset((c0.x + c2.x) * 0.5f, (c0.y + c2.y) * 0.5f)
                            val ox = (((tileHash shr 3) and 7) - 3.5f) * 2.2f * z
                            val oy = (((tileHash shr 6) and 7) - 3.5f) * 1.1f * z
                            val sway = sin(elapsed * 2.2f + coord.x * 0.7f + coord.y * 0.5f) * 1.2f * z
                            val gx = center.x + ox
                            val gy = center.y + oy
                            val bladeColor = if (park.parkId == ParkId.DOWNTOWN_ROOFTOP) Color(0x483B7D55) else Color(0x78347B2B)
                            drawLine(bladeColor, Offset(gx, gy), Offset(gx - 1.8f * z + sway, gy - 4.5f * z), strokeWidth = 1.15f * z.coerceAtMost(2.2f), cap = StrokeCap.Round)
                            drawLine(bladeColor, Offset(gx + 1.4f * z, gy + 0.5f * z), Offset(gx + 2.9f * z + sway, gy - 3.6f * z), strokeWidth = 1.05f * z.coerceAtMost(2.0f), cap = StrokeCap.Round)
                            drawLine(bladeColor.copy(alpha = 0.55f), Offset(gx - 0.6f * z, gy + 0.8f * z), Offset(gx + 0.4f * z + sway * 0.8f, gy - 3.0f * z), strokeWidth = 0.95f * z.coerceAtMost(1.8f), cap = StrokeCap.Round)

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
        goldenHour: Boolean,
        ownerOnly: Boolean = false
    ) {
        val ownerPos = IsoMath.worldToScreen(v.ownerFx, v.ownerFy, 0f, camera, size.width, size.height)
        val dogPos = IsoMath.worldToScreen(v.fx, v.fy, 0f, camera, size.width, size.height)
        val zPersp = IsoMath.perspectiveScale(
            if (ownerOnly) v.ownerFx else v.fx,
            if (ownerOnly) v.ownerFy else v.fy,
            0.2f,
            camera
        ).coerceIn(0.45f, 4.5f)

        if (selected) {
            drawCircle(
                Color(0xFFF4B942),
                radius = 15.5f * zPersp,
                center = if (ownerOnly) ownerPos else dogPos,
                style = Stroke(2.3f * zPersp)
            )
        }

        val buf = acquireSceneBuffer(camera, size.width, size.height, goldenHour)
        val isDrinking = v.activity == VisitorActivity.DRINKING
        val isLeashed = !ownerOnly && v.activity != VisitorActivity.PLAYING
        val distToTarget = if (v.activity == VisitorActivity.QUEUING) {
            kotlin.math.hypot((v.targetFx - v.ownerFx).toDouble(), (v.targetFy - v.ownerFy).toDouble())
        } else {
            kotlin.math.hypot((v.targetFx - v.fx).toDouble(), (v.targetFy - v.fy).toDouble())
        }
        val isMoving = v.activity != VisitorActivity.DRINKING && v.activity != VisitorActivity.RESTING &&
            (v.pathWaypoints.isNotEmpty() || distToTarget > 0.14)

        // --- Diverse Articulated 3D Low-Poly Owner ---
        val shirt = GameCatalog.ownerShirtColors[v.shirtColorIndex % GameCatalog.ownerShirtColors.size]
        val pantsPalette = listOf(Color(0xFF334155), Color(0xFF1E3A5F), Color(0xFF475569), Color(0xFF57534E))
        val idHash = kotlin.math.abs(v.id.hashCode())
        val pants = pantsPalette[idHash % pantsPalette.size]
        val ownerYaw = if (v.ownerHeadingRad != 0f) {
            v.ownerHeadingRad
        } else {
            kotlin.math.atan2((v.fy - v.ownerFy).toDouble(), (v.fx - v.ownerFx).toDouble()).toFloat()
        }
        val skinIdx = if (v.skinToneIndex != 0 || v.hairStyleIndex != 0) {
            v.skinToneIndex
        } else {
            idHash % GameCatalog.humanSkinTones.size
        }
        val hairColorIdx = kotlin.math.abs(v.ownerName.hashCode() + v.shirtColorIndex) % GameCatalog.humanHairColors.size

        val handAnchor = buf.addLowPolyPerson(
            fx = v.ownerFx,
            fy = v.ownerFy,
            yawRad = ownerYaw,
            shirtColor = shirt,
            pantsColor = pants,
            skinToneIndex = skinIdx,
            hairColorIndex = hairColorIdx,
            hairStyleIndex = v.hairStyleIndex,
            animPhase = v.animPhase,
            elapsed = elapsed,
            isCheering = ownerOnly,
            staffRole = null,
            isMoving = isMoving,
            holdingLeash = isLeashed
        )

        if (!ownerOnly) {
            // --- Articulated 3D Low-Poly Dog ---
            val coat = GameCatalog.dogCoatColors[v.coatColorIndex % GameCatalog.dogCoatColors.size]
            val coatAccent = when (v.coatColorIndex % 4) {
                0 -> Color(0xFFFBF7EE)
                1 -> Color(0xFF451A03)
                2 -> Color(0xFFD6C7B2)
                else -> Color(0xFF334155)
            }
            val dogScale = if (v.dogSize == DogSize.SMALL) 0.82f else 1.15f
            val playLeapZ = if (v.activity == VisitorActivity.PLAYING) abs(sin(v.animPhase * 1.4f)) * 0.22f else 0f
            val dogYaw = if (v.headingRad != 0f) {
                v.headingRad
            } else {
                kotlin.math.atan2((v.targetFy - v.fy).toDouble(), (v.targetFx - v.fx).toDouble()).toFloat()
            }

            val collarAnchor = buf.addLowPolyDog(
                fx = v.fx,
                fy = v.fy,
                zBase = playLeapZ,
                yawRad = dogYaw,
                coatColor = coat,
                accentColor = coatAccent,
                scale = dogScale,
                animPhase = v.animPhase,
                elapsed = elapsed,
                isMoving = isMoving,
                isRiding = false,
                castShadow = true,
                perkedEars = (v.dogBreed.hashCode() and 1) == 0,
                breed = v.dogBreed,
                isDrinking = isDrinking
            )

            // True 3D Catenary Leash connecting owner's animated hand directly to dog's collar!
            if (isLeashed) {
                val leashColors = listOf(Color(0xFF5A3A22), Color(0xFF3F2E21), Color(0xFF7C2D12), Color(0xFF1E3A5F))
                buf.addLeash3D(
                    handPt = handAnchor,
                    collarPt = collarAnchor,
                    elapsed = elapsed,
                    seed = (idHash % 97) * 0.13f,
                    color = leashColors[idHash % leashColors.size]
                )
            }
        }

        buf.flush(this)

        if (ownerOnly) return

        // Expanding water ripples when dog is actively drinking (tongue is animated in 3D!)
        if (isDrinking) {
            val rp = (elapsed * 2.2f + v.fy) % 1f
            drawOval(
                color = Color(0xFF7DD3FC).copy(alpha = (1f - rp) * 0.85f),
                topLeft = Offset(dogPos.x - (3.5f + rp * 7.5f) * zPersp, dogPos.y - (1.8f + rp * 3.8f) * zPersp),
                size = Size((7.0f + rp * 15f) * zPersp, (3.6f + rp * 7.6f) * zPersp),
                style = Stroke(1.3f * zPersp)
            )
        }

        // Joyful floating heart/sparkle when actively playing
        if (v.activity == VisitorActivity.PLAYING && zPersp >= 0.9f) {
            val floatUp = ((elapsed * 1.2f + v.fx) % 1f) * 10f * zPersp
            val sparkAlpha = (1f - ((elapsed * 1.2f + v.fx) % 1f)) * 0.9f
            val topPt = IsoMath.worldToScreen(v.fx, v.fy, 0.56f, camera, size.width, size.height)
            drawCircle(
                Color(0xFFFB7185).copy(alpha = sparkAlpha),
                radius = 2.4f * zPersp,
                center = Offset(topPt.x, topPt.y - floatUp)
            )
        }
    }

    private fun DrawScope.drawStaff(
        st: StaffEntity,
        camera: CameraState,
        selected: Boolean,
        elapsed: Float,
        goldenHour: Boolean
    ) {
        val pos = IsoMath.worldToScreen(st.fx, st.fy, 0f, camera, size.width, size.height)
        val zPersp = IsoMath.perspectiveScale(st.fx, st.fy, 0.25f, camera).coerceIn(0.45f, 4.5f)

        if (selected) {
            drawCircle(Color(0xFF38BDF8), radius = 16f * zPersp, center = pos, style = Stroke(2.4f * zPersp))
        }

        val buf = acquireSceneBuffer(camera, size.width, size.height, goldenHour)
        val yaw = if (st.headingRad != 0f) {
            st.headingRad
        } else {
            kotlin.math.atan2((st.targetFy - st.fy).toDouble(), (st.targetFx - st.fx).toDouble()).toFloat()
        }
        val staffMoving = st.pathWaypoints.isNotEmpty() ||
            kotlin.math.hypot((st.targetFx - st.fx).toDouble(), (st.targetFy - st.fy).toDouble()) > 0.15
        val hairColorIdx = kotlin.math.abs(st.name.hashCode()) % GameCatalog.humanHairColors.size

        buf.addLowPolyPerson(
            fx = st.fx,
            fy = st.fy,
            yawRad = yaw,
            shirtColor = st.role.uniformColor,
            pantsColor = Color(0xFF1E293B),
            skinToneIndex = st.skinToneIndex,
            hairColorIndex = hairColorIdx,
            hairStyleIndex = st.hairStyleIndex,
            animPhase = st.animPhase,
            elapsed = elapsed,
            isCheering = false,
            staffRole = st.role,
            isMoving = staffMoving,
            holdingLeash = false
        )
        buf.flush(this)

        // Crisp duty/tool indicator badge for Ranger & Scooper
        if (st.role == StaffRole.CLEANER) {
            val badgePt = IsoMath.worldToScreen(st.fx, st.fy, 0.52f, camera, size.width, size.height)
            val dutyColor = when (st.duty) {
                RangerDuty.REPAIRS -> Color(0xFFF59E0B)
                RangerDuty.CLEANING -> Color(0xFF38BDF8)
                RangerDuty.FLOATING -> Color(0xFF4ADE80)
            }
            drawCircle(dutyColor, radius = 2.6f * zPersp, center = badgePt)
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
        if (park.paddocks.isEmpty()) return
        gateTextPaint.textSize = 22f * camera.zoom.coerceIn(0.65f, 1.35f)
        for (p in park.paddocks) {
            val edge = p.gateEdges.firstOrNull() ?: continue
            val (ptA, ptB) = IsoMath.edgeEndpoints(edge)
            val (ax, ay) = ptA
            val (bx, by) = ptB
            val pos = IsoMath.worldToScreen((ax + bx) * 0.5f, (ay + by) * 0.5f, 1.35f, camera, size.width, size.height)
            gateBgPaint.color = when (p.rule) {
                PaddockRule.ALL_DOGS -> Color(0xDD15803D).toArgb()
                PaddockRule.SMALL_ONLY -> Color(0xDD0284C7).toArgb()
                PaddockRule.LARGE_ONLY -> Color(0xDDD97706).toArgb()
            }
            val label = p.rule.badge
            val w = gateTextPaint.measureText(label) + 18f
            val h = gateTextPaint.textSize + 10f
            drawContext.canvas.nativeCanvas.drawRoundRect(
                pos.x - w * 0.5f, pos.y - h, pos.x + w * 0.5f, pos.y, 10f, 10f, gateBgPaint
            )
            drawContext.canvas.nativeCanvas.drawText(label, pos.x, pos.y - 7f, gateTextPaint)
        }
    }

    private fun DrawScope.drawPopupsAndBubbles(park: ParkState, camera: CameraState) {
        if (park.popups.isNotEmpty()) {
            val pSize = 26f * camera.zoom.coerceIn(0.75f, 1.3f)
            popupTextPaint.textSize = pSize
            popupShadowPaint.textSize = pSize
            for (p in park.popups) {
                val progress = (p.age / p.maxAge).coerceIn(0f, 1f)
                val alpha = ((1f - progress) * 255).toInt().coerceIn(0, 255)
                val pos = IsoMath.worldToScreen(p.fx, p.fy, 1.1f + progress * 1.4f, camera, size.width, size.height)
                popupTextPaint.color = when (p.kind) {
                    PopupKind.CASH -> android.graphics.Color.argb(alpha, 74, 222, 128)
                    PopupKind.ALERT -> android.graphics.Color.argb(alpha, 248, 113, 113)
                    PopupKind.RATING -> android.graphics.Color.argb(alpha, 250, 204, 21)
                    PopupKind.THOUGHT -> android.graphics.Color.argb(alpha, 255, 251, 235)
                }
                popupShadowPaint.alpha = (alpha * 0.75f).toInt()
                drawContext.canvas.nativeCanvas.drawText(p.text, pos.x + 2f, pos.y + 2f, popupShadowPaint)
                drawContext.canvas.nativeCanvas.drawText(p.text, pos.x, pos.y, popupTextPaint)
            }
        }

        bubbleTextPaint.textSize = 21f * camera.zoom.coerceIn(0.7f, 1.2f)
        var shown = 0
        for (v in park.visitors) {
            val msg = v.activeBubble ?: continue
            if (shown >= 3) break
            shown++
            val pos = IsoMath.worldToScreen(v.fx, v.fy, 1.55f, camera, size.width, size.height)
            val textW = bubbleTextPaint.measureText(msg) + 24f
            val h = bubbleTextPaint.textSize + 14f
            drawContext.canvas.nativeCanvas.drawRoundRect(
                pos.x - textW * 0.5f, pos.y - h + 3f, pos.x + textW * 0.5f, pos.y + 3f, 12f, 12f, bubbleShadowPaint
            )
            drawContext.canvas.nativeCanvas.drawRoundRect(
                pos.x - textW * 0.5f, pos.y - h, pos.x + textW * 0.5f, pos.y, 12f, 12f, bubbleBgPaint
            )
            drawContext.canvas.nativeCanvas.drawRoundRect(
                pos.x - textW * 0.5f, pos.y - h, pos.x + textW * 0.5f, pos.y, 12f, 12f, bubbleBorderPaint
            )
            drawContext.canvas.nativeCanvas.drawText(msg, pos.x, pos.y - 9f, bubbleTextPaint)
        }
    }
}
