package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.InkStudioUiState
import com.example.ui.SurfaceMode
import com.example.ui.theme.Celadon
import com.example.ui.theme.CormorantFontFamily
import com.example.ui.theme.InkDeep
import com.example.ui.theme.PaperBase
import com.example.ui.theme.PaperIvory
import com.example.ui.theme.Vermilion
import com.example.ui.theme.WashiActivePill
import com.example.ui.theme.WashiBorder
import com.example.ui.theme.WashiGlass

/**
 * Full floating ritual UI overlay for Ink & Breath.
 * Respects system safe insets, fades softly while actively writing,
 * and maintains >= 48dp accessible touch targets on every interactive control.
 */
@Composable
fun RitualOverlayControls(
    uiState: InkStudioUiState,
    isWideLayout: Boolean,
    onToggleSound: () -> Unit,
    onToggleSealMode: () -> Unit,
    onCycleSealChar: () -> Unit,
    onSelectSurfaceMode: (SurfaceMode) -> Unit,
    onFreshSheet: () -> Unit,
    onSaveArtwork: () -> Unit,
    onDipChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
) {
    // Non-inkstone chrome gently recedes while writing; inkstone stays softly present
    val chromeAlpha by animateFloatAsState(
        targetValue = if (uiState.isWriting) 0.16f else 1f,
        animationSpec = tween(durationMillis = 550),
        label = "ritualChromeAlpha",
    )
    val inkstoneAlpha by animateFloatAsState(
        targetValue = if (uiState.isWriting) 0.85f else 1f,
        animationSpec = tween(durationMillis = 450),
        label = "inkstoneAlpha",
    )
    val washOverlayAlpha by animateFloatAsState(
        targetValue = if (uiState.isWashingSheet) 0.94f else 0f,
        animationSpec = tween(durationMillis = 480),
        label = "washOverlayAlpha",
    )

    val horizontalEdge = if (isWideLayout) 28.dp else 16.dp
    val topEdge = if (isWideLayout) 22.dp else 12.dp
    val bottomEdge = if (isWideLayout) 24.dp else 14.dp

    Box(modifier = modifier.fillMaxSize()) {
        // 1. Soft wash veil during Fresh Sheet transition
        if (washOverlayAlpha > 0.005f) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(PaperBase.copy(alpha = washOverlayAlpha)),
            )
        }

        // 2. Whisper-quiet onboarding hint (fades out gracefully after first stroke)
        AnimatedVisibility(
            visible = !uiState.hasDrawnOnce,
            exit = fadeOut(animationSpec = tween(durationMillis = 1000)),
            modifier = Modifier.align(Alignment.Center),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier
                    .padding(horizontal = 28.dp)
                    .widthIn(max = 520.dp),
            ) {
                Text(
                    text = stringResource(R.string.onboarding_zh),
                    style = MaterialTheme.typography.headlineSmall.copy(
                        fontSize = if (isWideLayout) 24.sp else 19.sp,
                        letterSpacing = if (isWideLayout) 6.sp else 4.sp,
                    ),
                    color = InkDeep.copy(alpha = 0.44f),
                    textAlign = TextAlign.Center,
                )
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = stringResource(R.string.onboarding_en),
                    style = MaterialTheme.typography.bodyMedium.copy(
                        fontFamily = CormorantFontFamily,
                        fontStyle = FontStyle.Italic,
                        fontSize = if (isWideLayout) 16.sp else 14.sp,
                        letterSpacing = 1.4.sp,
                    ),
                    color = InkDeep.copy(alpha = 0.36f),
                    textAlign = TextAlign.Center,
                )
            }
        }

        // 3. Top-Left Minimal Brand Mark
        Row(
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .align(Alignment.TopStart)
                .statusBarsPadding()
                .padding(start = horizontalEdge, top = topEdge + 10.dp)
                .alpha(chromeAlpha),
        ) {
            Text(
                text = stringResource(R.string.brand_zh),
                style = MaterialTheme.typography.titleMedium,
                color = InkDeep.copy(alpha = 0.68f),
            )
            Text(
                text = stringResource(R.string.brand_en),
                style = MaterialTheme.typography.labelMedium,
                color = InkDeep.copy(alpha = 0.36f),
                modifier = Modifier.padding(bottom = 2.dp),
            )
        }

        // 4. Top-Right Ritual Controls: Ambient Sound & Vermilion Seal Stamp
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .align(Alignment.TopEnd)
                .statusBarsPadding()
                .padding(end = horizontalEdge, top = topEdge)
                .alpha(chromeAlpha),
        ) {
            SoundTogglePill(
                soundEnabled = uiState.soundEnabled,
                enabled = !uiState.isWriting,
                onClick = onToggleSound,
            )
            SealToggleButton(
                sealMode = uiState.sealMode,
                sealChar = uiState.currentSealChar,
                enabled = !uiState.isWriting,
                onClick = onToggleSealMode,
                onLongClick = onCycleSealChar,
            )
        }

        // 5. Floating Seal Mode Hint or Save Confirmation Notice
        val floatingNotice = uiState.statusNotice
            ?: if (uiState.sealMode) stringResource(R.string.seal_hint) else null
        val isSealNotice = uiState.statusNotice == null && uiState.sealMode

        AnimatedVisibility(
            visible = floatingNotice != null && !uiState.isWriting,
            enter = fadeIn(tween(260)) + scaleIn(initialScale = 0.96f, animationSpec = tween(260)),
            exit = fadeOut(tween(240)) + scaleOut(targetScale = 0.96f, animationSpec = tween(240)),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = bottomEdge + 92.dp, start = 20.dp, end = 20.dp),
        ) {
            floatingNotice?.let { noticeText ->
                Surface(
                    shape = RoundedCornerShape(50),
                    color = WashiGlass,
                    border = BorderStroke(
                        width = 1.dp,
                        color = if (isSealNotice) Vermilion.copy(alpha = 0.28f) else WashiBorder,
                    ),
                    shadowElevation = 2.dp,
                ) {
                    Text(
                        text = noticeText,
                        style = MaterialTheme.typography.labelLarge,
                        color = if (isSealNotice) Vermilion else InkDeep.copy(alpha = 0.78f),
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
            }
        }

        // 6. Bottom-Left Surface Mode Switcher + Xuan Paper Actions
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .align(Alignment.BottomStart)
                .navigationBarsPadding()
                .padding(start = horizontalEdge, bottom = bottomEdge)
                .alpha(chromeAlpha),
        ) {
            SurfaceModePill(
                currentMode = uiState.surfaceMode,
                showEnglishSubtitle = isWideLayout,
                enabled = !uiState.isWriting,
                onSelectMode = onSelectSurfaceMode,
            )

            AnimatedVisibility(
                visible = uiState.surfaceMode == SurfaceMode.XUAN_PAPER,
                enter = fadeIn(tween(240)),
                exit = fadeOut(tween(180)),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FreshSheetButton(
                        showEnglishSubtitle = isWideLayout,
                        enabled = !uiState.isWriting && !uiState.isWashingSheet,
                        onClick = onFreshSheet,
                    )
                    SaveArtworkButton(
                        enabled = !uiState.isWriting && !uiState.isWashingSheet,
                        onClick = onSaveArtwork,
                    )
                }
            }
        }

        // 7. Bottom-Right Tactile Inkstone (砚台)
        InkstoneControl(
            inkLoad = uiState.inkLoad,
            inkLevelStage = uiState.inkLevelStage,
            isDipping = uiState.isDipping,
            isDryWarning = uiState.isDryWarning,
            rippleNonce = uiState.rippleNonce,
            onDipChange = onDipChange,
            stoneSize = if (isWideLayout) 82.dp else 68.dp,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .navigationBarsPadding()
                .padding(end = horizontalEdge, bottom = bottomEdge - 2.dp)
                .alpha(inkstoneAlpha),
        )
    }
}

