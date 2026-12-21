import { SIDE, clamp, type Sample } from './model.ts'
import type { BrushPose } from './physical.ts'
import { drawTuft } from './tuft.ts'
import { el } from './ui.ts'

// Keep the bamboo brush on a separate, non-interactive layer. Its pivot
// is the very end of the wet hairs, including on small or high-DPI sheets.
const follower = el<HTMLElement>('brush-follower')
let hairs: CanvasRenderingContext2D | undefined
let surface: HTMLCanvasElement | undefined
let cursor = ''

function detachTuft() {
  if (!surface) return
  surface.style.cursor = cursor
  surface = undefined
  follower.classList.remove('physical')
  hairs!.canvas.hidden = true
}

// The physical brush pivots at the gold ferrule. The cropped bamboo shaft
// stays above the hair layer, both independent of the deposited pigment.
export function placePhysical(canvas: HTMLCanvasElement, pose: BrushPose) {
  if (!hairs) {
    const layer = document.createElement('canvas')
    layer.style.cssText = 'position:absolute;left:0;top:0;transform:translate(-50%,-50%);pointer-events:none'
    follower.append(layer)
    hairs = layer.getContext('2d')!
  }
  if (surface !== canvas) {
    detachTuft()
    cursor = canvas.style.cursor
    surface = canvas
    canvas.style.cursor = 'none'
    follower.classList.add('physical')
    hairs.canvas.hidden = false
  }
  const rect = canvas.getBoundingClientRect()
  const scale = rect.width / SIDE
  const x = rect.left + pose.root.x * scale
  const y = rect.top + pose.root.y * scale
  const height = clamp(rect.width * 0.5, 145, 330)
  const diameter = clamp(pose.size * 0.2, 8, 17)
  follower.hidden = false
  follower.style.height = height + 'px'
  follower.style.transform = `translate3d(${x}px, ${y}px, 0)`
  // The ferrule spans 47 pixels in the 1536px tall tool atlas.
  follower.style.setProperty('--spread', String(Math.max(4, diameter * scale) / (height * 0.0312)))
  drawTuft(hairs, pose, diameter, scale)
}

export function placeBrush(canvas: HTMLCanvasElement, p: Pick<Sample, 'x' | 'y'>, radius: number) {
  detachTuft()
  const rect = canvas.getBoundingClientRect()
  const x = rect.left + p.x * rect.width / SIDE
  const y = rect.top + p.y * rect.height / SIDE
  follower.hidden = false
  follower.style.height = clamp(rect.width * 0.5, 145, 330) + 'px'
  follower.style.transform = `translate3d(${x}px, ${y}px, 0)`
  follower.style.setProperty('--spread', String(1 + clamp(radius / 32) * 0.28))
}

export function liftBrush() {
  detachTuft()
  follower.hidden = true
}
