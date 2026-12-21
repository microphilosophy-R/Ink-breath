import { clamp } from './model.ts'
import { bundleCount, firstOuter, type PhysicalRecord } from './physical.ts'

// Bundles 7–18 form the outer ring in clockwise order. Wet, overlapping
// neighbours share a film of ink up to their common tangent. Fill only
// that small strip, never the interior of the ring or a gap between hairs.
function joinRim(ctx: CanvasRenderingContext2D, p: Float32Array, radii: Float64Array, sharp: number) {
  let prevX = 0, prevY = 0
  for (let id = firstOuter - 1; id < bundleCount; id++) {
    // Begin on the closing edge to get both normals for the first corner.
    const a = id < firstOuter ? bundleCount - 1 : id
    const b = a + 1 === bundleCount ? firstOuter : a + 1
    const r = radii[a], s = radii[b]
    if (!r || !s) {
      prevX = prevY = 0
      continue
    }
    const x = p[4 * a], y = p[4 * a + 1], bx = p[4 * b], by = p[4 * b + 1]
    const dx = bx - x, dy = by - y
    const d = Math.hypot(dx, dy)
    if (d >= r + s || d <= Math.abs(r - s)) {
      prevX = prevY = 0
      continue
    }
    const t = (r - s) / d, k = Math.sqrt(1 - t * t)
    const nx = (dx * t + dy * k) / d, ny = (dy * t - dx * k) / d
    if (id >= firstOuter) {
      ctx.moveTo(x, y)
      ctx.lineTo(x + r * nx, y + r * ny)
      ctx.lineTo(bx + s * nx, by + s * ny)
      ctx.lineTo(bx, by)
      ctx.closePath()
      // Bevel a convex corner toward the intersection of the two tangents.
      // Bound it so a sudden turn cannot throw a spike across the sheet.
      const dot = prevX * nx + prevY * ny
      if (sharp > 0 && prevX * ny > prevY * nx && dot > -0.55) {
        const scale = r * Math.min(1, 0.5 + sharp * (1 / (1 + dot) - 0.5))
        ctx.moveTo(x, y)
        ctx.lineTo(x + r * prevX, y + r * prevY)
        ctx.lineTo(x + (prevX + nx) * scale, y + (prevY + ny) * scale)
        ctx.lineTo(x + r * nx, y + r * ny)
        ctx.closePath()
      }
    }
    prevX = nx
    prevY = ny
  }
}

// A dry contact skips over the grain. Evaluate coverage at each end of
// the sweep in paper space so a frame boundary cannot move the texture.
function coverage(x: number, y: number, saturation: number, phase: number) {
  if (saturation >= 0.54) return 1
  const grain = Math.sin(0.19 * x - 0.23 * y + phase) + 0.5 * Math.sin(1.1 * y + 0.71 * x)
  return clamp(0.31 + saturation + 0.52 * saturation ** 2 + grain * 0.2 * (0.54 - saturation), 0.16, 1)
}

// When a dry bundle lands flat, the individual hairs touch along the
// slant of the handle. Keep each short strand inside its own contact.
function dryDab(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, phase: number) {
  const lean = 0.56 + 0.23 * Math.sin(phase)
  const dx = Math.cos(lean), dy = Math.sin(lean)
  const count = Math.ceil(2.6 * r)
  for (let n = 0; n < count; n++) {
    const offset = (n + 0.5 + 0.34 * Math.sin(phase + n * 3.7)) * 2 * r / count - r
    const half = Math.sqrt(r * r - offset * offset)
    const a = half * (0.72 + 0.27 * Math.sin(phase + n * 19.8))
    const b = half * (0.72 + 0.27 * Math.cos(phase + n * 8.4))
    ctx.moveTo(x + offset * dx + a * dy, y + offset * dy - a * dx)
    ctx.lineTo(x + offset * dx - b * dy, y + offset * dy + b * dx)
  }
}

// Join overlapping round contacts with a tapered swath. The same winding
// keeps adjacent hairs from cutting holes in one another. An airborne gap
// always starts a fresh footprint, even if the two contacts nearly touch.
function sweep(ctx: CanvasRenderingContext2D, x: number, y: number, r: number,
  px: number, py: number, previous: number) {
  if (previous) {
    const dx = x - px, dy = y - py
    const d = Math.hypot(dx, dy)
    if (d > 0.001) {
      const nx = dy / d, ny = -dx / d
      ctx.moveTo(px + previous * nx, py + previous * ny)
      ctx.lineTo(x + r * nx, y + r * ny)
      ctx.lineTo(x - r * nx, y - r * ny)
      ctx.lineTo(px - previous * nx, py - previous * ny)
      ctx.closePath()
    }
  }
  ctx.moveTo(x + r, y)
  ctx.arc(x, y, r, 0, Math.PI * 2)
}

