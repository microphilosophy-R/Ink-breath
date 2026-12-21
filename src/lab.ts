import { defaultSpeedMix, lerp, models, naturalRoute, SIDE, simulate, type Model, type Sample, type Script, type Stroke } from './brush.ts'
import { techniques } from './calligraphy.ts'
import { liftBrush, placeBrush, placePhysical } from './follower.ts'
import { context, clear, layer, paint, livePreview, liveTip } from './ink.ts'
import { listen, writing } from './input.ts'
import { brushName, t } from './language.ts'
import { example, lessons } from './lessons.ts'
import { PhysicalBrush, physicalRecord } from './physical.ts'
import { paintFrames } from './physicalInk.ts'
import type { BrushSound } from './sound.ts'
import { el, icon, pressed, setPlaying } from './ui.ts'

const strokes = { 侧: '点', 勒: '横', 努: '竖', 趯: '钩', 策: '提', 掠: '长撇', 啄: '短撇', 磔: '捺' }

// Use only the authored coordinates. Give both brushes the same constant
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

export function makeLab(brush: () => Omit<Stroke, 'samples'>, choose: (model: Model) => void, sound: BrushSound,
  selectedScript: () => Script | undefined) {
  let last: Stroke | undefined
  let current = example
  let rendered: Stroke | undefined
  let frame = 0
  let replaying = false
  let selected: Model = 'Natural'
  let sounding = false
  let contact: PhysicalBrush | undefined
  let deposited = 0

  let paired = false
  const slider = el<HTMLInputElement>('assistance')
  const picker = el<HTMLSelectElement>('yong')
  const strength = () => slider.valueAsNumber / 100
  // Magnify the lesson crops equally, without changing brush size, sample
  // coordinates or speed. A hand-drawn comparison always uses the full sheet.
  let crop: { x: number, y: number, size: number } | undefined
  const replaySheet = layer(SIDE)
  const trials = (['Original', ...models] as const).map(name => {
    const baseline = name === 'Original'
    const model = baseline ? 'Natural' : name
    const card = document.createElement('div')
    card.className = 'paper trial'
    card.hidden = baseline
    card.innerHTML = `<canvas class="interactive" width="640" height="640"></canvas>
      ${baseline ? '<h2></h2>' : `<button><span></span> ${icon('check')}</button>`}<p></p>`
    el('trials').append(card)
    const canvas = card.querySelector('canvas')!
    const button = card.querySelector('button')
    const ctx = context(canvas)
    const still = layer(SIDE)
    function restore(source = still) {
      clear(ctx)
      if (crop) ctx.drawImage(source.canvas, crop.x, crop.y, crop.size, crop.size, 0, 0, SIDE, SIDE)
      else ctx.drawImage(source.canvas, 0, 0)
    }
    function trialStroke(stroke: Stroke) {
      return { ...stroke, model, script: selectedScript(), assistance: baseline ? 0 : strength() }
    }
    return { ctx, button, model, card, live: livePreview(ctx), still, restore, trialStroke, baseline }
  })
  const physical = trials.find(t => t.model === 'Physical')!
  const others = trials.filter(t => t !== physical)
  const natural = others.find(t => t.model === 'Natural' && !t.baseline)!

  function labelNatural(stroke: Stroke) {
    const { card } = natural
    const mix = Math.round((stroke.speedMix ?? defaultSpeedMix) * 100)
    const ends = stroke.tipStyle === 'Pointed' ? t('Both ends taper to points.', '起收笔均为尖锋。')
      : stroke.tipStyle === 'Flat' ? t('Both ends stay broad.', '起收笔均保持原宽。')
      : t('Pause for a broad stop.', '收笔时稍顿，笔画更厚实。')
    const route = stroke.studyRole && selectedScript() ? t('Guided stroke', '范字笔画')
      : paired ? naturalRoute(stroke).map(m => `${m} ${t(techniques[m], strokes[m])}`).join(' → ') : ''
    const label = selectedScript() ? el<HTMLSelectElement>('script-style').selectedOptions[0].text : brushName('Natural')
    card.querySelector('span')!.textContent = label + (paired ? ` · ${slider.value}%` : '')
    const fallback = selectedScript() && strength() ? t('Free gesture · Follow your own rhythm.', '自由笔画，随手势提按。')
      : t('No clear route. Original edges retained.', '未识别出笔法，保留原笔迹。')
    card.querySelector('p')!.textContent = paired ? route || fallback
      : t(`${mix}% speed response · ${slider.value}% assistance. ${ends}`, `速度响应 ${mix}% · 辅助 ${slider.value}%。${ends}`)
  }

  function renderNatural(stroke: Stroke) {
    const { still, trialStroke } = natural
    labelNatural(stroke)
    clear(still)
    paint(still, simulate(trialStroke(stroke)), stroke.seed)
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
    cancelAnimationFrame(frame)
    if (frame) liftBrush()
    frame = 0
    replaying = false
    setPlaying('replay', false)
  }

  // Save the finished comparison before animating the lift. Interrupting
  // playback or immediately touching down again cannot truncate the mark.
  function cache(stroke: Stroke, painted?: number) {
    if (rendered === stroke) return
    crop = undefined
    if (paired && yong.includes(stroke)) {
      const xs = stroke.samples.map(p => p.x), ys = stroke.samples.map(p => p.y)
      const x = Math.min(...xs), y = Math.min(...ys)
      const w = Math.max(...xs) - x, h = Math.max(...ys) - y
      const size = Math.max(w, h) + stroke.size * 2.4
      crop = { x: x + (w - size) / 2, y: y + (h - size) / 2, size }
    }
    renderNatural(stroke)
    for (const { card, still, trialStroke } of others) {
      if (card.hidden || card === natural.card) continue
      clear(still)
      paint(still, simulate(trialStroke(stroke)), stroke.seed)
    }
    if (!paired) {
      clear(physical.still)
      if (painted !== undefined) physical.still.drawImage(physical.ctx.canvas, 0, 0)
      paintFrames(physical.still, physicalRecord(stroke), painted)
    }
    rendered = stroke
    picker.value = String(yong.indexOf(stroke) + 1 || '')
    pressed('recording', current === last)
    pressed('example', current === example)
  }

  function show(stroke = last ?? example) {
    if (writing()) return
    stop()
    current = stroke
    cache(stroke)
    trials.forEach(t => t.restore())
  }

  function finish(samples: Sample[], showBrush: boolean) {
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
    if (!showBrush) liftBrush()
    let next = paintFrames(physical.ctx, record, deposited, record.releaseTime)
    cache(current, next)
    others.forEach(t => t.restore())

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
      if (showBrush && pose) placePhysical(physical.ctx.canvas, pose)
      frame = requestAnimationFrame(lift)
    }
    frame = requestAnimationFrame(lift)
  }

  for (const { ctx, model, button } of trials) {
    const { canvas } = ctx
    if (button) button.onclick = () => {
      if (writing()) return
      if (frame) show(current)
      choose(model)
    }
    listen(canvas, {
      start(point) {
        stop()
        trials.forEach(t => t.live.reset())
        current = { ...brush(), model, samples: [point] }
        startSound()
        if (paired) {
          placeBrush(canvas, point, 0)
          return true
        }
        contact = new PhysicalBrush(current)
        const pose = contact.advance(current.samples)
        deposited = paintFrames(physical.ctx, contact.record)
        if (model === 'Physical') placePhysical(canvas, pose)
        else placeBrush(canvas, point, 0)
        return true
      },
      preview(samples, dwell) {
        if (contact) {
          const pose = contact.advance(samples, dwell?.t)
          deposited = paintFrames(physical.ctx, contact.record, deposited)
          if (model === 'Physical') {
            placePhysical(canvas, pose)
            sound.stroke(pose.speed, pose.pressure, pose.ink)
          }
        }
        for (const t of others) {
          if (t.card.hidden) continue
          const tip = t.live.extend(t.trialStroke({ ...current, samples }), dwell)
          if (t.ctx.canvas === canvas) {
            placeBrush(canvas, tip, tip.r)
            sound.stroke(tip.speed, tip.r * 2 / current.size, tip.ink)
          }
        }
      },
      finish: samples => finish(samples, model === 'Physical')
    })
  }

  function labelComparison() {
    el('lab-title').textContent = paired ? t('The eight methods of 永', '永字八法') : t('Natural and Physical', '自然笔与仿真笔')
    el('lab-hint').textContent = paired
      ? t('Draw on either sheet. The slider also adjusts Natural on the desk.', '任选一张纸试写。此处的辅助强度也会应用到书写时的自然笔。')
      : t('Draw on either sheet. Select a brush to use it on the desk.', '任选一张纸试写。点选笔型，即可在书写时使用。')
  }

  function localize() {
    labelComparison()
    setPlaying('replay', replaying)
    for (const { card, button, ctx, model, baseline } of trials) {
      const name = baseline ? t('Original', '原笔迹') : brushName(model)
      ctx.canvas.setAttribute('aria-label', t('Draw with ' + name, baseline ? '试写原笔迹' : '用' + name + '试写'))
      button?.setAttribute('aria-label', t('Use ' + name, '使用' + name))
      if (baseline) {
        card.querySelector('h2')!.textContent = name + ' · 0%'
        card.querySelector('p')!.textContent = t('Natural with assistance off.', '自然笔，已关闭笔法辅助。')
      } else if (model === 'Physical') {
        card.querySelector('span')!.textContent = name
        card.querySelector('p')!.textContent = t('Bristles grip and slide. Dry bundles spread apart.', '笔毫随运笔而弯曲滑动，墨少时散开。')
      } else labelNatural(current)
    }
  }

  function compare(value: boolean) {
    if (writing() || paired === value) return
    paired = value
    pressed('compare-brushes', !paired)
    pressed('compare-natural', paired)
    el('natural-controls').hidden = !paired
    el('experiment').classList.toggle('paired', paired)
    labelComparison()
    for (const t of trials) t.card.hidden = paired ? t.model !== 'Natural' : t.baseline
    rendered = undefined
    show(current)
  }
  el('compare-brushes').onclick = () => compare(false)
  el('compare-natural').onclick = () => compare(true)
  picker.onchange = () => show(yong[Number(picker.value) - 1])

  el('example').onclick = () => show(example)
  el('recording').disabled = true
  el('recording').onclick = () => show()
  el('replay').onclick = () => {
    if (writing()) return
    if (replaying) return show(current)
    stop()
    replaying = true
    setPlaying('replay', true)
    trials.forEach(t => t.live.reset())
    const record = paired ? undefined : physicalRecord(current)
    const duration = Math.max(1, record?.duration ?? current.samples.at(-1)!.t - current.samples[0].t)
    const playTime = Math.min(5000, Math.max(800, duration))
    const samples = playbackSamples(current.samples, 14 * duration / playTime)
    // Both sheets replay together. Only the selected brush drives the sound.
    const audible = !paired && selected === 'Physical' ? physical : natural
    startSound()
    const start = performance.now()
    let next = 0, released = false
    function tick(now: number) {
      const elapsed = duration * Math.max(0, now - start) / playTime
      if (elapsed >= duration) return show(current)
      if (record) {
        const previous = next
        next = paintFrames(physical.ctx, record, next, elapsed)
        if (audible === physical && next > previous && elapsed < record.releaseTime) {
          const pose = record.frames[next - 1]
          sound.stroke(pose.speed, pose.pressure, pose.ink)
        }
      }
      if (!record || elapsed < record.releaseTime) {
        const visible = samples.filter(s => s.t <= samples[0].t + elapsed)
        for (const t of others) {
          if (t.card.hidden) continue
          const trial = t.trialStroke({ ...current, samples: visible })
          let tip
          if (paired) {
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
        others.forEach(t => t.restore())
        released = true
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  return {
    stop, remember, localize,
    show() {
      rendered = undefined
      show()
    },
    adjust() {
      if (writing()) return
      stop()
      renderNatural(current)
      trials.forEach(t => t.restore())
    },
    select(model: Model) {
      selected = model
      for (const trial of trials) trial.button?.setAttribute('aria-pressed', String(model === trial.model))
    }
  }
}
