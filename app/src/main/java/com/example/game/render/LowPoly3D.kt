package com.example.game.render

import android.graphics.Path as AndroidPath
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import com.example.game.engine.IsoMath
import com.example.game.model.CameraState
import com.example.game.model.GameCatalog
import com.example.game.model.ParkId
import com.example.game.model.ParkThemeSpec
import com.example.game.model.StaffRole
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Stylized Low-Poly 3D Faceted Mesh & Directional Sunlight Engine for Jetpack Compose.
 * Projects true 3D triangles/quads through IsoMath's perspective camera with per-face
 * Lambertian sunlight + sky hemisphere shading, back-face culling, directional ground shadows,
 * and depth-sorted 3D faces for crisp 60fps toy-diorama rendering on phones.
 */
object LowPoly3D {

    data class Vec3(val x: Float, val y: Float, val z: Float) {
        operator fun plus(o: Vec3) = Vec3(x + o.x, y + o.y, z + o.z)
        operator fun minus(o: Vec3) = Vec3(x - o.x, y - o.y, z - o.z)
        operator fun times(s: Float) = Vec3(x * s, y * s, z * s)
        fun dot(o: Vec3): Float = x * o.x + y * o.y + z * o.z
        fun cross(o: Vec3) = Vec3(
            y * o.z - z * o.y,
            z * o.x - x * o.z,
            x * o.y - y * o.x
        )
        fun normalized(): Vec3 {
            val len = sqrt(x * x + y * y + z * z).coerceAtLeast(1e-5f)
            return Vec3(x / len, y / len, z / len)
        }
    }

    private val SUN_DAY = Vec3(-0.48f, -0.36f, 0.80f).normalized()
    private val SUN_GOLDEN = Vec3(-0.74f, -0.42f, 0.52f).normalized()
    private val DEFAULT_FACE_STROKE = Stroke(width = 0.8f)
    private val SIDE_SIGNS = floatArrayOf(-1f, 1f)
    private val DOG_EYE_SIDES = floatArrayOf(-0.052f, 0.052f)
    private val PERSON_SHOULDER_SIDES = floatArrayOf(-0.125f, 0.125f)
    private val PERSON_EAR_SIDES = floatArrayOf(-0.086f, 0.086f)
    private val PERSON_EYE_SIDES = floatArrayOf(-0.032f, 0.032f)
    private val PERSON_HAIR_SIDES = floatArrayOf(-0.088f, 0.088f)
    private val DOG_COLLAR_PALETTE = arrayOf(
        Color(0xFFEC4899), Color(0xFF0EA5E9), Color(0xFF84CC16), Color(0xFFEF4444), Color(0xFFF59E0B)
    )
    private val DOG_BANDANA_PALETTE = arrayOf(
        Color(0xFFEF4444), Color(0xFF0EA5E9), Color(0xFFF59E0B), Color(0xFF10B981), Color(0xFFA855F7)
    )
    private val PERSON_SCARF_PALETTE = arrayOf(
        Color(0xFF9F1239), Color(0xFFB45309), Color(0xFF0F766E), Color(0xFFE7E5E4), Color(0xFF4338CA)
    )
    private val PERSON_BAG_PALETTE = arrayOf(
        Color(0xFF78350F), Color(0xFF1E3A5F), Color(0xFF3F6212), Color(0xFF7F1D1D), Color(0xFF334155)
    )
    private val PINK_INNER_EAR = Color(0xFFF5A7B8)
    private val WARM_BROW_PIP = Color(0xFFE8C89E)
    private val SUNGLASSES_LENS = Color(0xFF0F172A)
    private val SUNGLASSES_FRAME = Color(0xFF334155)
    private val WATCH_GOLD = Color(0xFFFBBF24)

    class Face3D(
        val screenPts: List<Offset>,
        val depth: Float,
        val fill: Color,
        val stroke: Color?,
        val strokeWidth: Float = 0.8f,
        val material: SurfaceMaterial = SurfaceMaterial.NONE,
        val uvPts: FloatArray? = null
    )