// Deposit each frame once, in the same order for preview, lift and replay.
// Use permanent bundle IDs for pigment and fringe detail. The path never
// depends on where a display frame happened to split the recording.
export function paintFrames(ctx: CanvasRenderingContext2D, record: PhysicalRecord,
  from = 0, until = Infinity) {
  const { frames, seed } = record
  if (!frames[from] || frames[from].t > until) return from
  const radii = new Float64Array(bundleCount)
  ctx.save()
  ctx.fillStyle = '#181814'
  ctx.strokeStyle = '#171711'
  ctx.lineCap = 'round'
  for (; from < frames.length && frames[from].t <= until; from++) {
    const frame = frames[from], curr = frame.patches
    const prev = frames[from - 1]?.patches
    const wet = clamp(frame.ink / 0.8)
    const cohesion = clamp((frame.ink - 0.25) / 0.30)
    let rimMoved = false
    radii.fill(0)
    ctx.beginPath()
    for (let i = 0; i < curr.length; i += 4) {
      const r = curr[i + 2]
      if (!r) continue
      const x = curr[i], y = curr[i + 1], saturation = curr[i + 3]
      const last = prev?.[i + 2] ?? 0
      const px = prev?.[i] ?? x, py = prev?.[i + 1] ?? y
      const phase = seed + i * 1.618
      const current = r * coverage(x, y, saturation, phase)
      radii[i / 4] = current * cohesion
      if (last && Math.hypot(x - px, y - py) < 0.008 && r <= last + 0.008) continue
      if (i >= 4 * firstOuter) rimMoved = true
      const before = last && prev ? last * coverage(px, py, prev[i + 3], phase) : 0
      sweep(ctx, x, y, current, px, py, before)
    }
    if (cohesion && rimMoved) joinRim(ctx, curr, radii, 1 - record.smoothness)
    const alpha = 0.026 + 0.93 * wet ** 0.78
    // A planted dab transfers ink across its whole footprint at once.
    const dab = 1 - (1 - alpha) ** (1 + 5 * wet * frame.pressure)
    ctx.globalAlpha = prev ? alpha : dab * (1 - (1 - cohesion) * frame.pressure)
    ctx.fill()

    if (!prev) {
      if (cohesion < 1) {
        ctx.beginPath()
        for (let i = 0; i < curr.length; i += 4) {
          if (curr[i + 2] > 1) dryDab(ctx, curr[i], curr[i + 1], curr[i + 2], seed + i * 1.618)
        }
        ctx.lineWidth = 0.75
        ctx.globalAlpha = (1 - cohesion) * Math.sqrt(wet)
        ctx.stroke()
      }
      continue
    }
    // A few finer hairs trail each bundle. Separate them progressively as
    // its own local supply dries, leaving paper visible between the tracks.
    ctx.beginPath()
    for (let i = 0; i < curr.length; i += 4) {
      const r = curr[i + 2], last = prev[i + 2]
      if (!r || !last) continue
      const x = curr[i], y = curr[i + 1], px = prev[i], py = prev[i + 1]
      if (Math.hypot(x - px, y - py) < 0.04) continue
      const phase = seed + i * 1.618
      for (let j = 0; j < 3; j++) {
        const angle = phase + j * 2.0944
        const wave = Math.sin(angle + x * 0.049 - y * 0.078)
        if (0.45 + 0.42 * Math.sin(angle * 4.3) + wave * 0.13 > 0.32 + curr[i + 3]) continue
        const factor = 0.74 + 0.17 * j
        const ux = Math.cos(angle) * factor, uy = Math.sin(angle) * factor
        ctx.moveTo(px + ux * last, py + uy * last)
        ctx.lineTo(x + ux * r, y + uy * r)
      }
    }
    ctx.lineWidth = 0.48 + 0.29 * wet
    ctx.globalAlpha = 0.20 + 0.23 * wet
    ctx.stroke()
  }
  ctx.restore()
  return from
}
