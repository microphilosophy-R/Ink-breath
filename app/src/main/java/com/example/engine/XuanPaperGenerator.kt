package com.example.engine

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/**
 * Generates procedural Xuan (宣纸) paper texture bitmaps:
 * warm radial ivory base, organic grain speckle, delicate curved plant fibers,
 * and a faint parchment edge vignette.
 */
object XuanPaperGenerator {

    fun generate(width: Int, height: Int, density: Float): Bitmap {
        val safeW = max(1, width)
        val safeH = max(1, height)
        val bitmap = Bitmap.createBitmap(safeW, safeH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)

        val w = safeW.toFloat()
        val h = safeH.toFloat()
        val maxDim = max(w, h)
        val minDim = min(w, h)

        // 1. Warm washi ivory radial gradient base (#FDFDFB -> #F7F6F2 -> #F0EEE7)
        paint.shader = RadialGradient(
            w * 0.5f,
            h * 0.48f,
            max(1f, maxDim * 0.8f),
            intArrayOf(
                Color.rgb(253, 253, 251),
                Color.rgb(247, 246, 242),
                Color.rgb(240, 238, 231),
            ),
            floatArrayOf(0.12f, 0.65f, 1.0f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w, h, paint)
        paint.shader = null

        // 2. Subtle organic paper grain speckle (deterministic seeded tile)
        val rng = Random(42071)
        val tileSize = 180
        val tile = Bitmap.createBitmap(tileSize, tileSize, Bitmap.Config.ARGB_8888)
        val pixels = IntArray(tileSize * tileSize)
        for (i in pixels.indices) {
            val grain = (rng.nextFloat() - 0.5f) * 14f
            val r = (243f + grain).toInt().coerceIn(0, 255)
            val g = (242f + grain).toInt().coerceIn(0, 255)
            val b = (238f + grain).toInt().coerceIn(0, 255)
            pixels[i] = Color.argb(28, r, g, b)
        }
        tile.setPixels(pixels, 0, tileSize, 0, 0, tileSize, tileSize)

        val grainPaint = Paint().apply {
            shader = BitmapShader(tile, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
        }
        canvas.drawRect(0f, 0f, w, h, grainPaint)
        tile.recycle()

        // 3. Delicate long Xuan paper plant fibers
        val fiberPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND
        }
        val logicalArea = (w / max(1f, density)) * (h / max(1f, density))
        val fiberCount = (logicalArea / 4000f).toInt().coerceIn(80, 520)
        val path = Path()
        for (i in 0 until fiberCount) {
            val fx = rng.nextFloat() * w
            val fy = rng.nextFloat() * h
            val len = (8f + rng.nextFloat() * 26f) * density
            val angle = rng.nextFloat() * (Math.PI.toFloat() * 2f)
            val curve = (rng.nextFloat() - 0.5f) * 6f * density

            val endX = fx + cos(angle) * len
            val endY = fy + sin(angle) * len
            val ctrlX = fx + cos(angle) * len * 0.5f + curve
            val ctrlY = fy + sin(angle) * len * 0.5f - curve

            path.reset()
            path.moveTo(fx, fy)
            path.quadTo(ctrlX, ctrlY, endX, endY)

            fiberPaint.color = if (rng.nextBoolean()) {
                Color.argb(42, 210, 204, 190)
            } else {
                Color.argb(92, 255, 255, 252)
            }
            fiberPaint.strokeWidth = (0.5f + rng.nextFloat() * 0.7f) * density
            canvas.drawPath(path, fiberPaint)
        }

        // 4. Faint warm edge vignette
        paint.shader = RadialGradient(
            w * 0.5f,
            h * 0.5f,
            max(1f, maxDim * 0.78f),
            intArrayOf(
                Color.argb(0, 247, 246, 242),
                Color.argb(0, 247, 246, 242),
                Color.argb(56, 218, 212, 198),
            ),
            floatArrayOf(0f, (minDim * 0.35f / max(1f, maxDim * 0.78f)).coerceIn(0.1f, 0.75f), 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w, h, paint)

        return bitmap
    }
}
