package com.example.engine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

/**
 * Snapshot of the brush tip & physics state used by the floating cursor overlay
 * and the real-time procedural audio synthesizer.
 */
data class BrushTelemetry(
    val x: Float = 0f,
    val y: Float = 0f,
    val pressure: Float = 0f,
    val radiusPx: Float = 1f,
    val speedDp: Float = 0f,
    val inkLoad: Float = 0.72f,
    val isTouchingPaper: Boolean = false,
    val isPointerActive: Boolean = false,
)

/**
 * High-precision meditative sumi ink physics and unified Catmull-Rom ribbon engine.
 *
 * Implements:
 * - Spring-damper XY following with subtle calligraphy inertia
 * - True Press (按) & Smooth Lift (提笔出锋) Z-height pressure curve
 * - Unified center-out Catmull-Rom ink ribbon with fiber-modulated margins
 * - Cohesive longitudinal dry-brush (飞白 / fēibái) carved along stroke tangent
 * - Wet capillary bleed (墨韵 / mòyùn) on slow strokes and brief pauses
 * - Water Cloth (水写) gentle evaporation and distressed Vermilion Seal (印章) stamping
 */
class InkBrushEngine {

    private data class SpinePoint(
        val x: Float,
        val y: Float,
        val r: Float,
        val speedDp: Float,
    )

    private var inkBitmap: Bitmap? = null
    private var inkCanvas: Canvas? = null
    private var canvasWidth: Int = 0
    private var canvasHeight: Int = 0
    private var density: Float = 1f
    private var bitmapScale: Float = 1f

    // Brush physics state (in viewport pixels)
    private var targetX: Float = 0f
    private var targetY: Float = 0f
    private var x: Float = 0f
    private var y: Float = 0f
    private var vx: Float = 0f
    private var vy: Float = 0f

    // Smooth Z-axis pressure (0 = lifted in air, 1 = fully pressed)
    private var pressure: Float = 0f
    private var pressureVel: Float = 0f
    private var hwPressure: Float = 0.5f
    private var currentRadiusPx: Float = 1f
    private var holdTime: Float = 0f
    private var pauseTime: Float = 0f
    private var isTouchingPaper: Boolean = false
    private var isPointerDown: Boolean = false
    private var isPointerVisible: Boolean = false

    // Recent spine points for Catmull-Rom interpolation
    private val splinePts = ArrayList<SpinePoint>(5)
    private var lastDrawnPt: SpinePoint? = null

    // Water cloth evaporation timing
    private var evapAccumulator: Float = 0f
    private var idleSinceLastMark: Float = 0f
    private var hasAnyInkOnCanvas: Boolean = false