    class SceneBuffer(
        var camera: CameraState,
        var canvasWidth: Float,
        var canvasHeight: Float,
        var goldenHour: Boolean
    ) {
        val faces = ArrayList<Face3D>(128)
        private val composePath = Path()
        private val nativePath = AndroidPath()
        private var sunDir = if (goldenHour) SUN_GOLDEN else SUN_DAY
        private var viewDir: Vec3 = computeViewDir(camera)
        private var fogColor = if (goldenHour) Color(0xFFF5C799) else Color(0xFFC9E6DB)

        private fun computeViewDir(cam: CameraState): Vec3 {
            val yawR = (cam.rotationDegrees * PI / 180.0).toFloat()
            val pitchR = (cam.clampedPitch * PI / 180.0).toFloat()
            return Vec3(cos(pitchR) * sin(yawR), cos(pitchR) * cos(yawR), sin(pitchR)).normalized()
        }

        fun reset(
            camera: CameraState,
            canvasWidth: Float,
            canvasHeight: Float,
            goldenHour: Boolean
        ) {
            this.camera = camera
            this.canvasWidth = canvasWidth
            this.canvasHeight = canvasHeight
            this.goldenHour = goldenHour
            this.sunDir = if (goldenHour) SUN_GOLDEN else SUN_DAY
            this.viewDir = computeViewDir(camera)
            this.fogColor = if (goldenHour) Color(0xFFF5C799) else Color(0xFFC9E6DB)
            faces.clear()
        }

        fun clear() {
            faces.clear()
        }

        fun shade(base: Color, normal: Vec3, alpha: Float = 1f, gloss: Float = 0.14f): Color {
            val n = normal.normalized()
            val rawNdotL = n.dot(sunDir)
            val ndotl = rawNdotL.coerceIn(0f, 1f)
            val wrap = ((rawNdotL + 0.30f) / 1.30f).coerceIn(0f, 1f)
            val hemi = (n.z * 0.5f + 0.5f).coerceIn(0f, 1f)
            // Natural sky-to-ground hemisphere bounce (sky blue above, warm earth bounce below)
            val skyR = 0.96f * hemi + 0.95f * (1f - hemi)
            val skyG = 1.00f * hemi + 0.91f * (1f - hemi)
            val skyB = 1.07f * hemi + 0.82f * (1f - hemi)
            val light = 0.38f + hemi * 0.24f + (wrap * 0.45f + ndotl * 0.55f) * 0.48f
            // Camera-aware Blinn-Phong specular sheen + sunlit Fresnel rim light (1-to-1 with WebGL!)
            val halfVec = (sunDir + viewDir).normalized()
            val ndoth = n.dot(halfVec).coerceIn(0f, 1f)
            val s2 = ndoth * ndoth
            val s4 = s2 * s2
            val s8 = s4 * s4
            val spec = (s8 * s2) * gloss
            val invV = (1f - n.dot(viewDir).coerceIn(0f, 1f))
            val fresnel = (invV * invV * invV) * 0.11f * (0.4f + 0.6f * hemi)
            val warmR = (if (goldenHour) 1.10f else 1.02f) * skyR
            val warmG = (if (goldenHour) 0.98f else 1.01f) * skyG
            val warmB = (if (goldenHour) 0.80f else 0.99f) * skyB
            return Color(
                red = (base.red * light * warmR + spec * (if (goldenHour) 1.12f else 1.0f) + fresnel * 0.95f).coerceIn(0f, 1f),
                green = (base.green * light * warmG + spec * 0.98f + fresnel * 0.98f).coerceIn(0f, 1f),
                blue = (base.blue * light * warmB + spec * (if (goldenHour) 0.72f else 0.96f) + fresnel * 1.02f).coerceIn(0f, 1f),
                alpha = (base.alpha * alpha).coerceIn(0f, 1f)
            )
        }

        /**
         * Adds a 3D convex polygon (3 or 4 vertices in counter-clockwise outward winding).
         * Performs perspective projection, near-plane clipping, optional back-face culling,
         * directional sunlit shading, and subtle aerial perspective haze for distant scenery.
         */
        fun addPoly(
            verts: List<Vec3>,
            baseColor: Color,
            alpha: Float = 1f,
            cullBackFace: Boolean = true,
            flatColor: Boolean = false,
            strokeAlpha: Float = 0.14f,
            depthBias: Float = 0f,
            gloss: Float = 0.14f,
            material: SurfaceMaterial = SurfaceMaterial.NONE,
            uvYawRad: Float = 0f
        ) {
            if (verts.size < 3) return
            val screenPts = ArrayList<Offset>(verts.size)
            var depthSum = 0f
            val focal = IsoMath.CAMERA_DIST * IsoMath.BASE_3D_SCALE * camera.zoom
            val halfW = canvasWidth * 0.5f
            val halfH = canvasHeight * 0.5f

            var minSx = Float.MAX_VALUE
            var maxSx = -Float.MAX_VALUE
            var minSy = Float.MAX_VALUE
            var maxSy = -Float.MAX_VALUE
            for (v in verts) {
                val (ex, ey, ed) = IsoMath.worldToEye(v.x, v.y, v.z, camera)
                if (ed < 2.2f) return // Behind or too close to 3D near plane
                depthSum += ed
                val persp = focal / ed
                val sx = halfW + ex * persp
                val sy = halfH - ey * persp
                if (sx < minSx) minSx = sx
                if (sx > maxSx) maxSx = sx
                if (sy < minSy) minSy = sy
                if (sy > maxSy) maxSy = sy
                screenPts.add(Offset(sx, sy))
            }

            // Fast screen-space frustum cull — skip shading & sorting completely off-screen faces
            if (maxSx < -48f || minSx > canvasWidth + 48f || maxSy < -48f || minSy > canvasHeight + 48f) return

            if (cullBackFace) {
                val ax = screenPts[1].x - screenPts[0].x
                val ay = screenPts[1].y - screenPts[0].y
                val bx = screenPts[2].x - screenPts[0].x
                val by = screenPts[2].y - screenPts[0].y
                val cross2d = ax * by - ay * bx
                if (cross2d <= 0f) return
            }

            val avgDepth = depthSum / verts.size
            val rawCol = if (flatColor) {
                baseColor.copy(alpha = (baseColor.alpha * alpha).coerceIn(0f, 1f))
            } else {
                val e1 = verts[1] - verts[0]
                val e2 = verts[2] - verts[0]
                shade(baseColor, e1.cross(e2), alpha, gloss)
            }
            // Subtle aerial perspective haze for far surrounding background scenery
            val fogT = ((avgDepth - 38f) / 48f).coerceIn(0f, 1f) * 0.36f
            val fillCol = if (fogT > 0.005f && !flatColor) {
                Color(
                    red = rawCol.red + (fogColor.red - rawCol.red) * fogT,
                    green = rawCol.green + (fogColor.green - rawCol.green) * fogT,
                    blue = rawCol.blue + (fogColor.blue - rawCol.blue) * fogT,
                    alpha = rawCol.alpha
                )
            } else rawCol

            val strokeCol = if (strokeAlpha > 0.01f) {
                Color(0xFF0A1410).copy(alpha = (strokeAlpha * alpha).coerceIn(0f, 1f))
            } else null

            val uvPts = if (material != SurfaceMaterial.NONE) {
                ParkTextureAtlas.computePlanarUVs(verts, material, uvYawRad = uvYawRad)
            } else null

            faces.add(
                Face3D(
                    screenPts = screenPts,
                    depth = avgDepth + depthBias,
                    fill = fillCol,
                    stroke = strokeCol,
                    material = material,
                    uvPts = uvPts
                )
            )
        }

        /**
         * Adds a soft feathered directional cast shadow ellipse on the park ground plane.
         */
        fun addCastShadow(cx: Float, cy: Float, rx: Float, ry: Float, strength: Float = 0.34f, z: Float = 0.012f) {
            val sx = if (goldenHour) 0.22f else 0.11f
            val sy = if (goldenHour) 0.15f else 0.08f
            val segs = 12
            val outerPts = ArrayList<Vec3>(segs)
            val innerPts = ArrayList<Vec3>(segs)
            for (i in 0 until segs) {
                val a = (i.toFloat() / segs) * (2f * PI.toFloat())
                val ca = cos(a)
                val sa = sin(a)
                outerPts.add(Vec3(cx + sx * 1.15f + ca * rx * 1.25f, cy + sy * 1.15f + sa * ry * 1.25f, z))
                innerPts.add(Vec3(cx + sx * 0.80f + ca * rx * 0.86f, cy + sy * 0.80f + sa * ry * 0.86f, z + 0.004f))
            }
            addPoly(
                verts = outerPts,
                baseColor = Color(0xFF07120C).copy(alpha = strength * 0.42f),
                cullBackFace = false,
                flatColor = true,
                strokeAlpha = 0f,
                depthBias = 0.09f
            )
            addPoly(
                verts = innerPts,
                baseColor = Color(0xFF07120C).copy(alpha = strength * 0.76f),
                cullBackFace = false,
                flatColor = true,
                strokeAlpha = 0f,
                depthBias = 0.07f
            )
        }

        /**
         * Smooth organic 3D UV Ellipsoid / Sphere for lifelike human heads, sculpted dog torsos/snouts,
         * curly coat puffs, foliage clouds, and curved sculptural details (zero wireframe seams!).
         */
        fun addEllipsoid(
            cx: Float,
            cy: Float,
            cz: Float,
            rx: Float,
            ry: Float,
            rz: Float,
            latSegs: Int = 5,
            lonSegs: Int = 8,
            color: Color,
            yawRad: Float = 0f,
            tiltPitchRad: Float = 0f,
            topColor: Color = color,
            alpha: Float = 1f,
            gloss: Float = 0.12f
        ) {
            val cyaw = cos(yawRad)
            val syaw = sin(yawRad)
            val cp = cos(tiltPitchRad)
            val sp = sin(tiltPitchRad)

            fun xform(lx: Float, ly: Float, lz: Float): Vec3 {
                val tx = lx * cp - lz * sp
                val tz = lx * sp + lz * cp
                return Vec3(cx + tx * cyaw - ly * syaw, cy + tx * syaw + ly * cyaw, cz + tz)
            }

            val rings = Array(latSegs + 1) { lat ->
                val theta = (-PI * 0.5 + (lat.toDouble() / latSegs) * PI).toFloat()
                val cTh = cos(theta)
                val sTh = sin(theta)
                Array(lonSegs) { lon ->
                    val phi = (lon.toDouble() / lonSegs * 2.0 * PI).toFloat()
                    xform(rx * cTh * cos(phi), ry * cTh * sin(phi), rz * sTh)
                }
            }

            for (lat in 0 until latSegs) {
                val tBlend = (lat + 0.5f) / latSegs
                val bandCol = if (topColor != color) {
                    Color(
                        red = color.red + (topColor.red - color.red) * tBlend,
                        green = color.green + (topColor.green - color.green) * tBlend,
                        blue = color.blue + (topColor.blue - color.blue) * tBlend,
                        alpha = color.alpha
                    )
                } else color

                for (lon in 0 until lonSegs) {
                    val nLon = (lon + 1) % lonSegs
                    val p00 = rings[lat][lon]
                    val p10 = rings[lat][nLon]
                    val p01 = rings[lat + 1][lon]
                    val p11 = rings[lat + 1][nLon]
                    if (lat == 0) {
                        addPoly(listOf(p00, p11, p01), bandCol, alpha, true, false, 0f, 0f, gloss)
                    } else if (lat == latSegs - 1) {
                        addPoly(listOf(p00, p10, p11), bandCol, alpha, true, false, 0f, 0f, gloss)
                    } else {
                        addPoly(listOf(p00, p10, p11, p01), bandCol, alpha, true, false, 0f, 0f, gloss)
                    }
                }
            }
        }

        /**
         * Smooth tapered 3D Capsule / Limb connecting arbitrary 3D points (x0,y0,z0) -> (x1,y1,z1)
         * with rounded hemispherical tips — eliminates Minecraft blockiness on arms, legs, tails & steel rails!
         */
        fun addCapsule(
            x0: Float,
            y0: Float,
            z0: Float,
            x1: Float,
            y1: Float,
            z1: Float,
            r0: Float,
            r1: Float,
            sides: Int = 6,
            color: Color,
            alpha: Float = 1f,
            gloss: Float = 0.14f,
            capEnds: Boolean = true
        ) {
            val dx = x1 - x0
            val dy = y1 - y0
            val dz = z1 - z0
            val len = sqrt(dx * dx + dy * dy + dz * dz)
            if (len < 0.0005f) return
            val ax = dx / len
            val ay = dy / len
            val az = dz / len

            var ux: Float
            var uy: Float
            var uz: Float
            if (abs(az) < 0.92f) {
                ux = -ay; uy = ax; uz = 0f
            } else {
                ux = 1f; uy = 0f; uz = 0f
            }
            val uLen = sqrt(ux * ux + uy * uy + uz * uz).coerceAtLeast(1e-5f)
            ux /= uLen; uy /= uLen; uz /= uLen
            val vx = ay * uz - az * uy
            val vy = az * ux - ax * uz
            val vz = ax * uy - ay * ux

            val ring0 = ArrayList<Vec3>(sides)
            val ring1 = ArrayList<Vec3>(sides)
            for (i in 0 until sides) {
                val a = (i.toFloat() / sides) * (2f * PI.toFloat())
                val ca = cos(a)
                val sa = sin(a)
                val nx = ux * ca + vx * sa
                val ny = uy * ca + vy * sa
                val nz = uz * ca + vz * sa
                ring0.add(Vec3(x0 + nx * r0, y0 + ny * r0, z0 + nz * r0))
                ring1.add(Vec3(x1 + nx * r1, y1 + ny * r1, z1 + nz * r1))
            }

            for (i in 0 until sides) {
                val ni = (i + 1) % sides
                addPoly(listOf(ring0[i], ring0[ni], ring1[ni], ring1[i]), color, alpha, true, false, 0f, 0f, gloss)
            }
            if (capEnds) {
                val tip0 = Vec3(x0 - ax * r0 * 0.72f, y0 - ay * r0 * 0.72f, z0 - az * r0 * 0.72f)
                val tip1 = Vec3(x1 + ax * r1 * 0.72f, y1 + ay * r1 * 0.72f, z1 + az * r1 * 0.72f)
                for (i in 0 until sides) {
                    val ni = (i + 1) % sides
                    addPoly(listOf(tip0, ring0[ni], ring0[i]), color, alpha, true, false, 0f, 0f, gloss)
                    addPoly(listOf(tip1, ring1[i], ring1[ni]), color, alpha, true, false, 0f, 0f, gloss)
                }
            }
        }

        /**
         * Continuous swept 3D molded fiberglass U-trough playground slide chute (1-to-1 with WebGL):
         * smoothly rolled high side walls, flared exit scoop, and closed underside shell with high glossy specular!
         */
        fun addSculptedSlideChute(
            samplePt: (Float) -> Triple<Float, Float, Float>,
            steps: Int = 22,
            baseHalfW: Float = 0.23f,
            baseWallH: Float = 0.23f,
            color: Color,
            alpha: Float = 1f
        ) {
            val underColor = Color(
                red = (color.red * 0.84f).coerceIn(0f, 1f),
                green = (color.green * 0.84f).coerceIn(0f, 1f),
                blue = (color.blue * 0.84f).coerceIn(0f, 1f),
                alpha = color.alpha
            )
            val rings = ArrayList<List<Vec3>>(steps + 1)
            for (i in 0..steps) {
                val f = i / steps.toFloat()
                val (px, py, pz) = samplePt(f)
                val (prx, pry, _) = samplePt((f - 0.02f).coerceAtLeast(0f))
                val (pnx, pny, _) = samplePt((f + 0.02f).coerceAtMost(1f))
                var tx = pnx - prx
                var ty = pny - pry
                val tLen = sqrt(tx * tx + ty * ty).coerceAtLeast(1e-4f)
                tx /= tLen
                ty /= tLen
                val rx = ty
                val ry = -tx

                val flare = if (f > 0.76f) ((f - 0.76f) / 0.24f).let { it * sqrt(it) } else 0f
                val hw = baseHalfW * (1f + flare * 0.44f)
                val wh = baseWallH * (1f + flare * 0.14f)

                val profile = listOf(
                    (-hw - 0.055f) to (wh * 0.52f),
                    (-hw - 0.020f) to wh,
                    (-hw + 0.048f) to (wh * 0.26f),
                    0f to 0f,
                    (hw - 0.048f) to (wh * 0.26f),
                    (hw + 0.020f) to wh,
                    (hw + 0.055f) to (wh * 0.52f),
                    0f to -0.105f
                )
                rings.add(profile.map { (lat, up) -> Vec3(px + rx * lat, py + ry * lat, pz + up) })
            }

            val nProf = 8
            for (i in 0 until steps) {
                val r0 = rings[i]
                val r1 = rings[i + 1]
                for (k in 0 until nProf) {
                    val nk = (k + 1) % nProf
                    val faceCol = if (k == 6 || k == 7) underColor else color
                    addPoly(
                        listOf(r0[k], r0[nk], r1[nk], r1[k]),
                        baseColor = faceCol,
                        alpha = alpha,
                        cullBackFace = false,
                        flatColor = false,
                        strokeAlpha = 0f,
                        depthBias = 0f,
                        gloss = 0.40f
                    )
                }
            }
            // Smooth exit rim cap
            val endR = rings[steps]
            val (ex, ey, ez) = samplePt(1f)
            val (epx, epy, _) = samplePt(0.96f)
            val etx = ex - epx
            val ety = ey - epy
            val etLen = sqrt(etx * etx + ety * ety).coerceAtLeast(1e-4f)
            val tipCenter = Vec3(ex + (etx / etLen) * 0.04f, ey + (ety / etLen) * 0.04f, ez + 0.02f)
            for (k in 0 until nProf) {
                val nk = (k + 1) % nProf
                addPoly(
                    listOf(endR[k], endR[nk], tipCenter),
                    baseColor = color,
                    alpha = alpha,
                    cullBackFace = false,
                    flatColor = false,
                    strokeAlpha = 0f,
                    depthBias = 0f,
                    gloss = 0.36f
                )
            }
        }

        /**
         * Smooth 3D Torus / Ring for inflatable splash flume inner tubes, sculpted seats, and curved rims.
         */
        fun addTorus(
            cx: Float,
            cy: Float,
            cz: Float,
            majorR: Float,
            minorR: Float,
            majorSegs: Int = 14,
            minorSegs: Int = 7,
            color: Color,
            topColor: Color = color,
            alpha: Float = 1f,
            gloss: Float = 0.36f
        ) {
            val rings = Array(majorSegs) { i ->
                val theta = (i.toFloat() / majorSegs) * (2f * PI.toFloat())
                val ct = cos(theta)
                val st = sin(theta)
                Array(minorSegs) { j ->
                    val phi = (j.toFloat() / minorSegs) * (2f * PI.toFloat())
                    val cp = cos(phi)
                    val sp = sin(phi)
                    val r = majorR + minorR * cp
                    Vec3(cx + r * ct, cy + r * st, cz + minorR * sp)
                }
            }
            for (i in 0 until majorSegs) {
                val ni = (i + 1) % majorSegs
                for (j in 0 until minorSegs) {
                    val nj = (j + 1) % minorSegs
                    val faceCol = if (j < minorSegs / 2) topColor else color
                    addPoly(
                        listOf(rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]),
                        baseColor = faceCol,
                        alpha = alpha,
                        cullBackFace = true,
                        flatColor = false,
                        strokeAlpha = 0f,
                        depthBias = 0f,
                        gloss = gloss
                    )
                }
            }
        }

        /**
         * Continuous smooth tubular pipe / rail swept along an arbitrary 3D polyline.
         * Ideal for Paw-Coaster tubular steel rails, arched water jets, chrome sprayers, and handrails!
         */
        fun addSweptTube(
            points: List<Vec3>,
            radius: Float,
            sides: Int = 6,
            color: Color,
            closed: Boolean = false,
            alpha: Float = 1f,
            gloss: Float = 0.38f,
            material: SurfaceMaterial = SurfaceMaterial.NONE
        ) {
            val n = points.size
            if (n < 2) return
            val rings = ArrayList<List<Vec3>>(n)
            for (i in 0 until n) {
                val prev = when {
                    i > 0 -> points[i - 1]
                    closed -> points[n - 1]
                    else -> points[0]
                }
                val next = when {
                    i < n - 1 -> points[i + 1]
                    closed -> points[0]
                    else -> points[n - 1]
                }
                val tan = (next - prev).normalized()
                val upRef = if (abs(tan.z) < 0.92f) Vec3(0f, 0f, 1f) else Vec3(1f, 0f, 0f)
                val right = tan.cross(upRef).normalized()
                val up = right.cross(tan).normalized()
                val pt = points[i]
                val ring = ArrayList<Vec3>(sides)
                for (s in 0 until sides) {
                    val a = (s.toFloat() / sides) * (2f * PI.toFloat())
                    val ca = cos(a)
                    val sa = sin(a)
                    ring.add(
                        Vec3(
                            pt.x + (right.x * ca + up.x * sa) * radius,
                            pt.y + (right.y * ca + up.y * sa) * radius,
                            pt.z + (right.z * ca + up.z * sa) * radius
                        )
                    )
                }
                rings.add(ring)
            }
            val segCount = if (closed) n else n - 1
            for (i in 0 until segCount) {
                val r0 = rings[i]
                val r1 = rings[(i + 1) % n]
                for (s in 0 until sides) {
                    val ns = (s + 1) % sides
                    addPoly(
                        listOf(r0[s], r0[ns], r1[ns], r1[s]),
                        baseColor = color,
                        alpha = alpha,
                        cullBackFace = false,
                        flatColor = false,
                        strokeAlpha = 0f,
                        depthBias = 0f,
                        gloss = gloss,
                        material = material
                    )
                }
            }
        }

