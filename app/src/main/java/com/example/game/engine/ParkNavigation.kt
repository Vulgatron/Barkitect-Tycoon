package com.example.game.engine

import com.example.game.model.*
import java.util.PriorityQueue
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * Grid-based weighted A* pathfinding, reachability analysis, and hard sub-tile
 * collision avoidance for dogs, owners, and staff across the 36x36 park grid.
 *
 * Guarantees:
 * - Zero movement onto unowned/locked plots.
 * - Zero movement through solid fences (only fence gates are passable).
 * - Zero transit through amenities, concessions, or attractions.
 * - Paved paths are preferred over grass while still allowing open grass shortcuts.
 * - Boxed-in / gateless structures are detected and skipped cleanly; trapped entities recover safely.
 */
object ParkNavigation {

    private const val W = GameCatalog.WORLD_SIZE
    private const val CELL_COUNT = W * W
    private const val WALL_MARGIN = 0.20f

    private val DIRS_X = intArrayOf(0, 0, -1, 1)
    private val DIRS_Y = intArrayOf(-1, 1, 0, 0)

    /**
     * Structures where dogs may visually step onto the active play/ride surface
     * ONLY while actively in VisitorActivity.PLAYING (never during transit, and never for owners/staff).
     */
    fun isDogPlaySurface(type: StructureType): Boolean = when (type) {
        StructureType.AGILITY_RAMP,
        StructureType.WEAVE_POLES,
        StructureType.BALL_LAUNCHER,
        StructureType.SPLASH_PAD,
        StructureType.PUPPY_SLIDE,
        StructureType.BARK_CAROUSEL,
        StructureType.SPLASH_FLUME,
        StructureType.PAW_COASTER -> true
        else -> false
    }

    /** Rides where dogs sit comfortably in seats/chutes/rafts rather than standing/running. */
    fun isSeatedRide(type: StructureType): Boolean = when (type) {
        StructureType.PUPPY_SLIDE,
        StructureType.BARK_CAROUSEL,
        StructureType.SPLASH_FLUME,
        StructureType.PAW_COASTER -> true
        else -> false
    }

    /** Agility & play gear where dogs actively run, climb, weave, fetch, or splash. */
    fun isAgilityAttraction(type: StructureType): Boolean = when (type) {
        StructureType.AGILITY_RAMP,
        StructureType.WEAVE_POLES,
        StructureType.BALL_LAUNCHER,
        StructureType.SPLASH_PAD -> true
        else -> false
    }

    /** Realistic active simultaneous occupancy before extra guests wait in the single-file queue. */
    fun structureCapacity(type: StructureType): Int = when (type) {
        StructureType.PUPPY_SLIDE -> 2
        StructureType.BARK_CAROUSEL -> 4
        StructureType.SPLASH_FLUME -> 3
        StructureType.PAW_COASTER -> 6
        StructureType.AGILITY_RAMP -> 2
        StructureType.WEAVE_POLES -> 2
        StructureType.BALL_LAUNCHER -> 2
        StructureType.SPLASH_PAD -> 4
        StructureType.WATER_BOWL -> 2
        StructureType.BENCH -> 2
        StructureType.TREAT_STAND, StructureType.COFFEE_CART, StructureType.DOG_WASH -> 1
        else -> 2
    }

    data class QueueSlot(
        val fx: Float,
        val fy: Float,
        val faceYawRad: Float,
        val tile: GridCoord
    )

    /**
     * Lightweight layout cache per park so NavGrid is only rebuilt when plots,
     * fences, structures, paths, paddocks, or entrance change.
     */
    private data class CachedNav(val signature: Int, val grid: NavGrid)

    private val cache = HashMap<ParkId, CachedNav>(4)

    fun getGrid(park: ParkState, structuresOverride: List<PlacedStructure> = park.structures): NavGrid {
        val sig = computeLayoutSignature(park, structuresOverride)
        val existing = cache[park.parkId]
        if (existing != null && existing.signature == sig) {
            return existing.grid
        }
        val built = buildGrid(park, structuresOverride)
        cache[park.parkId] = CachedNav(sig, built)
        return built
    }

