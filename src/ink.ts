import { clamp, lerp, SIDE, simulate, type Sample, type Stroke, type Tip } from './brush.ts'
import { physicalRecord } from './physical.ts'
import { paintFrames } from './physicalInk.ts'

export type Stamp = { x: number, y: number, glyph: string }
export type Mark = Stroke | Stamp

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function layer(pixels = SIDE * 2, options?: CanvasRenderingContext2DSettings) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = pixels
  return context(canvas, options)
}

export function context(canvas: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings) {
  const ctx = canvas.getContext('2d', options)!
  const scale = canvas.width / SIDE
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  return ctx
}

export function clear(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, SIDE, SIDE)
}

// Fixed offsets in the brush bundle travel with the handle. They need no
// Frenet frame, so bristles don't flip across the stroke at a reversal.
function makeTuft(seed: number, count: number) {
  const random = randomSource(seed)
  return Array.from({ length: count }, (_, i) => {
    const theta = i * 2.39996 + seed
    const r = Math.sqrt((i + random()) / count)
    const x = r * Math.cos(theta)
    const y = r * Math.sin(theta)
    return {
      x: x * 0.98,
      y: y * (0.67 + x * 0.09) + x * 0.36,
      phase: random() * 6.28,
      radial: r,
      strength: random(),
      width: 0.38 + 1.65 * random() ** 2,
      drag: 0.3 + random() * 1.45
    }
  })
}

// The flattened tuft has two oblique shoulders. Sweep its convex footprint
// between successive positions, including the narrowest part of a taper.
// Only outward-moving edges add area. One nonzero clip keeps the bristle
// texture inside a single continuous silhouette, even on a reversal.
const chisel = [
  [-1, -0.25], [-0.62, -0.79], [-0.39, -0.78], [0.96, 0.04],
  [0.91, 0.28], [0.60, 0.77], [0.42, 0.82], [-0.90, 0.14]
]

// Round the angled shoulders continuously toward an oval. The contact
// scale still comes from the travel speed at each point on the path.
function footprintAt(smoothness: number) {
  if (!smoothness) return chisel
  const corners = chisel.map(([x, y], i) => {
    const angle = (i - 3.5) * Math.PI / 4
    return [
      lerp(x, Math.cos(angle) * 1.12, smoothness),
      lerp(y, Math.sin(angle) * 0.89, smoothness)
    ]
  })
  const cut = 0.25 * smoothness
  return corners.flatMap(([x, y], i) => {
    const [u, v] = corners[(i + 1) % corners.length]
    return [[lerp(x, u, cut), lerp(y, v, cut)], [lerp(u, x, cut), lerp(v, y, cut)]]
  })
}

// Remove redundant samples from the clip only. Keep an intermediate contact
// whenever straight interpolation would miss its position or pressure.
function outlineKnots(points: Tip[]) {
  if (points.length <= 2) return points
  const knots = [points[0]]
  const pending = [points.length - 1]
  let start = 0
  while (pending.length) {
    const end = pending.pop()!
    const a = points[start], b = points[end]
    const span = b.distance - a.distance
    let split = -1, maxError = 0.25
    for (let i = start + 1; i < end; i++) {
      const p = points[i]
      const u = span ? (p.distance - a.distance) / span : (i - start) / (end - start)
      const error = Math.max(
        Math.abs(p.x - a.x - (b.x - a.x) * u),
        Math.abs(p.y - a.y - (b.y - a.y) * u),
        Math.abs(p.r - a.r - (b.r - a.r) * u))
      if (error > maxError) {
        split = i
        maxError = error
      }
    }
    if (split === -1) {
      knots.push(b)
      start = end
    } else pending.push(end, split)
  }
  return knots
}

function sweep(points: Tip[], smoothness: number) {
  const footprint = footprintAt(smoothness)
  const path = new Path2D()
  let prev = points[0]
  for (const [x, y] of footprint) path.lineTo(prev.x + x * prev.r, prev.y + y * prev.r)
  path.closePath()
  for (let i = 1; i < points.length; i++) {
    const p = points[i]
    const dx = p.x - prev.x, dy = p.y - prev.y, dr = p.r - prev.r
    for (let j = 0; j < footprint.length; j++) {
      const [x, y] = footprint[j], [u, v] = footprint[(j + 1) % footprint.length]
      if ((u - x) * (dy + y * dr) >= (v - y) * (dx + x * dr)) continue
      path.moveTo(prev.x + x * prev.r, prev.y + y * prev.r)
      path.lineTo(p.x + x * p.r, p.y + y * p.r)
      path.lineTo(p.x + u * p.r, p.y + v * p.r)
      path.lineTo(prev.x + u * prev.r, prev.y + v * prev.r)
      path.closePath()
    }
    prev = p
  }
  return path
}

