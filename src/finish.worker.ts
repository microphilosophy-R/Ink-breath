import { SIDE, simulate, type Stroke } from './brush.ts'
import { paint } from './ink.ts'

// Use a scratch sheet independent of the visible desk. Transfer removes
// the bitmap from the canvas, so each job starts with transparent pixels.
let canvas: OffscreenCanvas
self.onmessage = ({ data }: MessageEvent<{ stroke: Stroke, pixels: number }>) => {
  const { stroke, pixels } = data
  if (canvas?.width !== pixels) canvas = new OffscreenCanvas(pixels, pixels)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.setTransform(pixels / SIDE, 0, 0, pixels / SIDE, 0, 0)
  paint(ctx, simulate(stroke), stroke.seed)
  const bitmap = canvas.transferToImageBitmap()
  self.postMessage(bitmap, { transfer: [bitmap] })
}