        /**
         * Adds a full 6-faced 3D box with optional Z-axis yaw rotation, local X-pitch tilt, and photorealistic surface material.
         */
        fun addBox(
            cx: Float,
            cy: Float,
            zBottom: Float,
            widthX: Float,
            depthY: Float,
            heightZ: Float,
            color: Color,
            yawRad: Float = 0f,
            tiltPitchRad: Float = 0f,
            topColor: Color = color,
            alpha: Float = 1f,
            strokeAlpha: Float = 0.08f,
            gloss: Float = 0.14f,
            material: SurfaceMaterial = SurfaceMaterial.NONE,
            topMaterial: SurfaceMaterial = material
        ) {
            val hx = widthX * 0.5f
            val hy = depthY * 0.5f
            val hz = heightZ * 0.5f
            val cz = zBottom + hz
            val cyaw = cos(yawRad)
            val syaw = sin(yawRad)
            val cp = cos(tiltPitchRad)
            val sp = sin(tiltPitchRad)

            fun xform(lx: Float, ly: Float, lz: Float): Vec3 {
                val py = ly * cp - lz * sp
                val pz = ly * sp + lz * cp
                val wx = cx + lx * cyaw - py * syaw
                val wy = cy + lx * syaw + py * cyaw
                return Vec3(wx, wy, cz + pz)
            }

            val b0 = xform(-hx, -hy, -hz)
            val b1 = xform(hx, -hy, -hz)
            val b2 = xform(hx, hy, -hz)
            val b3 = xform(-hx, hy, -hz)
            val t0 = xform(-hx, -hy, hz)
            val t1 = xform(hx, -hy, hz)
            val t2 = xform(hx, hy, hz)
            val t3 = xform(-hx, hy, hz)

            addPoly(listOf(t0, t1, t2, t3), topColor, alpha, true, false, strokeAlpha, 0f, gloss, topMaterial, uvYawRad = yawRad)
            addPoly(listOf(b0, b1, t1, t0), color, alpha, true, false, strokeAlpha, 0f, gloss, material)
            addPoly(listOf(b1, b2, t2, t1), color, alpha, true, false, strokeAlpha, 0f, gloss, material)
            addPoly(listOf(b2, b3, t3, t2), color, alpha, true, false, strokeAlpha, 0f, gloss, material)
            addPoly(listOf(b3, b0, t0, t3), color, alpha, true, false, strokeAlpha, 0f, gloss, material)
        }

        /**
         * Adds a smooth N-sided 3D cylinder / prism with optional photorealistic surface material.
         */
        fun addCylinder(
            cx: Float,
            cy: Float,
            zBottom: Float,
            radiusBottom: Float,
            radiusTop: Float,
            heightZ: Float,
            sides: Int,
            sideColor: Color,
            topColor: Color = sideColor,
            yawOffset: Float = 0f,
            alpha: Float = 1f,
            strokeAlpha: Float = 0.04f,
            gloss: Float = 0.16f,
            material: SurfaceMaterial = SurfaceMaterial.NONE,
            topMaterial: SurfaceMaterial = material
        ) {
            val zTop = zBottom + heightZ
            val bot = ArrayList<Vec3>(sides)
            val top = ArrayList<Vec3>(sides)
            for (i in 0 until sides) {
                val a = yawOffset + (i.toFloat() / sides) * (2f * PI.toFloat())
                val ca = cos(a)
                val sa = sin(a)
                bot.add(Vec3(cx + ca * radiusBottom, cy + sa * radiusBottom, zBottom))
                top.add(Vec3(cx + ca * radiusTop, cy + sa * radiusTop, zTop))
            }
            for (i in 0 until sides) {
                val ni = (i + 1) % sides
                addPoly(listOf(bot[i], bot[ni], top[ni], top[i]), sideColor, alpha, true, false, strokeAlpha, 0f, gloss, material)
            }
            if (radiusTop > 0.01f) {
                addPoly(top, topColor, alpha, true, false, strokeAlpha, 0f, gloss, topMaterial, uvYawRad = yawOffset)
            }
        }

        /**
         * Adds a 3D cone / striped circus canopy (optional alternating stripe color!).
         */
        fun addCone(
            cx: Float,
            cy: Float,
            zBottom: Float,
            radius: Float,
            heightZ: Float,
            sides: Int,
            primaryColor: Color,
            stripeColor: Color? = null,
            yawOffset: Float = 0f,
            alpha: Float = 1f,
            strokeAlpha: Float = 0.10f,
            gloss: Float = 0.14f
        ) {
            val apex = Vec3(cx, cy, zBottom + heightZ)
            val base = ArrayList<Vec3>(sides)
            for (i in 0 until sides) {
                val a = yawOffset + (i.toFloat() / sides) * (2f * PI.toFloat())
                base.add(Vec3(cx + cos(a) * radius, cy + sin(a) * radius, zBottom))
            }
            for (i in 0 until sides) {
                val ni = (i + 1) % sides
                val col = if (stripeColor != null && i % 2 == 1) stripeColor else primaryColor
                addPoly(listOf(base[i], base[ni], apex), col, alpha, true, false, strokeAlpha, 0f, gloss)
            }
        }

        /**
         * Adds a lifelike 3D park tree with smooth rounded deciduous oak/maple foliage clouds
         * or a tall 4-tier evergreen alpine pine.
         */
        fun addLowPolyTree(
            cx: Float,
            cy: Float,
            scale: Float = 1f,
            foliageColor: Color = Color(0xFF2E8B57),
            trunkColor: Color = Color(0xFF6B4423),
            sway: Float = 0f,
            deciduous: Boolean = true
        ) {
            val darker = Color(
                (foliageColor.red * 0.72f).coerceIn(0f, 1f),
                (foliageColor.green * 0.78f).coerceIn(0f, 1f),
                (foliageColor.blue * 0.75f).coerceIn(0f, 1f),
                1f
            )
            val lighter = Color(
                (foliageColor.red * 1.24f).coerceAtMost(1f),
                (foliageColor.green * 1.22f).coerceAtMost(1f),
                (foliageColor.blue * 1.06f).coerceAtMost(1f),
                1f
            )
            val sw = sway * 0.045f * scale

            if (deciduous) {
                addCastShadow(cx, cy, 0.68f * scale, 0.56f * scale, 0.28f)
                addCylinder(cx, cy, 0f, 0.15f * scale, 0.10f * scale, 0.28f * scale, 7, trunkColor, trunkColor, strokeAlpha = 0f, gloss = 0.08f)
                addCylinder(cx, cy, 0.26f * scale, 0.10f * scale, 0.07f * scale, 0.46f * scale, 7, trunkColor, trunkColor, strokeAlpha = 0f, gloss = 0.08f)
                addCapsule(cx, cy, 0.60f * scale, cx + 0.22f * scale, cy - 0.12f * scale, 0.88f * scale, 0.052f * scale, 0.026f * scale, 5, trunkColor, gloss = 0.08f)
                addCapsule(cx, cy, 0.62f * scale, cx - 0.20f * scale, cy + 0.14f * scale, 0.90f * scale, 0.050f * scale, 0.024f * scale, 5, trunkColor, gloss = 0.08f)
                // Smooth rounded multi-cluster deciduous foliage clouds
                addEllipsoid(cx - 0.26f * scale + sw * 0.7f, cy + 0.16f * scale, 0.92f * scale, 0.36f * scale, 0.32f * scale, 0.26f * scale, 4, 7, darker, topColor = foliageColor, gloss = 0.08f)
                addEllipsoid(cx + 0.26f * scale + sw * 0.85f, cy - 0.14f * scale, 0.96f * scale, 0.34f * scale, 0.32f * scale, 0.26f * scale, 4, 7, foliageColor, topColor = lighter, gloss = 0.08f)
                addEllipsoid(cx - 0.12f * scale + sw * 0.9f, cy - 0.22f * scale, 1.02f * scale, 0.32f * scale, 0.30f * scale, 0.24f * scale, 4, 7, darker, topColor = foliageColor, gloss = 0.08f)
                addEllipsoid(cx + sw * 1.15f, cy, 1.22f * scale, 0.42f * scale, 0.40f * scale, 0.32f * scale, 5, 8, foliageColor, topColor = lighter, gloss = 0.10f)
            } else {
                addCastShadow(cx, cy, 0.50f * scale, 0.42f * scale, 0.28f)
                addCylinder(cx, cy, 0f, 0.12f * scale, 0.075f * scale, 0.46f * scale, 7, trunkColor, trunkColor, strokeAlpha = 0f, gloss = 0.08f)
                addCone(cx + sw * 0.4f, cy, 0.34f * scale, 0.56f * scale, 0.64f * scale, 8, darker, foliageColor, strokeAlpha = 0f, gloss = 0.08f)
                addCone(cx + sw * 0.75f, cy, 0.68f * scale, 0.44f * scale, 0.56f * scale, 8, foliageColor, lighter, yawOffset = 0.45f, strokeAlpha = 0f, gloss = 0.08f)
                addCone(cx + sw * 1.1f, cy, 0.98f * scale, 0.32f * scale, 0.48f * scale, 7, lighter, foliageColor, yawOffset = 0.9f, strokeAlpha = 0f, gloss = 0.08f)
                addCone(cx + sw * 1.4f, cy, 1.26f * scale, 0.20f * scale, 0.36f * scale, 6, lighter, strokeAlpha = 0f, gloss = 0.08f)
            }
        }

        /**
         * Adds a lush rounded ornamental park shrub / flowering bush with soft cast shadow.
         */
        fun addParkShrub(
            cx: Float,
            cy: Float,
            scale: Float = 1f,
            foliageColor: Color = Color(0xFF3A8F4E),
            flowerColor: Color? = null
        ) {
            val s = scale
            addCastShadow(cx, cy, 0.32f * s, 0.26f * s, 0.24f)
            val darker = Color(
                (foliageColor.red * 0.78f).coerceIn(0f, 1f),
                (foliageColor.green * 0.82f).coerceIn(0f, 1f),
                (foliageColor.blue * 0.78f).coerceIn(0f, 1f),
                1f
            )
            addEllipsoid(cx, cy, 0.14f * s, 0.26f * s, 0.24f * s, 0.17f * s, 4, 7, darker, topColor = foliageColor, gloss = 0.08f)
            addEllipsoid(cx + 0.12f * s, cy - 0.07f * s, 0.12f * s, 0.19f * s, 0.17f * s, 0.14f * s, 4, 6, foliageColor, gloss = 0.08f)
            if (flowerColor != null) {
                addEllipsoid(cx - 0.09f * s, cy + 0.06f * s, 0.24f * s, 0.04f * s, 0.04f * s, 0.03f * s, 3, 5, flowerColor, gloss = 0.08f)
                addEllipsoid(cx + 0.11f * s, cy - 0.04f * s, 0.23f * s, 0.038f * s, 0.038f * s, 0.028f * s, 3, 5, flowerColor, gloss = 0.08f)
                addEllipsoid(cx, cy - 0.09f * s, 0.22f * s, 0.036f * s, 0.036f * s, 0.028f * s, 3, 5, flowerColor, gloss = 0.08f)
            }
        }