function dryness(p: Tip) {
  return clamp((1 - p.ink) * 0.98 + clamp(p.speed / 2) * 0.32)
}

// The wet belly covers the paper, then individual filaments can skip it
// (飞白). Every pass adds pigment, including where a dry stroke crosses wet ink.
export function paint(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  tips: Tip[], seed: number, preview = false) {
  if (!tips.length) return
  if (tips[0].offsetX !== undefined) {
    tips = tips.map(p => ({ ...p, x: p.x + p.offsetX!, y: p.y + p.offsetY! }))
  }
  ctx.save()
  const smoothness = tips[0].smoothness
  if (smoothness !== undefined) {
    const footprint = sweep(outlineKnots(tips), smoothness)
    // Wet contacts overlap densely. During motion fill their swept outline
    // once instead of clipping every hair and dab to the same complex path.
    // Keep separated bristles for dry ink, and for every finished stroke.
    if (preview && tips.every(p => dryness(p) < 0.55)) {
      ctx.fillStyle = '#171712'
      ctx.fill(footprint)
      ctx.restore()
      return
    }
    ctx.clip(footprint)
  }
  const random = randomSource(seed)
  const frames = tips.map((p, i) => {
    const prev = tips[Math.max(0, i - 4)]
    const dx = p.x - prev.x, dy = p.y - prev.y
    const dist = Math.hypot(dx, dy) + 2
    const dry = dryness(p)
    return { ...p, dry, skip: dry ** 1.6 * 0.94, dx: dx / dist, dy: dy / dist }
  })

  ctx.fillStyle = '#191914'
  for (const p of frames) {
    const wet = clamp(1 - p.dry * 1.45)
    const belly = p.r * (0.14 + 0.83 * wet ** 0.35)
    if (belly > 0.2) {
      ctx.globalAlpha = smoothness !== undefined ? 0.07 + 0.93 * Math.sqrt(wet) : 0.055 + 0.68 * wet
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, belly * 1.1, belly * (0.61 + 0.25 * (smoothness ?? 0)), 0.5, 0, Math.PI * 2)
      ctx.fill()
    }
    if (smoothness === undefined && !preview && p.r > 3 && wet > 0.38) {
      ctx.globalAlpha = 0.046 * wet
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, p.r * (1.09 + 0.09 * random()), p.r * 0.68, 0.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const hair of makeTuft(seed, preview ? 46 : 94)) {
    const fringe = hair.radial > 0.91
    const shade = Math.floor(13 + 22 * random())
    ctx.strokeStyle = `rgb(${shade} ${shade} ${shade - 2})`
    ctx.lineWidth = hair.width * (fringe ? 0.57 : 1.15)
    ctx.globalAlpha = (fringe ? 0.4 : 0.86) * (0.55 + hair.strength * 0.45)
    ctx.beginPath()
    let touching = false
    for (const p of frames) {
      const wave = Math.sin(p.distance * 0.052 + hair.phase)
      const slip = wave * 0.14 + Math.sin(p.distance * 0.18 + hair.phase) * 0.07
      if (hair.strength + slip < p.skip + (fringe ? 0.11 : -0.045)) {
        touching = false
        continue
      }
      const spread = p.r * (1 + 0.025 * wave + (fringe ? 0.075 : 0.034) * random())
      const drag = Math.min(p.r * 0.23, hair.drag * (0.3 + p.speed * 2))
      const wobble = (random() - 0.5) * (fringe ? 0.88 : 0.38)
      const x = p.x + hair.x * spread - p.dx * drag + wobble
      const y = p.y + hair.y * spread - p.dy * drag + wobble
      if (!touching) {
        ctx.moveTo(x, y)
        ctx.lineTo(x + 0.02, y)
      } else ctx.lineTo(x, y)
      touching = true
    }
    ctx.stroke()
  }
  ctx.restore()
}

// The audible contact and brush width follow the tuft just behind a fine point.
export function liveTip(tips: Tip[], size: number) {
  const tip = tips.at(-1)!
  const contact = tips.findLast(p => p.distance <= tip.distance - size * 0.45)
  return { ...tip, r: Math.max(tip.r, contact?.r ?? 0) }
}