@Composable
private fun SoundTogglePill(
    soundEnabled: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    val dotColor by animateColorAsState(
        targetValue = if (soundEnabled) Celadon else InkDeep.copy(alpha = 0.22f),
        animationSpec = tween(240),
        label = "soundDotColor",
    )
    val desc = stringResource(R.string.sound_toggle_desc)

    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(50),
        color = WashiGlass,
        border = BorderStroke(1.dp, WashiBorder),
        shadowElevation = 2.dp,
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .testTag("sound_toggle_button")
            .semantics { contentDescription = desc },
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            modifier = Modifier
                .heightIn(min = 40.dp)
                .padding(horizontal = 14.dp, vertical = 8.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(dotColor),
            )
            Text(
                text = if (soundEnabled) stringResource(R.string.sound_on) else stringResource(R.string.sound_off),
                style = MaterialTheme.typography.labelLarge,
                color = InkDeep.copy(alpha = 0.72f),
            )
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun SealToggleButton(
    sealMode: Boolean,
    sealChar: String,
    enabled: Boolean,
    onClick: () -> Unit,
    onLongClick: () -> Unit,
) {
    val haptic = LocalHapticFeedback.current
    val desc = stringResource(R.string.seal_toggle_desc)
    val bgColor by animateColorAsState(
        targetValue = if (sealMode) Vermilion else WashiGlass,
        animationSpec = tween(220),
        label = "sealBgColor",
    )
    val fgColor by animateColorAsState(
        targetValue = if (sealMode) PaperIvory else Vermilion,
        animationSpec = tween(220),
        label = "sealFgColor",
    )

    Box(
        contentAlignment = Alignment.Center,
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .size(42.dp)
            .clip(CircleShape)
            .background(bgColor)
            .border(
                width = 1.dp,
                color = if (sealMode) Vermilion else Vermilion.copy(alpha = 0.34f),
                shape = CircleShape,
            )
            .testTag("seal_toggle_button")
            .semantics {
                role = Role.Button
                contentDescription = desc
                selected = sealMode
            }
            .combinedClickable(
                enabled = enabled,
                onClick = onClick,
                onLongClick = {
                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                    onLongClick()
                },
            ),
    ) {
        Text(
            text = if (sealMode) sealChar else stringResource(R.string.seal_glyph),
            style = MaterialTheme.typography.labelLarge.copy(
                fontSize = 15.sp,
                fontWeight = FontWeight.Medium,
            ),
            color = fgColor,
        )
    }
}

@Composable
private fun SurfaceModePill(
    currentMode: SurfaceMode,
    showEnglishSubtitle: Boolean,
    enabled: Boolean,
    onSelectMode: (SurfaceMode) -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(50),
        color = WashiGlass,
        border = BorderStroke(1.dp, WashiBorder),
        shadowElevation = 2.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            modifier = Modifier.padding(4.dp),
        ) {
            ModeSegment(
                zhLabel = stringResource(R.string.mode_water_zh),
                enLabel = if (showEnglishSubtitle) stringResource(R.string.mode_water_en) else null,
                selected = currentMode == SurfaceMode.WATER_CLOTH,
                enabled = enabled,
                tag = "mode_water_button",
                onClick = { onSelectMode(SurfaceMode.WATER_CLOTH) },
            )
            ModeSegment(
                zhLabel = stringResource(R.string.mode_paper_zh),
                enLabel = if (showEnglishSubtitle) stringResource(R.string.mode_paper_en) else null,
                selected = currentMode == SurfaceMode.XUAN_PAPER,
                enabled = enabled,
                tag = "mode_paper_button",
                onClick = { onSelectMode(SurfaceMode.XUAN_PAPER) },
            )
        }
    }
}

