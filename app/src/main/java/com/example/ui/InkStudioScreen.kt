package com.example.ui

import android.graphics.Bitmap
import android.graphics.Rect
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.R
import com.example.audio.InkAudioEngine
import com.example.engine.BrushTelemetry
import com.example.engine.InkBrushEngine
import com.example.engine.XuanPaperGenerator
import com.example.ui.components.RitualOverlayControls
import com.example.ui.theme.InkDeep
import com.example.ui.theme.PaperBase
import com.example.ui.theme.Vermilion
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.max

/**
 * Primary meditative studio screen for 墨韵 · Ink & Breath.
 * Orchestrates procedural Xuan paper, offscreen sumi ink physics,
 * floating Z-height brush cursor, real-time procedural audio, and ritual UI chrome.
 */
@Composable
fun InkStudioScreen(
    viewModel: InkStudioViewModel = viewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val latestState by rememberUpdatedState(uiState)

    val context = LocalContext.current
    val density = LocalDensity.current.density
    val haptic = LocalHapticFeedback.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val coroutineScope = rememberCoroutineScope()
    val focusRequester = remember { FocusRequester() }

    val inkEngine = remember { InkBrushEngine() }
    val audioEngine = remember { InkAudioEngine() }

    var canvasSize by remember { mutableStateOf(IntSize.Zero) }
    var paperBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var bitmapVersion by remember { mutableIntStateOf(0) }
    var brushTelemetry by remember { mutableStateOf(BrushTelemetry()) }
    var needsPhysicsLoop by remember { mutableStateOf(false) }
    val dstRect = remember { Rect() }

    // Synchronize sound toggle with audio engine
    LaunchedEffect(uiState.soundEnabled) {
        audioEngine.setSoundEnabled(uiState.soundEnabled)
    }

    // Request focus once for hardware Spacebar / Escape support on tablets & Chromebooks
    LaunchedEffect(Unit) {
        runCatching { focusRequester.requestFocus() }
    }

    // Lifecycle cleanup for audio and offscreen bitmaps
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE -> {
                    audioEngine.pause()
                    viewModel.setDippingPointer(false)
                    viewModel.setDippingKey(false)
                    viewModel.setWriting(false)
                    inkEngine.onPointerUp()
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            audioEngine.release()
            inkEngine.release()
            paperBitmap = null
        }
    }

    // Regenerate procedural Xuan paper (capped to <= 2x DPR) and resize ink buffer cleanly
    LaunchedEffect(canvasSize, density) {
        if (canvasSize.width <= 0 || canvasSize.height <= 0) return@LaunchedEffect
        inkEngine.ensureSize(canvasSize.width, canvasSize.height, density)
        val scale = kotlin.math.min(1f, 2f / max(1f, density))
        val paperW = max(1, (canvasSize.width * scale).toInt())
        val paperH = max(1, (canvasSize.height * scale).toInt())
        val generated = withContext(Dispatchers.Default) {
            XuanPaperGenerator.generate(paperW, paperH, density * scale)
        }
        paperBitmap = generated
        bitmapVersion++
    }

    val shouldRunFrameLoop = needsPhysicsLoop ||
        uiState.isWriting ||
        uiState.isDipping ||
        (uiState.surfaceMode == SurfaceMode.WATER_CLOTH && inkEngine.hasActiveInk())

    // 60fps Choreographer-synced physics, ink soaking, water evaporation, and audio loop
    // Runs on-demand and suspends cleanly with zero CPU/GPU overhead when the studio is at rest
    LaunchedEffect(shouldRunFrameLoop) {
        if (!shouldRunFrameLoop) {
            audioEngine.updateSoakSound(false, inkEngine.inkLoad)
            audioEngine.updateBrushSound(0f, 0f, inkEngine.inkLoad, false)
            return@LaunchedEffect
        }
        var lastNanos = 0L
        while (isActive) {
            withFrameNanos { frameNanos ->
                val dtSec = if (lastNanos == 0L) {
                    1f / 60f
                } else {
                    ((frameNanos - lastNanos) / 1_000_000_000.0).toFloat().coerceIn(0.001f, 0.05f)
                }
                lastNanos = frameNanos

                val state = latestState

                // 1. Gradual time-based inkstone soaking
                if (state.isDipping) {
                    val (updatedLoad, _) = viewModel.advanceSoaking(dtSec, inkEngine.inkLoad)
                    inkEngine.setInkLoad(updatedLoad)
                }
                audioEngine.updateSoakSound(state.isDipping, inkEngine.inkLoad)

                // 2. Advance brush physics, unified Catmull-Rom ribbon, and Water Cloth evaporation
                val isWater = state.surfaceMode == SurfaceMode.WATER_CLOTH
                val (telemetry, dirty) = inkEngine.stepFrame(
                    dtSec = dtSec,
                    isWaterMode = isWater,
                )

                if (dirty) {
                    bitmapVersion++
                    viewModel.syncInkLoad(inkEngine.inkLoad)
                }

                // 3. Update floating Z-height brush cursor and procedural brush friction sound
                if (telemetry != brushTelemetry) {
                    brushTelemetry = telemetry
                }
                audioEngine.updateBrushSound(
                    speedDp = telemetry.speedDp,
                    pressure = telemetry.pressure,
                    inkLoad = telemetry.inkLoad,
                    active = telemetry.isTouchingPaper,
                )

                val stillNeedsLoop = state.isWriting ||
                    state.isDipping ||
                    inkEngine.isActivePhysics() ||
                    (isWater && inkEngine.hasActiveInk())
                if (!stillNeedsLoop) {
                    needsPhysicsLoop = false
                }
            }
            if (!needsPhysicsLoop && !latestState.isWriting && !latestState.isDipping &&
                !(latestState.surfaceMode == SurfaceMode.WATER_CLOTH && inkEngine.hasActiveInk())
            ) {
                break
            }
        }
    }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .focusRequester(focusRequester)
            .focusable()
            .onPreviewKeyEvent { keyEvent ->
                when (keyEvent.key) {
                    Key.Spacebar -> {
                        if (keyEvent.type == KeyEventType.KeyDown) {
                            if (latestState.soundEnabled) audioEngine.ensureStarted()
                            viewModel.setDippingKey(true)
                            true
                        } else if (keyEvent.type == KeyEventType.KeyUp) {
                            viewModel.setDippingKey(false)
                            true
                        } else {
                            false
                        }
                    }
                    Key.Escape -> {
                        if (keyEvent.type == KeyEventType.KeyDown && latestState.sealMode) {
                            viewModel.setSealMode(false)
                            true
                        } else {
                            false
                        }
                    }
                    else -> false
                }
            },
    ) {
        val isWideLayout = maxWidth >= 600.dp

        // Full-bleed Xuan paper + Sumi ink + Z-height floating brush indicator
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .testTag("calligraphy_canvas")
                .onSizeChanged { newSize ->
                    if (newSize.width > 0 && newSize.height > 0 && newSize != canvasSize) {
                        canvasSize = newSize
                    }
                }
                .pointerInput(Unit) {
                    awaitPointerEventScope {
                        var activePointerId: Long? = null
                        while (true) {
                            val event = awaitPointerEvent()
                            val change = event.changes.firstOrNull {
                                activePointerId == null || it.id.value == activePointerId
                            } ?: event.changes.firstOrNull() ?: continue

                            val pos = change.position
                            val rawPressure = change.pressure

                            when (event.type) {
                                PointerEventType.Press -> {
                                    if (latestState.soundEnabled) {
                                        audioEngine.ensureStarted()
                                    }
                                    viewModel.dismissOnboarding()

                                    if (latestState.sealMode) {
                                        val char = viewModel.consumeSealCharacter()
                                        inkEngine.stampSeal(pos.x, pos.y, char)
                                        bitmapVersion++
                                        if (latestState.surfaceMode == SurfaceMode.WATER_CLOTH) {
                                            needsPhysicsLoop = true
                                        }
                                        audioEngine.playSealSound()
                                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                        change.consume()
                                    } else {
                                        activePointerId = change.id.value
                                        needsPhysicsLoop = true
                                        viewModel.setWriting(true)
                                        inkEngine.onPointerDown(pos.x, pos.y, rawPressure)
                                        change.consume()
                                    }
                                }
                                PointerEventType.Move -> {
                                    if (activePointerId != null && change.pressed) {
                                        inkEngine.onPointerMove(pos.x, pos.y, rawPressure)
                                        change.consume()
                                    } else if (!change.pressed) {
                                        // Stylus / mouse hover tracking for smooth 提笔 lift & floating tip
                                        brushTelemetry = inkEngine.onPointerHover(pos.x, pos.y)
                                    }
                                }
                                PointerEventType.Release -> {
                                    if (activePointerId == change.id.value || !event.changes.any { it.pressed }) {
                                        activePointerId = null
                                        viewModel.setWriting(false)
                                        inkEngine.onPointerUp()
                                    }
                                }
                                PointerEventType.Exit -> {
                                    if (activePointerId == null) {
                                        brushTelemetry = inkEngine.onPointerHoverExit()
                                    }
                                }
                                else -> Unit
                            }
                        }
                    }
                },
        ) {
            // Observe bitmapVersion so Canvas invalidates immediately on ink/evaporation updates
            @Suppress("UNUSED_VARIABLE")
            val redrawTrigger = bitmapVersion

            dstRect.set(0, 0, size.width.toInt(), size.height.toInt())

            // 1. Procedural Xuan Paper Background Layer
            val currentPaper = paperBitmap
            if (currentPaper != null && !currentPaper.isRecycled) {
                drawContext.canvas.nativeCanvas.drawBitmap(currentPaper, null, dstRect, null)
            } else {
                drawRect(color = PaperBase)
            }

            // 2. Active Sumi Ink & Vermilion Seal Layer
            val currentInk = inkEngine.getBitmap()
            if (currentInk != null && !currentInk.isRecycled) {
                drawContext.canvas.nativeCanvas.drawBitmap(currentInk, null, dstRect, null)
            }

            // 3. Floating Z-Height Brush Tip Indicator
            val t = brushTelemetry
            if (t.isPointerActive && !uiState.sealMode) {
                val p = t.pressure.coerceIn(0f, 1f)
                val zHeight = max(0f, 1f - p)
                val tipRadius = max(2.2f * density, t.radiusPx)

                // Soft Z-height floating shadow (shrinks & tightens as brush presses down)
                if (zHeight > 0.05f) {
                    val shadowOffset = zHeight * 9f * density
                    val shadowRadius = (5f + zHeight * 10f) * density
                    val shadowAlpha = 0.04f + (1f - zHeight) * 0.06f
                    drawCircle(
                        color = InkDeep.copy(alpha = shadowAlpha),
                        radius = shadowRadius,
                        center = Offset(t.x + shadowOffset * 0.65f, t.y + shadowOffset),
                    )
                }

                // Delicate outer ink-fullness halo ring
                val ringAlpha = 0.16f + p * 0.22f
                val ringColor = if (t.inkLoad < 0.22f) {
                    Vermilion.copy(alpha = (ringAlpha + 0.15f).coerceAtMost(0.85f))
                } else {
                    InkDeep.copy(alpha = ringAlpha)
                }
                drawCircle(
                    color = ringColor,
                    radius = tipRadius + (2.5f + zHeight * 3f) * density,
                    center = Offset(t.x, t.y),
                    style = Stroke(width = 1.dp.toPx()),
                )

                // Central brush-tip footprint
                val coreAlpha = 0.18f + p * 0.52f * (0.4f + t.inkLoad * 0.6f)
                drawCircle(
                    color = InkDeep.copy(alpha = coreAlpha.coerceAtMost(0.8f)),
                    radius = max(1.8f * density, tipRadius * (0.45f + p * 0.55f)),
                    center = Offset(t.x, t.y),
                )
            }
        }

        // Minimal Ritual UI Controls Overlay
        RitualOverlayControls(
            uiState = uiState,
            isWideLayout = isWideLayout,
            onToggleSound = {
                viewModel.toggleSound()
                if (!uiState.soundEnabled) {
                    audioEngine.ensureStarted()
                }
            },
            onToggleSealMode = { viewModel.toggleSealMode() },
            onCycleSealChar = { viewModel.cycleSealCharacter() },
            onSelectSurfaceMode = { mode -> viewModel.setSurfaceMode(mode) },
            onFreshSheet = {
                viewModel.triggerFreshSheetWash {
                    inkEngine.clearCanvas()
                    bitmapVersion++
                }
            },
            onSaveArtwork = {
                val savedMsg = context.getString(R.string.saved_toast)
                val failedMsg = context.getString(R.string.save_failed_toast)
                val paperSnapshot = paperBitmap?.let {
                    if (!it.isRecycled) it.copy(Bitmap.Config.ARGB_8888, false) else null
                }
                val inkSnapshot = inkEngine.getBitmap()?.let {
                    if (!it.isRecycled) it.copy(Bitmap.Config.ARGB_8888, false) else null
                }
                coroutineScope.launch {
                    val success = withContext(Dispatchers.IO) {
                        try {
                            ArtworkExporter.saveCalligraphy(context, paperSnapshot, inkSnapshot)
                        } finally {
                            paperSnapshot?.recycle()
                            inkSnapshot?.recycle()
                        }
                    }
                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                    viewModel.showStatusNotice(if (success) savedMsg else failedMsg)
                }
            },
            onDipChange = { dipping ->
                if (dipping && latestState.soundEnabled) {
                    audioEngine.ensureStarted()
                }
                viewModel.setDippingPointer(dipping)
            },
        )
    }
}