        /**
         * Sculpted Anatomical Real-Life 3D Dog (1-to-1 with WebGL — ZERO Minecraft boxes!):
         * True diagonal canine trot with elliptical paw lift, ribcage breathing, curious idle head glance,
         * drinking head-dip pose, 3-segment progressive whip wagging tail, soulful amber eyes with catchlights,
         * breed-matched ears, and colorful nylon collar. Returns exact 3D collar ring anchor Vec3.
         */
        fun addLowPolyDog(
            fx: Float,
            fy: Float,
            zBase: Float,
            yawRad: Float,
            coatColor: Color,
            accentColor: Color,
            scale: Float,
            animPhase: Float,
            elapsed: Float,
            isMoving: Boolean = true,
            isRiding: Boolean = false,
            castShadow: Boolean = true,
            perkedEars: Boolean = true,
            breed: String = "",
            isDrinking: Boolean = false,
            isSitting: Boolean = isRiding
        ): Vec3 {
            val s = scale
            val bUp = breed.uppercase()
            val isLongLow = bUp.contains("CORGI") || bUp.contains("DACHSHUND")
            val isSpitz = bUp.contains("HUSKY") || bUp.contains("SHIBA") || bUp.contains("SAMOYED") || bUp.contains("POMERANIAN")
            val isPoodle = bUp.contains("POODLE") || bUp.contains("DOODLE") || bUp.contains("BICHON")
            val isBulldog = bUp.contains("FRENCH") || bUp.contains("BULLDOG") || bUp.contains("PUG")
            val isShepherd = bUp.contains("SHEPHERD") || bUp.contains("COLLIE")
            val usePerked = when {
                bUp.contains("CORGI") || isSpitz || isShepherd || bUp.contains("FRENCH") || bUp.contains("TERRIER") -> true
                bUp.contains("DACHSHUND") || bUp.contains("RETRIEVER") || bUp.contains("LABRADOR") || bUp.contains("BEAGLE") || isPoodle || bUp.contains("SPANIEL") -> false
                else -> perkedEars
            }

            val bodyLenMul = when {
                isLongLow -> 1.24f
                isBulldog -> 0.86f
                else -> 1.02f
            }
            val bodyWidMul = if (isBulldog) 1.18f else if (isPoodle) 0.94f else 1.0f
            val legHMul = when {
                isLongLow -> 0.64f
                isPoodle -> 1.16f
                isBulldog -> 0.82f
                else -> 1.0f
            }
            val snoutLenMul = when {
                isBulldog -> 0.54f
                isPoodle || isShepherd -> 1.16f
                else -> 1.0f
            }

            val c = cos(yawRad)
            val si = sin(yawRad)
            fun localPos(lx: Float, ly: Float): Pair<Float, Float> =
                (fx + lx * c - ly * si) to (fy + lx * si + ly * c)

            if (castShadow && zBase <= 0.08f) {
                addCastShadow(fx, fy, 0.28f * s * bodyLenMul, 0.19f * s * bodyWidMul, 0.34f)
            }

            val activeTrot = isMoving && !isSitting && !isDrinking
            val trotPhase = animPhase * 2.15f
            val legH = 0.185f * s * legHMul
            val bounce = if (activeTrot) abs(sin(trotPhase)) * 0.038f * s else 0f
            val hipSway = if (activeTrot) sin(trotPhase) * 0.014f * s else 0f
            val pitchShift = if (activeTrot) sin(trotPhase * 2.0f) * 0.012f * s else 0f
            val breath = if (!activeTrot) sin(elapsed * 2.5f + fx * 3.1f + fy * 1.7f) * 0.007f * s else 0f
            val z = zBase + bounce
            val hipZ = z + legH

            val coatSun = Color(
                (coatColor.red * 1.12f + 0.03f).coerceAtMost(1f),
                (coatColor.green * 1.10f + 0.02f).coerceAtMost(1f),
                (coatColor.blue * 1.06f + 0.01f).coerceAtMost(1f),
                1f
            )
            val coatDark = Color(
                (coatColor.red * 0.76f).coerceIn(0f, 1f),
                (coatColor.green * 0.75f).coerceIn(0f, 1f),
                (coatColor.blue * 0.74f).coerceIn(0f, 1f),
                1f
            )
            val chestFur = if (isPoodle) coatSun else accentColor
            val earColor = if (isPoodle) coatSun else coatDark

            val legX = 0.145f * s * bodyLenMul
            val legY = 0.072f * s * bodyWidMul

            val chestZ: Float
            val neckBaseX: Float
            val neckBaseY: Float
            val headFwd: Float
            val tailBaseX: Float
            val tailBaseY: Float
            val tailZ0: Float

            if (isSitting) {
                // === ANATOMICAL SITTING POSE (for Rides, Slides, Carousels, Flume Rafts & Coaster Cars) ===
                val seatBob = sin(elapsed * 4.2f + fx * 2.1f) * 0.008f * s
                val rumpZ = zBase + 0.095f * s + seatBob * 0.4f
                val midZ = zBase + 0.168f * s + seatBob * 0.7f
                chestZ = zBase + 0.240f * s + seatBob

                // Folded tucked hind legs (thigh forward + hock resting squarely on seat cushion/chute)
                for (side in SIDE_SIGNS) {
                    val ly = side * legY * 1.24f
                    val (hpX, hpY) = localPos(-0.085f * s * bodyLenMul, ly * 0.92f)
                    val (knX, knY) = localPos(0.018f * s * bodyLenMul, ly * 1.26f)
                    val (pwX, pwY) = localPos(0.052f * s * bodyLenMul, ly * 1.15f)
                    val upperR = 0.054f * s * (if (isPoodle) 1.15f else 1f)
                    val midR = 0.034f * s * (if (isPoodle) 1.16f else 1f)
                    val ankR = 0.024f * s * (if (isPoodle) 1.14f else 1f)
                    addCapsule(hpX, hpY, rumpZ + 0.022f * s, knX, knY, zBase + 0.092f * s, upperR, midR, 5, coatColor, gloss = 0.08f)
                    addCapsule(knX, knY, zBase + 0.092f * s, pwX, pwY, zBase + 0.026f * s, midR, ankR, 5, coatColor, gloss = 0.08f)
                    addEllipsoid(pwX + c * 0.018f * s, pwY + si * 0.018f * s, zBase + 0.024f * s, 0.040f * s, 0.032f * s, 0.022f * s, 3, 5, coatDark, yawRad = yawRad, gloss = 0.06f)
                }

                // Braced vertical front legs supporting the upright seated chest
                for (side in SIDE_SIGNS) {
                    val ly = side * legY * 0.95f
                    val (shX, shY) = localPos(0.095f * s * bodyLenMul, ly)
                    val (elX, elY) = localPos(0.118f * s * bodyLenMul, ly * 0.98f)
                    val (pwX, pwY) = localPos(0.132f * s * bodyLenMul, ly * 0.96f)
                    val upperR = 0.044f * s * (if (isPoodle) 1.15f else 1f)
                    val midR = 0.031f * s * (if (isPoodle) 1.16f else 1f)
                    val ankR = 0.024f * s * (if (isPoodle) 1.14f else 1f)
                    addCapsule(shX, shY, chestZ - 0.015f * s, elX, elY, zBase + 0.115f * s, upperR, midR, 5, coatColor, gloss = 0.08f)
                    addCapsule(elX, elY, zBase + 0.115f * s, pwX, pwY, zBase + 0.024f * s, midR, ankR, 5, coatColor, gloss = 0.08f)
                    addEllipsoid(pwX + c * 0.016f * s, pwY + si * 0.016f * s, zBase + 0.022f * s, 0.038f * s, 0.030f * s, 0.022f * s, 3, 5, coatDark, yawRad = yawRad, gloss = 0.06f)
                }

                // Angled upright seated canine torso (rump resting on seat -> pitched waist -> high chest)
                val (rumpX, rumpY) = localPos(-0.095f * s * bodyLenMul, 0f)
                addEllipsoid(rumpX, rumpY, rumpZ, 0.118f * s * bodyLenMul, 0.106f * s * bodyWidMul, 0.098f * s, 5, 8, coatColor, yawRad = yawRad, tiltPitchRad = -0.35f, topColor = coatSun, gloss = 0.10f)
                val (midX, midY) = localPos(-0.012f * s * bodyLenMul, 0f)
                addEllipsoid(midX, midY, midZ, 0.118f * s * bodyLenMul, 0.092f * s * bodyWidMul, 0.096f * s, 4, 7, coatColor, yawRad = yawRad, tiltPitchRad = -0.58f, topColor = coatSun, gloss = 0.10f)
                val (chX, chY) = localPos(0.068f * s * bodyLenMul, 0f)
                addEllipsoid(chX, chY, chestZ, 0.125f * s * bodyLenMul, (0.102f * bodyWidMul + breath * 0.5f) * s, (0.108f + breath * 0.8f) * s, 5, 8, coatColor, yawRad = yawRad, tiltPitchRad = -0.32f, topColor = coatSun, gloss = 0.10f)
                val (ruffX, ruffY) = localPos(0.128f * s * bodyLenMul, 0f)
                addEllipsoid(ruffX, ruffY, chestZ - 0.006f * s, (if (isSpitz || isShepherd) 0.092f else 0.070f) * s, 0.086f * s * bodyWidMul, 0.090f * s, 4, 7, chestFur, yawRad = yawRad, gloss = 0.08f)

                val nb = localPos(0.095f * s * bodyLenMul, 0f)
                neckBaseX = nb.first; neckBaseY = nb.second
                headFwd = 0.155f * s * bodyLenMul
                val tb = localPos(-0.185f * s * bodyLenMul, 0f)
                tailBaseX = tb.first; tailBaseY = tb.second
                tailZ0 = rumpZ - 0.015f * s
            } else {
                // === STANDING / ACTIVE RUNNING & BOUNDING 4-LEGGED POSE (zero list allocations!) ===
                val piF = PI.toFloat()
                val pawColor = if (isSpitz || bUp.contains("CORGI") || bUp.contains("BEAGLE")) accentColor else coatDark
                for (li in 0 until 4) {
                    val isFront = li < 2
                    val lx = if (isFront) legX else -legX
                    val ly = if (li == 0 || li == 2) -legY else legY
                    val phase = when (li) {
                        0 -> trotPhase
                        1 -> trotPhase + piF
                        2 -> trotPhase + piF + 0.34f
                        else -> trotPhase + 0.34f
                    }
                    val dStep = if (activeTrot) sin(phase) * 0.078f * s else 0f
                    val lift = if (activeTrot) cos(phase).coerceAtLeast(0f) else 0f
                    val topZ = hipZ + (if (isFront) pitchShift else -pitchShift)
                    val (topX, topY) = localPos(lx, ly + (if (isFront) hipSway * 0.4f else -hipSway * 0.6f))
                    val kneeOff = if (isFront) (0.016f * s + lift * 0.022f * s) else (-0.028f * s + lift * 0.018f * s)
                    val (knX, knY) = localPos(lx + dStep * 0.48f + kneeOff, ly)
                    val (pawX, pawY) = localPos(lx + dStep, ly)
                    val kneeZ = z + legH * 0.46f + lift * 0.036f * s
                    val pawZ = zBase + 0.022f * s + lift * 0.056f * s
                    val upperR = (if (isFront) 0.044f else 0.052f) * s * (if (isPoodle) 1.15f else 1f)
                    val midR = 0.031f * s * (if (isPoodle) 1.18f else 1f)
                    val ankR = 0.024f * s * (if (isPoodle) 1.15f else 1f)
                    addCapsule(topX, topY, topZ, knX, knY, kneeZ, upperR, midR, 5, coatColor, gloss = 0.08f)
                    addCapsule(knX, knY, kneeZ, pawX, pawY, pawZ, midR, ankR, 5, coatColor, gloss = 0.08f)
                    addEllipsoid(pawX + c * 0.014f * s, pawY + si * 0.014f * s, pawZ, 0.038f * s, 0.030f * s, 0.022f * s, 3, 5, pawColor, yawRad = yawRad, gloss = 0.06f)
                }

                // Sculpted Anatomical Torso + Breed-Authentic Saddle & Coat Patches
                chestZ = hipZ + 0.045f * s + pitchShift
                val (chX, chY) = localPos(0.11f * s * bodyLenMul, hipSway * 0.45f)
                addEllipsoid(chX, chY, chestZ, 0.145f * s * bodyLenMul, (0.105f * bodyWidMul + breath * 0.5f) * s, (0.112f + breath * 0.8f) * s, 5, 8, coatColor, yawRad = yawRad, topColor = coatSun, gloss = 0.10f)
                val (midX, midY) = localPos(-0.02f * s * bodyLenMul, 0f)
                addEllipsoid(midX, midY, chestZ + 0.012f * s - pitchShift * 0.5f, 0.135f * s * bodyLenMul, 0.088f * s * bodyWidMul, 0.092f * s, 4, 7, coatColor, yawRad = yawRad, topColor = coatSun, gloss = 0.10f)
                val (rumpX, rumpY) = localPos(-0.14f * s * bodyLenMul, -hipSway * 0.7f)
                addEllipsoid(rumpX, rumpY, chestZ + 0.005f * s - pitchShift, 0.115f * s * bodyLenMul, 0.096f * s * bodyWidMul, 0.098f * s, 4, 7, coatColor, yawRad = yawRad, topColor = coatSun, gloss = 0.10f)
                // Breed-authentic coat saddle / flank patch highlights
                val coatSeed = abs(breed.hashCode() + (coatColor.red * 31f).toInt())
                if (isShepherd || isSpitz || bUp.contains("BEAGLE")) {
                    val (sadX, sadY) = localPos(-0.035f * s * bodyLenMul, 0f)
                    addEllipsoid(sadX, sadY, chestZ + 0.056f * s - pitchShift * 0.4f, 0.125f * s * bodyLenMul, 0.084f * s * bodyWidMul, 0.048f * s, 3, 6, coatDark, yawRad = yawRad, gloss = 0.09f)
                } else if (coatSeed % 3 == 0 && !isPoodle) {
                    val (sp1X, sp1Y) = localPos(-0.06f * s * bodyLenMul, 0.062f * s * bodyWidMul)
                    val (sp2X, sp2Y) = localPos(0.05f * s * bodyLenMul, -0.066f * s * bodyWidMul)
                    addEllipsoid(sp1X, sp1Y, chestZ + 0.022f * s, 0.060f * s, 0.036f * s, 0.052f * s, 3, 5, accentColor, yawRad = yawRad, gloss = 0.08f)
                    addEllipsoid(sp2X, sp2Y, chestZ + 0.015f * s, 0.052f * s, 0.034f * s, 0.046f * s, 3, 5, accentColor, yawRad = yawRad, gloss = 0.08f)
                }
                val (ruffX, ruffY) = localPos(0.185f * s * bodyLenMul, hipSway * 0.35f)
                addEllipsoid(ruffX, ruffY, chestZ + 0.01f * s, (if (isSpitz || isShepherd) 0.095f else 0.072f) * s, 0.088f * s * bodyWidMul, 0.092f * s, 4, 7, chestFur, yawRad = yawRad, gloss = 0.08f)

                val nb = localPos(0.16f * s * bodyLenMul, hipSway * 0.3f)
                neckBaseX = nb.first; neckBaseY = nb.second
                headFwd = 0.245f * s * bodyLenMul
                val tb = localPos(-0.22f * s * bodyLenMul, -hipSway * 0.75f)
                tailBaseX = tb.first; tailBaseY = tb.second
                tailZ0 = chestZ + 0.025f * s - pitchShift
            }

            // 3. Smooth Sloped Neck, Curious Head Glance / Excited Seated Look / Drinking Dip, Collar + Silver ID Tag
            val headTurn = when {
                isDrinking -> 0f
                isSitting -> sin(elapsed * 2.1f + fx * 1.9f) * 0.18f
                activeTrot -> sin(trotPhase * 0.5f + fx) * 0.08f
                else -> sin(elapsed * 0.95f + fx * 2.3f + fy) * 0.26f
            }
            val headYaw = yawRad + headTurn
            val hc = cos(headYaw)
            val hs = sin(headYaw)
            val drinkDipZ = if (isDrinking) (-0.155f * s + sin(elapsed * 10.5f + fx) * 0.016f * s) else 0f
            val drinkDipFwd = if (isDrinking) 0.072f * s else 0f
            val headBobZ = if (activeTrot) -abs(sin(trotPhase)) * 0.016f * s else breath * 0.6f

            val (hdX, hdY) = localPos(headFwd + drinkDipFwd, if (isSitting) 0f else hipSway * 0.25f)
            val headZ = chestZ + (if (isSitting) 0.140f else 0.145f) * s + headBobZ + drinkDipZ
            fun headPos(lx: Float, ly: Float): Pair<Float, Float> =
                (hdX + lx * hc - ly * hs) to (hdY + lx * hs + ly * hc)

            addCapsule(neckBaseX, neckBaseY, chestZ + 0.03f * s, hdX, hdY, headZ - 0.02f * s, 0.072f * s, 0.058f * s, 6, coatColor, gloss = 0.08f)

            val collarIdx = abs((coatColor.red * 17f + coatColor.green * 31f).toInt())
            val collarCol = DOG_COLLAR_PALETTE[collarIdx % DOG_COLLAR_PALETTE.size]
            val colBX = neckBaseX + (hdX - neckBaseX) * 0.38f
            val colBY = neckBaseY + (hdY - neckBaseY) * 0.38f
            val colBZ = (chestZ + 0.03f * s) + ((headZ - 0.02f * s) - (chestZ + 0.03f * s)) * 0.38f
            val colTX = neckBaseX + (hdX - neckBaseX) * 0.62f
            val colTY = neckBaseY + (hdY - neckBaseY) * 0.62f
            val colTZ = (chestZ + 0.03f * s) + ((headZ - 0.02f * s) - (chestZ + 0.03f * s)) * 0.62f
            addCapsule(colBX, colBY, colBZ, colTX, colTY, colTZ, 0.073f * s, 0.069f * s, 7, collarCol, gloss = 0.22f, capEnds = false)
            // Charming park bandana on ~35% of visiting pups!
            if (collarIdx % 3 == 0) {
                val bandCol = DOG_BANDANA_PALETTE[(collarIdx + 1) % DOG_BANDANA_PALETTE.size]
                val (bdX, bdY) = headPos(0.015f * s, 0f)
                addEllipsoid(bdX, bdY, colBZ - 0.032f * s, 0.048f * s, 0.056f * s, 0.042f * s, 3, 5, bandCol, yawRad = headYaw, gloss = 0.10f)
            }
            val (tgX, tgY) = headPos(0.028f * s, 0f)
            addEllipsoid(tgX, tgY, colBZ - 0.022f * s, 0.018f * s, 0.024f * s, 0.026f * s, 3, 5, Color(0xFFE2E8F0), yawRad = headYaw, topColor = Color.White, gloss = 0.42f)
            val collarAnchor = Vec3(colBX - c * 0.035f * s, colBY - si * 0.035f * s, colTZ + 0.038f * s)

            // 4. Sculpted Canine Cranium, Facial Blaze, Tapered Snout, Wet Black Nose, Expressive Eyebrows & Blinking Soulful Eyes
            val headWid = (if (isBulldog) 0.108f else 0.092f) * s
            val snoutTilt = when {
                isDrinking -> 0.55f
                isSitting -> -0.06f // happy slightly upturned snout while riding!
                else -> 0.14f
            }
            addEllipsoid(hdX, hdY, headZ, 0.105f * s, headWid, 0.094f * s, 5, 8, coatColor, yawRad = headYaw, topColor = coatSun, gloss = 0.10f)
            if (isPoodle) {
                addEllipsoid(hdX, hdY, headZ + 0.075f * s, 0.088f * s, 0.088f * s, 0.062f * s, 4, 7, coatSun, gloss = 0.08f)
            } else if (isSpitz || bUp.contains("CORGI") || bUp.contains("BEAGLE")) {
                // Soft cream forehead blaze / facial mask highlight
                val (bzX, bzY) = headPos(0.058f * s, 0f)
                addEllipsoid(bzX, bzY, headZ + 0.030f * s, 0.046f * s, 0.032f * s, 0.044f * s, 3, 5, accentColor, yawRad = headYaw, gloss = 0.08f)
            }

            val snoutOff = (0.095f * snoutLenMul) * s
            val (snX, snY) = headPos(snoutOff, 0f)
            val snoutZ = headZ - (if (isDrinking) 0.044f else 0.018f) * s
            val snoutCol = if (isPoodle) coatSun else if (isSpitz || bUp.contains("CORGI")) accentColor else coatColor
            addEllipsoid(snX, snY, snoutZ, 0.076f * s * snoutLenMul, (if (isBulldog) 0.072f else 0.052f) * s, 0.046f * s, 4, 7, snoutCol, yawRad = headYaw, tiltPitchRad = snoutTilt, gloss = 0.10f)
            val (nsX, nsY) = headPos(snoutOff + 0.066f * s * snoutLenMul, 0f)
            addEllipsoid(nsX, nsY, snoutZ + (if (isDrinking) -0.022f else 0.014f) * s, 0.026f * s, 0.032f * s, 0.024f * s, 3, 6, Color(0xFF14171C), yawRad = headYaw, topColor = Color(0xFF334155), gloss = 0.45f)
            val pantBob = sin(elapsed * (if (isDrinking) 15f else if (isSitting) 11f else 8.5f) + fx * 2f) * (if (isDrinking) 0.018f else 0.008f) * s
            val (tnX, tnY) = headPos(snoutOff + 0.045f * s * snoutLenMul, 0f)
            addEllipsoid(tnX, tnY, snoutZ - 0.046f * s + pantBob, (if (isSitting) 0.040f else 0.034f) * s, 0.025f * s, 0.016f * s, 3, 5, Color(0xFFF472B6), yawRad = headYaw, topColor = Color(0xFFFDA4AF), gloss = 0.25f)

            // Natural periodic blink (~120ms every ~3.8s) + warm expressive eyebrow pips!
            val blinkCycle = ((elapsed + fx * 0.73f + fy * 0.41f) % 3.8f)
            val isBlinking = blinkCycle > 3.68f
            val eyeH = if (isBlinking) 0.006f * s else 0.023f * s
            for (side in DOG_EYE_SIDES) {
                val (ex, ey) = headPos(0.068f * s, side * s)
                addEllipsoid(ex, ey, headZ + 0.024f * s, 0.022f * s, 0.021f * s, eyeH, 3, 6, Color(0xFF3B1F0B), yawRad = headYaw, topColor = Color(0xFF111827), gloss = 0.44f)
                if (!isBlinking) {
                    val (gx, gy) = headPos(0.086f * s, side * 1.06f * s)
                    addEllipsoid(gx, gy, headZ + 0.034f * s, 0.008f * s, 0.008f * s, 0.008f * s, 2, 4, Color.White, gloss = 0.12f)
                }
                // Expressive warm canine eyebrow pips above each eye
                val (brX, brY) = headPos(0.066f * s, side * 0.92f * s)
                addEllipsoid(brX, brY, headZ + 0.052f * s, 0.015f * s, 0.018f * s, 0.009f * s, 2, 4, WARM_BROW_PIP, yawRad = headYaw, gloss = 0.06f)
            }

            // 5. Organic Sculpted Breed-Matched Ears with soft pink inner-ear tint & lively bounce
            val twitchRaw = sin(elapsed * 2.1f + fx * 3.7f).coerceAtLeast(0f)
            val t2 = twitchRaw * twitchRaw
            val t4 = t2 * t2
            val t8 = t4 * t4
            val earTwitch = (t8 * t4 * t2) * 0.026f * s
            val earBob = (if (activeTrot) sin(trotPhase * 2.0f + 0.6f) * 0.018f * s else 0f) + earTwitch
            for (side in SIDE_SIGNS) {
                val (ebX, ebY) = headPos(-0.022f * s, side * headWid * 0.78f)
                if (usePerked) {
                    val earH = if (bUp.contains("CORGI") || bUp.contains("FRENCH")) 0.135f * s else 0.115f * s
                    val tiltOut = if (isShepherd && side < 0f) 0.075f * s else 0.032f * s
                    val tipZ = if (isShepherd && side < 0f) (headZ + 0.095f * s) else (headZ + 0.065f * s + earH)
                    val (etX, etY) = headPos((if (isSitting) -0.028f else -0.01f) * s, side * (headWid * 0.78f + tiltOut))
                    val tipZBob = tipZ + earBob * (if (side > 0f) 1f else 0.4f)
                    addCapsule(ebX, ebY, headZ + 0.055f * s, etX, etY, tipZBob, 0.038f * s, 0.011f * s, 5, earColor, gloss = 0.08f)
                    // Soft pink/warm inner-ear highlight facing forward
                    val (inX, inY) = headPos(-0.004f * s, side * (headWid * 0.76f + tiltOut * 0.35f))
                    addEllipsoid(inX, inY, headZ + 0.072f * s + earH * 0.28f + earBob * 0.5f, 0.012f * s, 0.019f * s, earH * 0.34f, 2, 4, PINK_INNER_EAR, yawRad = headYaw, gloss = 0.08f)
                } else {
                    val earDrop = if (bUp.contains("DACHSHUND") || bUp.contains("BEAGLE") || isPoodle) 0.14f * s else 0.115f * s
                    val flapOut = if (isSitting) (0.026f + abs(sin(elapsed * 7f)) * 0.014f) * s else if (activeTrot) abs(sin(trotPhase)) * 0.024f * s else 0f
                    val (etX, etY) = headPos((if (isSitting) -0.048f else -0.015f) * s, side * (headWid * 1.05f + flapOut))
                    addCapsule(ebX, ebY, headZ + 0.048f * s, etX, etY, headZ + 0.048f * s - earDrop * (if (isSitting) 0.82f else 1f) + earBob, 0.038f * s, 0.028f * s, 5, earColor, gloss = 0.08f)
                }
            }

            // 6. 3-Segment Progressive Phase-Lagged Whip Wagging Tail (sweeps neatly behind seated rump!)
            val wagFreq = if (isRiding) 18f else if (activeTrot) 12.5f else 8.5f
            val wagBase = elapsed * wagFreq + fy * 2.7f + fx * 1.3f
            val wag1 = sin(wagBase) * 0.068f * s
            val wag2 = sin(wagBase - 0.65f) * 0.118f * s
            val wag3 = sin(wagBase - 1.30f) * 0.155f * s
            val tailBackOff = if (isSitting) 0.035f else 0f
            if (isSpitz) {
                val (t1X, t1Y) = localPos((-0.29f + tailBackOff) * s * bodyLenMul, wag1 * 0.85f)
                val (t2X, t2Y) = localPos((-0.20f + tailBackOff) * s * bodyLenMul, wag2 * 0.95f)
                addCapsule(tailBaseX, tailBaseY, tailZ0, t1X, t1Y, tailZ0 + 0.135f * s, 0.038f * s, 0.044f * s, 5, accentColor, gloss = 0.08f)
                addCapsule(t1X, t1Y, tailZ0 + 0.135f * s, t2X, t2Y, tailZ0 + 0.195f * s, 0.044f * s, 0.032f * s, 5, accentColor, gloss = 0.08f)
            } else if (isBulldog || bUp.contains("CORGI")) {
                val (t1X, t1Y) = localPos((-0.27f + tailBackOff) * s * bodyLenMul, wag1 * 0.8f)
                addCapsule(tailBaseX, tailBaseY, tailZ0, t1X, t1Y, tailZ0 + 0.04f * s, 0.034f * s, 0.024f * s, 5, accentColor, gloss = 0.08f)
            } else {
                val (t1X, t1Y) = localPos((-0.29f + tailBackOff) * s * bodyLenMul, wag1)
                val (t2X, t2Y) = localPos((-0.35f + tailBackOff) * s * bodyLenMul, wag2)
                val (t3X, t3Y) = localPos((-0.40f + tailBackOff) * s * bodyLenMul, wag3)
                addCapsule(tailBaseX, tailBaseY, tailZ0, t1X, t1Y, tailZ0 + (if (isSitting) 0.038f else 0.062f) * s, 0.032f * s, 0.027f * s, 5, coatColor, gloss = 0.08f)
                addCapsule(t1X, t1Y, tailZ0 + (if (isSitting) 0.038f else 0.062f) * s, t2X, t2Y, tailZ0 + (if (isSitting) 0.085f else 0.125f) * s, 0.027f * s, 0.020f * s, 5, if (isPoodle) coatSun else coatColor, gloss = 0.08f)
                addCapsule(t2X, t2Y, tailZ0 + (if (isSitting) 0.085f else 0.125f) * s, t3X, t3Y, tailZ0 + (if (isSitting) 0.135f else 0.185f) * s, 0.020f * s, 0.013f * s, 5, if (isPoodle) coatSun else coatColor, gloss = 0.08f)
                if (isPoodle) {
                    addEllipsoid(t3X, t3Y, tailZ0 + (if (isSitting) 0.145f else 0.195f) * s, 0.052f * s, 0.052f * s, 0.052f * s, 4, 6, coatSun, gloss = 0.08f)
                }
            }
            return collarAnchor
        }