    private fun computeLayoutSignature(park: ParkState, structures: List<PlacedStructure>): Int {
        var h = park.ownedPlots.hashCode()
        h = 31 * h + park.entranceTile.hashCode()
        h = 31 * h + park.fences.size
        for (seg in park.fences.values) {
            h = 31 * h + seg.edge.hashCode()
            h = 31 * h + if (seg.isGate) 17 else 3
        }
        h = 31 * h + structures.size
        for (s in structures) {
            h = 31 * h + s.id.hashCode()
            h = 31 * h + s.x * 73 + s.y * 13 + s.rotation * 7
        }
        h = 31 * h + park.pathTiles.hashCode()
        h = 31 * h + park.paddocks.size
        for (p in park.paddocks) {
            h = 31 * h + p.id.hashCode()
            h = 31 * h + p.rule.ordinal
        }
        return h
    }

    fun buildGrid(park: ParkState, structures: List<PlacedStructure> = park.structures): NavGrid {
        val ownedMask = BooleanArray(CELL_COUNT)
        val structureMask = BooleanArray(CELL_COUNT)
        val moveCost = FloatArray(CELL_COUNT) { 2.15f }
        val paddockRuleByTile = arrayOfNulls<PaddockRule>(CELL_COUNT)

        for (plot in park.ownedPlots) {
            val bx = plot.px * GameCatalog.PLOT_SIZE
            val by = plot.py * GameCatalog.PLOT_SIZE
            for (dx in 0 until GameCatalog.PLOT_SIZE) {
                for (dy in 0 until GameCatalog.PLOT_SIZE) {
                    val x = bx + dx
                    val y = by + dy
                    if (x in 0 until W && y in 0 until W) {
                        ownedMask[y * W + x] = true
                    }
                }
            }
        }

        // Paved path cost preference (tier 1 = 1.0f down to tier 5 = 0.84f; grass = 2.15f)
        for ((coord, tier) in park.pathTiles) {
            if (coord.x in 0 until W && coord.y in 0 until W) {
                moveCost[coord.y * W + coord.x] = (1.0f - (tier - 1).coerceIn(0, 4) * 0.04f)
            }
        }

        for (paddock in park.paddocks) {
            for (tile in paddock.tiles) {
                if (tile.x in 0 until W && tile.y in 0 until W) {
                    paddockRuleByTile[tile.y * W + tile.x] = paddock.rule
                }
            }
        }

        for (s in structures) {
            for (tile in s.occupiedTiles()) {
                if (tile.x in 0 until W && tile.y in 0 until W && tile != park.entranceTile) {
                    structureMask[tile.y * W + tile.x] = true
                }
            }
        }

        // Precompute passable orthogonal edge masks per cell (bit 0=N, 1=S, 2=W, 3=E)
        val fences = park.fences
        fun edgePassable(x1: Int, y1: Int, dir: Int): Boolean {
            val edge = when (dir) {
                0 -> EdgeKey(x1, y1, EdgeAxis.NORTH)
                1 -> EdgeKey(x1, y1 + 1, EdgeAxis.NORTH)
                2 -> EdgeKey(x1, y1, EdgeAxis.WEST)
                else -> EdgeKey(x1 + 1, y1, EdgeAxis.WEST)
            }
            val seg = fences[edge]
            return seg == null || seg.isGate
        }

        val edgeMask = IntArray(CELL_COUNT)
        for (y in 0 until W) {
            for (x in 0 until W) {
                val idx = y * W + x
                if (!ownedMask[idx] || structureMask[idx]) continue
                var mask = 0
                for (d in 0 until 4) {
                    val nx = x + DIRS_X[d]
                    val ny = y + DIRS_Y[d]
                    if (nx in 0 until W && ny in 0 until W) {
                        val nIdx = ny * W + nx
                        if (ownedMask[nIdx] && !structureMask[nIdx] && edgePassable(x, y, d)) {
                            mask = mask or (1 shl d)
                        }
                    }
                }
                edgeMask[idx] = mask
            }
        }

        // Entrance reachability BFS
        val entrance = park.entranceTile
        val reachable = BooleanArray(CELL_COUNT)
        val reachableList = ArrayList<GridCoord>(256)
        val startTile = if (entrance.x in 0 until W && entrance.y in 0 until W &&
            ownedMask[entrance.y * W + entrance.x] && !structureMask[entrance.y * W + entrance.x]
        ) {
            entrance
        } else {
            // Fallback to nearest owned walkable tile
            var best: GridCoord? = null
            var bestD = Int.MAX_VALUE
            for (y in 0 until W) {
                for (x in 0 until W) {
                    val idx = y * W + x
                    if (ownedMask[idx] && !structureMask[idx]) {
                        val d = abs(x - entrance.x) + abs(y - entrance.y)
                        if (d < bestD) {
                            bestD = d
                            best = GridCoord(x, y)
                        }
                    }
                }
            }
            best
        }

        if (startTile != null) {
            val queue = IntArray(CELL_COUNT)
            var head = 0
            var tail = 0
            val sIdx = startTile.y * W + startTile.x
            reachable[sIdx] = true
            queue[tail++] = sIdx
            while (head < tail) {
                val cur = queue[head++]
                val cx = cur % W
                val cy = cur / W
                reachableList.add(GridCoord(cx, cy))
                val mask = edgeMask[cur]
                for (d in 0 until 4) {
                    if ((mask and (1 shl d)) != 0) {
                        val nIdx = (cy + DIRS_Y[d]) * W + (cx + DIRS_X[d])
                        if (!reachable[nIdx]) {
                            reachable[nIdx] = true
                            queue[tail++] = nIdx
                        }
                    }
                }
            }
        }

        // Compute walkable adjacent access tiles for each structure
        val accessByStructure = HashMap<String, List<GridCoord>>(structures.size * 2)
        val reachableAccessByStructure = HashMap<String, List<GridCoord>>(structures.size * 2)
        val blockedIds = HashSet<String>()

        for (s in structures) {
            val occupied = s.occupiedTiles().toSet()
            val allAccess = LinkedHashSet<GridCoord>()
            for (occ in occupied) {
                for (d in 0 until 4) {
                    val nx = occ.x + DIRS_X[d]
                    val ny = occ.y + DIRS_Y[d]
                    if (nx !in 0 until W || ny !in 0 until W) continue
                    val nCoord = GridCoord(nx, ny)
                    if (nCoord in occupied) continue
                    val nIdx = ny * W + nx
                    if (ownedMask[nIdx] && !structureMask[nIdx] && edgePassable(occ.x, occ.y, d)) {
                        allAccess.add(nCoord)
                    }
                }
            }
            val accessList = allAccess.toList()
            val reachList = accessList.filter { reachable[it.y * W + it.x] }
            accessByStructure[s.id] = accessList
            reachableAccessByStructure[s.id] = reachList
            if (reachList.isEmpty()) {
                blockedIds.add(s.id)
            }
        }

        return NavGrid(
            entranceTile = startTile ?: entrance,
            ownedMask = ownedMask,
            structureMask = structureMask,
            edgeMask = edgeMask,
            moveCost = moveCost,
            paddockRuleByTile = paddockRuleByTile,
            reachableFromEntrance = reachable,
            reachableTiles = reachableList,
            accessByStructure = accessByStructure,
            reachableAccessByStructure = reachableAccessByStructure,
            blockedStructureIds = blockedIds,
            fences = fences
        )
    }

