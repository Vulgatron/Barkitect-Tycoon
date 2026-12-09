package com.example.game.render

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.LightingColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import com.example.R
import com.example.game.engine.IsoMath
import com.example.game.model.CameraState
import kotlin.math.cos
import kotlin.math.sin

enum class SurfaceMaterial {
    NONE,
    GRASS,
    BRICK,
    WOOD,
    WATER,
    STONE
}

/**
 * High-resolution photorealistic material texture cache for the Android Canvas 3D renderer.
 * Decodes the 5 bundled seamless photographic textures once and maps them with world-aligned
 * BitmapShaders so lawns, brick/cobble paths, timber structures, and sparkling water stay crisp
 * and locked to world coordinates across 360° camera rotation and 4x close-up zoom.
 */
object ParkTextureAtlas {

    @Volatile
    private var initialized = false

    private val shaders = HashMap<SurfaceMaterial, BitmapShader>(6)
    private val bitmapSizes = HashMap<SurfaceMaterial, Int>(6)
    private val reusableMatrix = Matrix()
    private val reusablePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
        style = Paint.Style.FILL
    }

    fun init(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            loadMaterial(context, SurfaceMaterial.GRASS, R.drawable.tex_park_grass, targetPx = 512)
            loadMaterial(context, SurfaceMaterial.BRICK, R.drawable.tex_park_brick, targetPx = 512)
            loadMaterial(context, SurfaceMaterial.WOOD, R.drawable.tex_park_wood, targetPx = 512)
            loadMaterial(context, SurfaceMaterial.WATER, R.drawable.tex_park_water, targetPx = 512)
            loadMaterial(context, SurfaceMaterial.STONE, R.drawable.tex_park_stone, targetPx = 512)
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
                inPreferredConfig = Bitmap.Config.RGB_565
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
     * Returns a configured Android Paint with a world-locked photorealistic BitmapShader and
     * directional lighting tint, or null if the requested material is NONE or unavailable.
     */
    fun getWorldTexturedPaint(
        mat: SurfaceMaterial,
        tintColor: Color,
        camera: CameraState,
        canvasW: Float,
        canvasH: Float,
        tilesPerRepeat: Float = 2.4f,
        scrollWorldX: Float = 0f,
        scrollWorldY: Float = 0f,
        alpha: Float = 1f
    ): Paint? {
        val shader = shaders[mat] ?: return null
        val texPx = (bitmapSizes[mat] ?: 512).toFloat()

        // Project world basis vectors (origin, +X, +Y) so the texture stays pinned to ground plane
        val origin = IsoMath.worldToScreen(scrollWorldX, scrollWorldY, 0f, camera, canvasW, canvasH)
        val unitX = IsoMath.worldToScreen(scrollWorldX + tilesPerRepeat, scrollWorldY, 0f, camera, canvasW, canvasH)
        val unitY = IsoMath.worldToScreen(scrollWorldX, scrollWorldY + tilesPerRepeat, 0f, camera, canvasW, canvasH)

        val ux = (unitX.x - origin.x) / texPx
        val uy = (unitX.y - origin.y) / texPx
        val vx = (unitY.x - origin.x) / texPx
        val vy = (unitY.y - origin.y) / texPx

        reusableMatrix.setValues(
            floatArrayOf(
                ux, vx, origin.x,
                uy, vy, origin.y,
                0f, 0f, 1f
            )
        )
        shader.setLocalMatrix(reusableMatrix)

        val r = (tintColor.red * 255f).toInt().coerceIn(0, 255)
        val g = (tintColor.green * 255f).toInt().coerceIn(0, 255)
        val b = (tintColor.blue * 255f).toInt().coerceIn(0, 255)
        val mul = (r shl 16) or (g shl 8) or b

        reusablePaint.shader = shader
        reusablePaint.colorFilter = LightingColorFilter(mul, 0)
        reusablePaint.alpha = (alpha.coerceIn(0f, 1f) * 255f).toInt()
        return reusablePaint
    }

    /**
     * Returns a screen-space textured Paint for tilted 3D polygons (e.g. wooden walls, brick facades,
     * water surfaces inside 3D troughs) scaled smoothly with camera zoom.
     */
    fun getFaceTexturedPaint(
        mat: SurfaceMaterial,
        shadedColor: Color,
        camera: CameraState,
        anchorScreenX: Float,
        anchorScreenY: Float,
        scaleFactor: Float = 0.24f,
        alpha: Float = 1f
    ): Paint? {
        val shader = shaders[mat] ?: return null
        val s = (scaleFactor * camera.zoom).coerceIn(0.06f, 1.8f)
        val rad = Math.toRadians(camera.normalizedDegrees.toDouble())
        val cs = cos(rad).toFloat() * s
        val sn = sin(rad).toFloat() * s

        reusableMatrix.setValues(
            floatArrayOf(
                cs, -sn, anchorScreenX,
                sn, cs, anchorScreenY,
                0f, 0f, 1f
            )
        )
        shader.setLocalMatrix(reusableMatrix)

        // Brighten slightly so multiply blend preserves sunlit vibrancy on real textures
        val r = (shadedColor.red * 1.18f * 255f).toInt().coerceIn(0, 255)
        val g = (shadedColor.green * 1.18f * 255f).toInt().coerceIn(0, 255)
        val b = (shadedColor.blue * 1.18f * 255f).toInt().coerceIn(0, 255)
        val mul = (r shl 16) or (g shl 8) or b

        reusablePaint.shader = shader
        reusablePaint.colorFilter = LightingColorFilter(mul, 0)
        reusablePaint.alpha = (alpha.coerceIn(0f, 1f) * 255f).toInt()
        return reusablePaint
    }
}