// Cache the stable body of the stroke. Keep just the tail revisable so
// someone holding still can see a point settle into a broad stop before
// committing it. Simulated dwell samples never enter the recording.
export function livePreview(ctx: CanvasRenderingContext2D) {
  let body: CanvasRenderingContext2D | undefined
  let anchor = 0
  return {
    reset() {
      anchor = 0
      if (body) clear(body)
      clear(ctx)
    },
    extend(stroke: Stroke, dwell?: Sample) {
      const tips = simulate(dwell ? { ...stroke, samples: [...stroke.samples, dwell] } : stroke)
      const tip = tips.at(-1)!
      const fixed = tip.distance - stroke.size - 5
      // Recognition can start or stop at a late turn. Only a recognized
      // route has offsets (including zero) and can reshape earlier contacts.
      const revisable = tips[0].offsetX !== undefined
      if (revisable && body && anchor) {
        clear(body)
        anchor = 0
      }
      if (!revisable && fixed > tips[anchor].distance + 32) {
        let end = anchor
        while (tips[end + 1]?.distance < fixed) end++
        // This bitmap is read back into the preview every frame.
        body ??= layer(ctx.canvas.width, { willReadFrequently: true })
        paint(body, tips.slice(anchor, end + 1), stroke.seed, true)
        anchor = end
      }
      clear(ctx)
      if (body && anchor) ctx.drawImage(body.canvas, 0, 0, SIDE, SIDE)
      if (revisable) {
        // Keep slow drags interactive while revisiting the whole stroke.
        // The final pass still uses every contact, including fine dry gaps.
        const spacing = clamp(stroke.size * .08, 2, 6)
        let last = tips[0]
        const visible = tips.filter(p => {
          if (p !== tips[0] && p !== tip && p.distance - last.distance < spacing
            && Math.abs(p.r - last.r) < 1.5) return false
          last = p
          return true
        })
        paint(ctx, visible, stroke.seed, true)
      } else paint(ctx, tips.slice(anchor), stroke.seed, true)
      return liveTip(tips, stroke.size)
    }
  }
}

export function stamp(ctx: CanvasRenderingContext2D, { x, y, glyph }: Stamp) {
  const random = randomSource(7)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-0.045)
  ctx.fillStyle = '#ae3826'
  ctx.beginPath()
  ctx.roundRect(-24, -24, 48, 48, 4)
  ctx.fill()
  ctx.strokeStyle = ctx.fillStyle = '#faf2dd'
  ctx.lineWidth = 1.3
  ctx.strokeRect(-20.5, -20.5, 41, 41)
  ctx.font = 'bold 35px KaiTi, STKaiti, "Noto Serif SC", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(glyph, 0, 2)
  ctx.globalAlpha = 0.56
  for (let i = 0; i < 170; i++) {
    ctx.fillRect(random() * 48 - 24, random() * 48 - 24, random() * 1.6, random() * 1.2)
  }
  ctx.restore()
}

// Preserve the completed transparent layer exactly, including the lift.
// A small cropped image also keeps sheet history cheap to redisplay.
const finished = new WeakMap<Stroke, { tile: HTMLCanvasElement, left: number, top: number, pixels: number }>()
export function keepPhysicalLayer(mark: Stroke, canvas: HTMLCanvasElement) {
  const pixels = canvas.width, scale = pixels / SIDE
  let left = SIDE, top = SIDE, right = 0, bottom = 0
  for (const { patches } of physicalRecord(mark).frames) {
    for (let i = 0; i < patches.length; i += 4) {
      if (!patches[i + 2]) continue
      // Include the bevel between wet contacts and antialiased fringe.
      const x = patches[i], y = patches[i + 1], r = patches[i + 2] * 1.5 + 2
      left = Math.min(left, x - r)
      top = Math.min(top, y - r)
      right = Math.max(right, x + r)
      bottom = Math.max(bottom, y + r)
    }
  }
  left = Math.max(0, Math.floor(left * scale))
  top = Math.max(0, Math.floor(top * scale))
  const tile = document.createElement('canvas')
  tile.width = Math.max(1, Math.min(pixels, Math.ceil(right * scale)) - left)
  tile.height = Math.max(1, Math.min(pixels, Math.ceil(bottom * scale)) - top)
  tile.getContext('2d')!.drawImage(canvas, -left, -top)
  finished.set(mark, { tile, left, top, pixels })
}

export function drawMark(ctx: CanvasRenderingContext2D, mark: Mark) {
  if ('glyph' in mark) stamp(ctx, mark)
  else if (mark.model === 'Physical') {
    const cached = finished.get(mark)
    if (cached && cached.pixels === ctx.canvas.width) {
      ctx.save()
      ctx.resetTransform()
      ctx.drawImage(cached.tile, cached.left, cached.top)
      ctx.restore()
    } else paintFrames(ctx, physicalRecord(mark))
  } else {
    const tips = simulate(mark)
    paint(ctx, tips, mark.seed)
    return tips.at(-1)?.ink
  }
}
