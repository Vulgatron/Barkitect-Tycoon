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
            val light = 0.45f + hemi * 0.22f + ndotl * 0.44f
            // Subtle sunlit Blinn-Phong specular sheen on sun-catching facets
            val halfVec = (sunDir + Vec3(0f, 0f, 1f)).normalized()
            val ndoth = n.dot(halfVec).coerceIn(0f, 1f)
            val spec = (ndoth * ndoth * ndoth * ndoth * ndoth * ndoth) * 0.12f
            val warmR = if (goldenHour) 1.09f else 1.01f
            val warmG = if (goldenHour) 0.99f else 1.00f
            val warmB = if (goldenHour) 0.84f else 1.01f
            return Color(
                red = (base.red * light * warmR + spec * (if (goldenHour) 1.1f else 1.0f)).coerceIn(0f, 1f),
                green = (base.green * light * warmG + spec * 0.96f).coerceIn(0f, 1f),
                blue = (base.blue * light * warmB + spec * (if (goldenHour) 0.72f else 0.92f)).coerceIn(0f, 1f),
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
         * Adds a lush low-poly 3D conifer or park tree.
         */
        fun addLowPolyTree(
            cx: Float,
            cy: Float,
            scale: Float = 1f,
            foliageColor: Color = Color(0xFF2E8B57),
            trunkColor: Color = Color(0xFF6B4423),
            sway: Float = 0f
        ) {
            addCastShadow(cx, cy, 0.36f * scale, 0.30f * scale, 0.24f)
            addCylinder(cx, cy, 0f, 0.09f * scale, 0.06f * scale, 0.34f * scale, 5, trunkColor)
            addCone(cx + sway * 0.02f, cy, 0.26f * scale, 0.38f * scale, 0.56f * scale, 6, foliageColor)
            val lighter = Color(
                (foliageColor.red * 1.12f).coerceAtMost(1f),
                (foliageColor.green * 1.12f).coerceAtMost(1f),
                (foliageColor.blue * 1.05f).coerceAtMost(1f),
                1f
            )
            addCone(cx + sway * 0.04f, cy, 0.58f * scale, 0.28f * scale, 0.46f * scale, 6, lighter, yawOffset = 0.5f)
        }

        /**
         * Adds a full articulated low-poly 3D dog (body, 4 trotting legs, head, snout, ears, wagging tail).
         * Works on the ground OR elevated on any 3D ride!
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
            perkedEars: Boolean = true
        ) {
            val s = scale
            val c = cos(yawRad)
            val si = sin(yawRad)
            fun localPos(lx: Float, ly: Float): Pair<Float, Float> =
                (fx + lx * c - ly * si) to (fy + lx * si + ly * c)

            if (castShadow && zBase <= 0.08f) {
                addCastShadow(fx, fy, 0.23f * s, 0.17f * s, 0.30f)
            }

            val legSwing = if (isMoving && !isRiding) sin(animPhase * 1.6f) * 0.07f * s else 0f
            val bodyZ = zBase + 0.14f * s + (if (isMoving && !isRiding) abs(sin(animPhase * 1.6f)) * 0.03f * s else 0f)

            // 4 articulated 3D legs + darker paws
            val legPositions = listOf(
                Triple(0.11f * s + legSwing, 0.07f * s, accentColor),
                Triple(0.11f * s - legSwing, -0.07f * s, coatColor),
                Triple(-0.11f * s - legSwing, 0.07f * s, coatColor),
                Triple(-0.11f * s + legSwing, -0.07f * s, accentColor)
            )
            for ((lx, ly, lCol) in legPositions) {
                val (wx, wy) = localPos(lx, ly)
                addBox(wx, wy, zBase, 0.06f * s, 0.06f * s, 0.16f * s, lCol, yawRad = yawRad, strokeAlpha = 0.14f)
            }

            // Faceted torso + soft chest/belly patch
            addBox(fx, fy, bodyZ, 0.34f * s, 0.18f * s, 0.17f * s, coatColor, yawRad = yawRad, strokeAlpha = 0.18f)
            val (chX, chY) = localPos(0.10f * s, 0f)
            addBox(chX, chY, bodyZ + 0.02f * s, 0.12f * s, 0.19f * s, 0.12f * s, accentColor, yawRad = yawRad, strokeAlpha = 0.10f)

            // Collar + gleaming gold brass ID tag
            val (colX, colY) = localPos(0.15f * s, 0f)
            addBox(colX, colY, bodyZ + 0.11f * s, 0.07f * s, 0.16f * s, 0.06f * s, Color(0xFFEF4444), yawRad = yawRad, strokeAlpha = 0.12f)
            val (tagX, tagY) = localPos(0.20f * s, 0f)
            addBox(tagX, tagY, bodyZ + 0.08f * s, 0.035f * s, 0.035f * s, 0.04f * s, Color(0xFFF4B942), yawRad = yawRad, strokeAlpha = 0.08f)

            // 3D Head + Snout + Nose + Happy Pink Tongue + Expressive Dark Eyes
            val (hdX, hdY) = localPos(0.20f * s, 0f)
            val headZ = bodyZ + 0.12f * s
            addBox(hdX, hdY, headZ, 0.17f * s, 0.16f * s, 0.16f * s, coatColor, yawRad = yawRad, strokeAlpha = 0.18f)

            val (snX, snY) = localPos(0.30f * s, 0f)
            addBox(snX, snY, headZ + 0.01f * s, 0.10f * s, 0.10f * s, 0.09f * s, accentColor, yawRad = yawRad, strokeAlpha = 0.14f)

            val (nsX, nsY) = localPos(0.35f * s, 0f)
            addBox(nsX, nsY, headZ + 0.055f * s, 0.045f * s, 0.055f * s, 0.04f * s, Color(0xFF18181B), yawRad = yawRad, strokeAlpha = 0.08f)

            val (tngX, tngY) = localPos(0.33f * s, 0f)
            addBox(tngX, tngY, headZ - 0.01f * s, 0.035f * s, 0.042f * s, 0.038f * s, Color(0xFFFB7185), yawRad = yawRad, strokeAlpha = 0.06f)

            val (eyeLX, eyeLY) = localPos(0.275f * s, 0.055f * s)
            val (eyeRX, eyeRY) = localPos(0.275f * s, -0.055f * s)
            addBox(eyeLX, eyeLY, headZ + 0.095f * s, 0.03f * s, 0.03f * s, 0.032f * s, Color(0xFF111827), yawRad = yawRad, strokeAlpha = 0f)
            addBox(eyeRX, eyeRY, headZ + 0.095f * s, 0.03f * s, 0.03f * s, 0.032f * s, Color(0xFF111827), yawRad = yawRad, strokeAlpha = 0f)

            // Breed-appropriate Perky OR Floppy 3D ears
            val earColor = Color(
                (coatColor.red * 0.78f).coerceIn(0f, 1f),
                (coatColor.green * 0.78f).coerceIn(0f, 1f),
                (coatColor.blue * 0.78f).coerceIn(0f, 1f),
                1f
            )
            if (perkedEars) {
                val (eLX, eLY) = localPos(0.18f * s, 0.075f * s)
                val (eRX, eRY) = localPos(0.18f * s, -0.075f * s)
                addBox(eLX, eLY, headZ + 0.14f * s, 0.05f * s, 0.05f * s, 0.095f * s, earColor, yawRad = yawRad, strokeAlpha = 0.14f)
                addBox(eRX, eRY, headZ + 0.14f * s, 0.05f * s, 0.05f * s, 0.095f * s, earColor, yawRad = yawRad, strokeAlpha = 0.14f)
            } else {
                val (eLX, eLY) = localPos(0.17f * s, 0.095f * s)
                val (eRX, eRY) = localPos(0.17f * s, -0.095f * s)
                addBox(eLX, eLY, headZ + 0.04f * s, 0.065f * s, 0.045f * s, 0.11f * s, earColor, yawRad = yawRad, strokeAlpha = 0.14f)
                addBox(eRX, eRY, headZ + 0.04f * s, 0.065f * s, 0.045f * s, 0.11f * s, earColor, yawRad = yawRad, strokeAlpha = 0.14f)
            }

            // Fast wagging 3D tail
            val wag = sin(elapsed * (if (isRiding) 17f else 11f) + fx * 3f) * 0.55f
            val (tlX, tlY) = localPos(-0.20f * s, 0f)
            addBox(
                tlX, tlY, bodyZ + 0.11f * s,
                0.055f * s, 0.055f * s, 0.16f * s,
                coatColor,
                yawRad = yawRad + wag,
                tiltPitchRad = -0.35f,
                strokeAlpha = 0.14f
            )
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
     * Draws a rich 3D atmospheric sky with perspective horizon glow, low-poly distant hills,
     * and drifting faceted clouds whenever the player tilts the 3D camera down toward eye level.
     */
    fun DrawScope.draw3DHorizonSky(
        theme: ParkThemeSpec,
        camera: CameraState,
        goldenHour: Boolean,
        elapsed: Float
    ) {
        val topCol = if (goldenHour) theme.skyGoldenTop else theme.skyDayTop
        val botCol = if (goldenHour) theme.skyGoldenBottom else theme.skyDayBottom
        drawRect(brush = Brush.verticalGradient(colors = listOf(topCol, botCol)))

        val horizonY = IsoMath.horizonY(camera, size.height)
        if (horizonY > -80f && horizonY < size.height * 0.92f) {
            val hY = horizonY.coerceIn(0f, size.height * 0.85f)
            // Warm horizon haze band
            val hazeCol = if (goldenHour) Color(0x66FBBF24) else Color(0x55E0F2FE)
            drawRect(
                brush = Brush.verticalGradient(
                    colors = listOf(Color.Transparent, hazeCol, botCol),
                    startY = (hY - 120f).coerceAtLeast(0f),
                    endY = (hY + 110f).coerceAtMost(size.height)
                )
            )

            // Distant faceted low-poly mountains/hills rotating with camera yaw!
            val yawOffset = -(camera.normalizedDegrees / 360f) * size.width * 1.4f
            val hillColorFar = if (goldenHour) Color(0xFF7C4A3A).copy(alpha = 0.42f) else Color(0xFF2D6A4F).copy(alpha = 0.34f)
            val hillColorNear = if (goldenHour) Color(0xFF5C3A2E).copy(alpha = 0.55f) else Color(0xFF1B4332).copy(alpha = 0.45f)

            val farPath = Path().apply {
                moveTo(0f, size.height)
                lineTo(0f, hY + 28f)
                val step = size.width / 7f
                for (i in 0..8) {
                    val px = i * step
                    val peak = sin((i * 1.3f + yawOffset * 0.008f).toDouble()).toFloat() * 34f + 26f
                    lineTo(px, hY + 14f - abs(peak))
                }
                lineTo(size.width, size.height)
                close()
            }
            drawPath(farPath, hillColorFar)

            val nearPath = Path().apply {
                moveTo(0f, size.height)
                lineTo(0f, hY + 34f)
                val step = size.width / 6f
                for (i in 0..7) {
                    val px = i * step
                    val peak = cos((i * 1.7f + yawOffset * 0.011f).toDouble()).toFloat() * 24f + 16f
                    lineTo(px, hY + 26f - abs(peak))
                }
                lineTo(size.width, size.height)
                close()
            }
            drawPath(nearPath, hillColorNear)

            // Drifting low-poly faceted clouds above the horizon
            val cloudCol = if (goldenHour) Color(0xCCFFE4B5) else Color(0xBBFFFFFF)
            for (cIdx in 0..4) {
                val cx = (((cIdx * 270f + elapsed * (8f + cIdx * 2f) + yawOffset * 0.5f) % (size.width + 240f)) + (size.width + 240f)) % (size.width + 240f) - 120f
                val cy = (hY - 45f - (cIdx % 3) * 34f).coerceAtLeast(24f)
                if (cy < hY - 12f) {
                    val cloudPath = Path().apply {
                        moveTo(cx - 42f, cy + 12f)
                        lineTo(cx - 24f, cy - 8f)
                        lineTo(cx + 2f, cy - 16f)
                        lineTo(cx + 28f, cy - 6f)
                        lineTo(cx + 46f, cy + 12f)
                        close()
                    }
                    drawPath(cloudPath, cloudCol)
                }
            }
        }
    }
}
