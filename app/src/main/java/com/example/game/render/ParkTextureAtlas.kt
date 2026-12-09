package com.example.game.render

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.LightingColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import com.example.R
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.sin
import kotlin.math.sqrt

enum class SurfaceMaterial {
    NONE,
    GRASS,
    BRICK,
    WOOD,
    WATER,
    STONE
}

/**
 * High-resolution photorealistic material texture cache and exact 3D perspective homography
 * mapper for the Android Canvas 3D renderer.
 *
 * Uses per-polygon 4-point projective homography (`Matrix.setPolyToPoly`) to lock every ground
 * quad, path tile, water expanse, and 3D ride/structure face directly to its 3D world/object UV
 * coordinates—eliminating all texture sliding, skewing, and zooming during 360° camera orbit,
 * 16°–68° pitch tilting, panning, and 4x close-up zoom.
 */
object ParkTextureAtlas {

    @Volatile
    private var initialized = false

    private val shaders = HashMap<SurfaceMaterial, BitmapShader>(6)
    private val bitmapSizes = HashMap<SurfaceMaterial, Int>(6)
    private val reusableMatrix by lazy { Matrix() }
    private val reusableSrc = FloatArray(8)
    private val reusableDst = FloatArray(8)
    private val reusablePaint by lazy {
        Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
            style = Paint.Style.FILL
        }
    }

    /** World tiles spanned per 1.0 texture repeat for each material. */
    fun defaultRepeatScale(mat: SurfaceMaterial): Float = when (mat) {
        SurfaceMaterial.GRASS -> 2.8f
        SurfaceMaterial.BRICK -> 1.45f
        SurfaceMaterial.STONE -> 1.65f
        SurfaceMaterial.WOOD -> 1.50f
        SurfaceMaterial.WATER -> 2.40f
        SurfaceMaterial.NONE -> 1.0f
    }

    fun init(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            // Decode crisp high-resolution ARGB_8888 textures for sharp 4x close-up clarity
            loadMaterial(context, SurfaceMaterial.GRASS, R.drawable.tex_park_grass, targetPx = 768)
            loadMaterial(context, SurfaceMaterial.BRICK, R.drawable.tex_park_brick, targetPx = 768)
            loadMaterial(context, SurfaceMaterial.WOOD, R.drawable.tex_park_wood, targetPx = 768)
            loadMaterial(context, SurfaceMaterial.WATER, R.drawable.tex_park_water, targetPx = 768)
            loadMaterial(context, SurfaceMaterial.STONE, R.drawable.tex_park_stone, targetPx = 768)
            initialized = true
        }
    }

    private fun loadMaterial(context: Context, mat: SurfaceMaterial, resId: Int, targetPx: Int) {
        runCatching {
            val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeResource(context.resources, resId, opts)
            var sample = 1
            while (opts.outWidth / (sample * 2) >= targetPx && opts.outHeight / (sample * 2) >= targetPx) {
                sample *= 2
            }
            val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = sample
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            val raw = BitmapFactory.decodeResource(context.resources, resId, decodeOpts) ?: return
            val bmp = if (raw.width > targetPx || raw.height > targetPx) {
                Bitmap.createScaledBitmap(raw, targetPx, targetPx, true).also {
                    if (it !== raw) raw.recycle()
                }
            } else raw
            shaders[mat] = BitmapShader(bmp, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
            bitmapSizes[mat] = bmp.width.coerceAtLeast(64)
        }
    }

    fun isReady(mat: SurfaceMaterial): Boolean = mat != SurfaceMaterial.NONE && shaders.containsKey(mat)

    /**
     * Pure-Kotlin camera-independent planar 3D UV projection for any flat 3D polygon.
     *
     * Horizontal faces (`|normal.z| > 0.72`) project onto world `(X, Y)` optionally rotated by
     * `uvYawRad` (locking wood grain to spinning decks like the Bark Carousel). Vertical/sloped
     * walls project onto their horizontal wall tangent and upward slope bitangent so brick courses,
     * wood planks, and stone blocks stay strictly upright and locked to the 3D mesh across all
     * camera rotations, tilts, pans, and zooms.
     */
    fun computePlanarUVs(
        verts: List<LowPoly3D.Vec3>,
        mat: SurfaceMaterial,
        uvYawRad: Float = 0f,
        tilesPerRepeat: Float = defaultRepeatScale(mat)
    ): FloatArray {
        val nVerts = verts.size
        val out = FloatArray(nVerts * 2)
        if (nVerts < 3) return out
        val invScale = 1f / tilesPerRepeat.coerceAtLeast(0.05f)

        val e1 = verts[1] - verts[0]
        val e2 = verts[2] - verts[0]
        val normal = e1.cross(e2).normalized()

        val uAxis: LowPoly3D.Vec3
        val vAxis: LowPoly3D.Vec3
        if (abs(normal.z) > 0.72f) {
            val c = cos(uvYawRad.toDouble()).toFloat()
            val s = sin(uvYawRad.toDouble()).toFloat()
            uAxis = LowPoly3D.Vec3(c, s, 0f)
            vAxis = LowPoly3D.Vec3(-s, c, 0f)
        } else {
            val hLen = sqrt((normal.x * normal.x + normal.y * normal.y).toDouble()).toFloat().coerceAtLeast(1e-5f)
            uAxis = LowPoly3D.Vec3(-normal.y / hLen, normal.x / hLen, 0f)
            vAxis = normal.cross(uAxis).normalized()
        }

        for (i in 0 until nVerts) {
            val p = verts[i]
            out[i * 2] = p.dot(uAxis) * invScale
            out[i * 2 + 1] = p.dot(vAxis) * invScale
        }
        return out
    }

    /**
     * Checks whether a 2D quad `(p0, p1, p2, p3)` is strictly convex with non-degenerate area,
     * which is required for a clean, distortion-free 4-point perspective homography.
     */
    internal fun isStrictlyConvexQuad(
        x0: Float, y0: Float,
        x1: Float, y1: Float,
        x2: Float, y2: Float,
        x3: Float, y3: Float,
        minCrossAbs: Float = 0.25f
    ): Boolean {
        val c0 = (x1 - x0) * (y2 - y1) - (y1 - y0) * (x2 - x1)
        val c1 = (x2 - x1) * (y3 - y2) - (y2 - y1) * (x3 - x2)
        val c2 = (x3 - x2) * (y0 - y3) - (y3 - y2) * (x0 - x3)
        val c3 = (x0 - x3) * (y1 - y0) - (y0 - y3) * (x1 - x0)
        if (abs(c0) < minCrossAbs || abs(c1) < minCrossAbs || abs(c2) < minCrossAbs || abs(c3) < minCrossAbs) {
            return false
        }
        val allPos = c0 > 0f && c1 > 0f && c2 > 0f && c3 > 0f
        val allNeg = c0 < 0f && c1 < 0f && c2 < 0f && c3 < 0f
        return allPos || allNeg
    }

    /**
     * Returns a Paint whose BitmapShader local matrix is an exact 4-point 3D perspective
     * homography mapping world tile `(tileX..tileX+tileW, tileY..tileY+tileH)` directly onto
     * the projected screen quad `(c0, c1, c2, c3)`.
     */
    fun getWorldQuadTexturedPaint(
        mat: SurfaceMaterial,
        tintColor: Color,
        tileX: Float,
        tileY: Float,
        tileW: Float,
        tileH: Float,
        c0: Offset,
        c1: Offset,
        c2: Offset,
        c3: Offset,
        tilesPerRepeat: Float = defaultRepeatScale(mat),
        alpha: Float = 1f
    ): Paint? {
        val inv = 1f / tilesPerRepeat.coerceAtLeast(0.05f)
        val u0 = tileX * inv
        val v0 = tileY * inv
        val u1 = (tileX + tileW) * inv
        val v1 = (tileY + tileH) * inv
        return getQuadHomographyPaint(
            mat = mat,
            tintColor = tintColor,
            u0 = u0, v0 = v0,
            u1 = u1, v1 = v0,
            u2 = u1, v2 = v1,
            u3 = u0, v3 = v1,
            c0 = c0, c1 = c1, c2 = c2, c3 = c3,
            alpha = alpha,
            brighten = 1.0f
        )
    }

    /**
     * Returns a Paint whose BitmapShader local matrix maps a 3D face's precomputed planar UV
     * coordinates (`uvPts`, packed `[u0, v0, u1, v1, ...]`) directly onto `screenPts` using
     * exact 4-point perspective homography (for quads and coplanar N-gons) or 3-point affine
     * mapping (for triangles).
     */
    fun getPolygonTexturedPaint(
        mat: SurfaceMaterial,
        shadedColor: Color,
        uvPts: FloatArray,
        screenPts: List<Offset>,
        alpha: Float = 1f,
        brighten: Float = 1.16f
    ): Paint? {
        val n = screenPts.size
        if (n < 3 || uvPts.size < n * 2) return null

        if (n == 4) {
            return getQuadHomographyPaint(
                mat = mat,
                tintColor = shadedColor,
                u0 = uvPts[0], v0 = uvPts[1],
                u1 = uvPts[2], v1 = uvPts[3],
                u2 = uvPts[4], v2 = uvPts[5],
                u3 = uvPts[6], v3 = uvPts[7],
                c0 = screenPts[0], c1 = screenPts[1], c2 = screenPts[2], c3 = screenPts[3],
                alpha = alpha,
                brighten = brighten
            )
        }

        if (n > 4) {
            // Any 4 non-collinear vertices on a flat N-gon (e.g. circular carousel deck) uniquely
            // determine the exact planar 3D perspective homography for the entire polygon!
            val i0 = 0
            val i1 = n / 4
            val i2 = n / 2
            val i3 = (3 * n) / 4
            return getQuadHomographyPaint(
                mat = mat,
                tintColor = shadedColor,
                u0 = uvPts[i0 * 2], v0 = uvPts[i0 * 2 + 1],
                u1 = uvPts[i1 * 2], v1 = uvPts[i1 * 2 + 1],
                u2 = uvPts[i2 * 2], v2 = uvPts[i2 * 2 + 1],
                u3 = uvPts[i3 * 2], v3 = uvPts[i3 * 2 + 1],
                c0 = screenPts[i0], c1 = screenPts[i1], c2 = screenPts[i2], c3 = screenPts[i3],
                alpha = alpha,
                brighten = brighten
            )
        }

        // Exact 3-point triangle mapping
        return getTriangleAffinePaint(
            mat = mat,
            tintColor = shadedColor,
            u0 = uvPts[0], v0 = uvPts[1],
            u1 = uvPts[2], v1 = uvPts[3],
            u2 = uvPts[4], v2 = uvPts[5],
            c0 = screenPts[0], c1 = screenPts[1], c2 = screenPts[2],
            alpha = alpha,
            brighten = brighten
        )
    }

    private fun getQuadHomographyPaint(
        mat: SurfaceMaterial,
        tintColor: Color,
        u0: Float, v0: Float,
        u1: Float, v1: Float,
        u2: Float, v2: Float,
        u3: Float, v3: Float,
        c0: Offset, c1: Offset, c2: Offset, c3: Offset,
        alpha: Float,
        brighten: Float
    ): Paint? {
        val shader = shaders[mat] ?: return null
        val texPx = (bitmapSizes[mat] ?: 768).toFloat()

        if (!c0.x.isFinite() || !c0.y.isFinite() || !c1.x.isFinite() || !c1.y.isFinite() ||
            !c2.x.isFinite() || !c2.y.isFinite() || !c3.x.isFinite() || !c3.y.isFinite()
        ) {
            return null
        }

        // Shift UVs by an integer number of texture repeats so TileMode.REPEAT stitches seamlessly
        // while keeping src coordinates tightly bounded near 0 for high numerical precision.
        val baseU = floor(minOf(u0, u1, u2, u3).toDouble()).toFloat()
        val baseV = floor(minOf(v0, v1, v2, v3).toDouble()).toFloat()

        val su0 = (u0 - baseU) * texPx
        val sv0 = (v0 - baseV) * texPx
        val su1 = (u1 - baseU) * texPx
        val sv1 = (v1 - baseV) * texPx
        val su2 = (u2 - baseU) * texPx
        val sv2 = (v2 - baseV) * texPx
        val su3 = (u3 - baseU) * texPx
        val sv3 = (v3 - baseV) * texPx

        if (!isStrictlyConvexQuad(su0, sv0, su1, sv1, su2, sv2, su3, sv3, minCrossAbs = 1e-2f)) {
            return null
        }
        if (!isStrictlyConvexQuad(c0.x, c0.y, c1.x, c1.y, c2.x, c2.y, c3.x, c3.y, minCrossAbs = 0.25f)) {
            // Fall back to 3-point affine if a steep edge-on sliver isn't strictly convex
            return getTriangleAffinePaint(mat, tintColor, u0, v0, u1, v1, u2, v2, c0, c1, c2, alpha, brighten)
        }

        reusableSrc[0] = su0; reusableSrc[1] = sv0
        reusableSrc[2] = su1; reusableSrc[3] = sv1
        reusableSrc[4] = su2; reusableSrc[5] = sv2
        reusableSrc[6] = su3; reusableSrc[7] = sv3

        reusableDst[0] = c0.x; reusableDst[1] = c0.y
        reusableDst[2] = c1.x; reusableDst[3] = c1.y
        reusableDst[4] = c2.x; reusableDst[5] = c2.y
        reusableDst[6] = c3.x; reusableDst[7] = c3.y

        if (!reusableMatrix.setPolyToPoly(reusableSrc, 0, reusableDst, 0, 4)) {
            return null
        }
        return finishPaint(shader, tintColor, alpha, brighten)
    }

    private fun getTriangleAffinePaint(
        mat: SurfaceMaterial,
        tintColor: Color,
        u0: Float, v0: Float,
        u1: Float, v1: Float,
        u2: Float, v2: Float,
        c0: Offset, c1: Offset, c2: Offset,
        alpha: Float,
        brighten: Float
    ): Paint? {
        val shader = shaders[mat] ?: return null
        val texPx = (bitmapSizes[mat] ?: 768).toFloat()

        val areaScreen = abs((c1.x - c0.x) * (c2.y - c0.y) - (c1.y - c0.y) * (c2.x - c0.x))
        if (areaScreen < 0.35f) return null

        val baseU = floor(minOf(u0, u1, u2).toDouble()).toFloat()
        val baseV = floor(minOf(v0, v1, v2).toDouble()).toFloat()

        val su0 = (u0 - baseU) * texPx
        val sv0 = (v0 - baseV) * texPx
        val su1 = (u1 - baseU) * texPx
        val sv1 = (v1 - baseV) * texPx
        val su2 = (u2 - baseU) * texPx
        val sv2 = (v2 - baseV) * texPx

        val areaUv = abs((su1 - su0) * (sv2 - sv0) - (sv1 - sv0) * (su2 - su0))
        if (areaUv < 1e-2f) return null

        reusableSrc[0] = su0; reusableSrc[1] = sv0
        reusableSrc[2] = su1; reusableSrc[3] = sv1
        reusableSrc[4] = su2; reusableSrc[5] = sv2

        reusableDst[0] = c0.x; reusableDst[1] = c0.y
        reusableDst[2] = c1.x; reusableDst[3] = c1.y
        reusableDst[4] = c2.x; reusableDst[5] = c2.y

        if (!reusableMatrix.setPolyToPoly(reusableSrc, 0, reusableDst, 0, 3)) {
            return null
        }
        return finishPaint(shader, tintColor, alpha, brighten)
    }

    private fun finishPaint(
        shader: BitmapShader,
        tintColor: Color,
        alpha: Float,
        brighten: Float
    ): Paint {
        shader.setLocalMatrix(reusableMatrix)
        val r = (tintColor.red * brighten * 255f).toInt().coerceIn(0, 255)
        val g = (tintColor.green * brighten * 255f).toInt().coerceIn(0, 255)
        val b = (tintColor.blue * brighten * 255f).toInt().coerceIn(0, 255)
        val mul = (r shl 16) or (g shl 8) or b

        reusablePaint.shader = shader
        reusablePaint.colorFilter = LightingColorFilter(mul, 0)
        reusablePaint.alpha = (alpha.coerceIn(0f, 1f) * 255f).toInt()
        return reusablePaint
    }
}
