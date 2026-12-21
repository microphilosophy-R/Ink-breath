function createVoices(ctx: AudioContext) {
  const output = ctx.createGain()
  output.connect(ctx.destination)

  // Share two seconds of softly colored noise between the paper and inkstone.
  const noise = ctx.createBufferSource()
  noise.buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const samples = noise.buffer.getChannelData(0)
  let bass = 0, mid = 0, treble = 0
  for (let i = 0; i < samples.length; i++) {
    const white = Math.random() * 2 - 1
    bass = 0.997 * bass + 0.029 * white
    mid = 0.985 * mid + 0.032 * white
    treble = 0.95 * treble + 0.048 * white
    samples[i] = (bass + mid + treble + white * 0.18) * 0.45
  }
  noise.loop = true

  function volume(source: AudioNode) {
    const node = ctx.createGain()
    node.gain.value = 0
    source.connect(node).connect(output)
    return node.gain
  }

  function band(frequency: number, q: number) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = q
    noise.connect(filter)
    return { filter, gain: volume(filter) }
  }

  const brush = band(600, 1.2)
  const pool = band(320, 3.2)
  const tone = ctx.createOscillator()
  tone.frequency.value = 180
  const toneGain = volume(tone)
  noise.start()
  tone.start()
  return { ctx, output, brush, pool, tone, toneGain }
}

// Each input sample extends the envelope. A motionless pointer or stalled frame
// leaves the last release scheduled on the audio clock, without a JS timer.
function envelope(gain: AudioParam, now: number, level: number) {
  gain.cancelScheduledValues(now)
  gain.setTargetAtTime(level, now, 0.025)
  if (level > 0) gain.setTargetAtTime(0, now + 0.065, 0.045)
}

export class BrushSound {
  private voices?: ReturnType<typeof createVoices>
  private on = true

  get enabled(): boolean {
    return this.on
  }

  toggle(): void {
    this.on = !this.on
    if (this.on) this.unlock()
    else {
      this.stop()
      this.stopDip()
    }
    const v = this.voices
    if (v) v.output.gain.setTargetAtTime(this.on ? 1 : 0, v.ctx.currentTime, 0.01)
  }

  unlock(): void {
    if (!this.on || typeof AudioContext === 'undefined') return
    try {
      this.voices ??= createVoices(new AudioContext())
      const { ctx } = this.voices
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    } catch {
      // A browser that blocks audio should still allow writing.
    }
  }

  stroke(speed: number, pressure: number, wetness: number): void {
    if (!this.on || !this.voices) return
    if (speed < 0.008 || pressure < 0.02) return this.stop()
    const { ctx, brush } = this.voices
    const now = ctx.currentTime
    const glide = Math.min(speed / 1.32, 1)
    const dry = 1 - wetness
    const frequency = 320 + glide * 1300 + dry * 920 - pressure * 140
    const level = (0.012 + glide * 0.08) * (0.35 + pressure * 0.65) * (0.7 + dry * 0.45)
    brush.filter.frequency.setTargetAtTime(frequency, now, 0.04)
    brush.filter.Q.setTargetAtTime(0.85 + dry * 0.9, now, 0.05)
    envelope(brush.gain, now, level)
  }

  stop(): void {
    if (this.voices) envelope(this.voices.brush.gain, this.voices.ctx.currentTime, 0)
  }

  dip(wetness: number): void {
    if (!this.on || !this.voices) return
    if (wetness >= 0.999) return this.stopDip()
    const { ctx, pool, tone, toneGain } = this.voices
    const now = ctx.currentTime
    pool.filter.frequency.setTargetAtTime(260 + wetness * 340, now, 0.06)
    tone.frequency.setTargetAtTime(155 + wetness * 125, now, 0.08)
    envelope(pool.gain, now, 0.055)
    envelope(toneGain, now, 0.019)
  }

  stopDip(): void {
    if (!this.voices) return
    const { ctx, pool, toneGain } = this.voices
    envelope(pool.gain, ctx.currentTime, 0)
    envelope(toneGain, ctx.currentTime, 0)
  }

  seal(): void {
    this.unlock()
    if (!this.on || !this.voices) return
    const { ctx, output } = this.voices
    const now = ctx.currentTime
    const tap = ctx.createOscillator()
    const level = ctx.createGain()
    tap.frequency.setValueAtTime(190, now)
    tap.frequency.exponentialRampToValueAtTime(95, now + 0.14)
    level.gain.setValueAtTime(0, now)
    level.gain.linearRampToValueAtTime(0.07, now + 0.015)
    level.gain.exponentialRampToValueAtTime(0.0001, now + 0.2)
    tap.connect(level).connect(output)
    tap.start(now)
    tap.stop(now + 0.22)
  }
}
