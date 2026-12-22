import { listen, reserveBrush, type Callbacks } from './input.ts'
import { t } from './language.ts'
import { SIDE, type Sample } from './model.ts'
import { initialLoad } from './physical.ts'
import { PressureRun, type Direction } from './pressureRun.ts'
import { el, onTap, pressed } from './ui.ts'

type Surface = Callbacks & {
  startPressure: () => number | undefined
  sketch: () => void
  pause: () => void
  discard: () => void
}

const panel = el<HTMLDialogElement>('pressure-panel')
const retryButton = el<HTMLButtonElement>('pressure-reset')
const meter = el<HTMLMeterElement>('pressure-load')
const controls = [
  ['pressure-up', 'KeyD', -1],
  ['pressure-down', 'KeyF', 1],
  ['pressure-start', 'Space', 0]
] as const
let cancel: (() => void) | undefined
export function cancelPressure() {
  if (!cancel) return false
  cancel()
  return true
}

// Keep the guide on a separate transparent layer. It never becomes part of
// the painting, including when a stroke ends in the middle of the path.
function guide(canvas: HTMLCanvasElement) {
  const layer = document.createElement('canvas')
  layer.width = layer.height = SIDE
  layer.className = 'pressure-path'
  layer.setAttribute('aria-hidden', 'true')
  canvas.after(layer)
  const ctx = layer.getContext('2d')!
  const weight = Math.max(1.7, SIDE / canvas.clientWidth * 1.5)
  ctx.lineWidth = weight
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.strokeStyle = '#aa442dcc'
  ctx.fillStyle = '#aa442d'
  ctx.setLineDash([weight * 3, weight * 2.5])
  return {
    draw(path: Sample[], head = path[0], next = 1) {
      ctx.clearRect(0, 0, SIDE, SIDE)
      ctx.beginPath()
      ctx.moveTo(head.x, head.y)
      for (let i = next; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(head.x, head.y, weight * 2.4, 0, 2 * Math.PI)
      ctx.fill()
    },
    remove: () => layer.remove()
  }
}

function prepare(canvas: HTMLCanvasElement, path: Sample[], trace: ReturnType<typeof guide>, surface: Surface, initial: number) {
  const events = new AbortController()
  const options = { signal: events.signal }
  const held = new Map<string, Direction>()
  let run: PressureRun | undefined
  let frame = 0
  const lab = !!canvas.closest('.trial')
  const anchor = el(lab ? 'trials' : 'sheet')
  const place = () => {
    const rect = anchor.getBoundingClientRect()
    const x = Math.max(6, Math.min(innerWidth - panel.offsetWidth - 6, rect.left + (rect.width - panel.offsetWidth) / 2))
    panel.style.left = x + 'px'
    panel.style.top = Math.min(innerHeight - panel.offsetHeight - 4, rect.bottom + (lab ? 12 : 9)) + 'px'
  }
  function updateMeter(load: number) {
    meter.value = load
    el('pressure-percent').textContent = Math.round(load * 100) + '%'
  }
  function close() {
    cancel = undefined
    held.clear()
    events.abort()
    cancelAnimationFrame(frame)
    panel.close()
    panel.hidden = true
    trace.remove()
    canvas.classList.remove('sketching')
    document.body.classList.remove('pressing')
    reserveBrush(false)
  }
  function discard() {
    close()
    surface.discard()
  }
  function setPhase(active?: Direction) {
    panel.dataset.phase = active !== undefined ? 'running' : run ? 'paused' : 'ready'
    retryButton.disabled = !run
    el('pressure-prompt').textContent = panel.dataset.phase === 'paused'
      ? t('Paused · Hold to resume', '已暂停 · 按住继续')
      : t('Hold to move · Release to pause', '按住前进 · 松开暂停')
    for (const [id, , direction] of controls) pressed(id, active === direction)
    updateMeter(run?.last.load ?? initial)
  }
  function paint(now: number, change: boolean) {
    if (!run) return
    const count = run.samples.length
    const active = [...held.values()].at(-1)
    if (change) run.control(now, active)
    else run.advance(now)
    if (run.done) {
      close()
      surface.finish(run.samples, false)
      return
    }
    if (count !== run.samples.length) {
      updateMeter(run.last.load!)
      trace.draw(run.path, run.last, run.next)
      surface.preview(run.samples)
    }
    if (change) setPhase(active)
    if (active === undefined) {
      cancelAnimationFrame(frame)
      frame = 0
      surface.pause()
    } else if (!frame) frame = requestAnimationFrame(tick)
  }
  function tick(now: number) {
    frame = 0
    paint(now, false)
  }
  function retry() {
    if (!run) return
    cancelAnimationFrame(frame)
    frame = 0
    held.clear()
    run = undefined
    reserveBrush(false)
    surface.discard()
    surface.sketch()
    reserveBrush(true)
    canvas.classList.add('sketching')
    trace.draw(path)
    // Retry is disabled in the ready phase. Keep keyboard control in the
    // dialog instead of letting focus fall back to the document body.
    panel.focus({ preventScroll: true })
    setPhase()
  }
  function control(id: string, direction?: Direction) {
    if (direction !== undefined) {
      if (held.has(id)) return
      held.set(id, direction)
      if (!run) {
        run = new PressureRun(path, initial)
        canvas.classList.remove('sketching')
        if (!surface.start(run.samples[0])) return discard()
      }
    } else if (!held.delete(id)) return
    paint(performance.now(), true)
  }
  function pause() {
    if (!held.size) return
    held.clear()
    paint(performance.now(), true)
  }
  for (const [id, , direction] of controls) {
    const button = el(id)
    // A full lift can close the panel while a finger is still down. Suppress
    // the compatibility click before the rack underneath becomes a target.
    button.addEventListener('touchstart', e => e.preventDefault(), { ...options, passive: false })
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      control(String(e.pointerId), direction)
    }, options)
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      button.addEventListener(name, e => control(String(e.pointerId)), options)
    }
    // Assistive technologies may activate a button without a pointer pair.
    button.addEventListener('click', e => {
      if (!e.detail) {
        control(id, direction)
        control(id)
      }
    }, options)
    button.addEventListener('contextmenu', e => e.preventDefault(), options)
  }
  panel.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
    const key = controls.find(([id, code]) => code === e.code || (e.code === 'Enter' && (e.target as HTMLElement).id === id))
    if (!key) return
    e.preventDefault()
    if (!e.repeat) control(e.code, key[2])
  }, options)
  window.addEventListener('keyup', e => control(e.code), options)
  window.addEventListener('blur', pause, options)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() }, options)
  window.addEventListener('resize', place, options)
  window.addEventListener('scroll', place, options)
  onTap(retryButton, retry, events.signal)
  onTap(el('pressure-cancel'), discard, events.signal)
  panel.addEventListener('cancel', e => { e.preventDefault(); discard() }, options)

  cancel = discard
  reserveBrush(true)
  trace.draw(path)
  setPhase()
  document.body.classList.add('pressing')
  panel.hidden = false
  panel.showModal()
  const overflow = anchor.getBoundingClientRect().bottom + panel.offsetHeight + 16 - innerHeight
  if (overflow > 0 && canvas.getBoundingClientRect().top > 0)
    window.scrollBy(0, Math.min(overflow, canvas.getBoundingClientRect().top))
  place()
}

// Both the desk and the lab use their usual solver, undo and playback code
// for the second pass. The first pass is a silent, reversible dry run.
export function listenWithPressure(canvas: HTMLCanvasElement, surface: Surface) {
  let trace: ReturnType<typeof guide> | undefined
  let initial = 0
  listen(canvas, {
    hover: surface.hover,
    start(point) {
      const pressure = surface.startPressure()
      if (pressure === undefined) return surface.start(point)
      initial = initialLoad(pressure)
      surface.sketch()
      canvas.classList.add('sketching')
      trace = guide(canvas)
      trace.draw([point])
      return true
    },
    preview(samples, dwell) {
      if (trace) trace.draw(samples)
      else surface.preview(samples, dwell)
    },
    finish(samples, interrupted) {
      if (!trace) return surface.finish(samples, interrupted)
      if (interrupted) {
        trace.remove()
        canvas.classList.remove('sketching')
        surface.discard()
      } else prepare(canvas, samples, trace, surface, initial)
      trace = undefined
    }
  })
}
