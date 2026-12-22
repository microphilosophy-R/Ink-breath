import { clamp, lerp, type Sample } from './model.ts'

export type Direction = -1 | 0 | 1
const fullTravel = 2000 // milliseconds of held input for full compression
const tapTime = 60 // a quick tap advances one small, repeatable step

// The first pass records the tempo, including rests. Stretch a quick gesture
// as a whole so that a finger has time to change pressure on a short stroke.
export function timePath(path: Sample[]) {
  const origin = path[0].t
  const duration = path.at(-1)!.t - origin
  const playTime = clamp(duration, 3600, 10000)
  if (path.length === 1) return [{ ...path[0], t: 0 }, { ...path[0], t: playTime }]
  return path.map((point, i) => ({
    ...point, t: playTime * (duration ? (point.t - origin) / duration : i / (path.length - 1))
  }))
}

// Merge the recorded corners with a fixed clock and the exact press/release
// instants. A dropped animation frame cannot change the pressure curve.
export class PressureRun {
  readonly samples: Sample[]
  readonly path: Sample[]
  readonly duration: number
  next = 1
  private tick = 12
  private changedAt = 0
  private base: number
  private heldAt = 0
  private direction?: Direction

  constructor(path: Sample[], initial: number) {
    this.path = timePath(path)
    this.duration = this.path.at(-1)!.t
    this.base = initial
    this.samples = [{ ...this.path[0], load: initial }]
  }

  get last() { return this.samples.at(-1)! }
  get done() { return this.last.load === 0 || this.last.t >= this.duration }

  // Zero is intentional, constant-pressure movement. Undefined freezes both
  // clocks, so taking time to think doesn't add a dwell to the recorded ink.
  control(now: number, direction?: Direction) {
    if (this.done || this.direction === direction) return
    this.sampleUntil(now, true)
    this.heldAt = now
    this.changedAt = this.last.t
    this.base = this.last.load!
    this.direction = direction
  }

  advance(now: number) { this.sampleUntil(now, false) }

  private sampleUntil(now: number, releasing: boolean) {
    const direction = this.direction
    if (this.done || direction === undefined) return
    const elapsed = this.changedAt + Math.max(releasing ? tapTime : 0, now - this.heldAt)
    const limit = direction < 0 ? this.changedAt + this.base * fullTravel : this.duration
    const end = Math.min(this.duration, limit, Math.max(this.last.t, elapsed))
    while (this.next < this.path.length) {
      const a = this.path[this.next - 1], b = this.path[this.next]
      const t = Math.min(b.t, this.tick, limit, releasing ? end : Infinity)
      if (t > end) break
      const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1
      const load = direction < 0 && t >= limit ? 0 : clamp(this.base + direction * (t - this.changedAt) / fullTravel)
      if (t > this.last.t || b.t === a.t) {
        this.samples.push({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), t, load })
      }
      if (t === b.t) this.next++
      if (t === this.tick) this.tick += 12
      if (this.done || (releasing && t === end)) break
    }
  }
}
