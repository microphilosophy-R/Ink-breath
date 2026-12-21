/// <reference types="vite/client" />
import workerURL from './finish.worker.ts?worker&url'
import { SIDE, type Stroke } from './model.ts'
import { drawMark, layer } from './ink.ts'

// While the desk shows immediate previews, build the finished sheet in
// order on a second layer. Only one request can be in flight at a time.
export function finishQueue(marks: CanvasRenderingContext2D) {
  const pending: Stroke[] = []
  const pixels = marks.canvas.width
  let base: CanvasRenderingContext2D
  let worker: Worker | undefined
  let available = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined'

  function copy(target: CanvasRenderingContext2D, source: CanvasRenderingContext2D) {
    target.save()
    target.globalCompositeOperation = 'copy'
    target.drawImage(source.canvas, 0, 0, SIDE, SIDE)
    target.restore()
  }

  // Navigation and undo redraw from history. Retire the worker as well
  // as its requests so a late reply cannot land on a different page.
  function discard() {
    if (!pending.length) return
    worker?.terminate()
    worker = undefined
    pending.length = 0
  }

  function flush() {
    if (!pending.length) return
    copy(marks, base)
    for (const stroke of pending) drawMark(marks, stroke)
    discard()
  }

  function fallback(event?: Event) {
    if (event && event.currentTarget !== worker) return
    event?.preventDefault()
    available = false
    flush()
    worker?.terminate()
    worker = undefined
  }

  function receive({ data, currentTarget }: MessageEvent<ImageBitmap>) {
    try {
      if (currentTarget !== worker) return
      base.drawImage(data, 0, 0, SIDE, SIDE)
    } catch {
      return fallback()
    } finally {
      data.close()
    }
    pending.shift()
    if (pending.length) start()
    else copy(marks, base)
  }

  function prepare() {
    if (!available || worker) return
    try {
      // The standalone packer embeds Vite's self-contained worker bundle.
      // On file:// a classic blob worker also works with the network offline.
      worker = new Worker(workerURL, { type: workerURL.startsWith('blob:') ? 'classic' : 'module' })
      worker.onerror = worker.onmessageerror = fallback
      worker.onmessage = receive
    } catch {
      fallback()
    }
  }

  function start() {
    try {
      worker!.postMessage({ stroke: pending[0], pixels })
    } catch {
      fallback()
    }
  }

  function enqueue(stroke: Stroke, preview: () => number) {
    if (!worker) return drawMark(marks, stroke)
    if (!pending.length) {
      base ??= layer(pixels)
      copy(base, marks)
    }
    const remaining = preview()
    pending.push(stroke)
    if (pending.length === 1) start()
    return remaining
  }
  return { prepare, enqueue, discard, flush }
}