    class NavGrid(
        val entranceTile: GridCoord,
        private val ownedMask: BooleanArray,
        private val structureMask: BooleanArray,
        private val edgeMask: IntArray,
        private val moveCost: FloatArray,
        private val paddockRuleByTile: Array<PaddockRule?>,
        private val reachableFromEntrance: BooleanArray,
        val reachableTiles: List<GridCoord>,
        private val accessByStructure: Map<String, List<GridCoord>>,
        private val reachableAccessByStructure: Map<String, List<GridCoord>>,
        val blockedStructureIds: Set<String>,
        private val fences: Map<EdgeKey, FenceSegment>
    ) {
        fun inBounds(x: Int, y: Int): Boolean = x in 0 until W && y in 0 until W

        fun isOwned(x: Int, y: Int): Boolean = inBounds(x, y) && ownedMask[y * W + x]

        fun isWalkable(x: Int, y: Int): Boolean {
            if (!inBounds(x, y)) return false
            val idx = y * W + x
            return ownedMask[idx] && !structureMask[idx]
        }

        fun isWalkable(coord: GridCoord): Boolean = isWalkable(coord.x, coord.y)

        fun isReachable(coord: GridCoord): Boolean =
            inBounds(coord.x, coord.y) && reachableFromEntrance[coord.y * W + coord.x]

        fun canStep(from: GridCoord, to: GridCoord): Boolean {
            val dx = to.x - from.x
            val dy = to.y - from.y
            if (abs(dx) + abs(dy) != 1) return false
            if (!isWalkable(from) || !isWalkable(to)) return false
            val dir = when {
                dy == -1 -> 0
                dy == 1 -> 1
                dx == -1 -> 2
                else -> 3
            }
            return (edgeMask[from.y * W + from.x] and (1 shl dir)) != 0
        }

        fun accessTiles(structureId: String): List<GridCoord> =
            accessByStructure[structureId] ?: emptyList()

        fun reachableAccessTiles(structureId: String): List<GridCoord> =
            reachableAccessByStructure[structureId] ?: emptyList()

        fun isStructureReachable(structureId: String): Boolean =
            !reachableAccessByStructure[structureId].isNullOrEmpty()

        /**
         * Returns the nearest walkable tile connected to the park entrance, used both to
         * gently free trapped entities and to ensure spawning stays strictly inside owned plots.
         */
        fun nearestReachableTile(fx: Float, fy: Float): GridCoord {
            val tx = floor(fx).toInt()
            val ty = floor(fy).toInt()
            if (inBounds(tx, ty) && reachableFromEntrance[ty * W + tx]) {
                return GridCoord(tx, ty)
            }
            if (reachableTiles.isEmpty()) return entranceTile
            var best = reachableTiles.first()
            var bestDistSq = Float.MAX_VALUE
            for (tile in reachableTiles) {
                val dx = (tile.x + 0.5f) - fx
                val dy = (tile.y + 0.5f) - fy
                val dSq = dx * dx + dy * dy
                if (dSq < bestDistSq) {
                    bestDistSq = dSq
                    best = tile
                }
            }
            return best
        }

        /**
         * Picks a safe walkable tile inside the park near the Admission Gate
         * (works regardless of whether the gate sits on North, South, East, or West perimeter).
         */
        fun entranceStagingTile(): GridCoord {
            val e = entranceTile
            if (!isWalkable(e)) return nearestReachableTile(e.x + 0.5f, e.y + 0.5f)
            // Prefer a neighbor 1 tile inward from the gate that is passable and preferably paved
            val candidates = ArrayList<GridCoord>(4)
            val mask = edgeMask[e.y * W + e.x]
            for (d in 0 until 4) {
                if ((mask and (1 shl d)) != 0) {
                    candidates.add(GridCoord(e.x + DIRS_X[d], e.y + DIRS_Y[d]))
                }
            }
            return candidates.minByOrNull { moveCost[it.y * W + it.x] } ?: e
        }

        /**
         * Hard sub-tile collision clamp: keeps (fx, fy) strictly inside its walkable tile
         * with a safety margin away from any blocked neighbor (solid fence, structure, or unowned border).
         */
        fun clampPositionInTile(fx: Float, fy: Float, tile: GridCoord): Pair<Float, Float> {
            if (!isWalkable(tile)) {
                val safe = nearestReachableTile(fx, fy)
                return (safe.x + 0.5f) to (safe.y + 0.5f)
            }
            val mask = edgeMask[tile.y * W + tile.x]
            val minY = if ((mask and (1 shl 0)) == 0) tile.y + WALL_MARGIN else tile.y + 0.02f
            val maxY = if ((mask and (1 shl 1)) == 0) tile.y + 1f - WALL_MARGIN else tile.y + 0.98f
            val minX = if ((mask and (1 shl 2)) == 0) tile.x + WALL_MARGIN else tile.x + 0.02f
            val maxX = if ((mask and (1 shl 3)) == 0) tile.x + 1f - WALL_MARGIN else tile.x + 0.98f
            return fx.coerceIn(minX, maxX) to fy.coerceIn(minY, maxY)
        }

        /**
         * Weighted multi-goal A* pathfinder across walkable owned tiles, respecting solid fences,
         * structure footprints, optional dog paddock size rules, and paved path cost preference.
         *
         * Returns:
         * - emptyList() if [start] is already in [goals]
         * - non-empty List<GridCoord> of tile steps (excluding [start], ending at the chosen goal)
         * - null if no valid route exists
         */
        fun findPath(
            start: GridCoord,
            goals: Collection<GridCoord>,
            dogSize: DogSize? = null
        ): List<GridCoord>? {
            if (!isWalkable(start) || goals.isEmpty()) return null
            val validGoals = goals.filter { isWalkable(it) }
            if (validGoals.isEmpty()) return null
            if (start in validGoals) return emptyList()

            val startIdx = start.y * W + start.x
            val goalSet = BooleanArray(CELL_COUNT)
            for (g in validGoals) {
                goalSet[g.y * W + g.x] = true
            }

            fun heuristic(x: Int, y: Int): Float {
                var minMan = Int.MAX_VALUE
                for (g in validGoals) {
                    val m = abs(x - g.x) + abs(y - g.y)
                    if (m < minMan) minMan = m
                }
                return minMan * 0.84f
            }

            val gScore = FloatArray(CELL_COUNT) { Float.POSITIVE_INFINITY }
            val cameFrom = IntArray(CELL_COUNT) { -1 }
            val closed = BooleanArray(CELL_COUNT)

            gScore[startIdx] = 0f
            val open = PriorityQueue<Long>(64) { a, b ->
                val fa = Float.fromBits((a ushr 32).toInt())
                val fb = Float.fromBits((b ushr 32).toInt())
                fa.compareTo(fb)
            }
            fun pack(f: Float, idx: Int): Long = (f.toRawBits().toLong() shl 32) or (idx.toLong() and 0xFFFFFFFFL)
            open.add(pack(heuristic(start.x, start.y), startIdx))

            var reachedIdx = -1
            while (open.isNotEmpty()) {
                val cur = (open.poll() and 0xFFFFFFFFL).toInt()
                if (closed[cur]) continue
                if (goalSet[cur]) {
                    reachedIdx = cur
                    break
                }
                closed[cur] = true
                val cx = cur % W
                val cy = cur / W
                val mask = edgeMask[cur]
                val curG = gScore[cur]

                for (d in 0 until 4) {
                    if ((mask and (1 shl d)) == 0) continue
                    val nx = cx + DIRS_X[d]
                    val ny = cy + DIRS_Y[d]
                    val nIdx = ny * W + nx
                    if (closed[nIdx]) continue

                    // Visitors obey breed-size paddock rules so large dogs don't cut through Small-Only runs
                    if (dogSize != null && !goalSet[nIdx]) {
                        val rule = paddockRuleByTile[nIdx]
                        val blockedByRule = (rule == PaddockRule.SMALL_ONLY && dogSize == DogSize.LARGE) ||
                            (rule == PaddockRule.LARGE_ONLY && dogSize == DogSize.SMALL)
                        if (blockedByRule) continue
                    }

                    val tentativeG = curG + moveCost[nIdx]
                    if (tentativeG < gScore[nIdx]) {
                        cameFrom[nIdx] = cur
                        gScore[nIdx] = tentativeG
                        open.add(pack(tentativeG + heuristic(nx, ny), nIdx))
                    }
                }
            }

            if (reachedIdx == -1) return null

            // Reconstruct path from start -> reachedIdx (excluding start)
            val rev = ArrayList<GridCoord>(24)
            var node = reachedIdx
            while (node != -1 && node != startIdx) {
                rev.add(GridCoord(node % W, node / W))
                node = cameFrom[node]
            }
            rev.reverse()
            return rev
        }

        /**
         * Validates that a continuous segment stays strictly inside walkable tiles without crossing
         * a solid fence or non-walkable tile corner. Used to safely position an owner trailing their dog.
         */
        fun isSegmentPassable(x0: Float, y0: Float, x1: Float, y1: Float): Boolean {
            val t0 = GridCoord(floor(x0).toInt(), floor(y0).toInt())
            val t1 = GridCoord(floor(x1).toInt(), floor(y1).toInt())
            if (!isWalkable(t0) || !isWalkable(t1)) return false
            if (t0 == t1) return true
            if (abs(t1.x - t0.x) + abs(t1.y - t0.y) == 1) {
                return canStep(t0, t1)
            }
            // Diagonal adjacent tiles: passable only if at least one L-corner is completely open
            if (abs(t1.x - t0.x) == 1 && abs(t1.y - t0.y) == 1) {
                val c1 = GridCoord(t1.x, t0.y)
                val c2 = GridCoord(t0.x, t1.y)
                val path1 = canStep(t0, c1) && canStep(c1, t1)
                val path2 = canStep(t0, c2) && canStep(c2, t1)
                return path1 && path2
            }
            return false
        }

        /**
         * Moves an entity cleanly along its ordered tile waypoints without ever clipping a fence,
         * structure footprint, or unowned plot border.
         *
         * Returns: (newFx, newFy, remainingWaypoints, reachedEnd, pathBlocked)
         */
        fun advanceAlongWaypoints(
            curFx: Float,
            curFy: Float,
            waypoints: List<GridCoord>,
            maxDistance: Float
        ): PathStepResult {
            val startTile = GridCoord(floor(curFx).toInt(), floor(curFy).toInt())
            if (!isWalkable(startTile)) {
                val safe = nearestReachableTile(curFx, curFy)
                return PathStepResult(
                    fx = safe.x + 0.5f,
                    fy = safe.y + 0.5f,
                    remainingWaypoints = emptyList(),
                    reachedGoal = false,
                    needsRepath = true
                )
            }

            if (waypoints.isEmpty()) {
                val (cx, cy) = clampPositionInTile(curFx, curFy, startTile)
                return PathStepResult(cx, cy, emptyList(), reachedGoal = true, needsRepath = false)
            }

            var x = curFx
            var y = curFy
            var remainingBudget = maxDistance
            var idx = 0

            while (idx < waypoints.size && remainingBudget > 0.001f) {
                val curTile = GridCoord(floor(x).toInt(), floor(y).toInt())
                val nextTile = waypoints[idx]

                // Verify waypoint validity (handles live fence/structure edits cleanly)
                if (!isWalkable(nextTile) || (nextTile != curTile && !canStep(curTile, nextTile))) {
                    val (cx, cy) = clampPositionInTile(x, y, curTile)
                    return PathStepResult(
                        fx = cx,
                        fy = cy,
                        remainingWaypoints = emptyList(),
                        reachedGoal = false,
                        needsRepath = true
                    )
                }

                val targetX = nextTile.x + 0.5f
                val targetY = nextTile.y + 0.5f
                val dx = targetX - x
                val dy = targetY - y
                val dist = hypot(dx, dy)

                if (dist <= remainingBudget + 0.04f) {
                    x = targetX
                    y = targetY
                    remainingBudget = max(0f, remainingBudget - dist)
                    idx++
                } else {
                    val nx = x + (dx / dist) * remainingBudget
                    val ny = y + (dy / dist) * remainingBudget
                    val nextTileAfter = GridCoord(floor(nx).toInt(), floor(ny).toInt())
                    if (nextTileAfter == curTile || nextTileAfter == nextTile) {
                        x = nx
                        y = ny
                    } else {
                        // Snap to boundary between curTile and nextTile to prevent diagonal corner bleed
                        x = targetX
                        y = targetY
                        idx++
                    }
                    remainingBudget = 0f
                }
            }

            val finalTile = GridCoord(floor(x).toInt(), floor(y).toInt())
            val (clampedX, clampedY) = clampPositionInTile(x, y, finalTile)
            val remaining = if (idx < waypoints.size) waypoints.subList(idx, waypoints.size) else emptyList()
            return PathStepResult(
                fx = clampedX,
                fy = clampedY,
                remainingWaypoints = remaining,
                reachedGoal = remaining.isEmpty(),
                needsRepath = false
            )
        }

        /**
         * Safely advances the owner behind the dog along walkable tiles only,
         * never crossing a solid fence, structure footprint, or locked plot border.
         */
        fun advanceOwnerSafely(
            ownerFx: Float,
            ownerFy: Float,
            anchorFx: Float,
            anchorFy: Float,
            maxStep: Float,
            preferredDist: Float = 0.36f
        ): Pair<Float, Float> {
            val anchorTile = GridCoord(floor(anchorFx).toInt(), floor(anchorFy).toInt())
            val safeAnchorTile = if (isWalkable(anchorTile)) anchorTile else nearestReachableTile(anchorFx, anchorFy)
            val ownerTile = GridCoord(floor(ownerFx).toInt(), floor(ownerFy).toInt())

            // If owner is ever on a non-walkable tile or separated by a solid wall, gently place on dog's walkable tile
            if (!isWalkable(ownerTile) || !isReachable(ownerTile)) {
                val (cx, cy) = clampPositionInTile(safeAnchorTile.x + 0.42f, safeAnchorTile.y + 0.58f, safeAnchorTile)
                return cx to cy
            }

            val dx = anchorFx - ownerFx
            val dy = anchorFy - ownerFy
            val dist = hypot(dx, dy)

            // If owner is close enough and has unobstructed line-of-walk to anchor, gently maintain leash spacing
            if (dist <= preferredDist) {
                return clampPositionInTile(ownerFx, ownerFy, ownerTile)
            }

            if (dist < 2.2f && isSegmentPassable(ownerFx, ownerFy, anchorFx, anchorFy)) {
                val move = min(dist - preferredDist * 0.85f, maxStep).coerceAtLeast(0f)
                if (move > 0.005f) {
                    val nx = ownerFx + (dx / dist) * move
                    val ny = ownerFy + (dy / dist) * move
                    val nTile = GridCoord(floor(nx).toInt(), floor(ny).toInt())
                    if (isWalkable(nTile) && (nTile == ownerTile || canStep(ownerTile, nTile))) {
                        return clampPositionInTile(nx, ny, nTile)
                    }
                }
                return clampPositionInTile(ownerFx, ownerFy, ownerTile)
            }

            // Otherwise route owner one tile step along A* toward the dog's walkable anchor tile!
            val path = findPath(ownerTile, listOf(safeAnchorTile))
            if (path == null) {
                // Disconnected by a newly built wall -> gently reunite with dog on safe anchor tile
                val (cx, cy) = clampPositionInTile(safeAnchorTile.x + 0.45f, safeAnchorTile.y + 0.55f, safeAnchorTile)
                return cx to cy
            }
            if (path.isEmpty()) {
                val (cx, cy) = clampPositionInTile(ownerFx, ownerFy, ownerTile)
                return cx to cy
            }
            val stepResult = advanceAlongWaypoints(ownerFx, ownerFy, path, maxStep)
            return stepResult.fx to stepResult.fy
        }

        /**
         * Computes a tidy single-file queue starting at the structure's preferred entrance access tile
         * and extending backward along connected walkable path tiles (or straight back across open lawn).
         * Slots are evenly spaced (~0.76 tiles apart) and face smoothly toward the ride/shop entrance.
         */
        fun computeQueueSlots(
            structure: PlacedStructure,
            pathTiles: Map<GridCoord, Int>,
            maxSlots: Int = 8
        ): List<QueueSlot> {
            val access = reachableAccessTiles(structure.id)
            if (access.isEmpty()) return emptyList()

            val scx = structure.centerFx()
            val scy = structure.centerFy()

            // Pick canonical entrance tile: prefer path tile, then closest to front/south-east approach
            val headTile = access.minByOrNull { t ->
                val isPathBonus = if (pathTiles.containsKey(t)) -10f else 0f
                val frontBias = -(t.y - scy) * 0.35f - (t.x - scx) * 0.15f
                isPathBonus + frontBias + hypot(t.x + 0.5f - scx, t.y + 0.5f - scy) * 0.25f
            } ?: access.first()

            // Trace backward chain of walkable tiles preferring connected paths
            val tileChain = ArrayList<GridCoord>(maxSlots + 1)
            val visited = HashSet<GridCoord>(maxSlots * 2)
            tileChain.add(headTile)
            visited.add(headTile)

            var outDx = (headTile.x + 0.5f) - scx
            var outDy = (headTile.y + 0.5f) - scy
            val outLen = hypot(outDx, outDy).coerceAtLeast(0.01f)
            outDx /= outLen
            outDy /= outLen

            var cur = headTile
            while (tileChain.size < maxSlots + 2) {
                var bestNext: GridCoord? = null
                var bestScore = Float.NEGATIVE_INFINITY
                for (d in 0 until 4) {
                    val cand = GridCoord(cur.x + DIRS_X[d], cur.y + DIRS_Y[d])
                    if (cand in visited || !isWalkable(cand) || !isReachable(cand) || !canStep(cur, cand)) continue
                    val dotOut = DIRS_X[d] * outDx + DIRS_Y[d] * outDy
                    val pathBonus = if (pathTiles.containsKey(cand)) 3.2f else 0f
                    val awayFromStruct = hypot(cand.x + 0.5f - scx, cand.y + 0.5f - scy) * 0.35f
                    val score = pathBonus + dotOut * 1.8f + awayFromStruct
                    if (score > bestScore) {
                        bestScore = score
                        bestNext = cand
                    }
                }
                if (bestNext == null) break
                outDx = (bestNext.x - cur.x).toFloat()
                outDy = (bestNext.y - cur.y).toFloat()
                tileChain.add(bestNext)
                visited.add(bestNext)
                cur = bestNext
            }

            // Resample the polyline at uniform 0.78-tile spacing for crisp single-file queuing
            val slots = ArrayList<QueueSlot>(maxSlots)
            val spacing = 0.78f
            val pts = tileChain.map { (it.x + 0.5f) to (it.y + 0.5f) }

            fun sampleAtDist(distAlong: Float): Pair<Float, Float> {
                if (pts.size <= 1 || distAlong <= 0f) return pts.first()
                var rem = distAlong
                for (i in 0 until pts.size - 1) {
                    val (ax, ay) = pts[i]
                    val (bx, by) = pts[i + 1]
                    val seg = hypot(bx - ax, by - ay).coerceAtLeast(0.001f)
                    if (rem <= seg) {
                        val f = rem / seg
                        return (ax + (bx - ax) * f) to (ay + (by - ay) * f)
                    }
                    rem -= seg
                }
                return pts.last()
            }

            for (slotIdx in 0 until maxSlots) {
                val (rawX, rawY) = sampleAtDist(slotIdx * spacing)
                val tile = GridCoord(floor(rawX).toInt(), floor(rawY).toInt())
                val safeTile = if (isWalkable(tile) && isReachable(tile)) tile else tileChain.last()
                val (cx, cy) = clampPositionInTile(rawX, rawY, safeTile)
                val lookX = if (slotIdx == 0) scx else slots[slotIdx - 1].fx
                val lookY = if (slotIdx == 0) scy else slots[slotIdx - 1].fy
                val yaw = kotlin.math.atan2((lookY - cy).toDouble(), (lookX - cx).toDouble()).toFloat()
                slots.add(QueueSlot(cx, cy, yaw, safeTile))
            }
            return slots
        }

        /**
         * Safely nudges a position by (dx, dy) only if the destination remains on a walkable,
         * reachable tile without crossing a solid fence or structure boundary.
         */
        fun tryNudgeWalkable(curFx: Float, curFy: Float, dx: Float, dy: Float): Pair<Float, Float> {
            val curTile = GridCoord(floor(curFx).toInt(), floor(curFy).toInt())
            if (!isWalkable(curTile)) return curFx to curFy
            val nx = curFx + dx
            val ny = curFy + dy
            val nextTile = GridCoord(floor(nx).toInt(), floor(ny).toInt())
            if (nextTile == curTile) {
                return clampPositionInTile(nx, ny, curTile)
            }
            if (isWalkable(nextTile) && isReachable(nextTile) && canStep(curTile, nextTile)) {
                return clampPositionInTile(nx, ny, nextTile)
            }
            // Slide along single axis if diagonal nudge hit a wall
            val txOnly = GridCoord(floor(nx).toInt(), floor(curFy).toInt())
            if (isWalkable(txOnly) && (txOnly == curTile || canStep(curTile, txOnly))) {
                return clampPositionInTile(nx, curFy, txOnly)
            }
            val tyOnly = GridCoord(floor(curFx).toInt(), floor(ny).toInt())
            if (isWalkable(tyOnly) && (tyOnly == curTile || canStep(curTile, tyOnly))) {
                return clampPositionInTile(curFx, ny, tyOnly)
            }
            return clampPositionInTile(curFx, curFy, curTile)
        }
    }

    data class PathStepResult(
        val fx: Float,
        val fy: Float,
        val remainingWaypoints: List<GridCoord>,
        val reachedGoal: Boolean,
        val needsRepath: Boolean
    )
}