        /**
         * Sculpted Lifelike Real-World 3D Human (1-to-1 with WebGL — ZERO Minecraft boxes!):
         * Natural elliptical stride with heel lift, pelvis weight shift, shoulder counter-twist,
         * realistic leash-holding posture, idle breathing & glance, and 8 diverse hairstyles & cultural headwear.
         * Returns exact 3D right-hand anchor Vec3 for attaching 3D catenary dog leashes.
         */
        fun addLowPolyPerson(
            fx: Float,
            fy: Float,
            yawRad: Float,
            shirtColor: Color,
            pantsColor: Color,
            skinToneIndex: Int,
            hairColorIndex: Int,
            hairStyleIndex: Int,
            animPhase: Float,
            elapsed: Float,
            isCheering: Boolean = false,
            staffRole: StaffRole? = null,
            isMoving: Boolean = true,
            holdingLeash: Boolean = false
        ): Vec3 {
            val skin = GameCatalog.humanSkinTones[abs(skinToneIndex) % GameCatalog.humanSkinTones.size]
            val hair = GameCatalog.humanHairColors[abs(hairColorIndex) % GameCatalog.humanHairColors.size]
            val skinWarm = Color(
                (skin.red * 0.90f).coerceIn(0f, 1f),
                (skin.green * 0.84f).coerceIn(0f, 1f),
                (skin.blue * 0.82f).coerceIn(0f, 1f),
                1f
            )
            val jacketColor = Color(
                (shirtColor.red * 0.72f).coerceIn(0f, 1f),
                (shirtColor.green * 0.74f).coerceIn(0f, 1f),
                (shirtColor.blue * 0.78f).coerceIn(0f, 1f),
                1f
            )
            val walking = isMoving && !isCheering
            val c = cos(yawRad)
            val si = sin(yawRad)
            fun localPos(lx: Float, ly: Float): Pair<Float, Float> =
                (fx + lx * c - ly * si) to (fy + lx * si + ly * c)

            addCastShadow(fx, fy, 0.24f, 0.19f, 0.34f)

            val strideSin = if (walking) sin(animPhase) else 0f
            val hipSway = if (walking) strideSin * 0.015f else 0f
            val breath = if (!walking) sin(elapsed * 2.1f + fx * 2.7f + fy * 1.9f) * 0.008f else 0f
            val hop = when {
                isCheering -> abs(sin(elapsed * 5.2f + fx)) * 0.075f
                walking -> abs(sin(animPhase)) * 0.024f
                else -> breath * 0.5f
            }
            val swing = strideSin * 0.095f
            val torsoYaw = yawRad - (if (walking) strideSin * 0.13f else 0f)
            val tc = cos(torsoYaw)
            val ts = sin(torsoYaw)
            fun torsoPos(lx: Float, ly: Float): Pair<Float, Float> =
                (fx + lx * tc - (ly + hipSway) * ts) to (fy + lx * ts + (ly + hipSway) * tc)

            val styleSeed = abs(hairStyleIndex * 7 + skinToneIndex * 3 + hairColorIndex)
            val style = styleSeed % 8
            val hasScarf = staffRole == null && (styleSeed % 3 == 1)
            val hasJacket = staffRole == null && (styleSeed % 2 == 0)
            val hasBeard = staffRole == null && (style == 6 || (style == 3 && (styleSeed % 2 == 0)))
            val hasSunglasses = staffRole == null && (styleSeed % 4 == 2)
            val hasDaypack = staffRole == null && (styleSeed % 3 == 2)

            // 1. Sculpted Sneakers + Articulated Thighs & Calves with Elliptical Foot Lift (zero list allocations!)
            val hipZ = hop + 0.38f
            for (li in 0 until 2) {
                val side = if (li == 0) -0.068f else 0.068f
                val d = if (li == 0) swing else -swing
                val lift = if (walking) {
                    (if (li == 0) cos(animPhase) else -cos(animPhase)).coerceAtLeast(0f)
                } else 0f
                val (hipX, hipY) = localPos(0f, side + hipSway)
                val (knX, knY) = localPos(d * 0.55f + 0.020f + lift * 0.024f, side + hipSway * 0.5f)
                val (ankX, ankY) = localPos(d, side)
                val kneeZ = hop + 0.21f + lift * 0.032f
                val footZ = 0.036f + lift * 0.044f
                addCapsule(hipX, hipY, hipZ, knX, knY, kneeZ, 0.056f, 0.044f, 6, pantsColor, gloss = 0.06f)
                addCapsule(knX, knY, kneeZ, ankX, ankY, footZ, 0.043f, 0.034f, 6, pantsColor, gloss = 0.06f)
                addEllipsoid(ankX + c * 0.028f, ankY + si * 0.028f, footZ - 0.012f, 0.068f, 0.040f, 0.028f, 3, 6, Color(0xFF1F2937), yawRad = yawRad, tiltPitchRad = -lift * 0.22f, gloss = 0.14f)
                addEllipsoid(ankX + c * 0.028f, ankY + si * 0.028f, footZ - 0.026f, 0.070f, 0.042f, 0.012f, 2, 5, Color(0xFFF8FAFC), yawRad = yawRad, tiltPitchRad = -lift * 0.22f, gloss = 0.10f)
            }

            // 2. Contoured Pelvis, Waist, Chest (with breathing & counter-twist), Layered Jacket, Scarf & Daypack
            val (pelX, pelY) = localPos(0f, hipSway)
            addEllipsoid(pelX, pelY, hipZ + 0.02f, 0.095f, 0.125f, 0.075f, 4, 7, pantsColor, yawRad = yawRad, gloss = 0.06f)
            val torsoCol = if (hasJacket) jacketColor else shirtColor
            addEllipsoid(pelX, pelY, hop + 0.53f + breath * 0.4f, 0.102f + breath * 0.3f, 0.145f + breath * 0.4f, 0.175f, 5, 8, torsoCol, yawRad = torsoYaw, gloss = 0.08f)
            for (side in PERSON_SHOULDER_SIDES) {
                val (shX, shY) = torsoPos(0f, side)
                addEllipsoid(shX, shY, hop + 0.645f + breath * 0.5f, 0.058f, 0.058f, 0.054f, 3, 6, torsoCol, gloss = 0.08f)
            }
            if (staffRole != null) {
                val bandCol = if (staffRole == StaffRole.CLEANER) Color(0xFF78350F) else Color(0xFFFDE047)
                addEllipsoid(pelX, pelY, hop + 0.51f, 0.108f, 0.150f, 0.036f, 3, 7, bandCol, yawRad = torsoYaw, gloss = 0.16f)
            } else if (hasJacket) {
                val (inX, inY) = torsoPos(0.055f, 0f)
                addEllipsoid(inX, inY, hop + 0.54f, 0.058f, 0.068f, 0.155f, 4, 6, Color(0xFFF8FAFC), yawRad = torsoYaw, gloss = 0.06f)
            }
            if (hasScarf) {
                addEllipsoid(pelX, pelY, hop + 0.69f, 0.088f, 0.102f, 0.046f, 4, 7, PERSON_SCARF_PALETTE[styleSeed % PERSON_SCARF_PALETTE.size], yawRad = torsoYaw, gloss = 0.06f)
            }
            if (hasDaypack) {
                val bagCol = PERSON_BAG_PALETTE[styleSeed % PERSON_BAG_PALETTE.size]
                val (bkX, bkY) = torsoPos(-0.115f, 0f)
                addEllipsoid(bkX, bkY, hop + 0.545f + breath * 0.3f, 0.052f, 0.092f, 0.118f, 3, 6, bagCol, yawRad = torsoYaw, gloss = 0.12f)
            }

            // 3. Articulated Arms + Wristwatch Accent (natural walking counter-swing OR realistic leash-holding posture!)
            val shZ = hop + 0.64f + breath * 0.5f
            val (lShX, lShY) = torsoPos(0f, -0.145f)
            val (lElX, lElY) = torsoPos(-swing * 0.65f - 0.015f, -0.165f)
            val (lHaX, lHaY) = torsoPos(-swing * 1.15f + 0.045f, -0.155f)
            addCapsule(lShX, lShY, shZ, lElX, lElY, hop + 0.50f, 0.042f, 0.035f, 5, torsoCol, gloss = 0.08f)
            addCapsule(lElX, lElY, hop + 0.50f, lHaX, lHaY, hop + 0.39f, 0.034f, 0.028f, 5, torsoCol, gloss = 0.08f)
            addEllipsoid(lHaX, lHaY, hop + 0.375f, 0.032f, 0.028f, 0.034f, 3, 5, skin, gloss = 0.08f)
            if (staffRole == null && styleSeed % 2 == 1) {
                addEllipsoid(lHaX, lHaY, hop + 0.402f, 0.030f, 0.030f, 0.012f, 2, 4, WATCH_GOLD, gloss = 0.42f)
            }

            val (rShX, rShY) = torsoPos(0f, 0.145f)
            val rightHandAnchor = if (isCheering) {
                val wave = sin(elapsed * 9f + fy) * 0.08f
                val (rElX, rElY) = torsoPos(0.03f, 0.195f)
                val (rHaX, rHaY) = torsoPos(0.05f + wave, 0.215f)
                addCapsule(rShX, rShY, shZ, rElX, rElY, hop + 0.77f, 0.042f, 0.035f, 5, torsoCol, gloss = 0.08f)
                addCapsule(rElX, rElY, hop + 0.77f, rHaX, rHaY, hop + 0.90f, 0.034f, 0.028f, 5, torsoCol, gloss = 0.08f)
                addEllipsoid(rHaX, rHaY, hop + 0.92f, 0.034f, 0.030f, 0.036f, 3, 5, skin, gloss = 0.08f)
                Vec3(rHaX, rHaY, hop + 0.92f)
            } else if (holdingLeash) {
                val leashBob = if (walking) sin(animPhase) * 0.018f else sin(elapsed * 2.2f + fx) * 0.008f
                val (rElX, rElY) = torsoPos(0.055f + leashBob * 0.5f, 0.165f)
                val (rHaX, rHaY) = torsoPos(0.165f + leashBob, 0.132f)
                val rHaZ = hop + 0.435f + leashBob * 0.4f
                addCapsule(rShX, rShY, shZ, rElX, rElY, hop + 0.51f, 0.042f, 0.035f, 5, torsoCol, gloss = 0.08f)
                addCapsule(rElX, rElY, hop + 0.51f, rHaX, rHaY, rHaZ, 0.034f, 0.028f, 5, torsoCol, gloss = 0.08f)
                addEllipsoid(rHaX, rHaY, rHaZ - 0.008f, 0.032f, 0.028f, 0.034f, 3, 5, skin, gloss = 0.08f)
                Vec3(rHaX, rHaY, rHaZ - 0.008f)
            } else {
                val (rElX, rElY) = torsoPos(swing * 0.65f - 0.015f, 0.165f)
                val (rHaX, rHaY) = torsoPos(swing * 1.15f + 0.045f, 0.155f)
                addCapsule(rShX, rShY, shZ, rElX, rElY, hop + 0.50f, 0.042f, 0.035f, 5, torsoCol, gloss = 0.08f)
                addCapsule(rElX, rElY, hop + 0.50f, rHaX, rHaY, hop + 0.39f, 0.034f, 0.028f, 5, torsoCol, gloss = 0.08f)
                addEllipsoid(rHaX, rHaY, hop + 0.375f, 0.032f, 0.028f, 0.034f, 3, 5, skin, gloss = 0.08f)
                Vec3(rHaX, rHaY, hop + 0.375f)
            }

            // 4. Smooth Neck & Sculpted Realistic Oval Head + Subtle Natural Glance
            val headLook = when {
                isCheering -> sin(elapsed * 3.0f + fx) * 0.12f
                !walking -> sin(elapsed * 0.75f + fy * 2.1f + fx) * 0.22f
                else -> sin(animPhase * 0.5f) * 0.05f
            }
            val headYaw = yawRad + headLook
            val hc = cos(headYaw)
            val hs = sin(headYaw)
            fun headPos(lx: Float, ly: Float): Pair<Float, Float> =
                (pelX + lx * hc - ly * hs) to (pelY + lx * hs + ly * hc)

            val headCz = hop + 0.815f + breath * 0.5f
            addCapsule(pelX, pelY, hop + 0.675f, pelX, pelY, hop + 0.755f, 0.044f, 0.040f, 6, skin, gloss = 0.08f, capEnds = false)
            addEllipsoid(pelX, pelY, headCz, 0.095f, 0.086f, 0.112f, 5, 8, skin, yawRad = headYaw, gloss = 0.10f)
            for (side in PERSON_EAR_SIDES) {
                val (erX, erY) = headPos(-0.008f, side)
                addEllipsoid(erX, erY, headCz - 0.004f, 0.016f, 0.014f, 0.026f, 2, 4, skinWarm, yawRad = headYaw, gloss = 0.08f)
            }
            val (nsX, nsY) = headPos(0.094f, 0f)
            addEllipsoid(nsX, nsY, headCz - 0.008f, 0.018f, 0.014f, 0.020f, 3, 5, skinWarm, yawRad = headYaw, gloss = 0.10f)
            if (hasSunglasses) {
                // Stylish park sunglasses with sleek reflective lenses & bridge
                for (side in PERSON_EYE_SIDES) {
                    val (sgX, sgY) = headPos(0.091f, side)
                    addEllipsoid(sgX, sgY, headCz + 0.018f, 0.012f, 0.025f, 0.018f, 2, 5, SUNGLASSES_LENS, yawRad = headYaw, gloss = 0.55f)
                }
                val (brgX, brgY) = headPos(0.095f, 0f)
                addEllipsoid(brgX, brgY, headCz + 0.022f, 0.008f, 0.026f, 0.006f, 2, 4, SUNGLASSES_FRAME, yawRad = headYaw, gloss = 0.28f)
            } else {
                for (side in PERSON_EYE_SIDES) {
                    val (ewX, ewY) = headPos(0.084f, side)
                    addEllipsoid(ewX, ewY, headCz + 0.018f, 0.011f, 0.016f, 0.012f, 2, 4, Color(0xFFF8FAFC), yawRad = headYaw, gloss = 0.25f)
                    val (epX, epY) = headPos(0.091f, side)
                    addEllipsoid(epX, epY, headCz + 0.018f, 0.009f, 0.009f, 0.010f, 2, 4, Color(0xFF14171C), yawRad = headYaw, gloss = 0.35f)
                    val (brX, brY) = headPos(0.084f, side)
                    addEllipsoid(brX, brY, headCz + 0.036f, 0.010f, 0.022f, 0.006f, 2, 4, hair, yawRad = headYaw, gloss = 0.06f)
                }
            }
            val (smX, smY) = headPos(0.083f, 0f)
            addEllipsoid(smX, smY, headCz - 0.044f, 0.012f, 0.026f, 0.009f, 2, 4, Color(0xFFBE4B5A), yawRad = headYaw, gloss = 0.12f)
            if (hasBeard) {
                val (bdX, bdY) = headPos(0.032f, 0f)
                addEllipsoid(bdX, bdY, headCz - 0.056f, 0.072f, 0.074f, 0.058f, 4, 6, hair, yawRad = headYaw, gloss = 0.06f)
            }

            // 5. Staff Uniform Hats OR 8 Diverse Realistic Hairstyles & Cultural Headwear
            if (staffRole != null) {
                val hatColor = when (staffRole) {
                    StaffRole.SCOOPER -> Color(0xFF15803D)
                    StaffRole.CLEANER -> Color(0xFF1B5E20)
                    StaffRole.ATTENDANT -> Color(0xFFD97706)
                    StaffRole.TRAINER -> Color(0xFF6D28D9)
                }
                if (staffRole == StaffRole.CLEANER) {
                    addCylinder(pelX, pelY, headCz + 0.075f, 0.165f, 0.155f, 0.024f, 8, hatColor, Color(0xFF2E7D32), strokeAlpha = 0f)
                    addEllipsoid(pelX, pelY, headCz + 0.115f, 0.098f, 0.092f, 0.062f, 4, 7, hatColor, topColor = Color(0xFF2E7D32))
                } else {
                    addEllipsoid(pelX, pelY, headCz + 0.068f, 0.104f, 0.096f, 0.065f, 4, 7, hatColor)
                    val (bx, by) = headPos(0.092f, 0f)
                    addEllipsoid(bx, by, headCz + 0.058f, 0.065f, 0.078f, 0.012f, 3, 5, hatColor, yawRad = headYaw, tiltPitchRad = 0.15f)
                }
            } else {
                when (style) {
                    0 -> {
                        addEllipsoid(pelX - hc * 0.015f, pelY - hs * 0.015f, headCz + 0.055f, 0.125f, 0.128f, 0.115f, 5, 8, hair, gloss = 0.06f)
                        addEllipsoid(pelX - hc * 0.045f, pelY - hs * 0.045f, headCz + 0.02f, 0.105f, 0.118f, 0.095f, 4, 7, hair, gloss = 0.06f)
                    }
                    1 -> {
                        addEllipsoid(pelX - hc * 0.015f, pelY - hs * 0.015f, headCz + 0.042f, 0.106f, 0.104f, 0.088f, 4, 7, hair, yawRad = headYaw, gloss = 0.12f)
                        val (bkX, bkY) = headPos(-0.058f, 0f)
                        addEllipsoid(bkX, bkY, headCz - 0.065f, 0.072f, 0.112f, 0.145f, 4, 7, hair, yawRad = headYaw, gloss = 0.12f)
                        for (side in PERSON_HAIR_SIDES) {
                            val (sdX, sdY) = headPos(0.005f, side)
                            addCapsule(sdX, sdY, headCz + 0.04f, sdX, sdY, headCz - 0.14f, 0.036f, 0.028f, 5, hair, gloss = 0.12f)
                        }
                    }
                    2 -> {
                        addEllipsoid(pelX - hc * 0.012f, pelY - hs * 0.012f, headCz + 0.048f, 0.100f, 0.094f, 0.076f, 4, 7, hair, yawRad = headYaw, gloss = 0.12f)
                        val (bnX, bnY) = headPos(-0.045f, 0f)
                        addEllipsoid(bnX, bnY, headCz + 0.135f, 0.052f, 0.052f, 0.048f, 4, 6, hair, gloss = 0.12f)
                    }
                    3 -> {
                        addEllipsoid(pelX - hc * 0.012f, pelY - hs * 0.012f, headCz + 0.056f, 0.099f, 0.092f, 0.068f, 4, 7, hair, yawRad = headYaw, gloss = 0.10f)
                    }
                    4 -> {
                        addEllipsoid(pelX - hc * 0.012f, pelY - hs * 0.012f, headCz + 0.048f, 0.100f, 0.094f, 0.076f, 4, 7, hair, yawRad = headYaw, gloss = 0.12f)
                        val (p0X, p0Y) = headPos(-0.095f, 0f)
                        val (p1X, p1Y) = headPos(-0.145f, 0f)
                        addCapsule(p0X, p0Y, headCz + 0.05f, p1X, p1Y, headCz - 0.09f, 0.038f, 0.020f, 5, hair, gloss = 0.12f)
                    }
                    5 -> {
                        val hijabCols = listOf(Color(0xFFD8A7B1), Color(0xFF7F1D1D), Color(0xFF1E3A5F), Color(0xFF4D6B57), Color(0xFFD6C2A5))
                        val hijabCol = hijabCols[styleSeed % hijabCols.size]
                        addEllipsoid(pelX - hc * 0.016f, pelY - hs * 0.016f, headCz + 0.012f, 0.106f, 0.105f, 0.118f, 5, 8, hijabCol, yawRad = headYaw, gloss = 0.08f)
                        addEllipsoid(pelX, pelY, hop + 0.675f, 0.108f, 0.132f, 0.062f, 4, 7, hijabCol, yawRad = torsoYaw, gloss = 0.08f)
                    }
                    6 -> {
                        val turbCols = listOf(Color(0xFF7F1D1D), Color(0xFF1E293B), Color(0xFF1E3A5F), Color(0xFFB45309))
                        val turbCol = turbCols[styleSeed % turbCols.size]
                        addEllipsoid(pelX, pelY, headCz + 0.078f, 0.115f, 0.112f, 0.088f, 5, 8, turbCol, yawRad = headYaw, gloss = 0.10f)
                        addEllipsoid(pelX + hc * 0.025f, pelY + hs * 0.025f, headCz + 0.065f, 0.105f, 0.108f, 0.052f, 4, 7, turbCol, yawRad = headYaw, tiltPitchRad = 0.22f, gloss = 0.10f)
                    }
                    else -> {
                        addEllipsoid(pelX - hc * 0.018f, pelY - hs * 0.018f, headCz + 0.048f, 0.112f, 0.114f, 0.092f, 4, 7, hair, yawRad = headYaw, gloss = 0.08f)
                        for (side in listOf(-0.096f, 0.096f)) {
                            val (clX, clY) = headPos(-0.025f, side)
                            addEllipsoid(clX, clY, headCz - 0.022f, 0.058f, 0.048f, 0.088f, 4, 6, hair, yawRad = headYaw, gloss = 0.08f)
                        }
                        val (bkX, bkY) = headPos(-0.065f, 0f)
                        addEllipsoid(bkX, bkY, headCz - 0.025f, 0.068f, 0.108f, 0.098f, 4, 6, hair, yawRad = headYaw, gloss = 0.08f)
                    }
                }
            }
            return rightHandAnchor
        }

