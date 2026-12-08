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
import kotlin.math.tan

/**
 * Full 3D Perspective Orbit & Pitch Projection Engine.
 * Supports smooth 360-degree yaw orbit, 14°..72° pitch tilt down to dog eye-level,
 * perspective foreshortening, exact ray-to-ground-plane unprojection for tapping/building,
 * and depth keys aligned with the 3D camera eye vector.
 */
object IsoMath {
    const val BASE_TILE_W = 68f
    const val BASE_TILE_H = 34f
    const val BASE_3D_SCALE = 48.08326f // BASE_TILE_W / sqrt(2)
    const val CAMERA_DIST = 26f         // Virtual 3D camera orbital distance in tile units
    const val MIN_ZOOM = 0.5f
    const val MAX_ZOOM = 4.0f
    const val MIN_PITCH = 14f           // Dramatic dog eye-level tilt
    const val MAX_PITCH = 72f           // High tactical overhead angle
    const val DEFAULT_PITCH = 38f       // Classic toy-diorama 3D tilt
    const val EYE_LEVEL_PITCH = 18f     // Quick preset for dog-level viewing

    private const val CENTER_COORD = GameCatalog.WORLD_SIZE / 2f
    private const val DEG_TO_RAD = (PI / 180.0).toFloat()
    private const val SQRT1_2 = 0.70710678f
    private const val MIN_SIN_P_PAN = 0.28f

    /**
     * Rotates world grid coordinates (fx, fy) around the world center into camera-space (rx, ry)
     * for any smooth continuous yaw angle in degrees (0f..360f).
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
     * Computes 3D camera eye-space coordinates (eyeX, eyeY, eyeDepth) for world point (fx, fy, z).
     * eyeDepth > 0 means in front of camera; larger eyeDepth = farther away.
     */
    fun worldToEye(fx: Float, fy: Float, z: Float, camera: CameraState): Triple<Float, Float, Float> {
        val (rx, ry) = worldToRotated(fx, fy, camera.rotationDegrees)
        val pitchRad = camera.clampedPitch * DEG_TO_RAD
        val sinP = sin(pitchRad)
        val cosP = cos(pitchRad)
        val tileScale = BASE_3D_SCALE * camera.zoom

        val u = (rx - ry) * SQRT1_2
        val v = (rx + ry) * SQRT1_2
        val panU = camera.panX / tileScale
        val panV = camera.panY / (tileScale * sinP.coerceAtLeast(MIN_SIN_P_PAN))

        val pu = u + panU
        val pv = v + panV

        val eyeX = pu
        val eyeY = -pv * sinP + z * cosP
        val eyeDepth = CAMERA_DIST - pv * cosP - z * sinP
        return Triple(eyeX, eyeY, eyeDepth)
    }

    /**
     * Returns camera eye depth for 3D painter sorting (smaller eyeDepth = closer to viewer).
     */
    fun eyeDepth(fx: Float, fy: Float, z: Float, camera: CameraState): Float =
        worldToEye(fx, fy, z, camera).third

    /**
     * Converts fractional world coordinates (fx, fy) and height z (in tile units)
     * through full 3D perspective projection to screen Offset.
     */
    fun worldToScreen(
        fx: Float,
        fy: Float,
        z: Float,
        camera: CameraState,
        canvasWidth: Float,
        canvasHeight: Float
    ): Offset {
        val (eyeX, eyeY, eyeDepth) = worldToEye(fx, fy, z, camera)
        val focal = CAMERA_DIST * BASE_3D_SCALE * camera.zoom
        val safeDepth = eyeDepth.coerceAtLeast(3.2f)
        val persp = focal / safeDepth
        val sx = canvasWidth * 0.5f + eyeX * persp
        val sy = canvasHeight * 0.5f - eyeY * persp
        return Offset(sx, sy)
    }

    /**
     * Returns perspective-adjusted pixel scale factor at world point (fx, fy, z)
     * so sprites, particles, and strokes scale naturally with 3D distance.
     */
    fun perspectiveScale(fx: Float, fy: Float, z: Float, camera: CameraState): Float {
        val depth = worldToEye(fx, fy, z, camera).third.coerceAtLeast(3.2f)
        return (CAMERA_DIST / depth) * camera.zoom
    }

    /**
     * Returns the screen Y coordinate of the 3D ground-plane horizon line.
     */
    fun horizonY(camera: CameraState, canvasHeight: Float): Float {
        val pitchRad = camera.clampedPitch * DEG_TO_RAD
        val focal = CAMERA_DIST * BASE_3D_SCALE * camera.zoom
        return canvasHeight * 0.5f - focal * tan(pitchRad)
    }