    // Reusable Paints & Paths to stay allocation-free inside the 60fps loop
    private val ribbonPath = Path()
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }
    private val bleedPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }
    private val dstOutStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.BUTT
        xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT)
    }
    private val dstOutFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT)
    }
    private val evapPaint = Paint().apply {
        xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT)
        color = Color.argb(4, 0, 0, 0)
    }

    // Seal stamping paints
    private val sealFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = Color.argb(226, 185, 58, 50)
    }
    private val sealBorderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.argb(220, 247, 246, 242)
    }
    private val sealTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(242, 247, 246, 242)
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
    }
    private val sealRect = RectF()
    private val sealRng = Random(System.currentTimeMillis())

    // Mutable ink load synchronized with ViewModel (0.02 .. 1.0)
    var inkLoad: Float = 0.72f
        private set

    fun setInkLoad(value: Float) {
        inkLoad = value.coerceIn(0.02f, 1.0f)
    }

    fun getBitmap(): Bitmap? = inkBitmap

    fun hasActiveInk(): Boolean = hasAnyInkOnCanvas

    fun isActivePhysics(): Boolean = isPointerDown || isTouchingPaper || pressure >= 0.015f

    /**
     * Ensures the offscreen ink bitmap matches the viewport size (capped cleanly to <= 2x DPR)
     * while preserving existing strokes and avoiding unsafe bitmap.recycle() during RenderThread draws.
     */
    fun ensureSize(width: Int, height: Int, screenDensity: Float) {
        if (width <= 0 || height <= 0) return
        density = max(1f, screenDensity)
        val scale = min(1f, 2f / density)
        val targetW = max(1, (width * scale).roundToInt())
        val targetH = max(1, (height * scale).roundToInt())

        if (inkBitmap != null && canvasWidth == targetW && canvasHeight == targetH) return

        val previous = inkBitmap
        val nextBitmap = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888)
        val nextCanvas = Canvas(nextBitmap)

        if (previous != null && !previous.isRecycled) {
            val offsetX = (targetW - previous.width) * 0.5f
            val offsetY = (targetH - previous.height) * 0.5f
            nextCanvas.drawBitmap(previous, offsetX, offsetY, null)
        }

        // Apply coordinate transform so all drawing calls use viewport pixels transparently
        nextCanvas.scale(scale, scale)

        inkBitmap = nextBitmap
        inkCanvas = nextCanvas
        canvasWidth = targetW
        canvasHeight = targetH
        bitmapScale = scale
    }

    fun onPointerDown(px: Float, py: Float, rawPressure: Float) {
        isPointerDown = true
        isPointerVisible = true
        targetX = px
        targetY = py
        hwPressure = normalizeHardwarePressure(rawPressure)
        holdTime = 0f
        pauseTime = 0f

        // Start from a fine tip if coming from air (never a blunt click-dump!)
        if (pressure < 0.03f) {
            x = px
            y = py
            vx = 0f
            vy = 0f
            pressure = 0.05f
            pressureVel = 0f
            splinePts.clear()
            lastDrawnPt = null
        }
    }

    fun onPointerMove(px: Float, py: Float, rawPressure: Float) {
        targetX = px
        targetY = py
        isPointerVisible = true
        if (isPointerDown) {
            hwPressure = normalizeHardwarePressure(rawPressure)
        }
    }

    fun onPointerHover(px: Float, py: Float): BrushTelemetry {
        isPointerVisible = true
        targetX = px
        targetY = py
        if (!isTouchingPaper) {
            x = px
            y = py
        }
        return currentTelemetry()
    }

    fun onPointerHoverExit(): BrushTelemetry {
        if (!isPointerDown) {
            isPointerVisible = false
        }
        return currentTelemetry()
    }

    fun currentTelemetry(speedDp: Float = 0f): BrushTelemetry = BrushTelemetry(
        x = x,
        y = y,
        pressure = pressure,
        radiusPx = currentRadiusPx,
        speedDp = speedDp,
        inkLoad = inkLoad,
        isTouchingPaper = isTouchingPaper,
        isPointerActive = isPointerVisible || isTouchingPaper,
    )

    fun onPointerUp() {
        // Do not abruptly cut off the stroke — let stepFrame() smoothly lift (提笔) pressure to 0
        isPointerDown = false
    }

    fun clearCanvas() {
        inkCanvas?.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
        splinePts.clear()
        lastDrawnPt = null
        hasAnyInkOnCanvas = false
        idleSinceLastMark = 0f
    }

    /**
     * Stamps a distressed vermilion seal (印章 #B93A32) at the tapped coordinates.
     */
    fun stampSeal(px: Float, py: Float, character: String) {
        val canvas = inkCanvas ?: return
        val size = 38f * density
        val half = size * 0.5f

        canvas.save()
        canvas.translate(px, py)
        canvas.rotate((sealRng.nextFloat() - 0.5f) * 4.5f)

        // Vermilion square body
        sealRect.set(-half, -half, half, half)
        canvas.drawRoundRect(sealRect, 3.2f * density, 3.2f * density, sealFillPaint)

        // Crisp inner ivory frame
        val inset = 3.8f * density
        sealBorderPaint.strokeWidth = 1.45f * density
        canvas.drawRect(-half + inset, -half + inset, half - inset, half - inset, sealBorderPaint)

        // Classical serif seal character
        sealTextPaint.textSize = 22f * density
        val fm = sealTextPaint.fontMetrics
        val textBaseline = -(fm.ascent + fm.descent) * 0.5f
        canvas.drawText(character, 0f, textBaseline, sealTextPaint)

        // Subtle paper-grain distress speckles
        for (i in 0 until 28) {
            val sx = (sealRng.nextFloat() - 0.5f) * size
            val sy = (sealRng.nextFloat() - 0.5f) * size
            val radius = (0.6f + sealRng.nextFloat() * 1.15f) * density
            dstOutFillPaint.color = Color.argb((30 + sealRng.nextInt(64)), 0, 0, 0)
            canvas.drawCircle(sx, sy, radius, dstOutFillPaint)
        }

        canvas.restore()
        hasAnyInkOnCanvas = true
        idleSinceLastMark = 0f
    }

    /**
     * Advances brush physics, renders new ribbon segments, handles Water Cloth evaporation,
     * and returns updated telemetry plus whether the ink bitmap changed this frame.
     */
    fun stepFrame(
        dtSec: Float,
        isWaterMode: Boolean,
    ): Pair<BrushTelemetry, Boolean> {
        val dt = dtSec.coerceIn(0.001f, 0.05f)
        var bitmapDirty = false

        // 1. Spring-damper XY movement (3 sub-steps per frame)
        val subSteps = 3
        val stiffness = if (isPointerDown) 0.24f else 0.30f
        val damping = if (isPointerDown) 0.66f else 0.62f
        var frameDistPx = 0f

        for (s in 0 until subSteps) {
            val prevX = x
            val prevY = y
            val ax = (targetX - x) * stiffness
            val ay = (targetY - y) * stiffness
            vx = (vx + ax) * damping
            vy = (vy + ay) * damping
            x += vx
            y += vy
            frameDistPx += hypot(x - prevX, y - prevY)
        }
        if (!isPointerDown && hypot(targetX - x, targetY - y) < 0.08f && hypot(vx, vy) < 0.08f) {
            x = targetX
            y = targetY
            vx = 0f
            vy = 0f
        }

        val frameDistDp = frameDistPx / density
        val speedNorm = min(frameDistDp / 16f, 1f)

        // 2. True Press (按) & Smooth Lift (提) pressure curve
        if (isPointerDown) {
            holdTime += dt
            val speedTarget = 0.92f - speedNorm * 0.56f
            val hwBoost = 0.72f + hwPressure * 0.56f
            val targetPressure = (speedTarget * hwBoost).coerceIn(0.18f, 1.0f)

            val pForce = (targetPressure - pressure) * 14.0f
            pressureVel = (pressureVel + pForce * dt) * 0.06f.pow(dt)
            pressure = (pressure + pressureVel * dt * 8f).coerceIn(0.04f, 1.0f)
        } else {
            // Smooth Lift (提笔): ease pressure down to 0 over ~380ms
            pressureVel = 0f
            if (pressure > 0f) {
                pressure *= 0.0018f.pow(dt)
                if (pressure < 0.015f) {
                    pressure = 0f
                    splinePts.clear()
                    lastDrawnPt = null
                    isTouchingPaper = false
                    isPointerVisible = false
                }
            }
        }

        // Compute organic brush radius from pressure & wetness (scaled to screen density)
        val wetBoost = 0.82f + inkLoad * 0.30f
        val targetRadiusDp = if (pressure > 0.015f) {
            (1.1f + pressure.pow(1.15f) * 16.5f) * wetBoost
        } else {
            1.0f
        }
        val targetRadiusPx = targetRadiusDp * density
        currentRadiusPx += (targetRadiusPx - currentRadiusPx) * 0.28f

        // 3. Render unified ribbon stroke while brush tip touches paper
        if (pressure >= 0.015f) {
            isTouchingPaper = true
            if (frameDistDp > 0.12f) {
                pushSpinePoint(x, y, currentRadiusPx, frameDistDp)
                pauseTime = 0f
                bitmapDirty = true
                hasAnyInkOnCanvas = true
                idleSinceLastMark = 0f
            } else if (isPointerDown) {
                pauseTime += dt
                if (pauseTime > 0.06f && pauseTime < 1.8f) {
                    if (drawCapillaryBleed(x, y, currentRadiusPx)) {
                        bitmapDirty = true
                        hasAnyInkOnCanvas = true
                        idleSinceLastMark = 0f
                    }
                }
            }
        }

        // 4. Water Cloth (水写) gentle evaporation (~26-30s return to crisp Xuan paper)
        if (isWaterMode && hasAnyInkOnCanvas) {
            evapAccumulator += dt
            if (!isPointerDown) {
                idleSinceLastMark += dt
            }
            if (evapAccumulator >= 0.11f) {
                evapAccumulator = 0f
                inkCanvas?.drawPaint(evapPaint)
                bitmapDirty = true

                // After 34s with no new strokes, clear any 1% 8-bit quantization residue
                if (idleSinceLastMark > 34f && !isTouchingPaper) {
                    inkCanvas?.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
                    hasAnyInkOnCanvas = false
                    idleSinceLastMark = 0f
                }
            }
        } else {
            evapAccumulator = 0f
        }

        val telemetry = BrushTelemetry(
            x = x,
            y = y,
            pressure = pressure,
            radiusPx = currentRadiusPx,
            speedDp = frameDistDp,
            inkLoad = inkLoad,
            isTouchingPaper = isTouchingPaper,
            isPointerActive = isPointerVisible || isTouchingPaper,
        )
        return telemetry to bitmapDirty
    }

    /**
     * Fast deterministic paper-grain heightmap for organic ribbon edges & fēibái.
     */
    private fun paperGrain(px: Float, py: Float): Float {
        val lx = px / density
        val ly = py / density
        val n1 = sin(lx * 0.16f + cos(ly * 0.21f) * 1.9f) * cos(ly * 0.15f - sin(lx * 0.12f) * 1.6f)
        val n2 = sin(lx * 0.43f - ly * 0.37f) * 0.35f
        return ((n1 + n2 + 1.35f) / 2.7f).coerceIn(0f, 1f)
    }

    private fun catmullRom(p0: Float, p1: Float, p2: Float, p3: Float, t: Float): Float {
        val t2 = t * t
        val t3 = t2 * t
        return 0.5f * (
            (2f * p1) +
                (-p0 + p2) * t +
                (2f * p0 - 5f * p1 + 4f * p2 - p3) * t2 +
                (-p0 + 3f * p1 - 3f * p2 + p3) * t3
            )
    }

    private fun pushSpinePoint(px: Float, py: Float, rPx: Float, speedDp: Float) {
        val pt = SpinePoint(px, py, rPx, speedDp)
        splinePts.add(pt)
        if (splinePts.size > 4) {
            splinePts.removeAt(0)
        }

        if (splinePts.size == 1) {
            // Subtle initial fine tip contact without any harsh click-dump
            val canvas = inkCanvas
            if (canvas != null) {
                val tipAlpha = ((0.30f + inkLoad * 0.45f) * 255f).roundToInt().coerceIn(1, 255)
                fillPaint.color = Color.argb(tipAlpha, 28, 27, 25)
                canvas.drawCircle(px, py, max(1.1f * density, rPx * 0.65f), fillPaint)
            }
            lastDrawnPt = pt
            return
        }

        val p0 = splinePts[0]
        val p1 = if (splinePts.size >= 4) splinePts[1] else splinePts[max(0, splinePts.size - 2)]
        val p2 = splinePts[splinePts.size - 1]
        val p3 = p2

        val segDistPx = hypot(p2.x - p1.x, p2.y - p1.y)
        val stepSizePx = 1.15f * density
        val steps = max(1, ceil(segDistPx / stepSizePx).toInt())

        var prev = lastDrawnPt ?: p1
        for (i in 1..steps) {
            val t = i.toFloat() / steps.toFloat()
            val sx = catmullRom(p0.x, p1.x, p2.x, p3.x, t)
            val sy = catmullRom(p0.y, p1.y, p2.y, p3.y, t)
            val sr = p1.r + (p2.r - p1.r) * t
            val sp = p1.speedDp + (p2.speedDp - p1.speedDp) * t
            val curr = SpinePoint(sx, sy, sr, sp)
            renderUnifiedRibbonStep(prev, curr)
            prev = curr
        }
        lastDrawnPt = prev
    }

    private fun renderUnifiedRibbonStep(a: SpinePoint, b: SpinePoint) {
        val canvas = inkCanvas ?: return
        val dx = b.x - a.x
        val dy = b.y - a.y
        val distPx = hypot(dx, dy)
        if (distPx < 0.02f * density) return

        val nx = -dy / distPx
        val ny = dx / distPx

        val wetness = inkLoad.coerceIn(0f, 1f)
        val speedNorm = min(b.speedDp / 18f, 1f)
        val rA = a.r
        val rB = b.r

        val grainL = 0.86f + paperGrain(b.x + nx * rB, b.y + ny * rB) * 0.28f
        val grainR = 0.86f + paperGrain(b.x - nx * rB, b.y - ny * rB) * 0.28f

        // 1. Subtle wet capillary bleed halo (mòyùn) when ink is Full (>0.65) and moving slowly
        if (wetness > 0.65f && speedNorm < 0.55f) {
            val bleedFactor = (wetness - 0.65f) / 0.35f
            val bleedAlpha = (bleedFactor * (1f - speedNorm) * 0.045f * 255f).roundToInt().coerceIn(1, 255)
            val bR = rB * (1.28f + bleedFactor * 0.22f)
            fillPaint.color = Color.argb(bleedAlpha, 28, 27, 25)
            drawQuad(
                canvas,
                a.x + nx * rA * 1.25f, a.y + ny * rA * 1.25f,
                b.x + nx * bR * grainL, b.y + ny * bR * grainL,
                b.x - nx * bR * grainR, b.y - ny * bR * grainR,
                a.x - nx * rA * 1.25f, a.y - ny * rA * 1.25f,
                fillPaint,
            )
        }

        // 2. Feathered outer ink margin stretching outward from the core
        val marginAlphaF = min(0.68f, (0.22f + wetness * 0.44f) * (1f - speedNorm * 0.25f))
        fillPaint.color = Color.argb((marginAlphaF * 255f).roundToInt().coerceIn(1, 255), 28, 27, 25)
        drawQuad(
            canvas,
            a.x + nx * rA * grainL, a.y + ny * rA * grainL,
            b.x + nx * rB * grainL, b.y + ny * rB * grainL,
            b.x - nx * rB * grainR, b.y - ny * rB * grainR,
            a.x - nx * rA * grainR, a.y - ny * rA * grainR,
            fillPaint,
        )

        // 3. Dense unified central spine (never fragmented)
        val coreRatio = 0.52f + wetness * 0.26f
        val coreAlphaF = min(0.95f, 0.42f + wetness * 0.52f)
        fillPaint.color = Color.argb((coreAlphaF * 255f).roundToInt().coerceIn(1, 255), 28, 27, 25)
        drawQuad(
            canvas,
            a.x + nx * rA * coreRatio, a.y + ny * rA * coreRatio,
            b.x + nx * rB * coreRatio, b.y + ny * rB * coreRatio,
            b.x - nx * rB * coreRatio, b.y - ny * rB * coreRatio,
            a.x - nx * rA * coreRatio, a.y - ny * rA * coreRatio,
            fillPaint,
        )

        // 4. Cohesive longitudinal dry-brush (飞白 / fēibái) carved along stroke tangent
        val dryness = (1f - wetness) * 0.78f + speedNorm * 0.42f
        val rBDp = rB / density
        if (dryness > 0.44f && rBDp > 2.2f) {
            val carveStrength = min(0.82f, (dryness - 0.44f) * 1.35f)
            val channels = floatArrayOf(-0.58f, 0.14f, 0.62f)
            for (c in channels.indices) {
                val off = channels[c]
                val g = paperGrain(b.x * 0.7f + c * 31f * density, b.y * 0.7f + c * 17f * density)
                if (g > 0.36f) {
                    val slitW = max(0.55f * density, rB * (0.14f + carveStrength * 0.16f) * g)
                    val carveAlpha = (carveStrength * g * 0.75f * 255f).roundToInt().coerceIn(1, 255)
                    dstOutStrokePaint.color = Color.argb(carveAlpha, 0, 0, 0)
                    dstOutStrokePaint.strokeWidth = slitW
                    canvas.drawLine(
                        a.x + nx * rA * off,
                        a.y + ny * rA * off,
                        b.x + nx * rB * off,
                        b.y + ny * rB * off,
                        dstOutStrokePaint,
                    )
                }
            }
        }

        // Smooth ink depletion proportional to logical dp distance and stroke width
        val distDp = distPx / density
        val depletion = distDp * (0.00042f + rBDp * 0.000016f)
        inkLoad = max(0.02f, inkLoad - depletion)
    }

    private fun drawQuad(
        canvas: Canvas,
        x0: Float, y0: Float,
        x1: Float, y1: Float,
        x2: Float, y2: Float,
        x3: Float, y3: Float,
        paint: Paint,
    ) {
        ribbonPath.reset()
        ribbonPath.moveTo(x0, y0)
        ribbonPath.lineTo(x1, y1)
        ribbonPath.lineTo(x2, y2)
        ribbonPath.lineTo(x3, y3)
        ribbonPath.close()
        canvas.drawPath(ribbonPath, paint)
    }

    private fun drawCapillaryBleed(px: Float, py: Float, radiusPx: Float): Boolean {
        val canvas = inkCanvas ?: return false
        if (inkLoad < 0.65f || radiusPx < 2f * density) return false

        val fullness = (inkLoad - 0.65f) / 0.35f
        val grain = paperGrain(px, py)
        val bleedR = radiusPx * (1.2f + fullness * 0.45f + grain * 0.2f)
        val alpha = (fullness * 0.032f * 255f).roundToInt().coerceIn(1, 255)

        bleedPaint.shader = RadialGradient(
            px,
            py,
            max(1f, bleedR),
            intArrayOf(
                Color.argb(alpha, 28, 27, 25),
                Color.argb(0, 28, 27, 25),
            ),
            floatArrayOf(0.25f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawCircle(px, py, bleedR, bleedPaint)
        bleedPaint.shader = null

        inkLoad = max(0.02f, inkLoad - 0.0009f)
        return true
    }

    private fun normalizeHardwarePressure(raw: Float): Float {
        // Many finger touchscreens report 0f or fixed 1f; treat extreme defaults as balanced 0.5f
        return when {
            raw <= 0.01f || raw >= 0.99f -> 0.5f
            else -> raw.coerceIn(0.15f, 0.95f)
        }
    }

    fun release() {
        inkBitmap = null
        inkCanvas = null
    }
}
