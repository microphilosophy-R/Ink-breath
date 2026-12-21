import { physicalTrace } from './physical.ts'
import { assist, recognize } from './calligraphy.ts'
import { applyScript } from './styleBrush.ts'
import { clamp, defaultSmoothness, defaultSpeedMix, lerp, SIDE, type Sample, type Stroke, type Tip } from './model.ts'

export * from './model.ts'

const approach = (dt: number, tau: number) => -Math.expm1(-dt / tau)
const stopTime = 150
const dotLength = 6

// The pointer may report a few stationary samples or drift slightly while
// lifting. Measure time spent within the endpoint, independent of event rate.
function restTime(points: Sample[], start: boolean) {
  const direction = start ? 1 : -1
  let i = start ? 0 : points.length - 1
  const origin = points[i]
  while (points[i + direction]) {
    const next = points[i + direction]
    const travel = Math.hypot(next.x - origin.x, next.y - origin.y)
    if (travel > 1.8) {
      // A mouse may send no events between planting the tip and making
      // the first small move. A long gap followed by a small step counts.
      if (start && travel < 12 && next.t - origin.t > stopTime + 20) return next.t - origin.t
      break
    }
    i += direction
  }
  return Math.abs(points[i].t - origin.t)
}

// Average positions at equal distances along the path. Sampling by arc
// length keeps the same degree of rounding at different event rates. The
// window narrows at either end so the contact and release stay in place.
function roundTurns(path: Tip[], reach: number) {
  if (!reach || path.length < 3) return path
  const length = path.at(-1)!.distance
  const indices = new Array<number>(8).fill(0)
  return path.map(p => {
    const span = Math.min(reach, p.distance, length - p.distance)
    if (!span) return p
    let x = p.x, y = p.y
    for (let k = 0; k < indices.length; k++) {
      const d = p.distance + span * (k < 4 ? k - 4 : k - 3) / 4
      let i = indices[k]
      while (i + 2 < path.length && path[i + 1].distance < d) i++
      indices[k] = i
      const a = path[i], b = path[i + 1]
      const t = (d - a.distance) / (b.distance - a.distance || 1)
      x += lerp(a.x, b.x, t)
      y += lerp(a.y, b.y, t)
    }
    return { ...p, x: x / 9, y: y / 9 }
  })
}

function shapeEnds(path: Tip[], { samples, size, tipStyle = 'Auto' }: Stroke, smoothness: number) {
  const length = path.at(-1)!.distance
  if (length < dotLength) return // taps and held dots keep their full contact
  const pointed = (start: boolean) => tipStyle === 'Pointed' ||
    (tipStyle === 'Auto' && restTime(samples, start) < stopTime)
  const entry = pointed(true)
  const exit = pointed(false)
  const roundness = tipStyle === 'Auto' ? smoothness ** 2 : 0

  // A long stationary release can drive the simulated force to maximum
  // over almost zero distance. Blend a mouse stop back into the moving
  // stroke so the ink settles into a shoulder instead of a separate blob.
  if (!exit || roundness > 0) {
    const span = Math.min(length * 0.4, size * 0.65)
    const base = path.findLast(p => p.distance <= length - span)!
    const end = path.at(-1)!
    const growth = tipStyle === 'Flat' ? 0.02 : 0.14
    const stop = Math.min(end.r, base.r + size * growth)
    if (end.r > base.r && stop < end.r) {
      for (let i = path.length - 1; path[i].distance > base.distance; i--) {
        const p = path[i]
        const u = (p.distance - base.distance) / (length - base.distance)
        p.r = lerp(base.r, stop, u * u * (3 - 2 * u))
      }
    }
  }

  function taper(radius: number, distance: number, span: number) {
    const u = Math.min(1, distance / span)
    const sharp = Math.min(0.06 + 0.59 * distance, lerp(0.06, radius, u * (1.5 - 0.5 * u)))
    return lerp(sharp, radius, roundness)
  }
  const head = Math.min(size * 0.62, length * 0.34)
  const tail = Math.min(size * 0.97, length * 0.55)
  for (const p of path) {
    if (entry) p.r = taper(p.r, p.distance, head)
    if (exit) p.r = taper(p.r, length - p.distance, tail)
  }
}

// All devices use the same position and time signals for width.
export function sample(e: PointerEvent, rect: DOMRect, previous?: Sample): Sample {
  return {
    x: clamp((e.clientX - rect.left) * SIDE / rect.width, -SIDE, 2 * SIDE),
    y: clamp((e.clientY - rect.top) * SIDE / rect.height, -SIDE, 2 * SIDE),
    t: Math.max(previous?.t ?? 0, e.timeStamp)
  }
}