        /**
         * True 3D Catenary Dog Leash connecting owner's animated right hand directly to dog's animated collar,
         * complete with natural gravity sag, walking sway, and gleaming brass snap clasp (1-to-1 with WebGL!).
         */
        fun addLeash3D(
            handPt: Vec3,
            collarPt: Vec3,
            elapsed: Float,
            seed: Float = 0f,
            color: Color = Color(0xFF5A3A22)
        ) {
            val dx = collarPt.x - handPt.x
            val dy = collarPt.y - handPt.y
            val dz = collarPt.z - handPt.z
            val dist = sqrt(dx * dx + dy * dy + dz * dz)
            if (dist < 0.04f || dist > 2.8f) return

            val sag = (0.21f - dist * 0.085f).coerceIn(0.022f, 0.18f)
            val sway = sin(elapsed * 5.0f + seed) * 0.014f
            val perpLen = sqrt(dx * dx + dy * dy).coerceAtLeast(0.001f)
            val px = -dy / perpLen
            val py = dx / perpLen
            val segs = 6
            var prev = handPt
            for (i in 1..segs) {
                val t = i.toFloat() / segs
                val arch = 4f * t * (1f - t)
                val cur = Vec3(
                    handPt.x + dx * t + px * sway * arch,
                    handPt.y + dy * t + py * sway * arch,
                    (handPt.z + dz * t - sag * arch).coerceAtLeast(0.03f)
                )
                addCapsule(prev.x, prev.y, prev.z, cur.x, cur.y, cur.z, 0.011f, 0.011f, 4, color, gloss = 0.12f, capEnds = false)
                prev = cur
            }
            addEllipsoid(collarPt.x, collarPt.y, collarPt.z, 0.016f, 0.016f, 0.016f, 2, 4, Color(0xFFEAB308), topColor = Color(0xFFFEF08A), gloss = 0.45f)
        }

