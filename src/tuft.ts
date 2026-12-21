import { clamp } from './model.ts'
import type { BrushPose, Vec3 } from './physical.ts'

type Context = CanvasRenderingContext2D

// Filaments stay on the same side of their bundle when the hand reverses.
// Use a stable cross section around each 3D chain, never the travel tangent.
function addStrand(ctx: Context, chain: Vec3[], dx: number, dy: number, from: number, to: number) {
  const last = chain.length - 1
  let x = 0, y = 0
  for (let i = from; i <= to; i++) {
    const u = i / last
    const spread = (1 - u) * (1 + 3.2 * u)
    const nextX = chain[i].x + dx * spread, nextY = chain[i].y + dy * spread
    if (i === from) ctx.moveTo(nextX, nextY)
    else ctx.quadraticCurveTo(x, y, (x + nextX) * 0.5, (y + nextY) * 0.5)
    x = nextX
    y = nextY
  }
  ctx.lineTo(x, y)
}

function strand(ctx: Context, chain: Vec3[], dx: number, dy: number, from = 0, to = chain.length - 1) {
  ctx.beginPath()
  addStrand(ctx, chain, dx, dy, from, to)
  ctx.stroke()
}

// Match the warm ivory at the socket and darken the hairs towards the ink.
// The transition varies by bundle but doesn't flicker between frames.
function dye(ctx: Context, root: Vec3, end: Vec3, ink: number, id: number, shade: number) {
  const tone = ctx.createLinearGradient(root.x, root.y, end.x, end.y)
  const edge = 0.71 - ink * 0.22 + Math.sin(7.18 * id) * 0.07
  const color = (r: number, g: number, b: number) => `rgb(${r * shade},${g * shade},${b * shade})`
  tone.addColorStop(0, color(120, 88, 64))
  tone.addColorStop(0.16, color(249, 236, 211))
  tone.addColorStop(edge - 0.10, color(229, 216, 196))
  tone.addColorStop(edge + 0.07, color(93, 78, 66))
  tone.addColorStop(edge + 0.20, color(32, 29, 27))
  tone.addColorStop(1, color(15, 15, 14))
  return tone
}

export function drawTuft(ctx: Context, pose: BrushPose, diameter: number, scale: number) {
  const { root, spine, bundles, pressure } = pose
  // Keep a small, reusable bitmap centred on the ferrule. Sheet coordinates
  // map directly to this layer, including on the smaller Brush Lab sheets.
  const half = Math.ceil(clamp(pose.size * 1.8, 80, 176))
  const layer = ctx.canvas
  if (layer.width !== half * 4) layer.width = layer.height = half * 4
  layer.style.width = layer.style.height = half * 2 * scale + 'px'
  ctx.setTransform(2, 0, 0, 2, 2 * (half - root.x), 2 * (half - root.y))
  ctx.clearRect(root.x - half, root.y - half, half * 2, half * 2)
  ctx.lineCap = ctx.lineJoin = 'round'

  // Only the upper, bound section is solid. Keep the free ends separate,
  // so a dry brush can expose the paper between individual bundles.
  const neck = spine.slice(0, Math.ceil(spine.length / 2))
  ctx.save()
  ctx.translate(2.5, 3)
  ctx.lineWidth = diameter * 1.2
  ctx.strokeStyle = '#301c0c16'
  strand(ctx, neck, 0, 0)
  ctx.restore()
  const joint = Math.round((spine.length - 1) * 2 / 3)
  ctx.strokeStyle = dye(ctx, root, spine[joint], pose.ink, 0, 0.77)
  ctx.lineWidth = diameter * 0.87
  strand(ctx, neck, 0, 0)

  // Paint from the paper up. Draw the inked ends first so when the tip
  // folds back toward the handle it stays dark beneath the paler belly.
  const order = bundles.map((_, i) => i).sort((a, b) => bundles[a][1].z - bundles[b][1].z)
  for (const distal of [true, false]) for (const id of order) {
    const chain = bundles[id]
    const from = distal ? joint : 0, to = distal ? chain.length - 1 : joint
    const side = (chain[0].x - root.x) * 0.83 + (chain[0].y - root.y) * 0.56
    const light = 1.03 - 0.57 * Math.abs(side / diameter + 0.12)
    ctx.strokeStyle = distal ? '#181714' : dye(ctx, chain[0], chain[joint], pose.ink, id, light)
    ctx.lineWidth = diameter * (0.13 + pressure * 0.055)
    strand(ctx, chain, 0, 0, from, to)
    const radius = diameter * (0.063 + pressure * 0.052)
    // Only the solid strands share a pass. The translucent highlights
    // below still accumulate independently where they overlap.
    ctx.beginPath()
    for (let i = 0; i < 7; i++) {
      const phase = id * 1.71 + i * 2.4
      const spread = radius * (0.38 + 0.13 * i)
      addStrand(ctx, chain, Math.cos(phase) * spread, Math.sin(phase) * spread, from, to)
      if (i === 4 || i === 6) {
        ctx.lineWidth = diameter * (i === 4 ? 0.079 : 0.039)
        ctx.stroke()
        ctx.beginPath()
      }
    }
    ctx.lineWidth = 0.42
    ctx.strokeStyle = '#250f053b'
    strand(ctx, chain, 0.71 * radius, 0.43 * radius, from, to)
    ctx.strokeStyle = distal ? '#e4d6bd10' : '#fff4de24'
    strand(ctx, chain, -0.62 * radius, -0.38 * radius, from, to)
  }
}
