package com.example.game.engine

import com.example.game.model.EdgeAxis
import com.example.game.model.EdgeKey
import com.example.game.model.FenceSegment
import com.example.game.model.GameCatalog
import com.example.game.model.GridCoord
import com.example.game.model.PaddockRule
import com.example.game.model.PaddockZone
import com.example.game.model.PlotCoord

/**
 * Automatically detects contiguous enclosed Dog Paddocks whenever perimeter fencing
 * (with at least one gate) encloses an interior group of owned tiles.
 * Preserves user-chosen PaddockRules across fence edits.
 */
object PaddockDetector {

    fun detectPaddocks(
        ownedPlots: Set<PlotCoord>,
        fences: Map<EdgeKey, FenceSegment>,
        existingPaddocks: List<PaddockZone>
    ): List<PaddockZone> {
        val ownedTiles = HashSet<GridCoord>(ownedPlots.size * 144)
        for (plot in ownedPlots) {
            val baseX = plot.px * GameCatalog.PLOT_SIZE
            val baseY = plot.py * GameCatalog.PLOT_SIZE
            for (dx in 0 until GameCatalog.PLOT_SIZE) {
                for (dy in 0 until GameCatalog.PLOT_SIZE) {
                    ownedTiles.add(GridCoord(baseX + dx, baseY + dy))
                }
            }
        }
        if (ownedTiles.isEmpty() || fences.isEmpty()) return emptyList()

        // Step 1: Flood fill from outside the owned perimeter to identify all "open" (non-enclosed) tiles.
        // Movement between adjacent tiles is blocked by ANY fence segment (including gates, which mark closure).
        val visitedOutside = HashSet<GridCoord>()
        val queue = ArrayDeque<GridCoord>()

        for (tile in ownedTiles) {
            val neighbors = listOf(
                Triple(GridCoord(tile.x, tile.y - 1), EdgeKey(tile.x, tile.y, EdgeAxis.NORTH), true),
                Triple(GridCoord(tile.x, tile.y + 1), EdgeKey(tile.x, tile.y + 1, EdgeAxis.NORTH), true),
                Triple(GridCoord(tile.x - 1, tile.y), EdgeKey(tile.x, tile.y, EdgeAxis.WEST), true),
                Triple(GridCoord(tile.x + 1, tile.y), EdgeKey(tile.x + 1, tile.y, EdgeAxis.WEST), true)
            )
            val touchesUnfencedBoundary = neighbors.any { (nTile, edge, _) ->
                nTile !in ownedTiles && !fences.containsKey(edge)
            }
            if (touchesUnfencedBoundary && visitedOutside.add(tile)) {
                queue.add(tile)
            }
        }

        while (queue.isNotEmpty()) {
            val curr = queue.removeFirst()
            for ((next, edge) in neighborEdges(curr)) {
                if (next in ownedTiles && !fences.containsKey(edge) && visitedOutside.add(next)) {
                    queue.add(next)
                }
            }
        }

        // Step 2: Remaining owned tiles not in visitedOutside are strictly enclosed by fences!
        val enclosedTiles = ownedTiles.filter { it !in visitedOutside }
        if (enclosedTiles.isEmpty()) return emptyList()

        val visitedEnclosed = HashSet<GridCoord>()
        val detected = mutableListOf<PaddockZone>()

        for (start in enclosedTiles) {
            if (!visitedEnclosed.add(start)) continue
            val component = HashSet<GridCoord>()
            val gates = HashSet<EdgeKey>()
            val compQueue = ArrayDeque<GridCoord>()
            compQueue.add(start)

            while (compQueue.isNotEmpty()) {
                val curr = compQueue.removeFirst()
                component.add(curr)
                for ((next, edge) in neighborEdges(curr)) {
                    val seg = fences[edge]
                    if (seg != null) {
                        if (seg.isGate) gates.add(edge)
                    } else if (next in ownedTiles && next !in visitedOutside && visitedEnclosed.add(next)) {
                        compQueue.add(next)
                    }
                }
            }

            // Require at least 2 tiles and at least 1 gate to count as a functional Dog Paddock
            if (component.size >= 2 && gates.isNotEmpty()) {
                val avgX = component.sumOf { it.x } / component.size
                val avgY = component.sumOf { it.y } / component.size
                val center = component.minByOrNull { (it.x - avgX) * (it.x - avgX) + (it.y - avgY) * (it.y - avgY) } ?: start

                // Preserve previous PaddockRule if overlapping an existing paddock
                val previous = existingPaddocks.maxByOrNull { prev ->
                    prev.tiles.count { it in component }
                }?.takeIf { prev -> prev.tiles.any { it in component } }

                val paddockId = previous?.id ?: "paddock_${start.x}_${start.y}"
                val rule = previous?.rule ?: PaddockRule.ALL_DOGS
                detected.add(
                    PaddockZone(
                        id = paddockId,
                        tiles = component,
                        gateEdges = gates,
                        rule = rule,
                        center = center
                    )
                )
            }
        }

        return detected
    }

    private fun neighborEdges(tile: GridCoord): List<Pair<GridCoord, EdgeKey>> = listOf(
        GridCoord(tile.x, tile.y - 1) to EdgeKey(tile.x, tile.y, EdgeAxis.NORTH),
        GridCoord(tile.x, tile.y + 1) to EdgeKey(tile.x, tile.y + 1, EdgeAxis.NORTH),
        GridCoord(tile.x - 1, tile.y) to EdgeKey(tile.x, tile.y, EdgeAxis.WEST),
        GridCoord(tile.x + 1, tile.y) to EdgeKey(tile.x + 1, tile.y, EdgeAxis.WEST)
    )
}
