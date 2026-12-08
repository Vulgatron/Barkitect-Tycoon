package com.example.game.render

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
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

    class Face3D(
        val screenPts: List<Offset>,
        val depth: Float,
        val fill: Color,
        val stroke: Color?,
        val strokeWidth: Float = 0.8f
    )

    class SceneBuffer(
        val camera: CameraState,
        val canvasWidth: Float,
        val canvasHeight: Float,
        val goldenHour: Boolean
    ) {
        val faces = ArrayList<Face3D>(128)
        private val sunDir = if (goldenHour) SUN_GOLDEN else SUN_DAY

        fun clear() {
            faces.clear()
        }

        fun shade(base: Color, normal: Vec3, alpha: Float = 1f): Color {
            val n = normal.normalized()
            val ndotl = n.dot(sunDir).coerceIn(0f, 1f)
            val hemi = (n.z * 0.5f + 0.5f).coerceIn(0f, 1f)
            // Natural sky-to-ground hemisphere bounce (subtle sky blue on top, warm earth bounce beneath)
            val skyR = 0.96f * hemi + 1.02f * (1f - hemi)
            val skyG = 0.99f * hemi + 0.97f * (1f - hemi)
            val skyB = 1.06f * hemi + 0.88f * (1f - hemi)
            val light = 0.44f + hemi * 0.22f + ndotl * 0.46f
            // Subtle sunlit Blinn-Phong specular sheen on sun-catching facets
            val halfVec = (sunDir + Vec3(0f, 0f, 1f)).normalized()
            val ndoth = n.dot(halfVec).coerceIn(0f, 1f)
            val spec = (ndoth * ndoth * ndoth * ndoth * ndoth * ndoth) * 0.13f
            val warmR = (if (goldenHour) 1.10f else 1.01f) * skyR
            val warmG = (if (goldenHour) 0.99f else 1.00f) * skyG
            val warmB = (if (goldenHour) 0.82f else 1.00f) * skyB
            return Color(
                red = (base.red * light * warmR + spec * (if (goldenHour) 1.12f else 1.0f)).coerceIn(0f, 1f),
                green = (base.green * light * warmG + spec * 0.97f).coerceIn(0f, 1f),
                blue = (base.blue * light * warmB + spec * (if (goldenHour) 0.72f else 0.94f)).coerceIn(0f, 1f),
                alpha = (base.alpha * alpha).coerceIn(0f, 1f)
            )
        }

        /**
         * Adds a 3D convex polygon (3 or 4 vertices in counter-clockwise outward winding).
         * Performs perspective projection, near-plane clipping, optional back-face culling,
         * and directional low-poly shading.
         */
        fun addPoly(
            verts: List<Vec3>,
            baseColor: Color,
            alpha: Float = 1f,
            cullBackFace: Boolean = true,
            flatColor: Boolean = false,
            strokeAlpha: Float = 0.18f,
            depthBias: Float = 0f
        ) {
            if (verts.size < 3) return
            val screenPts = ArrayList<Offset>(verts.size)
            var depthSum = 0f
            val focal = IsoMath.CAMERA_DIST * IsoMath.BASE_3D_SCALE * camera.zoom
            val halfW = canvasWidth * 0.5f
            val halfH = canvasHeight * 0.5f

            for (v in verts) {
                val (ex, ey, ed) = IsoMath.worldToEye(v.x, v.y, v.z, camera)
                if (ed < 2.2f) return // Behind or too close to 3D near plane
                depthSum += ed
                val persp = focal / ed
                screenPts.add(Offset(halfW + ex * persp, halfH - ey * persp))
            }

            if (cullBackFace) {
                // Outward right-handed 3D faces project with positive screen-space cross2d (Y-down)
                val ax = screenPts[1].x - screenPts[0].x
                val ay = screenPts[1].y - screenPts[0].y
                val bx = screenPts[2].x - screenPts[0].x
                val by = screenPts[2].y - screenPts[0].y
                val cross2d = ax * by - ay * bx
                if (cross2d <= 0f) return
            }

            val fillCol = if (flatColor) {
                baseColor.copy(alpha = (baseColor.alpha * alpha).coerceIn(0f, 1f))
            } else {
                val e1 = verts[1] - verts[0]
                val e2 = verts[2] - verts[0]
                shade(baseColor, e1.cross(e2), alpha)
            }

            val strokeCol = if (strokeAlpha > 0.01f) {
                Color(0xFF0A1410).copy(alpha = (strokeAlpha * alpha).coerceIn(0f, 1f))
            } else null

            faces.add(
                Face3D(
                    screenPts = screenPts,
                    depth = (depthSum / verts.size) + depthBias,
                    fill = fillCol,
                    stroke = strokeCol
                )
            )
        }

        /**
         * Adds a soft layered directional cast shadow ellipse on the park ground plane (z = 0.014f).
         */
        fun addCastShadow(cx: Float, cy: Float, rx: Float, ry: Float, strength: Float = 0.28f) {
            val sx = if (goldenHour) 0.24f else 0.12f
            val sy = if (goldenHour) 0.16f else 0.08f
            val segs = 10
            val outerPts = ArrayList<Vec3>(segs)
            val innerPts = ArrayList<Vec3>(segs)
            for (i in 0 until segs) {
                val a = (i.toFloat() / segs) * (2f * PI.toFloat())
                val ca = cos(a)
                val sa = sin(a)
                outerPts.add(Vec3(cx + sx * 1.15f + ca * rx * 1.22f, cy + sy * 1.15f + sa * ry * 1.22f, 0.012f))
                innerPts.add(Vec3(cx + sx * 0.85f + ca * rx * 0.86f, cy + sy * 0.85f + sa * ry * 0.86f, 0.015f))
            }
            addPoly(
                verts = outerPts,
                baseColor = Color(0xFF091610).copy(alpha = strength * 0.46f),
                cullBackFace = false,
                flatColor = true,
                strokeAlpha = 0f,
                depthBias = 0.09f
            )
            addPoly(
                verts = innerPts,
                baseColor = Color(0xFF091610).copy(alpha = strength * 0.72f),
                cullBackFace = false,
                flatColor = true,
                strokeAlpha = 0f,
                depthBias = 0.07f
            )
        }

        /**
         * Adds a full 6-faced low-poly 3D box with optional Z-axis yaw rotation and local X-pitch tilt.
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
            strokeAlpha: Float = 0.18f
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
                // Local pitch around X axis first, then yaw around Z axis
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

            // Outward CCW faces
            addPoly(listOf(t0, t1, t2, t3), topColor, alpha, true, false, strokeAlpha) // Top (+Z)
            addPoly(listOf(b0, b1, t1, t0), color, alpha, true, false, strokeAlpha)    // North (-Y)
            addPoly(listOf(b1, b2, t2, t1), color, alpha, true, false, strokeAlpha)    // East (+X)
            addPoly(listOf(b2, b3, t3, t2), color, alpha, true, false, strokeAlpha)    // South (+Y)
            addPoly(listOf(b3, b0, t0, t3), color, alpha, true, false, strokeAlpha)    // West (-X)
        }

        /**
         * Adds a low-poly N-sided 3D cylinder / prism (e.g., 6 or 8 sides for crisp faceted diorama look).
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
            strokeAlpha: Float = 0.16f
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
                addPoly(listOf(bot[i], bot[ni], top[ni], top[i]), sideColor, alpha, true, false, strokeAlpha)
            }
            if (radiusTop > 0.01f) {
                addPoly(top, topColor, alpha, true, false, strokeAlpha)
            }
        }

        /**
         * Adds a faceted low-poly 3D cone / striped circus canopy (optional alternating stripe color!).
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
            strokeAlpha: Float = 0.16f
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
                addPoly(listOf(base[i], base[ni], apex), col, alpha, true, false, strokeAlpha)
            }
        }

        /**
         * Adds a lifelike 3D park tree: either a multi-cluster swaying deciduous oak/maple
         * (with flared bark trunk, angled boughs & layered sunlit canopy clusters) or a tall
         * 4-tier evergreen alpine pine.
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
                (foliageColor.red * 0.76f).coerceIn(0f, 1f),
                (foliageColor.green * 0.80f).coerceIn(0f, 1f),
                (foliageColor.blue * 0.78f).coerceIn(0f, 1f),
                1f
            )
            val lighter = Color(
                (foliageColor.red * 1.18f).coerceAtMost(1f),
                (foliageColor.green * 1.16f).coerceAtMost(1f),
                (foliageColor.blue * 1.04f).coerceAtMost(1f),
                1f
            )
            val sw = sway * 0.045f * scale

            if (deciduous) {
                addCastShadow(cx, cy, 0.56f * scale, 0.48f * scale, 0.25f)
                // Flared root collar & tapered bark trunk
                addCylinder(cx, cy, 0f, 0.15f * scale, 0.10f * scale, 0.24f * scale, 6, trunkColor, trunkColor, strokeAlpha = 0.10f)
                addCylinder(cx, cy, 0.22f * scale, 0.10f * scale, 0.075f * scale, 0.44f * scale, 6, trunkColor, trunkColor, strokeAlpha = 0.10f)
                // Subtle branching limbs reaching into the crown
                addBox(cx + 0.09f * scale, cy - 0.04f * scale, 0.54f * scale, 0.22f * scale, 0.06f * scale, 0.07f * scale, trunkColor, yawRad = 0.45f, tiltPitchRad = -0.35f, strokeAlpha = 0.08f)
                addBox(cx - 0.08f * scale, cy + 0.05f * scale, 0.56f * scale, 0.20f * scale, 0.06f * scale, 0.07f * scale, trunkColor, yawRad = -0.65f, tiltPitchRad = 0.35f, strokeAlpha = 0.08f)
                // Organic multi-cluster oak/maple crown (shaded under-clusters -> main body -> sunlit top)
                addCylinder(cx - 0.20f * scale + sw * 0.7f, cy + 0.14f * scale, 0.56f * scale, 0.29f * scale, 0.22f * scale, 0.34f * scale, 7, darker, foliageColor, strokeAlpha = 0.08f)
                addCylinder(cx + 0.22f * scale + sw * 0.8f, cy - 0.12f * scale, 0.58f * scale, 0.27f * scale, 0.21f * scale, 0.32f * scale, 7, foliageColor, lighter, strokeAlpha = 0.08f)
                addCylinder(cx + sw, cy, 0.62f * scale, 0.36f * scale, 0.28f * scale, 0.40f * scale, 8, foliageColor, lighter, strokeAlpha = 0.08f)
                addCone(cx + sw * 1.15f, cy - 0.04f * scale, 0.94f * scale, 0.32f * scale, 0.34f * scale, 7, lighter, foliageColor, strokeAlpha = 0.07f)
            } else {
                addCastShadow(cx, cy, 0.44f * scale, 0.36f * scale, 0.25f)
                addCylinder(cx, cy, 0f, 0.11f * scale, 0.07f * scale, 0.42f * scale, 6, trunkColor, trunkColor, strokeAlpha = 0.10f)
                addCone(cx + sw * 0.4f, cy, 0.28f * scale, 0.46f * scale, 0.54f * scale, 7, darker, foliageColor, strokeAlpha = 0.09f)
                addCone(cx + sw * 0.75f, cy, 0.58f * scale, 0.37f * scale, 0.48f * scale, 7, foliageColor, lighter, yawOffset = 0.45f, strokeAlpha = 0.09f)
                addCone(cx + sw * 1.1f, cy, 0.86f * scale, 0.28f * scale, 0.42f * scale, 7, lighter, foliageColor, yawOffset = 0.9f, strokeAlpha = 0.08f)
                addCone(cx + sw * 1.4f, cy, 1.12f * scale, 0.17f * scale, 0.32f * scale, 6, lighter, strokeAlpha = 0.07f)
            }
        }

        /**
         * Adds a lush low-growing ornamental park shrub / flowering bush with soft cast shadow.
         */
        fun addParkShrub(
            cx: Float,
            cy: Float,
            scale: Float = 1f,
            foliageColor: Color = Color(0xFF3A8F4E),
            flowerColor: Color? = null
        ) {
            val s = scale
            addCastShadow(cx, cy, 0.28f * s, 0.24f * s, 0.20f)
            val darker = Color(
                (foliageColor.red * 0.82f).coerceIn(0f, 1f),
                (foliageColor.green * 0.84f).coerceIn(0f, 1f),
                (foliageColor.blue * 0.80f).coerceIn(0f, 1f),
                1f
            )
            addCylinder(cx, cy, 0f, 0.24f * s, 0.19f * s, 0.22f * s, 7, darker, foliageColor, strokeAlpha = 0.08f)
            addCylinder(cx + 0.10f * s, cy - 0.07f * s, 0.03f * s, 0.16f * s, 0.11f * s, 0.20f * s, 6, foliageColor, foliageColor, strokeAlpha = 0.07f)
            if (flowerColor != null) {
                addBox(cx - 0.08f * s, cy + 0.06f * s, 0.21f * s, 0.07f * s, 0.07f * s, 0.05f * s, flowerColor, strokeAlpha = 0f)
                addBox(cx + 0.09f * s, cy - 0.03f * s, 0.22f * s, 0.06f * s, 0.06f * s, 0.05f * s, flowerColor, strokeAlpha = 0f)
                addBox(cx, cy - 0.09f * s, 0.19f * s, 0.06f * s, 0.06f * s, 0.05f * s, flowerColor, strokeAlpha = 0f)
            }
        }

        /**
         * Adds a lifelike articulated 3D dog with breed-authentic body proportions (short-legged Corgi/Dachshund,
         * plush curled-tail Husky/Samoyed/Shiba, curly Poodle pom-pom puff, stocky Frenchie/Pug, athletic Retriever/Shepherd),
         * directional back-fur highlight, glossy eyes with catchlights, collar + brass tag, and wagging tail.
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
            breed: String = ""
        ) {
            val s = scale
            val bUp = breed.uppercase()
            val isLongLow = bUp.contains("CORGI") || bUp.contains("DACHSHUND")
            val isSpitz = bUp.contains("HUSKY") || bUp.contains("SHIBA") || bUp.contains("SAMOYED") || bUp.contains("POMERANIAN")
            val isPoodle = bUp.contains("POODLE") || bUp.contains("BICHON")
            val isBulldog = bUp.contains("FRENCH") || bUp.contains("BULLDOG") || bUp.contains("PUG")
            val usePerked = when {
                bUp.contains("CORGI") || isSpitz || bUp.contains("SHEPHERD") || bUp.contains("FRENCH") || bUp.contains("TERRIER") -> true
                bUp.contains("DACHSHUND") || bUp.contains("RETRIEVER") || bUp.contains("LABRADOR") || bUp.contains("BEAGLE") || isPoodle || bUp.contains("SPANIEL") -> false
                else -> perkedEars
            }

            val bodyLenMul = when {
                isLongLow -> 1.28f
                isBulldog -> 0.85f
                else -> 1.0f
            }
            val bodyWidMul = if (isBulldog) 1.18f else if (isPoodle) 0.90f else 1.0f
            val legHMul = when {
                isLongLow -> 0.65f
                isPoodle -> 1.18f
                isBulldog -> 0.82f
                else -> 1.0f
            }
            val snoutLenMul = when {
                isBulldog -> 0.56f
                isPoodle || bUp.contains("SHEPHERD") || bUp.contains("COLLIE") -> 1.16f
                else -> 1.0f
            }

            val c = cos(yawRad)
            val si = sin(yawRad)
            fun localPos(lx: Float, ly: Float): Pair<Float, Float> =
                (fx + lx * c - ly * si) to (fy + lx * si + ly * c)

            if (castShadow && zBase <= 0.08f) {
                addCastShadow(fx, fy, 0.25f * s * bodyLenMul, 0.17f * s * bodyWidMul, 0.30f)
            }

            val legH = 0.16f * s * legHMul
            val legSwing = if (isMoving && !isRiding) sin(animPhase * 1.6f) * 0.068f * s else 0f
            val bodyZ = zBase + legH * 0.86f + (if (isMoving && !isRiding) abs(sin(animPhase * 1.6f)) * 0.03f * s else 0f)
            val pawColor = Color(
                (coatColor.red * 0.72f).coerceIn(0f, 1f),
                (coatColor.green * 0.72f).coerceIn(0f, 1f),
                (coatColor.blue * 0.72f).coerceIn(0f, 1f),
                1f
            )
            val backHighlight = Color(
                (coatColor.red * 1.12f).coerceAtMost(1f),
                (coatColor.green * 1.10f).coerceAtMost(1f),
                (coatColor.blue * 1.06f).coerceAtMost(1f),
                1f
            )

            // 4 articulated 3D legs + subtle paw pads
            val legX = 0.12f * s * bodyLenMul
            val legY = 0.072f * s * bodyWidMul
            val legPositions = listOf(
                Triple(legX + legSwing, legY, accentColor),
                Triple(legX - legSwing, -legY, coatColor),
                Triple(-legX - legSwing, legY, coatColor),
                Triple(-legX + legSwing, -legY, accentColor)
            )
            for ((lx, ly, lCol) in legPositions) {
                val (wx, wy) = localPos(lx, ly)
                addBox(wx, wy, zBase, 0.064f * s, 0.064f * s, 0.04f * s, pawColor, yawRad = yawRad, strokeAlpha = 0.10f)
                addBox(wx, wy, zBase + 0.035f * s, 0.056f * s, 0.056f * s, (legH - 0.025f * s).coerceAtLeast(0.05f * s), lCol, yawRad = yawRad, strokeAlpha = 0.12f)
            }

            // Faceted torso + directional fur highlight along spine + plush chest/underbelly shading
            val bodyLen = 0.35f * s * bodyLenMul
            val bodyWid = 0.18f * s * bodyWidMul
            addBox(fx, fy, bodyZ, bodyLen, bodyWid, 0.17f * s, coatColor, topColor = backHighlight, yawRad = yawRad, strokeAlpha = 0.16f)
            val (chX, chY) = localPos(0.11f * s * bodyLenMul, 0f)
            addBox(chX, chY, bodyZ + 0.015f * s, (if (isSpitz) 0.15f else 0.12f) * s, bodyWid * 1.06f, 0.13f * s, accentColor, yawRad = yawRad, strokeAlpha = 0.09f)

            // Collar + gleaming gold brass ID tag
            val (colX, colY) = localPos(0.16f * s * bodyLenMul, 0f)
            val collarCol = if (s < 0.95f) Color(0xFF0EA5E9) else Color(0xFFEF4444)
            addBox(colX, colY, bodyZ + 0.11f * s, 0.07f * s, bodyWid * 0.92f, 0.06f * s, collarCol, yawRad = yawRad, strokeAlpha = 0.10f)
            val (tagX, tagY) = localPos(0.205f * s * bodyLenMul, 0f)
            addBox(tagX, tagY, bodyZ + 0.08f * s, 0.036f * s, 0.036f * s, 0.04f * s, Color(0xFFF4B942), yawRad = yawRad, strokeAlpha = 0.08f)

            // 3D Head + Breed-Matched Snout + Nose + Happy Pink Tongue + Glossy Eyes with Catchlights
            val headFwd = 0.205f * s * bodyLenMul
            val (hdX, hdY) = localPos(headFwd, 0f)
            val headZ = bodyZ + 0.12f * s
            val headWid = (if (isBulldog) 0.185f else 0.162f) * s
            addBox(hdX, hdY, headZ, 0.17f * s, headWid, 0.16f * s, coatColor, topColor = backHighlight, yawRad = yawRad, strokeAlpha = 0.16f)

            if (isPoodle) {
                // Curly Poodle crown puff
                addCylinder(hdX, hdY, headZ + 0.14f * s, 0.095f * s, 0.08f * s, 0.085f * s, 7, coatColor, backHighlight, strokeAlpha = 0.10f)
            }

            val snoutFwd = headFwd + (0.095f * snoutLenMul) * s
            val (snX, snY) = localPos(snoutFwd, 0f)
            addBox(snX, snY, headZ + 0.01f * s, 0.105f * s * snoutLenMul, (if (isBulldog) 0.13f else 0.10f) * s, 0.09f * s, accentColor, yawRad = yawRad, strokeAlpha = 0.12f)

            val (nsX, nsY) = localPos(snoutFwd + 0.05f * s * snoutLenMul, 0f)
            addBox(nsX, nsY, headZ + 0.055f * s, 0.044f * s, 0.056f * s, 0.04f * s, Color(0xFF18181B), yawRad = yawRad, strokeAlpha = 0.06f)

            val (tngX, tngY) = localPos(snoutFwd + 0.03f * s * snoutLenMul, 0f)
            addBox(tngX, tngY, headZ - 0.008f * s, 0.035f * s, 0.042f * s, 0.036f * s, Color(0xFFFB7185), yawRad = yawRad, strokeAlpha = 0.04f)

            val eyeFwd = headFwd + 0.075f * s
            val (eyeLX, eyeLY) = localPos(eyeFwd, 0.054f * s)
            val (eyeRX, eyeRY) = localPos(eyeFwd, -0.054f * s)
            addBox(eyeLX, eyeLY, headZ + 0.092f * s, 0.032f * s, 0.032f * s, 0.034f * s, Color(0xFF111827), yawRad = yawRad, strokeAlpha = 0f)
            addBox(eyeRX, eyeRY, headZ + 0.092f * s, 0.032f * s, 0.032f * s, 0.034f * s, Color(0xFF111827), yawRad = yawRad, strokeAlpha = 0f)
            // Bright glossy eye catchlights
            val (glLX, glLY) = localPos(eyeFwd + 0.015f * s, 0.060f * s)
            val (glRX, glRY) = localPos(eyeFwd + 0.015f * s, -0.060f * s)
            addBox(glLX, glLY, headZ + 0.112f * s, 0.012f * s, 0.012f * s, 0.012f * s, Color(0xFFFFFFFF), yawRad = yawRad, strokeAlpha = 0f)
            addBox(glRX, glRY, headZ + 0.112f * s, 0.012f * s, 0.012f * s, 0.012f * s, Color(0xFFFFFFFF), yawRad = yawRad, strokeAlpha = 0f)

            // Breed-appropriate Perked Triangular, Bat, or Floppy/Curly 3D ears
            val earColor = Color(
                (coatColor.red * 0.78f).coerceIn(0f, 1f),
                (coatColor.green * 0.78f).coerceIn(0f, 1f),
                (coatColor.blue * 0.78f).coerceIn(0f, 1f),
                1f
            )
            if (usePerked) {
                val earH = if (bUp.contains("CORGI") || bUp.contains("FRENCH")) 0.125f * s else 0.10f * s
                val (eLX, eLY) = localPos(headFwd - 0.02f * s, 0.075f * s)
                val (eRX, eRY) = localPos(headFwd - 0.02f * s, -0.075f * s)
                addCone(eLX, eLY, headZ + 0.145f * s, 0.044f * s, earH, 4, earColor, coatColor, yawOffset = yawRad, strokeAlpha = 0.12f)
                addCone(eRX, eRY, headZ + 0.145f * s, 0.044f * s, earH, 4, earColor, coatColor, yawOffset = yawRad, strokeAlpha = 0.12f)
            } else {
                val earDrop = if (bUp.contains("DACHSHUND") || bUp.contains("BEAGLE") || isPoodle) 0.135f * s else 0.11f * s
                val (eLX, eLY) = localPos(headFwd - 0.03f * s, (headWid * 0.56f))
                val (eRX, eRY) = localPos(headFwd - 0.03f * s, -(headWid * 0.56f))
                addBox(eLX, eLY, headZ + 0.03f * s, 0.068f * s, 0.048f * s, earDrop, earColor, yawRad = yawRad, strokeAlpha = 0.12f)
                addBox(eRX, eRY, headZ + 0.03f * s, 0.068f * s, 0.048f * s, earDrop, earColor, yawRad = yawRad, strokeAlpha = 0.12f)
            }

            // Breed-appropriate Tail: curled Spitz tail, fluffy Poodle pom-pom, stubby Frenchie/Corgi nub, or feathered wagging tail
            val wag = sin(elapsed * (if (isRiding) 17f else 11f) + fx * 3f) * 0.55f
            val (tlX, tlY) = localPos(-0.20f * s * bodyLenMul, 0f)
            if (isSpitz) {
                addBox(tlX, tlY, bodyZ + 0.13f * s, 0.07f * s, 0.07f * s, 0.17f * s, accentColor, yawRad = yawRad + wag * 0.45f, tiltPitchRad = 0.45f, strokeAlpha = 0.12f)
                val (tipX, tipY) = localPos(-0.14f * s * bodyLenMul, 0f)
                addBox(tipX, tipY, bodyZ + 0.25f * s, 0.08f * s, 0.08f * s, 0.075f * s, accentColor, yawRad = yawRad, strokeAlpha = 0.10f)
            } else if (isBulldog || bUp.contains("CORGI")) {
                addBox(tlX, tlY, bodyZ + 0.10f * s, 0.065f * s, 0.065f * s, 0.07f * s, accentColor, yawRad = yawRad + wag * 0.5f, strokeAlpha = 0.12f)
            } else {
                addBox(
                    tlX, tlY, bodyZ + 0.11f * s,
                    0.056f * s, 0.056f * s, 0.17f * s,
                    coatColor,
                    yawRad = yawRad + wag,
                    tiltPitchRad = -0.35f,
                    strokeAlpha = 0.12f
                )
                if (isPoodle) {
                    val (pomX, pomY) = localPos(-0.24f * s * bodyLenMul, 0f)
                    addCylinder(pomX, pomY, bodyZ + 0.23f * s, 0.055f * s, 0.055f * s, 0.065f * s, 6, backHighlight, backHighlight, strokeAlpha = 0.08f)
                }
            }
        }

        /**
         * Adds a full articulated low-poly 3D human (owner or staff) with balanced 8-tone skin diversity,
         * 5 varied low-poly hairstyles, clothing/uniform details, and waving/cheering arm animation.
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
            staffRole: StaffRole? = null
        ) {
            val skin = GameCatalog.humanSkinTones[abs(skinToneIndex) % GameCatalog.humanSkinTones.size]
            val hair = GameCatalog.humanHairColors[abs(hairColorIndex) % GameCatalog.humanHairColors.size]
            val c = cos(yawRad)
            val si = sin(yawRad)
            fun localPos(lx: Float, ly: Float): Pair<Float, Float> =
                (fx + lx * c - ly * si) to (fy + lx * si + ly * c)

            addCastShadow(fx, fy, 0.22f, 0.18f, 0.28f)

            val hop = if (isCheering) abs(sin(elapsed * 5.2f + fx)) * 0.07f else abs(sin(animPhase)) * 0.025f
            val stride = if (isCheering) 0f else sin(animPhase) * 0.06f

            // Animated 3D sneakers + legs
            val (llX, llY) = localPos(stride, 0.065f)
            val (rlX, rlY) = localPos(-stride, -0.065f)
            addBox(llX, llY, 0f, 0.105f, 0.09f, 0.055f, Color(0xFF1F2937), yawRad = yawRad, strokeAlpha = 0.12f)
            addBox(rlX, rlY, 0f, 0.105f, 0.09f, 0.055f, Color(0xFF1F2937), yawRad = yawRad, strokeAlpha = 0.12f)
            addBox(llX, llY, 0.05f, 0.085f, 0.085f, 0.24f, pantsColor, yawRad = yawRad, strokeAlpha = 0.15f)
            addBox(rlX, rlY, 0.05f, 0.085f, 0.085f, 0.24f, pantsColor, yawRad = yawRad, strokeAlpha = 0.15f)

            // 3D Torso + subtle neck column
            val torsoZ = 0.27f + hop
            addBox(fx, fy, torsoZ, 0.18f, 0.26f, 0.30f, shirtColor, yawRad = yawRad, strokeAlpha = 0.16f)
            addBox(fx, fy, torsoZ + 0.28f, 0.08f, 0.08f, 0.05f, skin, yawRad = yawRad, strokeAlpha = 0.08f)

            // Staff reflective stripe or utility belt detail
            if (staffRole == StaffRole.SCOOPER) {
                addBox(fx, fy, torsoZ + 0.09f, 0.195f, 0.275f, 0.06f, Color(0xFFD9F99D), yawRad = yawRad, strokeAlpha = 0.10f)
            } else if (staffRole == StaffRole.CLEANER) {
                addBox(fx, fy, torsoZ + 0.03f, 0.195f, 0.275f, 0.05f, Color(0xFF78350F), yawRad = yawRad, strokeAlpha = 0.10f)
            }

            // Left & Right 3D Arms + matching skin-tone hands (Right arm raises & waves when cheering!)
            val (laX, laY) = localPos(-stride * 0.6f, 0.165f)
            addBox(laX, laY, torsoZ + 0.04f, 0.07f, 0.07f, 0.23f, shirtColor, yawRad = yawRad, strokeAlpha = 0.14f)
            addBox(laX, laY, torsoZ - 0.01f, 0.065f, 0.065f, 0.065f, skin, yawRad = yawRad, strokeAlpha = 0.12f)

            if (isCheering) {
                val wave = sin(elapsed * 8.5f + fy) * 0.28f
                val (raX, raY) = localPos(0.03f, -0.18f)
                addBox(raX, raY, torsoZ + 0.20f, 0.07f, 0.07f, 0.24f, shirtColor, yawRad = yawRad, tiltPitchRad = wave, strokeAlpha = 0.14f)
                addBox(raX, raY, torsoZ + 0.43f, 0.07f, 0.07f, 0.07f, skin, yawRad = yawRad, strokeAlpha = 0.12f)
            } else {
                val (raX, raY) = localPos(stride * 0.6f, -0.165f)
                addBox(raX, raY, torsoZ + 0.04f, 0.07f, 0.07f, 0.23f, shirtColor, yawRad = yawRad, strokeAlpha = 0.14f)
                addBox(raX, raY, torsoZ - 0.01f, 0.065f, 0.065f, 0.065f, skin, yawRad = yawRad, strokeAlpha = 0.12f)
            }

            // 3D Head with assigned skin tone
            val headZ = torsoZ + 0.31f
            addBox(fx, fy, headZ, 0.19f, 0.19f, 0.19f, skin, yawRad = yawRad, strokeAlpha = 0.15f)

            // Staff hat OR 1 of 5 diverse low-poly 3D hairstyles
            if (staffRole != null) {
                val hatColor = when (staffRole) {
                    StaffRole.SCOOPER -> Color(0xFF15803D)
                    StaffRole.CLEANER -> Color(0xFF1B5E20)
                    StaffRole.ATTENDANT -> Color(0xFFD97706)
                    StaffRole.TRAINER -> Color(0xFF6D28D9)
                }
                if (staffRole == StaffRole.CLEANER) {
                    // Wide-brim ranger hat
                    addCylinder(fx, fy, headZ + 0.16f, 0.18f, 0.18f, 0.03f, 6, hatColor, hatColor)
                    addCylinder(fx, fy, headZ + 0.18f, 0.11f, 0.09f, 0.09f, 6, hatColor, hatColor)
                } else {
                    // Crisp visor cap
                    addBox(fx, fy, headZ + 0.15f, 0.21f, 0.21f, 0.08f, hatColor, yawRad = yawRad, strokeAlpha = 0.14f)
                    val (visX, visY) = localPos(0.11f, 0f)
                    addBox(visX, visY, headZ + 0.15f, 0.10f, 0.18f, 0.03f, hatColor, yawRad = yawRad, strokeAlpha = 0.12f)
                }
            } else {
                when (abs(hairStyleIndex) % 5) {
                    0 -> {
                        // Voluminous curly afro / coils puff
                        addCylinder(fx, fy, headZ + 0.09f, 0.165f, 0.15f, 0.18f, 7, hair, hair)
                    }
                    1 -> {
                        // Sleek hair cap + high top-knot bun
                        addBox(fx, fy, headZ + 0.13f, 0.21f, 0.21f, 0.09f, hair, yawRad = yawRad, strokeAlpha = 0.14f)
                        addCylinder(fx, fy, headZ + 0.21f, 0.075f, 0.065f, 0.09f, 6, hair, hair)
                    }
                    2 -> {
                        // Crisp short fade / tapered crop
                        addBox(fx, fy, headZ + 0.14f, 0.20f, 0.20f, 0.075f, hair, yawRad = yawRad, strokeAlpha = 0.14f)
                    }
                    3 -> {
                        // Shoulder-length faceted bob
                        addBox(fx, fy, headZ + 0.13f, 0.21f, 0.22f, 0.09f, hair, yawRad = yawRad, strokeAlpha = 0.14f)
                        val (bkX, bkY) = localPos(-0.07f, 0f)
                        addBox(bkX, bkY, headZ - 0.02f, 0.10f, 0.22f, 0.20f, hair, yawRad = yawRad, strokeAlpha = 0.14f)
                    }
                    else -> {
                        // Sporty ponytail
                        addBox(fx, fy, headZ + 0.13f, 0.205f, 0.205f, 0.085f, hair, yawRad = yawRad, strokeAlpha = 0.14f)
                        val (pnX, pnY) = localPos(-0.14f, 0f)
                        addBox(pnX, pnY, headZ + 0.04f, 0.08f, 0.08f, 0.16f, hair, yawRad = yawRad, tiltPitchRad = 0.25f, strokeAlpha = 0.14f)
                    }
                }
            }
        }

        /**
         * Sorts all accumulated 3D faces back-to-front (largest eyeDepth first) and draws them.
         */
        fun flush(scope: DrawScope) {
            faces.sortByDescending { it.depth }
            val path = Path()
            for (face in faces) {
                val pts = face.screenPts
                if (pts.size < 3) continue
                path.reset()
                path.moveTo(pts[0].x, pts[0].y)
                for (i in 1 until pts.size) {
                    path.lineTo(pts[i].x, pts[i].y)
                }
                path.close()
                scope.drawPath(path = path, color = face.fill)
                if (face.stroke != null) {
                    scope.drawPath(path = path, color = face.stroke, style = Stroke(width = face.strokeWidth))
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
