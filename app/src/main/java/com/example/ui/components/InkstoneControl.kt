package com.example.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.InkLevelStage
import com.example.ui.theme.Celadon
import com.example.ui.theme.CeladonMuted
import com.example.ui.theme.CeladonRich
import com.example.ui.theme.InkDeep
import com.example.ui.theme.InkPoolDeep
import com.example.ui.theme.InkPoolHighlight
import com.example.ui.theme.InkPoolMid
import com.example.ui.theme.InkstoneDeep
import com.example.ui.theme.InkstoneHighlight
import com.example.ui.theme.InkstoneMid
import com.example.ui.theme.Vermilion
import kotlinx.coroutines.launch

private class InkRippleInstance(
    val id: Long,
    val progress: Animatable<Float, *> = Animatable(0f),
)

/**
 * Tactile circular inkstone (砚台) with radial saturation ring, glossy ink pool,
 * expanding celadon soak ripples, dry-ink pulse aura, and press-and-hold soaking.
 */
@Composable
fun InkstoneControl(
    inkLoad: Float,
    inkLevelStage: InkLevelStage,
    isDipping: Boolean,
    isDryWarning: Boolean,
    rippleNonce: Long,
    onDipChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    stoneSize: Dp = 74.dp,
) {
    val haptic = LocalHapticFeedback.current
    val inkstoneDesc = stringResource(R.string.inkstone_desc)
    val levelLabel = when (inkLevelStage) {
        InkLevelStage.LOW -> stringResource(R.string.ink_level_low)
        InkLevelStage.HALF -> stringResource(R.string.ink_level_half)
        InkLevelStage.FULL -> stringResource(R.string.ink_level_full)
    }

    val ringColor by animateColorAsState(
        targetValue = when {
            inkLoad < 0.18f -> Vermilion
            inkLoad < 0.40f -> CeladonMuted
            inkLoad < 0.75f -> Celadon
            else -> CeladonRich
        },
        animationSpec = tween(durationMillis = 280),
        label = "inkRingColor",
    )

    val sheenAlpha by animateFloatAsState(
        targetValue = when (inkLevelStage) {
            InkLevelStage.LOW -> 0.08f
            InkLevelStage.HALF -> 0.15f
            InkLevelStage.FULL -> 0.24f
        },
        animationSpec = tween(durationMillis = 300),
        label = "inkSheenAlpha",
    )

    val pressScale by animateFloatAsState(
        targetValue = if (isDipping) 0.94f else 1.0f,
        animationSpec = spring(dampingRatio = 0.65f, stiffness = 420f),
        label = "inkstonePressScale",
    )

    // Gentle breathing glow only when brush is actually running dry
    val dryPulsePhase = if (isDryWarning) {
        val infiniteTransition = rememberInfiniteTransition(label = "dryInkPulse")
        val phase by infiniteTransition.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 1200, easing = FastOutSlowInEasing),
                repeatMode = RepeatMode.Reverse,
            ),
            label = "dryPulsePhase",
        )
        phase
    } else {
        0f
    }

    // Active expanding ripples inside the ink pool
    val ripples = remember { mutableStateListOf<InkRippleInstance>() }
    LaunchedEffect(rippleNonce) {
        if (rippleNonce <= 0L) return@LaunchedEffect
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        val instance = InkRippleInstance(id = rippleNonce)
        ripples.add(instance)
        launch {
            instance.progress.animateTo(
                targetValue = 1f,
                animationSpec = tween(durationMillis = 900, easing = FastOutSlowInEasing),
            )
            ripples.remove(instance)
        }
    }

    val ringOuterSize = stoneSize + 14.dp

    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(ringOuterSize)
                .scale(pressScale)
                .testTag("inkstone_button")
                .semantics {
                    role = Role.Button
                    contentDescription = inkstoneDesc
                    stateDescription = levelLabel
                }
                .pointerInput(Unit) {
                    awaitEachGesture {
                        val down = awaitFirstDown(requireUnconsumed = false)
                        down.consume()
                        onDipChange(true)
                        try {
                            waitForUpOrCancellation()
                        } finally {
                            onDipChange(false)
                        }
                    }
                },
        ) {
            Canvas(modifier = Modifier.size(ringOuterSize)) {
                val center = Offset(size.width * 0.5f, size.height * 0.5f)
                val stoneRadius = stoneSize.toPx() * 0.5f
                val ringRadius = stoneRadius + 5.dp.toPx()
                val poolRadius = stoneRadius * 0.69f

                // 1. Dry-ink subtle celadon breathing halo
                if (isDryWarning) {
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(
                                Celadon.copy(alpha = 0.55f * dryPulsePhase),
                                Color.Transparent,
                            ),
                            center = center,
                            radius = ringRadius + 10.dp.toPx(),
                        ),
                        radius = ringRadius + 10.dp.toPx(),
                        center = center,
                    )
                }

                // 2. Soft grounding shadow under inkstone
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            InkDeep.copy(alpha = 0.24f),
                            InkDeep.copy(alpha = 0.08f),
                            Color.Transparent,
                        ),
                        center = Offset(center.x, center.y + 4.dp.toPx()),
                        radius = stoneRadius * 1.18f,
                    ),
                    radius = stoneRadius * 1.18f,
                    center = Offset(center.x, center.y + 4.dp.toPx()),
                )

                // 3. Outer saturation ring track
                val trackStroke = 1.8.dp.toPx()
                drawCircle(
                    color = InkDeep.copy(alpha = 0.09f),
                    radius = ringRadius,
                    center = center,
                    style = Stroke(width = trackStroke),
                )

                // 4. Active saturation progress arc
                val sweepAngle = 360f * inkLoad.coerceIn(0f, 1f)
                drawArc(
                    color = ringColor,
                    startAngle = -90f,
                    sweepAngle = sweepAngle,
                    useCenter = false,
                    topLeft = Offset(center.x - ringRadius, center.y - ringRadius),
                    size = Size(ringRadius * 2f, ringRadius * 2f),
                    style = Stroke(width = 2.6.dp.toPx(), cap = StrokeCap.Round),
                )

                // 5. Tactile dark slate inkstone body
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(InkstoneHighlight, InkstoneMid, InkstoneDeep),
                        center = Offset(
                            center.x - stoneRadius * 0.28f,
                            center.y - stoneRadius * 0.32f,
                        ),
                        radius = stoneRadius * 1.35f,
                    ),
                    radius = stoneRadius,
                    center = center,
                )

                // Subtle top bevel rim
                drawCircle(
                    color = Color.White.copy(alpha = 0.07f),
                    radius = stoneRadius - 1.dp.toPx(),
                    center = center,
                    style = Stroke(width = 1.dp.toPx()),
                )

                // 6. Recessed glossy ink pool
                val poolColors = if (isDipping) {
                    listOf(Color(0xFF31302D), Color(0xFF191816), InkPoolDeep)
                } else {
                    listOf(InkPoolHighlight, InkPoolMid, InkPoolDeep)
                }
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = poolColors,
                        center = Offset(
                            center.x - poolRadius * 0.16f,
                            center.y - poolRadius * 0.22f,
                        ),
                        radius = poolRadius * 1.2f,
                    ),
                    radius = poolRadius,
                    center = center,
                )

                // Inner rim depth shadow
                drawCircle(
                    color = Color.Black.copy(alpha = 0.45f),
                    radius = poolRadius,
                    center = center,
                    style = Stroke(width = 1.6.dp.toPx()),
                )

                // 7. Subtle specular liquid sheen
                rotate(degrees = -25f, pivot = center) {
                    drawOval(
                        color = Color.White.copy(alpha = sheenAlpha),
                        topLeft = Offset(
                            center.x - poolRadius * 0.56f,
                            center.y - poolRadius * 0.52f,
                        ),
                        size = Size(poolRadius * 0.66f, poolRadius * 0.30f),
                    )
                }

                // 8. Expanding celadon soak ripples inside the pool
                ripples.forEach { ripple ->
                    val p = ripple.progress.value
                    val r = poolRadius * (0.24f + p * 0.88f)
                    val alpha = (1f - p) * 0.68f
                    if (alpha > 0.01f) {
                        drawCircle(
                            color = Celadon.copy(alpha = alpha),
                            radius = r.coerceAtMost(poolRadius * 0.98f),
                            center = center,
                            style = Stroke(width = 1.3.dp.toPx()),
                        )
                    }
                }
            }
        }

        Text(
            text = levelLabel,
            style = MaterialTheme.typography.labelSmall,
            color = if (isDryWarning) Vermilion.copy(alpha = 0.85f) else InkDeep.copy(alpha = 0.55f),
        )
    }
}
