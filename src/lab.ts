import { lerp, naturalRoute, SIDE, simulate, type Sample, type Stroke } from './brush.ts'
import { techniques } from './calligraphy.ts'
import { liftBrush, placeBrush, placePhysical } from './follower.ts'
import { context, clear, layer, paint, livePreview, liveTip } from './ink.ts'
import { writing } from './input.ts'
import { listenWithPressure } from './pressure.ts'
import { penName, t } from './language.ts'
import { example, lessons } from './lessons.ts'
import { brushKeys, type BrushKey, type BrushSettings } from './presets.ts'
import type { makeBrushControls } from './brushControls.ts'
import { PhysicalBrush, physicalRecord, type PhysicalRecord } from './physical.ts'
import { paintFrames } from './physicalInk.ts'
import type { BrushSound } from './sound.ts'
import { el, icon, pressed, setPlaying } from './ui.ts'

const strokes = { 侧: '点', 勒: '横', 努: '竖', 趯: '钩', 策: '提', 掠: '长撇', 啄: '短撇', 磔: '捺' }

// Use only the authored coordinates. Give every brush the same constant
// travel speed so the lesson's authored widths cannot influence the result.
const yong: Stroke[] = lessons[0].strokes.map(keys => {
  let t = 0
  const samples = keys.map(([x, y], i) => {
    if (i) t += Math.hypot(x - keys[i-1][0], y - keys[i-1][1]) / .62
    return { x, y, t }
  })
  return { ...example, practicingYong: true, samples }
})

// Natural interpolates between sparse events.
// Physical always plays the recorded contacts, including the lift.
function playbackSamples(samples: Sample[], interval: number) {
  return samples.flatMap((b, i) => {
    if (!i) return [b]
    const a = samples[i - 1]
    const steps = Math.max(1, Math.ceil((b.t - a.t) / interval))
    return Array.from({ length: steps }, (_, j) => {
      const t = (j + 1) / steps
      return {
        x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), t: lerp(a.t, b.t, t)
      }
    })
  })
}

// Each sheet has its own brush and cached ink. Only the gesture, ink load
// and bristle seed are shared. Retuning one brush leaves the others intact.
type TrialKey = BrushKey | 'original'
type Controls = Pick<ReturnType<typeof makeBrushControls>, 'key' | 'select' | 'settings'>

