package com.example.audio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

/**
 * Procedural real-time audio synthesizer for Ink & Breath.
 *
 * Uses single-owner coroutine lifecycle for AudioTrack creation, non-blocking writes,
 * and release so concurrent pause/release calls can never race with native audio writes.
 */
class InkAudioEngine {

    private val sampleRate = 22050
    private val chunkSize = 512

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var synthJob: Job? = null

    private val isRunning = AtomicBoolean(false)
    private val sealTrigger = AtomicBoolean(false)

    @Volatile
    private var soundEnabled: Boolean = true

    @Volatile
    private var targetBrushGain: Float = 0f

    @Volatile
    private var targetBrushFreq: Float = 600f

    @Volatile
    private var targetBrushQ: Float = 1.2f

    @Volatile
    private var targetSoakGain: Float = 0f

    @Volatile
    private var targetSoakFilterFreq: Float = 320f

    @Volatile
    private var targetSoakOscFreq: Float = 180f

    @Volatile
    private var targetSoakOscGain: Float = 0f

    fun setSoundEnabled(enabled: Boolean) {
        soundEnabled = enabled
        if (!enabled) {
            targetBrushGain = 0f
            targetSoakGain = 0f
            targetSoakOscGain = 0f
        }
    }

    fun updateBrushSound(speedDp: Float, pressure: Float, inkLoad: Float, active: Boolean) {
        if (!soundEnabled || !active || speedDp < 0.12f || pressure < 0.02f) {
            targetBrushGain = 0f
            return
        }
        val normSpeed = min(speedDp / 22f, 1f)
        val dryness = 1f - inkLoad.coerceIn(0f, 1f)

        targetBrushFreq = max(180f, 320f + normSpeed * 1300f + dryness * 920f - pressure * 140f)
        targetBrushQ = 0.85f + dryness * 0.9f
        targetBrushGain = min(
            0.28f,
            (0.025f + normSpeed * 0.16f) * (0.35f + pressure * 0.65f) * (0.7f + dryness * 0.45f),
        )
    }

    fun updateSoakSound(isDipping: Boolean, inkLoad: Float) {
        if (!soundEnabled || !isDipping || inkLoad >= 0.999f) {
            targetSoakGain = 0f
            targetSoakOscGain = 0f
            return
        }
        val load = inkLoad.coerceIn(0f, 1f)
        targetSoakFilterFreq = 260f + load * 340f
        targetSoakGain = 0.12f
        targetSoakOscFreq = 155f + load * 125f
        targetSoakOscGain = 0.048f
    }

    fun playSealSound() {
        if (!soundEnabled) return
        ensureStarted()
        sealTrigger.set(true)
    }

    fun ensureStarted() {
        if (isRunning.getAndSet(true)) return

        synthJob = scope.launch {
            val minBuf = runCatching {
                AudioTrack.getMinBufferSize(
                    sampleRate,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                )
            }.getOrDefault(-1)

            if (minBuf <= 0) {
                isRunning.set(false)
                return@launch
            }

            val track = runCatching {
                AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build(),
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sampleRate)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build(),
                    )
                    .setBufferSizeInBytes(max(minBuf, chunkSize * 4))
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build()
            }.getOrNull()

            if (track == null || track.state != AudioTrack.STATE_INITIALIZED) {
                runCatching { track?.release() }
                isRunning.set(false)
                return@launch
            }

