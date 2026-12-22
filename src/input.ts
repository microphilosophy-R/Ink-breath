import { sample, type Sample } from './brush.ts'

export type Callbacks = {
  hover?: (e: PointerEvent) => void
  start: (point: Sample) => boolean
  preview: (points: Sample[], dwell?: Sample) => void
  finish: (points: Sample[], interrupted: boolean) => void
}

// Only one pointer can own the brush across the desk and comparison sheets.
let owner: number | undefined
// During the pressure pass the pointer is free to operate the buttons,
// but the current sheet must stay with the stroke until it is resolved.
let reserved = false
export function reserveBrush(value: boolean) { reserved = value }
export function writing() { return owner !== undefined || reserved }

export function listen(canvas: HTMLCanvasElement, callbacks: Callbacks) {
  let samples: Sample[] = []
  let frame = 0
  let previewed = 0
  let bounds: DOMRect

  function preview(now: number) {
    frame = 0
    const last = samples.at(-1)!
    const idle = now - last.t
    // The release event records actual elapsed time. Keep display ticks
    // out of the recording so playback is independent of refresh rate.
    // A high-refresh display can present the same pointer sample twice.
    // Keep the clock running for dwell without repainting identical input.
    if (samples.length !== previewed || idle > 38) {
      previewed = samples.length
      callbacks.preview(samples, idle > 38 ? { ...last, t: now } : undefined)
    }
    if (idle < 310) frame = requestAnimationFrame(preview)
  }

  function append(e: PointerEvent) {
    const last = samples.at(-1)!
    const point = sample(e, bounds, last)
    if (point.t !== last.t || point.x !== last.x || point.y !== last.y) samples.push(point)
  }

  function finish(interrupted = false) {
    if (!samples.length) return
    cancelAnimationFrame(frame)
    frame = 0
    const completed = samples
    samples = []
    owner = undefined
    callbacks.finish(completed, interrupted)
  }

  // Cancellation events need not carry the pointer's real coordinates.
  // Preserve the time spent resting at its last known position for replay.
  function interrupt() {
    const last = samples.at(-1)
    if (!last) return
    const t = performance.now()
    if (t > last.t + 38) samples.push({ ...last, t })
    finish(true)
  }

  canvas.addEventListener('pointerdown', e => {
    if (writing() || !e.isPrimary || e.button !== 0) return
    e.preventDefault()
    bounds = canvas.getBoundingClientRect()
    const point = sample(e, bounds)
    if (!callbacks.start(point)) return
    owner = e.pointerId
    canvas.setPointerCapture(owner)
    samples = [point]
    previewed = 0
    frame = requestAnimationFrame(preview)
  })

  canvas.addEventListener('pointermove', e => {
    if (!samples.length || e.pointerId !== owner) return
    for (const coalesced of e.getCoalescedEvents?.() ?? []) append(coalesced)
    append(e)
    if (!frame) frame = requestAnimationFrame(preview)
  })

  canvas.addEventListener('pointerup', e => {
    if (!samples.length || e.pointerId !== owner) return
    append(e)
    finish()
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') callbacks.hover?.(e)
  })

  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, e => {
      if (e.pointerId === owner) interrupt()
    })
  }
  window.addEventListener('blur', interrupt)
  window.addEventListener('resize', interrupt)
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt() })
}