    /**
     * Computes (panX, panY) that centers world point (fx, fy, 0) in the 3D viewport.
     */
    fun panForWorldFocus(
        fx: Float,
        fy: Float,
        zoom: Float,
        rotationDegrees: Float,
        pitchDegrees: Float
    ): Pair<Float, Float> {
        val (rx, ry) = worldToRotated(fx, fy, rotationDegrees)
        val pitchRad = pitchDegrees.coerceIn(MIN_PITCH, MAX_PITCH) * DEG_TO_RAD
        val sinP = sin(pitchRad)
        val tileScale = BASE_3D_SCALE * zoom
        val u = (rx - ry) * SQRT1_2
        val v = (rx + ry) * SQRT1_2
        val panX = -u * tileScale
        val panY = -v * tileScale * sinP.coerceAtLeast(MIN_SIN_P_PAN)
        return panX to panY
    }

    /**
     * Returns the exact world ground-plane coordinate (fx, fy) currently sitting at the
     * active focal point (center) of the 3D viewport (eyeX = 0, eyeY = 0, z = 0).
     */
    fun cameraFocusWorld(camera: CameraState): Pair<Float, Float> {
        val pitchRad = camera.clampedPitch * DEG_TO_RAD
        val sinP = sin(pitchRad).coerceAtLeast(MIN_SIN_P_PAN)
        val tileScale = BASE_3D_SCALE * camera.zoom
        val u = -camera.panX / tileScale
        val v = -camera.panY / (tileScale * sinP)
        val rx = (u + v) * SQRT1_2
        val ry = (v - u) * SQRT1_2
        return rotatedToWorld(rx, ry, camera.rotationDegrees)
    }

    /**
     * Orbits, tilts, or zooms the camera directly around the active focal point of the screen,
     * keeping the currently centered world point pinned cleanly in place.
     */
    fun orbitAroundFocus(
        camera: CameraState,
        nextRotationDegrees: Float = camera.rotationDegrees,
        nextPitchDegrees: Float = camera.pitchDegrees,
        nextZoom: Float = camera.zoom
    ): CameraState {
        val (focusFx, focusFy) = cameraFocusWorld(camera)
        val clampedZoom = nextZoom.coerceIn(MIN_ZOOM, MAX_ZOOM)
        val clampedPitch = nextPitchDegrees.coerceIn(MIN_PITCH, MAX_PITCH)
        val normRot = ((nextRotationDegrees % 360f) + 360f) % 360f
        val (rawPanX, rawPanY) = panForWorldFocus(focusFx, focusFy, clampedZoom, normRot, clampedPitch)
        val limitX = 1400f * clampedZoom.coerceAtLeast(1f)
        val limitY = 950f * clampedZoom.coerceAtLeast(1f)
        return camera.copy(
            panX = rawPanX.coerceIn(-limitX, limitX),
            panY = rawPanY.coerceIn(-limitY, limitY),
            zoom = clampedZoom,
            rotationDegrees = normRot,
            pitchDegrees = clampedPitch
        )
    }

    /**
     * Exact 3D ray-to-ground-plane (z = 0) unprojection from screen coordinates back to world (fx, fy).
     */
    fun screenToWorld(
        screen: Offset,
        camera: CameraState,
        canvasWidth: Float,
        canvasHeight: Float
    ): Pair<Float, Float> {
        val pitchRad = camera.clampedPitch * DEG_TO_RAD
        val sinP = sin(pitchRad)
        val cosP = cos(pitchRad)
        val tileScale = BASE_3D_SCALE * camera.zoom
        val focal = CAMERA_DIST * tileScale

        val sx = (screen.x - canvasWidth * 0.5f) / focal
        val sy = (canvasHeight * 0.5f - screen.y) / focal

        // Solve sy = (-pv * sinP) / (D - pv * cosP) for pv; clamp denominator above horizon
        val denom = (sy * cosP - sinP).let { if (it > -0.04f) -0.04f else it }
        val pv = (sy * CAMERA_DIST) / denom
        val pu = sx * (CAMERA_DIST - pv * cosP)

        val panU = camera.panX / tileScale
        val panV = camera.panY / (tileScale * sinP.coerceAtLeast(MIN_SIN_P_PAN))
        val u = pu - panU
        val v = pv - panV

        val rx = (u + v) * SQRT1_2
        val ry = (v - u) * SQRT1_2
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
     * Depth key (larger value = closer to viewer = drawn later).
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