export function makeLab(brush: () => Omit<Stroke, 'samples'>, controls: Controls, sound: BrushSound) {
  let last: Stroke | undefined
  let current = example
  let frame = 0, adjustment = 0
  let replaying = false, sounding = false
  let contact: PhysicalBrush | undefined
  let deposited = 0
  let record: PhysicalRecord | undefined
  const picker = el<HTMLSelectElement>('yong')
  const baseline = el<HTMLInputElement>('show-original')
  const board = el('trials')
  const replaySheet = layer(SIDE)
  let crop: { x: number, y: number, size: number } | undefined

  function makeTrial(key: TrialKey) {
    const card = document.createElement('div')
    card.className = 'paper trial'
    card.dataset.key = key
    card.innerHTML = (key === 'original' ? '<h2></h2>' :
      `<button class="trial-select"><span class="pen-tip" aria-hidden="true"></span><span class="trial-name"></span>${icon('check')}</button>`) +
      '<canvas class="interactive" width="640" height="640"></canvas>'
    board.append(card)
    const canvas = card.querySelector('canvas')!
    const button = card.querySelector('button')
    if (button && key !== 'original') {
      button.dataset.brush = key
      button.onclick = () => controls.select(key)
    }
    const ctx = context(canvas)
    const still = layer(SIDE)
    const settings = () => controls.settings(key === 'original' ? controls.key : key)
    let previous: { source: Stroke, pen: BrushSettings } | undefined

    function configure(source: Stroke, samples = source.samples): Stroke {
      const pen = settings()
      return { ...source, ...pen, samples, assistance: key === 'original' ? 0 : pen.assistance }
    }

    function render(liveRecord?: PhysicalRecord, painted?: number) {
      const pen = settings()
      if (previous?.source === current && previous.pen === pen) return
      previous = { source: current, pen }
      clear(still)
      const stroke = configure(current)
      if (key === 'physical') {
        record = liveRecord ?? physicalRecord(stroke)
        if (painted !== undefined) still.drawImage(canvas, 0, 0)
        paintFrames(still, record, painted)
      } else paint(still, simulate(stroke), stroke.seed)
    }

    function restore(source = still) {
      clear(ctx)
      if (crop) ctx.drawImage(source.canvas, crop.x, crop.y, crop.size, crop.size, 0, 0, SIDE, SIDE)
      else ctx.drawImage(source.canvas, 0, 0)
    }
    function label() {
      const name = key === 'original' ? penName(controls.key) + t(' · 0%', ' · 无辅助') : penName(key)
      canvas.setAttribute('aria-label', t('Draw with ' + name, '试写 · ' + name))
      if (button) {
        button.querySelector('.trial-name')!.textContent = name
        button.setAttribute('aria-label', t('Edit ' + name, '调笔 · ' + name))
        button.setAttribute('aria-pressed', String(key === controls.key))
      } else card.querySelector('h2')!.textContent = name
    }
    return { key, ctx, card, live: livePreview(ctx), configure, render, restore, label }
  }

  const trials = [...brushKeys, 'original' as const].map(makeTrial)
  const physical = trials.find(trial => trial.key === 'physical')!
  const others = trials.filter(trial => trial !== physical)
  const checkboxes = brushKeys.map(key => {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.value = key
    input.checked = true
    input.onchange = () => {
      if (writing()) input.checked = !input.checked
      else show(current)
    }
    const name = document.createElement('span')
    label.append(input, name)
    el('brush-list').append(label)
    return { key, input, name }
  })
  function updateBoard() {
    const visible = new Set<TrialKey>()
    for (const { key, input, name } of checkboxes) {
      input.disabled = key === controls.key
      if (input.disabled) input.checked = true
      name.textContent = penName(key)
      if (input.checked) visible.add(key)
    }
    el('compare-count').textContent = String(visible.size)
    board.dataset.active = controls.key
    if (baseline.checked && controls.key !== 'physical') visible.add('original')
    board.dataset.count = String(visible.size)
    for (const trial of trials) {
      trial.card.hidden = !visible.has(trial.key)
      trial.card.classList.toggle('active', trial.key === controls.key)
      trial.label()
    }
  }
  const menu = el('compare-options')
  const toggle = el('compare-picker')
  function openMenu(open: boolean) {
    menu.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
  }
  toggle.onclick = () => { if (!writing()) openMenu(Boolean(menu.hidden)) }
  document.addEventListener('pointerdown', e => {
    if (!menu.hidden && !(e.target as Element).closest('.compare-menu')) openMenu(false)
  })
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden) {
      openMenu(false)
      toggle.focus()
    }
  })
  function chooseAll(all: boolean) {
    if (writing()) return
    for (const { input, key } of checkboxes) input.checked = all || controls.key === key
    if (!all) baseline.checked = false
    openMenu(false)
    toggle.focus()
    show(current)
  }
  el('only-current').onclick = () => chooseAll(false)
  el('all-brushes').onclick = () => chooseAll(true)
  baseline.onchange = () => {
    if (writing()) baseline.checked = !baseline.checked
    else show(current)
  }

  function remember(stroke: Stroke) {
    last = stroke
    el('recording').disabled = false
  }

  function startSound() {
    sound.unlock()
    sound.touch(current.ink)
    sounding = true
  }

  function stopSound() {
    if (sounding) sound.stop()
    sounding = false
  }

  function stop() {
    stopSound()
    cancelAnimationFrame(adjustment)
    adjustment = 0
    cancelAnimationFrame(frame)
    if (frame) liftBrush()
    frame = 0
    replaying = false
    setPlaying('replay', false)
  }

  function labelRoute() {
    const pen = controls.settings()
    const route = el('lab-route')
    if (pen.model === 'Physical') route.textContent = ''
    else if (current.studyRole && pen.script) route.textContent = t('Guided stroke', '范字笔画')
    else {
      const methods = naturalRoute({ ...current, ...pen }).map(m => `${m} ${t(techniques[m], strokes[m])}`)
      route.textContent = methods.length ? t('Detected · ', '识别笔法 · ') + methods.join(' → ') : ''
    }
    route.hidden = !route.textContent
  }

  function cache(liveRecord?: PhysicalRecord, painted?: number) {
    crop = undefined
    // Use one fixed scale for the five lesson crops, even as a pen changes size.
    if (yong.includes(current)) {
      const xs = current.samples.map(p => p.x), ys = current.samples.map(p => p.y)
      const x = Math.min(...xs), y = Math.min(...ys)
      const w = Math.max(...xs) - x, h = Math.max(...ys) - y
      const size = Math.max(w, h) + 190
      crop = { x: x + (w - size) / 2, y: y + (h - size) / 2, size }
    }
    for (const trial of trials) if (!trial.card.hidden) trial.render(liveRecord, painted)
    picker.value = String(yong.indexOf(current) + 1 || '')
    pressed('recording', current === last)
    pressed('example', current === example)
    labelRoute()
  }

  function show(stroke = last ?? example) {
    if (writing()) return
    stop()
    current = stroke
    updateBoard()
    cache()
    for (const trial of trials) if (!trial.card.hidden) trial.restore()
  }

  function finish(samples: Sample[], surface?: HTMLCanvasElement) {
    stopSound()
    current.samples = samples
    remember(current)
    if (!contact) {
      liftBrush()
      show(current)
      return
    }
    contact.release(samples)
    const { record, liftPoses } = contact
    contact = undefined
    if (!surface) liftBrush()
    let next = paintFrames(physical.ctx, record, deposited, record.releaseTime)
    cache(record, next)
    others.forEach(t => { if (!t.card.hidden) t.restore() })

    const start = performance.now()
    function lift(now: number) {
      const elapsed = record.releaseTime + Math.max(0, now - start)
      if (elapsed >= record.duration) {
        physical.restore()
        stop()
        return
      }
      next = paintFrames(physical.ctx, record, next, elapsed)
      const pose = liftPoses.get(next - 1)
      if (surface && pose) placePhysical(surface, pose)
      frame = requestAnimationFrame(lift)
    }
    frame = requestAnimationFrame(lift)
  }

  for (const trial of trials) {
    const { canvas } = trial.ctx
    const useTuft = () => trial === physical || controls.key === 'physical'
    let beforeSketch: Stroke
    listenWithPressure(canvas, {
      startPressure: () => controls.key === 'physical' ? controls.settings().startPressure : undefined,
      pause: () => sound.stop(),
      sketch() {
        beforeSketch = current
        show(current)
      },
      discard() {
        contact = undefined
        liftBrush()
        show(beforeSketch)
      },
      start(point) {
        if (adjustment) updateBoard()
        stop()
        crop = undefined
        for (const t of trials) if (!t.card.hidden) t.live.reset()
        current = trial.configure({ ...brush(), samples: [point] })
        el('brush-follower').dataset.brush = trial.key === 'original' || controls.key === 'physical' ? controls.key : trial.key
        startSound()
        if (!physical.card.hidden) {
          contact = new PhysicalBrush(physical.configure(current))
          const pose = contact.advance(current.samples)
          deposited = paintFrames(physical.ctx, contact.record)
          if (useTuft()) placePhysical(canvas, pose)
        }
        if (!useTuft()) placeBrush(canvas, point, 0)
        return true
      },
      preview(samples, dwell) {
        if (contact) {
          const pose = contact.advance(samples, dwell?.t)
          deposited = paintFrames(physical.ctx, contact.record, deposited)
          if (useTuft()) {
            placePhysical(canvas, pose)
            sound.stroke(pose.speed, pose.pressure, pose.ink)
          }
        }
        for (const t of others) {
          if (t.card.hidden) continue
          const stroke = t.configure(current, samples)
          const tip = t.live.extend(stroke, dwell)
          if (t === trial && !useTuft()) {
            placeBrush(canvas, tip, tip.r)
            sound.stroke(tip.speed, tip.r * 2 / stroke.size, tip.ink)
          }
        }
      },
      finish: samples => finish(samples, useTuft() ? canvas : undefined)
    })
  }
  picker.onchange = () => show(yong[Number(picker.value) - 1])

  el('example').onclick = () => show(example)
  el('recording').disabled = true
  el('recording').onclick = () => show()
  el('replay').onclick = () => {
    if (writing()) return
    if (replaying) return show(current)
    if (adjustment) show(current)
    stop()
    replaying = true
    setPlaying('replay', true)
    trials.forEach(t => t.live.reset())
    const motion = physical.card.hidden ? undefined : record
    const duration = Math.max(1, motion?.duration ?? current.samples.at(-1)!.t - current.samples[0].t)
    const playTime = Math.min(5000, Math.max(800, duration))
    const samples = playbackSamples(current.samples, 14 * duration / playTime)
    const audible = trials.find(trial => trial.key === controls.key)!
    startSound()
    const start = performance.now()
    let next = 0, released = false
    function tick(now: number) {
      const elapsed = duration * Math.max(0, now - start) / playTime
      if (elapsed >= duration) return show(current)
      if (motion) {
        const previous = next
        next = paintFrames(physical.ctx, motion, next, elapsed)
        if (audible === physical && next > previous && elapsed < motion.releaseTime) {
          const pose = motion.frames[next - 1]
          sound.stroke(pose.speed, pose.pressure, pose.ink)
        }
      }
      if (!motion || elapsed < motion.releaseTime) {
        const visible = samples.filter(s => s.t <= samples[0].t + elapsed)
        for (const t of others) {
          if (t.card.hidden) continue
          const trial = t.configure(current, visible)
          let tip
          if (crop) {
            const tips = simulate(trial)
            clear(replaySheet)
            paint(replaySheet, tips, trial.seed, true)
            t.restore(replaySheet)
            tip = liveTip(tips, trial.size)
          } else tip = t.live.extend(trial)
          if (t === audible) sound.stroke(tip.speed, tip.r * 2 / trial.size, tip.ink)
        }
      } else if (!released) {
        stopSound()
        others.forEach(t => { if (!t.card.hidden) t.restore() })
        released = true
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  return {
    remember,
    stop() {
      stop()
      openMenu(false)
      el('brush-follower').dataset.brush = controls.key
    },
    localize() {
      setPlaying('replay', replaying)
      updateBoard()
      labelRoute()
    },
    show: () => show(),
    adjust() {
      if (board.dataset.active !== controls.key) return show(current)
      if (writing() || adjustment) return
      if (frame) stop()
      adjustment = requestAnimationFrame(() => show(current))
    }
  }
}