// Reproducible from the raw recording. A transient last sample can preview
// a dwell during contact without feeding display timing into the recording.
export function simulate(stroke: Stroke, lifted = true): Tip[] {
  if (!stroke.samples.length) return []
  if (stroke.model === 'Physical') return physicalTrace(stroke, lifted)
  const path = trace(stroke, lifted)
  if (!lifted) return path
  const smoothness = clamp(stroke.smoothness ?? defaultSmoothness)
  shapeEnds(path, stroke, smoothness)
  const tips = roundTurns(path, smoothness * Math.min(48, stroke.size * .85))
  if (stroke.assistance) {
    const parts = stroke.script && stroke.studyRole ? [] : recognize(path, stroke)
    if (stroke.script) applyScript(tips, stroke, stroke.script, parts)
    else assist(tips, stroke, parts)
  }
  return tips
}

export function naturalRoute(stroke: Stroke) {
  if (!stroke.samples.length) return []
  return recognize(trace(stroke, true), stroke).map(p => p.method)
}

function trace(stroke: Stroke, lifted: boolean) {
  const { samples, size } = stroke
  const smoothness = clamp(stroke.smoothness ?? defaultSmoothness)
  const speedMix = clamp(stroke.speedMix ?? defaultSpeedMix)
  const mixDistance = clamp(size * 0.25, 1, 16)
  const first = samples[0]
  let { x, y } = first
  let load = stroke.ink
  let force = stroke.tipStyle === 'Flat' ? 0.6 : lerp(0.17, 0.52, smoothness ** 2)
  let speed = 0, distance = 0
  let absorption = 500
  let anchor = first
  let direct = 0.5
  // Mix widths on one Natural path, before shaping the ends. A tap has
  // no travel speed, so ease the blend in just beyond the dot threshold.
  const radius = () => {
    const mix = speedMix * clamp((distance - dotLength) / mixDistance)
    return 0.85 + size * 0.5 * lerp(force ** 1.12, direct, mix)
  }
  const path: Tip[] = [{ x, y, r: radius(), speed, distance, ink: load, smoothness }]

  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    const elapsed = Math.max(0.5, b.t - a.t)
    // Bound integration steps in time and space. A very long hold has
    // essentially settled after half a second and consumes no more ink.
    const dt = Math.min(elapsed, 500)
    const steps = Math.ceil(Math.max(length / 2.5, dt / 7))
    const h = dt / steps
    const motion = Math.min(4, length / elapsed)
    if (Math.hypot(b.x - anchor.x, b.y - anchor.y) > 1.2) {
      anchor = b
      absorption = 500
    }

    for (let k = 1; k <= steps; k++) {
      const f = k / steps
      speed = lerp(speed, motion, approach(h, 28))
      const response = 1 / (1 + (speed / 0.6) ** 1.55)
      direct = 0.13 + 0.78 * response
      const target = 0.105 + 0.80 * response
      // Smoothness changes the transition time, never the target width.
      const tau = target > force ? lerp(46, 106, smoothness) : lerp(22, 70, smoothness)
      force = lerp(force, target, approach(h, tau))
      const tx = lerp(a.x, b.x, f), ty = lerp(a.y, b.y, f)
      // Coarse timestamp precision can put an entire sweep in a single
      // clock tick. Never let the filtered tip fall far behind the pointer.
      const lag = 2.2
      const follow = Math.max(approach(h, 12 / (1 + speed * 1.9)),
        1 - lag / Math.max(lag, Math.hypot(tx - x, ty - y)))
      const px = x, py = y
      x = lerp(x, tx, follow)
      y = lerp(y, ty, follow)
      const ds = Math.hypot(x - px, y - py)
      distance += ds
      const r = radius()
      const soaking = Math.min(h, absorption)
      absorption -= soaking
      load = Math.max(0, load - ds * (0.000135 + 0.000006 * r) - soaking * force * 0.000012)
      const point = { x, y, r, speed, distance, ink: load, smoothness }
      const prev = path[path.length - 1]
      // Pausing widens the same footprint. Don't stack semi-transparent marks.
      if (distance - prev.distance < 0.00001 && prev.r <= r) path[path.length - 1] = point
      else path.push(point)
    }
  }
  if (!lifted) return path

  const end = samples[samples.length - 1]
  const tail = Math.hypot(end.x - x, end.y - y)
  if (tail > 0.01) {
    distance += tail
    path.push({ x: end.x, y: end.y, r: radius(), speed, distance, ink: load, smoothness })
  }
  return path
}