@Composable
private fun ModeSegment(
    zhLabel: String,
    enLabel: String?,
    selected: Boolean,
    enabled: Boolean,
    tag: String,
    onClick: () -> Unit,
) {
    val bg by animateColorAsState(
        targetValue = if (selected) WashiActivePill else Color.Transparent,
        animationSpec = tween(200),
        label = "modeSegmentBg",
    )
    val contentColor by animateColorAsState(
        targetValue = if (selected) InkDeep else InkDeep.copy(alpha = 0.50f),
        animationSpec = tween(200),
        label = "modeSegmentText",
    )

    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(50),
        color = bg,
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .testTag(tag)
            .semantics { this.selected = selected },
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            modifier = Modifier
                .heightIn(min = 40.dp)
                .padding(horizontal = if (enLabel != null) 12.dp else 10.dp, vertical = 6.dp),
        ) {
            Text(
                text = zhLabel,
                style = MaterialTheme.typography.labelLarge,
                color = contentColor,
            )
            if (enLabel != null) {
                Text(
                    text = enLabel,
                    style = MaterialTheme.typography.labelMedium.copy(letterSpacing = 0.8.sp),
                    color = contentColor.copy(alpha = 0.72f),
                )
            }
        }
    }
}

@Composable
private fun FreshSheetButton(
    showEnglishSubtitle: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    val desc = stringResource(R.string.fresh_sheet_desc)
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(50),
        color = WashiGlass,
        border = BorderStroke(1.dp, WashiBorder),
        shadowElevation = 2.dp,
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .testTag("fresh_sheet_button")
            .semantics { contentDescription = desc },
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            modifier = Modifier
                .heightIn(min = 40.dp)
                .padding(horizontal = if (showEnglishSubtitle) 13.dp else 10.dp, vertical = 6.dp),
        ) {
            Text(
                text = stringResource(R.string.fresh_sheet_zh),
                style = MaterialTheme.typography.labelLarge,
                color = InkDeep.copy(alpha = 0.68f),
            )
            if (showEnglishSubtitle) {
                Text(
                    text = stringResource(R.string.fresh_sheet_en),
                    style = MaterialTheme.typography.labelMedium.copy(letterSpacing = 0.8.sp),
                    color = InkDeep.copy(alpha = 0.48f),
                )
            }
        }
    }
}

@Composable
private fun SaveArtworkButton(
    enabled: Boolean,
    onClick: () -> Unit,
) {
    val desc = stringResource(R.string.save_artwork_desc)
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = CircleShape,
        color = WashiGlass,
        border = BorderStroke(1.dp, WashiBorder),
        shadowElevation = 2.dp,
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .testTag("save_artwork_button")
            .semantics { contentDescription = desc },
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier.size(40.dp),
        ) {
            Icon(
                imageVector = Icons.Outlined.Download,
                contentDescription = null,
                tint = InkDeep.copy(alpha = 0.68f),
                modifier = Modifier.size(18.dp),
            )
        }
    }
}