        /**
         * Sorts all accumulated 3D faces back-to-front (largest eyeDepth first) and draws them.
         */
        fun flush(scope: DrawScope) {
            if (faces.isEmpty()) return
            FrameProfiler.recordFlushedFaces(faces.size)
            faces.sortByDescending { it.depth }
            val path = composePath
            val androidPath = nativePath
            val nativeCanvas = scope.drawContext.canvas.nativeCanvas
            for (face in faces) {
                val pts = face.screenPts
                if (pts.size < 3) continue
                val uv = face.uvPts
                val texPaint = if (face.material != SurfaceMaterial.NONE && uv != null && ParkTextureAtlas.isReady(face.material)) {
                    ParkTextureAtlas.getPolygonTexturedPaint(
                        mat = face.material,
                        shadedColor = face.fill,
                        uvPts = uv,
                        screenPts = pts,
                        alpha = face.fill.alpha
                    )
                } else null

                if (texPaint != null) {
                    androidPath.reset()
                    androidPath.moveTo(pts[0].x, pts[0].y)
                    for (i in 1 until pts.size) androidPath.lineTo(pts[i].x, pts[i].y)
                    androidPath.close()
                    nativeCanvas.drawPath(androidPath, texPaint)
                    if (face.stroke != null) {
                        path.reset()
                        path.moveTo(pts[0].x, pts[0].y)
                        for (i in 1 until pts.size) path.lineTo(pts[i].x, pts[i].y)
                        path.close()
                        val st = if (face.strokeWidth == 0.8f) DEFAULT_FACE_STROKE else Stroke(width = face.strokeWidth)
                        scope.drawPath(path = path, color = face.stroke, style = st)
                    }
                } else {
                    path.reset()
                    path.moveTo(pts[0].x, pts[0].y)
                    for (i in 1 until pts.size) {
                        path.lineTo(pts[i].x, pts[i].y)
                    }
                    path.close()
                    scope.drawPath(path = path, color = face.fill)
                    if (face.stroke != null) {
                        val st = if (face.strokeWidth == 0.8f) DEFAULT_FACE_STROKE else Stroke(width = face.strokeWidth)
                        scope.drawPath(path = path, color = face.stroke, style = st)
                    }
                }
            }
        }
    }

    /**
     * Draws a realistic 3D atmospheric sky with Rayleigh gradient, sunlit corona & diagonal sunbeams,
     * volumetric multi-puff cumulus clouds, and park-specific 360-degree distant vistas:
     * - Neighborhood Meadow: rolling sunlit green hills & distant suburban roofline silhouettes
     * - Lakeside Retreat: misty alpine mountain ridges, evergreen tree lines, and shimmering lake horizon
     * - Downtown Rooftop: towering layered city skyscraper skyline with golden-hour/sunlit window reflections
     */
    fun DrawScope.draw3DHorizonSky(
        theme: ParkThemeSpec,
        camera: CameraState,
        goldenHour: Boolean,
        elapsed: Float,
        parkId: ParkId = ParkId.NEIGHBORHOOD_MEADOW
    ) {
        val rawHorizonY = IsoMath.horizonY(camera, size.height)
        // Always keep a subtle atmospheric sky/horizon band softly visible near the top of the screen,
        // and reveal the full sweeping vista naturally as the user tilts down toward eye level.
        val hY = rawHorizonY.coerceIn(size.height * 0.08f, size.height * 0.78f)
        val hzFrac = (hY / size.height.coerceAtLeast(1f)).coerceIn(0.10f, 0.78f)

        val topCol = if (goldenHour) {
            Color(0xFF282047)
        } else when (parkId) {
            ParkId.LAKESIDE_RETREAT -> Color(0xFF1E5F9E)
            ParkId.DOWNTOWN_ROOFTOP -> Color(0xFF2B6CB0)
            ParkId.NEIGHBORHOOD_MEADOW -> Color(0xFF2D7DD2)
        }
        val midCol = if (goldenHour) {
            Color(0xFFD97757)
        } else when (parkId) {
            ParkId.LAKESIDE_RETREAT -> Color(0xFF7BC4E8)
            ParkId.DOWNTOWN_ROOFTOP -> Color(0xFF8CC5E8)
            ParkId.NEIGHBORHOOD_MEADOW -> Color(0xFF87CEEB)
        }
        val horizonCol = if (goldenHour) {
            Color(0xFFFDE68A)
        } else when (parkId) {
            ParkId.LAKESIDE_RETREAT -> Color(0xFFDDF3FA)
            ParkId.DOWNTOWN_ROOFTOP -> Color(0xFFE6EEF6)
            ParkId.NEIGHBORHOOD_MEADOW -> Color(0xFFE6F6E8)
        }
        val groundBackdrop = if (goldenHour) {
            when (parkId) {
                ParkId.LAKESIDE_RETREAT -> Color(0xFF1D3E53)
                ParkId.DOWNTOWN_ROOFTOP -> Color(0xFF1E1B30)
                ParkId.NEIGHBORHOOD_MEADOW -> Color(0xFF253528)
            }
        } else {
            when (parkId) {
                ParkId.LAKESIDE_RETREAT -> Color(0xFF1B5E7A)
                ParkId.DOWNTOWN_ROOFTOP -> Color(0xFF334155)
                ParkId.NEIGHBORHOOD_MEADOW -> Color(0xFF3B6B3F)
            }
        }

        drawRect(
            brush = Brush.verticalGradient(
                0.0f to topCol,
                (hzFrac * 0.55f).coerceIn(0.05f, 0.50f) to midCol,
                hzFrac to horizonCol,
                (hzFrac + 0.24f).coerceAtMost(1f) to groundBackdrop,
                1.0f to groundBackdrop
            )
        )

        val yawFrac = (((camera.normalizedDegrees % 360f) + 360f) % 360f) / 360f
        val yawOffset = -yawFrac * size.width * 1.6f

        // Visible Sun Disc + Atmospheric Corona + Diagonal Volumetric Sunbeams
        val sunX = size.width * 0.82f + sin((yawFrac * 2f * PI).toDouble()).toFloat() * size.width * 0.14f
        val sunY = (hY - size.height * 0.14f).coerceIn(size.height * 0.06f, size.height * 0.34f)
        drawCircle(
            brush = Brush.radialGradient(
                colors = if (goldenHour) {
                    listOf(Color(0x99FFF7CC), Color(0x44FBBF24), Color(0x18F97316), Color.Transparent)
                } else {
                    listOf(Color(0x88FFFDF0), Color(0x38FEF08A), Color(0x14FFFFFF), Color.Transparent)
                },
                center = Offset(sunX, sunY),
                radius = size.width * 0.30f
            ),
            radius = size.width * 0.30f,
            center = Offset(sunX, sunY)
        )
        drawCircle(
            color = if (goldenHour) Color(0xEEFEF3C7) else Color(0xDDFFFBEB),
            radius = if (goldenHour) 22f else 17f,
            center = Offset(sunX, sunY)
        )

        // Subtle diagonal volumetric sunbeam shafts streaming down across upper sky
        val beamCol = if (goldenHour) Color(0x1CFCD34D) else Color(0x14FFFBEB)
        for (b in 0..2) {
            val spread = (b - 1) * 0.22f
            val bx0 = sunX + spread * 46f
            val bx1 = sunX - size.width * (0.28f + b * 0.14f)
            val beamPath = Path().apply {
                moveTo(bx0 - 14f, sunY)
                lineTo(bx0 + 20f, sunY)
                lineTo(bx1 + 68f, (hY + 95f).coerceAtMost(size.height))
                lineTo(bx1 - 24f, (hY + 95f).coerceAtMost(size.height))
                close()
            }
            drawPath(beamPath, beamCol)
        }

        // Volumetric Multi-Puff Cumulus Clouds (sunlit cream top + cool shaded base)
        val cloudTop = if (goldenHour) Color(0xCCFFE8C2) else Color(0xCCFFFFFF)
        val cloudShade = if (goldenHour) Color(0x88D48C78) else Color(0x78B8CFE0)
        for (cIdx in 0..5) {
            val span = size.width + 280f
            val rawX = cIdx * 230f + elapsed * (5.5f + (cIdx % 3) * 1.8f) + yawOffset * 0.45f
            val cx = ((rawX % span) + span) % span - 140f
            val cy = (hY - 38f - (cIdx % 3) * 34f).coerceIn(22f, (hY - 14f).coerceAtLeast(22f))
            val sc = 0.85f + (cIdx % 3) * 0.24f
            // Shaded cloud belly
            drawOval(
                color = cloudShade,
                topLeft = Offset(cx - 46f * sc, cy - 2f * sc),
                size = androidx.compose.ui.geometry.Size(92f * sc, 19f * sc)
            )
            // Sunlit cumulus puffs
            drawCircle(cloudTop, 17f * sc, Offset(cx - 22f * sc, cy - 2f * sc))
            drawCircle(cloudTop, 23f * sc, Offset(cx + 2f * sc, cy - 10f * sc))
            drawCircle(cloudTop, 16f * sc, Offset(cx + 26f * sc, cy - 1f * sc))
            drawCircle(cloudTop, 13f * sc, Offset(cx - 34f * sc, cy + 3f * sc))
        }

        // Park-Specific 360-Degree Distant Horizon Vista
        when (parkId) {
            ParkId.LAKESIDE_RETREAT -> {
                // Misty layered Alpine mountain ridges
                val farMtn = if (goldenHour) Color(0xFF6B4E6E).copy(alpha = 0.56f) else Color(0xFF4F7A9A).copy(alpha = 0.52f)
                val nearMtn = if (goldenHour) Color(0xFF4C3A52).copy(alpha = 0.72f) else Color(0xFF2B5B6E).copy(alpha = 0.68f)
                val farPath = Path().apply {
                    moveTo(0f, hY + 26f)
                    val segs = 12
                    for (i in 0..segs) {
                        val u = i.toFloat() / segs
                        val a = (u + yawFrac * 0.8f) * (2f * PI.toFloat())
                        val peak = (abs(sin(a * 2.0)) * 44.0 + abs(cos(a * 3.0 + 0.9)) * 28.0 + 14.0).toFloat()
                        lineTo(u * size.width, hY + 6f - peak)
                    }
                    lineTo(size.width, hY + 26f)
                    close()
                }
                drawPath(farPath, farMtn)

                val nearPath = Path().apply {
                    moveTo(0f, hY + 28f)
                    val segs = 14
                    for (i in 0..segs) {
                        val u = i.toFloat() / segs
                        val a = (u + yawFrac * 1.15f) * (2f * PI.toFloat())
                        val peak = (abs(sin(a * 3.0 + 1.4)) * 26.0 + abs(cos(a * 5.0)) * 12.0 + 8.0).toFloat()
                        lineTo(u * size.width, hY + 12f - peak)
                    }
                    lineTo(size.width, hY + 28f)
                    close()
                }
                drawPath(nearPath, nearMtn)

                // Shimmering wide distant mountain lake band stretching below the mountain shoreline
                val lakeTop = if (goldenHour) Color(0xFF3E6A85) else Color(0xFF2A85A8)
                val lakeDeep = if (goldenHour) Color(0xFF1D3E53) else Color(0xFF165B78)
                drawRect(
                    brush = Brush.verticalGradient(
                        colors = listOf(lakeTop, lakeDeep),
                        startY = hY + 8f,
                        endY = (hY + 185f).coerceAtMost(size.height)
                    ),
                    topLeft = Offset(0f, hY + 8f),
                    size = androidx.compose.ui.geometry.Size(size.width, (size.height - (hY + 8f)).coerceAtLeast(0f))
                )
                // Animated sunlit lake sparkles & water shimmer ripples
                val glintCol = if (goldenHour) Color(0x66FDE68A) else Color(0x55E0F7FF)
                for (r in 0..14) {
                    val ry = hY + 16f + r * 9.5f
                    if (ry > size.height) break
                    val drift = sin((elapsed * 1.8f + r * 1.3f).toDouble()).toFloat() * 14f
                    val rx = ((sunX + (r % 5 - 2) * 38f + drift)).coerceIn(20f, size.width - 20f)
                    val halfLen = (16f + (r % 4) * 10f) * (1f - r * 0.03f)
                    drawLine(glintCol, Offset(rx - halfLen, ry), Offset(rx + halfLen, ry), strokeWidth = 1.6f)
                }
            }

            ParkId.DOWNTOWN_ROOFTOP -> {
                // Distant & mid-ground urban metropolitan skyscraper skyline
                val farSkyline = if (goldenHour) Color(0xFF473357).copy(alpha = 0.65f) else Color(0xFF5A738E).copy(alpha = 0.56f)
                val nearSkyline = if (goldenHour) Color(0xFF2D223C).copy(alpha = 0.82f) else Color(0xFF33475B).copy(alpha = 0.78f)
                val winGlow = if (goldenHour) Color(0x88FDE68A) else Color(0x44CBE8FF)
                val count = 18
                val slotW = size.width / (count - 2)
                for (layer in 0..1) {
                    val col = if (layer == 0) farSkyline else nearSkyline
                    val parallax = if (layer == 0) 0.75f else 1.25f
                    val baseY = hY + 26f + layer * 10f
                    for (i in 0 until count) {
                        val rawIdx = i + layer * 37
                        val sx = (((i * slotW + yawOffset * parallax * 0.55f) % (size.width + slotW * 2)) + (size.width + slotW * 2)) % (size.width + slotW * 2) - slotW
                        val bw = slotW * (0.58f + ((rawIdx * 17) % 5) * 0.09f)
                        val bh = (if (layer == 0) 32f else 22f) + ((rawIdx * 29) % 7) * (if (layer == 0) 11f else 9f)
                        drawRect(
                            color = col,
                            topLeft = Offset(sx, baseY - bh),
                            size = androidx.compose.ui.geometry.Size(bw, bh + 120f)
                        )
                        // Subtle sunlit/lit glass window horizontal bands
                        var wy = baseY - bh + 8f
                        while (wy < baseY - 6f) {
                            drawLine(winGlow, Offset(sx + 4f, wy), Offset(sx + bw - 4f, wy), strokeWidth = 1.4f)
                            wy += 8.5f
                        }
                    }
                }
            }

            ParkId.NEIGHBORHOOD_MEADOW -> {
                // Rolling sunlit green pastoral hills + distant tree lines + charming suburban gable roofs
                val farHill = if (goldenHour) Color(0xFF6B5344).copy(alpha = 0.48f) else Color(0xFF4B8B5C).copy(alpha = 0.46f)
                val nearHill = if (goldenHour) Color(0xFF44392C).copy(alpha = 0.68f) else Color(0xFF2D6A42).copy(alpha = 0.62f)
                val farPath = Path().apply {
                    moveTo(0f, size.height)
                    val segs = 12
                    for (i in 0..segs) {
                        val u = i.toFloat() / segs
                        val a = (u + yawFrac * 0.75f) * (2f * PI.toFloat())
                        val h = (sin(a * 2.0) * 18.0 + cos(a * 3.0 + 0.8) * 11.0 + 24.0).toFloat()
                        lineTo(u * size.width, hY + 14f - h)
                    }
                    lineTo(size.width, size.height)
                    close()
                }
                drawPath(farPath, farHill)

                val nearPath = Path().apply {
                    moveTo(0f, size.height)
                    val segs = 14
                    for (i in 0..segs) {
                        val u = i.toFloat() / segs
                        val a = (u + yawFrac * 1.1f) * (2f * PI.toFloat())
                        val h = (cos(a * 2.0 + 0.5) * 14.0 + sin(a * 4.0) * 7.0 + 16.0).toFloat()
                        lineTo(u * size.width, hY + 24f - h)
                    }
                    lineTo(size.width, size.height)
                    close()
                }
                drawPath(nearPath, nearHill)

                // Distant suburban tree crowns & tiny gabled cottages along the hill crest
                val cottageWall = if (goldenHour) Color(0x998C624A) else Color(0x99CBD5C0)
                val cottageRoof = if (goldenHour) Color(0xAA5A3229) else Color(0xAA7F4B3C)
                for (i in 0..6) {
                    val span = size.width + 160f
                    val hx = (((i * 185f + yawOffset * 0.85f) % span) + span) % span - 80f
                    val hy = hY + 8f + (i % 3) * 4f
                    drawRect(cottageWall, Offset(hx - 10f, hy - 9f), androidx.compose.ui.geometry.Size(20f, 11f))
                    val roof = Path().apply {
                        moveTo(hx - 13f, hy - 9f)
                        lineTo(hx, hy - 18f)
                        lineTo(hx + 13f, hy - 9f)
                        close()
                    }
                    drawPath(roof, cottageRoof)
                }
            }
        }
    }
}