            try {
                track.play()
                runSynthesisLoop(track)
            } catch (_: Throwable) {
                // Gracefully degrade if audio output is unavailable
            } finally {
                isRunning.set(false)
                runCatching { track.pause() }
                runCatching { track.flush() }
                runCatching { track.release() }
            }
        }
    }

    fun pause() {
        targetBrushGain = 0f
        targetSoakGain = 0f
        targetSoakOscGain = 0f
        isRunning.set(false)
        synthJob?.cancel()
        synthJob = null
    }

    fun release() {
        pause()
        scope.cancel()
    }

    private suspend fun runSynthesisLoop(track: AudioTrack) {
        val pcm = ShortArray(chunkSize)
        val rng = Random(1337)

        var b0 = 0f
        var b1 = 0f
        var b2 = 0f

        var curBrushGain = 0f
        var curBrushFreq = 600f
        var curBrushQ = 1.2f
        var curSoakGain = 0f
        var curSoakFreq = 320f
        var curSoakOscFreq = 180f
        var curSoakOscGain = 0f

        val brushFilter = BandpassBiquad(sampleRate.toFloat())
        val soakFilter = BandpassBiquad(sampleRate.toFloat())

        var soakPhase = 0.0
        var sealTime = -1f
        var sealPhase = 0.0
        val invSampleRate = 1f / sampleRate.toFloat()

        while (isRunning.get() && scope.isActive) {
            if (sealTrigger.getAndSet(false)) {
                sealTime = 0f
                sealPhase = 0.0
            }

            curBrushFreq += (targetBrushFreq - curBrushFreq) * 0.25f
            curBrushQ += (targetBrushQ - curBrushQ) * 0.25f
            curSoakFreq += (targetSoakFilterFreq - curSoakFreq) * 0.22f
            curSoakOscFreq += (targetSoakOscFreq - curSoakOscFreq) * 0.22f

            brushFilter.configure(curBrushFreq, curBrushQ)
            soakFilter.configure(curSoakFreq, 3.2f)

            val dstBrushGain = targetBrushGain
            val dstSoakGain = targetSoakGain
            val dstSoakOscGain = targetSoakOscGain

            val allSilent = dstBrushGain < 0.0002f &&
                dstSoakGain < 0.0002f &&
                dstSoakOscGain < 0.0002f &&
                curBrushGain < 0.0002f &&
                curSoakGain < 0.0002f &&
                curSoakOscGain < 0.0002f &&
                sealTime < 0f

            if (allSilent) {
                delay(24L)
                continue
            }

            for (i in 0 until chunkSize) {
                curBrushGain += (dstBrushGain - curBrushGain) * 0.0045f
                curSoakGain += (dstSoakGain - curSoakGain) * 0.0035f
                curSoakOscGain += (dstSoakOscGain - curSoakOscGain) * 0.0035f

                val white = rng.nextFloat() * 2f - 1f
                b0 = 0.997f * b0 + white * 0.029f
                b1 = 0.985f * b1 + white * 0.032f
                b2 = 0.950f * b2 + white * 0.048f
                val pink = (b0 + b1 + b2 + white * 0.18f) * 0.45f

                var sample = 0f

                if (curBrushGain > 0.0002f) {
                    sample += brushFilter.process(pink) * curBrushGain
                }

                if (curSoakGain > 0.0002f || curSoakOscGain > 0.0002f) {
                    sample += soakFilter.process(pink) * curSoakGain
                    soakPhase += 2.0 * PI * curSoakOscFreq * invSampleRate
                    if (soakPhase > 2.0 * PI) soakPhase -= 2.0 * PI
                    sample += sin(soakPhase).toFloat() * curSoakOscGain
                }

                if (sealTime >= 0f) {
                    val t = sealTime
                    if (t < 0.22f) {
                        val freq = 190f * (95f / 190f).pow((t / 0.14f).coerceIn(0f, 1f))
                        sealPhase += 2.0 * PI * freq * invSampleRate
                        val env = if (t < 0.015f) {
                            t / 0.015f
                        } else {
                            exp(-((t - 0.015f) / 0.045f))
                        }
                        sample += sin(sealPhase).toFloat() * env * 0.18f
                        sealTime += invSampleRate
                    } else {
                        sealTime = -1f
                    }
                }

                val clamped = (sample * 32767f).toInt().coerceIn(-32767, 32767)
                pcm[i] = clamped.toShort()
            }

            var offset = 0
            while (offset < pcm.size && isRunning.get() && scope.isActive) {
                val written = track.write(
                    pcm,
                    offset,
                    pcm.size - offset,
                    AudioTrack.WRITE_NON_BLOCKING,
                )
                when {
                    written > 0 -> offset += written
                    written == 0 -> delay(8L)
                    else -> return
                }
            }
        }
    }

    private class BandpassBiquad(private val sampleRate: Float) {
        private var b0 = 0f
        private var b2 = 0f
        private var a1 = 0f
        private var a2 = 0f

        private var x1 = 0f
        private var x2 = 0f
        private var y1 = 0f
        private var y2 = 0f

        fun configure(freqHz: Float, q: Float) {
            val f = freqHz.coerceIn(80f, sampleRate * 0.42f)
            val safeQ = q.coerceIn(0.4f, 8f)
            val w0 = 2.0 * PI * f / sampleRate
            val sinW0 = sin(w0)
            val cosW0 = cos(w0)
            val alpha = sinW0 / (2.0 * safeQ)
            val a0 = 1.0 + alpha

            b0 = (alpha / a0).toFloat()
            b2 = (-alpha / a0).toFloat()
            a1 = ((-2.0 * cosW0) / a0).toFloat()
            a2 = ((1.0 - alpha) / a0).toFloat()
        }

        fun process(input: Float): Float {
            val out = b0 * input + b2 * x2 - a1 * y1 - a2 * y2
            x2 = x1
            x1 = input
            y2 = y1
            y1 = out
            return out
        }
    }
}
