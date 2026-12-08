package com.example.game.engine

import androidx.compose.ui.geometry.Offset
import com.example.game.model.CameraState
import com.example.game.model.EdgeAxis
import com.example.game.model.EdgeKey
import com.example.game.model.GameCatalog
import com.example.game.model.GridCoord
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.sin

/**
 * Pure 2.5D Isometric Projection & Continuous 360-Degree Camera Rotation Math.
 * All tile, entity, edge, depth-sorting, and pointer-picking coordinates flow through
 * trigonometric 2D rotation so every camera angle (0°..360°) stays 100% aligned.
 */
object IsoMath {
    const val BASE_TILE_W = 68f
    const val BASE_TILE_H = 34f
    const val MIN_ZOOM = 0.5f
    const val MAX_ZOOM = 4.0f
    private const val CENTER_COORD = GameCatalog.WORLD_SIZE / 2f
    private const val DEG_TO_RAD = (PI / 180.0).toFloat()

    /**
     * Rotates world grid coordinates (fx, fy) around the world center into camera-space (rx, ry)
     * for any smooth continuous angle in degrees (0f..360f).
     */
    fun worldToRotated(fx: Float, fy: Float, rotationDegrees: Float): Pair<Float, Float> {
        val dx = fx - CENTER_COORD
        val dy = fy - CENTER_COORD
        val rad = rotationDegrees * DEG_TO_RAD
        val c = cos(rad)
        val s = sin(rad)
        return (dx * c - dy * s) to (dx * s + dy * c)
    }

    /**
     * Inverse of worldToRotated: camera-space (rx, ry) back to world (fx, fy).
     */
    fun rotatedToWorld(rx: Float, ry: Float, rotationDegrees: Float): Pair<Float, Float> {
        val rad = rotationDegrees * DEG_TO_RAD
        val c = cos(rad)
        val s = sin(rad)
        val dx = rx * c + ry * s
        val dy = -rx * s + ry * c
        return (dx + CENTER_COORD) to (dy + CENTER_COORD)
    }

    /**
     * Converts fractional world coordinates (fx, fy) and height z (in tile units) to screen Offset.
     */
    fun worldToScreen(
        fx: Float,
        fy: Float,
        z: Float,
        camera: CameraState,
        canvasWidth: Float,
        canvasHeight: Float
    ): Offset {
        val (rx, ry) = worldToRotated(fx, fy, camera.rotationDegrees)
        val halfW = (BASE_TILE_W * 0.5f) * camera.zoom
        val halfH = (BASE_TILE_H * 0.5f) * camera.zoom
        val sx = (rx - ry) * halfW + canvasWidth * 0.5f + camera.panX
        val sy = (rx + ry) * halfH - (z * BASE_TILE_H * camera.zoom) + canvasHeight * 0.5f + camera.panY
        return Offset(sx, sy)
    }

    /**
     * Converts a screen tap/drag Offset back into fractional world coordinates (fx, fy).
     */
    fun screenToWorld(
        screen: Offset,
        camera: CameraState,
        canvasWidth: Float,
        canvasHeight: Float
    ): Pair<Float, Float> {
        val halfW = (BASE_TILE_W * 0.5f) * camera.zoom
        val halfH = (BASE_TILE_H * 0.5f) * camera.zoom
        val adjX = (screen.x - canvasWidth * 0.5f - camera.panX) / halfW
        val adjY = (screen.y - canvasHeight * 0.5f - camera.panY) / halfH
        val rx = (adjX + adjY) * 0.5f
        val ry = (adjY - adjX) * 0.5f
        return rotatedToWorld(rx, ry, camera.rotationDegrees)
    }

    fun screenToTile(
        screen: Offset,
        camera: CameraState,
        canvasWidth: Float,
        canvasHeight: Float
    ): GridCoord {
        val (fx, fy) = screenToWorld(screen, camera, canvasWidth, canvasHeight)
        return GridCoord(floor(fx).toInt(), floor(fy).toInt())
    }

    /**
     * Picks the closest canonical tile edge (NORTH or WEST) to a screen touch point.
     */
    fun screenToNearestEdge(
        screen: Offset,
        camera: CameraState,
        canvasWidth: Float,
        canvasHeight: Float
    ): EdgeKey {
        val (fx, fy) = screenToWorld(screen, camera, canvasWidth, canvasHeight)
        val tx = floor(fx).toInt()
        val ty = floor(fy).toInt()
        val fracX = fx - tx
        val fracY = fy - ty

        val distWest = fracX
        val distEast = 1f - fracX
        val distNorth = fracY
        val distSouth = 1f - fracY

        val minDist = min(min(distWest, distEast), min(distNorth, distSouth))
        return when (minDist) {
            distNorth -> EdgeKey(tx, ty, EdgeAxis.NORTH)
            distSouth -> EdgeKey(tx, ty + 1, EdgeAxis.NORTH)
            distWest -> EdgeKey(tx, ty, EdgeAxis.WEST)
            else -> EdgeKey(tx + 1, ty, EdgeAxis.WEST)
        }
    }

    /**
     * Painter's algorithm depth key (larger value = closer to viewer = drawn later).
     * Works smoothly for any angle 0°..360°.
     */
    fun depthKey(fx: Float, fy: Float, rotationDegrees: Float): Float {
        val (rx, ry) = worldToRotated(fx, fy, rotationDegrees)
        return rx + ry
    }

    /**
     * Returns the two world endpoints of a canonical tile edge.
     */
    fun edgeEndpoints(edge: EdgeKey): Pair<Pair<Float, Float>, Pair<Float, Float>> =
        when (edge.axis) {
            EdgeAxis.NORTH -> (edge.x.toFloat() to edge.y.toFloat()) to ((edge.x + 1f) to edge.y.toFloat())
            EdgeAxis.WEST -> (edge.x.toFloat() to edge.y.toFloat()) to (edge.x.toFloat() to (edge.y + 1f))
        }

    /**
     * Returns directional front-facing vector (dx, dy) in world grid space for item rotation 0..3.
     */
    fun facingVector(itemRotation: Int): Pair<Float, Float> = when (((itemRotation % 4) + 4) % 4) {
        0 -> 0f to 1f   // South (+y)
        1 -> -1f to 0f  // West (-x)
        2 -> 0f to -1f  // North (-y)
        else -> 1f to 0f // East (+x)
    }
}
