package com.example.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class SurfaceMode {
    WATER_CLOTH,
    XUAN_PAPER,
}

enum class InkLevelStage {
    LOW,
    HALF,
    FULL,
}

data class InkStudioUiState(
    val surfaceMode: SurfaceMode = SurfaceMode.WATER_CLOTH,
    val soundEnabled: Boolean = true,
    val sealMode: Boolean = false,
    val sealCharIndex: Int = 0,
    val inkLoad: Float = 0.72f,
    val isDippingPointer: Boolean = false,
    val isDippingKey: Boolean = false,
    val isWriting: Boolean = false,
    val hasDrawnOnce: Boolean = false,
    val isWashingSheet: Boolean = false,
    val rippleNonce: Long = 0L,
    val statusNotice: String? = null,
) {
    val isDipping: Boolean
        get() = isDippingPointer || isDippingKey

    val inkLevelStage: InkLevelStage
        get() = when {
            inkLoad < 0.40f -> InkLevelStage.LOW
            inkLoad < 0.75f -> InkLevelStage.HALF
            else -> InkLevelStage.FULL
        }

    val isDryWarning: Boolean
        get() = inkLoad < 0.18f && !isDipping

    val currentSealChar: String
        get() = SEAL_CHARACTERS[sealCharIndex % SEAL_CHARACTERS.size]

    companion object {
        val SEAL_CHARACTERS = listOf("静", "墨", "禅", "韵", "心")
    }
}

class InkStudioViewModel : ViewModel() {

    private val _uiState = MutableStateFlow(InkStudioUiState())
    val uiState: StateFlow<InkStudioUiState> = _uiState.asStateFlow()

    private var dipRippleTimer: Float = 0f

    fun dismissOnboarding() {
        if (!_uiState.value.hasDrawnOnce) {
            _uiState.update { it.copy(hasDrawnOnce = true) }
        }
    }

    fun setWriting(writing: Boolean) {
        if (_uiState.value.isWriting != writing) {
            _uiState.update { it.copy(isWriting = writing) }
        }
    }

    fun setSurfaceMode(mode: SurfaceMode) {
        _uiState.update { it.copy(surfaceMode = mode) }
    }

    fun toggleSound() {
        _uiState.update { it.copy(soundEnabled = !it.soundEnabled) }
    }

    fun setSealMode(enabled: Boolean) {
        _uiState.update { it.copy(sealMode = enabled) }
    }

    fun toggleSealMode() {
        _uiState.update { it.copy(sealMode = !it.sealMode) }
    }

    fun consumeSealCharacter(): String {
        val current = _uiState.value.currentSealChar
        _uiState.update {
            it.copy(
                sealMode = false,
                sealCharIndex = (it.sealCharIndex + 1) % InkStudioUiState.SEAL_CHARACTERS.size,
            )
        }
        return current
    }

    fun cycleSealCharacter() {
        _uiState.update {
            it.copy(
                sealMode = true,
                sealCharIndex = (it.sealCharIndex + 1) % InkStudioUiState.SEAL_CHARACTERS.size,
            )
        }
    }

    fun setDippingPointer(dipping: Boolean) {
        val wasDipping = _uiState.value.isDipping
        _uiState.update {
            val triggerRipple = dipping && !wasDipping
            it.copy(
                isDippingPointer = dipping,
                rippleNonce = if (triggerRipple) it.rippleNonce + 1L else it.rippleNonce,
            )
        }
        if (dipping && !wasDipping) {
            dipRippleTimer = 0f
        }
    }

    fun setDippingKey(dipping: Boolean) {
        val wasDipping = _uiState.value.isDipping
        _uiState.update {
            val triggerRipple = dipping && !wasDipping
            it.copy(
                isDippingKey = dipping,
                rippleNonce = if (triggerRipple) it.rippleNonce + 1L else it.rippleNonce,
            )
        }
        if (dipping && !wasDipping) {
            dipRippleTimer = 0f
        }
    }

    fun syncInkLoad(newLoad: Float) {
        val clamped = newLoad.coerceIn(0.02f, 1.0f)
        if (kotlin.math.abs(_uiState.value.inkLoad - clamped) > 0.002f) {
            _uiState.update { it.copy(inkLoad = clamped) }
        }
    }

    /**
     * Advances gradual ink soaking (~2.2s from 0% to 100%) and returns the updated ink load
     * plus whether a new ripple pulse occurred.
     */
    fun advanceSoaking(dtSec: Float, currentLoad: Float): Pair<Float, Boolean> {
        val state = _uiState.value
        if (!state.isDipping || currentLoad >= 1.0f) {
            return currentLoad to false
        }
        val nextLoad = (currentLoad + dtSec / 2.2f).coerceAtMost(1.0f)
        var spawnedRipple = false
        dipRippleTimer += dtSec
        if (dipRippleTimer >= 0.48f) {
            dipRippleTimer = 0f
            spawnedRipple = true
        }
        _uiState.update {
            it.copy(
                inkLoad = nextLoad,
                rippleNonce = if (spawnedRipple) it.rippleNonce + 1L else it.rippleNonce,
            )
        }
        return nextLoad to spawnedRipple
    }

    fun triggerFreshSheetWash(onClearCanvas: () -> Unit) {
        if (_uiState.value.isWashingSheet) return
        viewModelScope.launch {
            _uiState.update { it.copy(isWashingSheet = true) }
            delay(420L)
            onClearCanvas()
            _uiState.update { it.copy(isWashingSheet = false) }
        }
    }

    fun showStatusNotice(message: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(statusNotice = message) }
            delay(2200L)
            _uiState.update { state ->
                if (state.statusNotice == message) state.copy(statusNotice = null) else state
            }
        }
    }
}
