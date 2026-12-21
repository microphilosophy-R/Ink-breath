import { clamp, defaultSmoothness, defaultSpeedMix, defaultStartPressure, lerp, models, SIDE, tipStyles, type Model, type Sample, type Stroke, type TipStyle } from './brush.ts'
import { liftBrush, placeBrush, placePhysical } from './follower.ts'
import { finishQueue } from './finish.ts'
import { clear, context, drawMark, keepPhysicalLayer, layer, livePreview, type Mark } from './ink.ts'
import { listen, writing } from './input.ts'
import { android, connectAndroid, savePng } from './android.ts'
import { setupOffline } from './offline.ts'
import { makeLab } from './lab.ts'
import { brushName, setupLanguage, t } from './language.ts'
import { lessons } from './lessons.ts'
import { initialLoad, PhysicalBrush } from './physical.ts'
import { paintFrames } from './physicalInk.ts'
import { labelLesson, lessonRole, loadLesson, stopWatching, watch, watching } from './reference.ts'
import { scripts, type Script } from './model.ts'
import { Sheet } from './sheet.ts'
import { BrushSound } from './sound.ts'
import { el, pressed, setIcon } from './ui.ts'
import { openWiki, wiki } from './wiki.ts'

const canvas = el<HTMLCanvasElement>('writing')
const writingLayer = context(canvas)
const live = livePreview(writingLayer)
const marks = context(el<HTMLCanvasElement>('marks'))
const finishing = finishQueue(marks)
const sound = new BrushSound()
const sheets = new Map<string, Sheet>()
const options = el('options')
const cursor = el('cursor')
const help = el<HTMLDialogElement>('instructions')
const size = el<HTMLInputElement>('size')
const smoothness = el<HTMLInputElement>('smoothness')
smoothness.valueAsNumber = defaultSmoothness * 100
const speedMix = el<HTMLInputElement>('speed-mix')
const assistance = el<HTMLInputElement>('assistance')
const stylePicker = el<HTMLSelectElement>('script-style')
const styleMark = context(el<HTMLCanvasElement>('style-mark'))
let script: Script | undefined
let standardStrength = assistance.value
let styleStrength = '100'
speedMix.valueAsNumber = defaultSpeedMix * 100
const pressure = el<HTMLInputElement>('pressure')
pressure.valueAsNumber = defaultStartPressure * 100
const swatch = context(el<HTMLCanvasElement>('swatch'))
const previewSamples = [
  [42, 91, 0], [89, 73, 190], [181, 52, 325], [265, 41, 416],
  [292, 40, 501], [322, 92, 650], [358, 92, 754], [470, 76, 923], [596, 36, 1020]
].map(([x, y, t]) => ({ x, y, t }))
// Keep the tap separate and fit even a fully planted size 94 brush. Use
// one preview scale across sizes so the slider still shows their ratio.
const physicalScale = 0.70
const physicalSamples = previewSamples.flatMap((p, i) => {
  const a = previewSamples[i - 1] ?? p
  const n = Math.max(1, Math.ceil((p.t - a.t) / 15))
  return Array.from({ length: n }, (_, j) => {
    const u = (j + 1) / n
    return { x: 210 + lerp(a.x, p.x, u) * 1.07, y: lerp(a.y, p.y, u), t: lerp(a.t, p.t, u) * 1.2 }
  })
})
const stone = el('stone')
const inkLabel = el('level')
const inkRing = document.getElementById('level-ring')!
let model: Model = 'Natural'
let tipStyle: TipStyle = 'Auto'
let mode: 'practice' | 'free' | 'lab' = 'practice'
let lesson = 0
let water = false
let guide = true
let grid = true, freeGrid = false
let seal = false
let ink = 0.88, seed = 123
let active: Stroke
let sheet: Sheet
const settings = () => ({ model, tipStyle, script, size: size.valueAsNumber, smoothness: smoothness.valueAsNumber / 100,
  speedMix: speedMix.valueAsNumber / 100, startPressure: pressure.valueAsNumber / 100,
  assistance: assistance.valueAsNumber / 100 })
const brush = () => ({ ...settings(), ink, seed: ++seed })
const lab = makeLab(brush, selectModel, sound, () => script)

function guidance(style: TipStyle | 'Physical') {
  switch (style) {
    case 'Auto': return [t('Slow down for a broad stroke.', '慢写笔画粗。'), t('Speed up for a fine line.', '快写笔画细。')]
    case 'Pointed': return [t('Both ends taper to a point.', '起笔与收笔皆为尖锋。'), t('Take your time on the turns.', '转折处不妨放慢。')]
    case 'Flat': return [t('Both ends keep their full width.', '起笔与收笔均保持原宽。'), t('Slow down for a wider stroke.', '慢写笔画更粗。')]
    case 'Physical': return [t('Move slowly to hold full width.', '缓行可让笔毫铺开。'), t('Flick as you lift for a fine tip.', '快速提笔可出锋。')]
  }
}

let swatchFrame = 0
function renderSwatch() {
  swatchFrame = 0
  if (options.hidden) return
  clear(swatch)
  const sample = { ...settings(), ink: model === 'Physical' ? ink : 0.94, seed: 7 }
  if (model === 'Physical') {
    swatch.save()
    swatch.translate(0, 66 * (1 - physicalScale))
    swatch.scale(physicalScale, physicalScale)
    drawMark(swatch, { ...sample, samples: [{ x: 60 / physicalScale, y: 66, t: 0 }] })
    drawMark(swatch, { ...sample, samples: physicalSamples })
    swatch.restore()
    swatch.fillStyle = '#85786442'
    swatch.fillRect(116, 28, 2, 76)
  } else drawMark(swatch, { ...sample, samples: previewSamples })
}

function refreshPreview() {
  el('size-value').textContent = size.value
  el('smooth-value').textContent = smoothness.value + '%'
  smoothness.setAttribute('aria-valuetext', t(smoothness.value + '% smooth', '平滑度 ' + smoothness.value + '%'))
  el('speed-value').textContent = speedMix.value + '%'
  el('assistance-value').textContent = assistance.value + '%'
  el('style-level').textContent = t('Assist ', '辅助 ') + assistance.value + '%'
  assistance.setAttribute('aria-valuetext', assistance.value + '%')
  speedMix.setAttribute('aria-valuetext', t(speedMix.value + '% direct response', '即时响应 ' + speedMix.value + '%'))
  el('pressure-value').textContent = pressure.value + '%'
  const pressures: Record<string, string> = { '0': t('Tip', '笔尖'), '50': t('Light', '轻落'), '100': t('Planted', '重按') }
  pressure.setAttribute('aria-valuetext', pressures[pressure.value] ?? pressure.value + '%')
  if (!options.hidden && !swatchFrame) swatchFrame = requestAnimationFrame(renderSwatch)
}

// A constant-speed sample shows the brush profile even on an empty sheet.
function styleSample() {
  clear(styleMark)
  drawMark(styleMark, {
    model: 'Natural', ink: .95, size: 94, seed: 5, script, assistance: script ? 1 : .5,
    samples: [{ x: 60, y: 187, t: 0 }, { x: 290, y: 158, t: 310 }, { x: 580, y: 143, t: 700 }]
  })
}

function setScript(next?: Script) {
  // Keep the regular assistance slider setting when returning to Default.
  if (script && !next) {
    styleStrength = assistance.value
    assistance.value = standardStrength
  } else if (!script && next) {
    standardStrength = assistance.value
    assistance.value = styleStrength
  }
  script = next
  stylePicker.value = next ?? ''
  el('style-level').hidden = !next
  el('assistance-style').textContent = next ? stylePicker.selectedOptions[0].dataset.zh! : '永字八法'
  styleSample()
}

function changeScript(next?: Script) {
  if (writing()) {
    stylePicker.value = script ?? ''
    return
  }
  stopWatching()
  setScript(next)
  if (next) selectModel('Natural')
  else refreshPreview()
  loadLesson(lesson, script)
  update()
  if (mode === 'lab') lab.adjust()
}

stylePicker.onchange = () => changeScript(scripts.find(key => key === stylePicker.value))

function selectTip(value: TipStyle) {
  tipStyle = value
  for (const style of tipStyles) pressed(style, style === value)
  el('tip-info').textContent = guidance(value).join(t(' ', ''))
  const [first, second] = guidance(model === 'Natural' ? value : model)
  el('free-tip').replaceChildren(first, document.createElement('br'), second)
  refreshPreview()
  showHint()
}

function selectModel(value: Model) {
  if (value === 'Physical' && script) changeScript()
  model = value
  el('model-label').textContent = brushName(value)
  for (const label of models) pressed(label, label === model)
  el('tip-options').hidden = value !== 'Natural'
  el('speed-options').hidden = value !== 'Natural'
  el('assistance-options').hidden = value !== 'Natural' && mode !== 'lab'
  el('pressure-options').hidden = value !== 'Physical'
  swatch.canvas.setAttribute('aria-label', value === 'Physical' ? t('Tap and stroke at current ink level', '当前墨量下的点与笔画') : t('Live stroke preview', '笔画实时预览'))
  selectTip(tipStyle)
  lab.select(model)
}

function fitMenu() {
  // On portrait screens the toolbar can sit well above the viewport bottom.
  const top = options.parentElement!.getBoundingClientRect().top
  options.style.maxHeight = Math.max(160, top - 22) + 'px'
}

function menu(open: boolean) {
  options.hidden = !open
  for (const id of ['settings', 'handle']) el(id).setAttribute('aria-expanded', String(open))
  if (open) {
    fitMenu()
    options.scrollTop = 0
    refreshPreview()
  }
}

function showHint() {
  const behavior = model === 'Natural' ? tipStyle : model
  const strokeHint = behavior === 'Auto' ? t('Slow for broad strokes · Fast for fine lines', '慢写笔画粗 · 快写笔画细') : guidance(behavior)[0]
  el('hint').textContent = seal ? t('Tap the sheet to place your seal', '轻点纸面钤印')
    : watching() ? t('Watch the stroke order', '观看笔顺演示')
    : ink < 0.15 ? t('Hold the inkstone or Space to refill', '按住砚台或空格键蘸墨')
    : water ? t('Water cloth · Ink fades after 30 seconds', '水写布 · 笔迹将在 30 秒内淡去')
    : !sheet.empty ? strokeHint
    : mode === 'practice' && guide ? t('Trace the character to begin', '沿着范字描写，开始练习')
    : t('Touch the paper to begin', '轻触纸面，开始书写')
}

function update() {
  const visible = mode === 'practice' && (guide || watching())
  el('reference').hidden = !visible
  el('reference').classList.toggle('ghost', !watching() && (!sheet.empty || writing()))
  el('marks').hidden = watching()
  el('grid').hidden = !(mode === 'practice' ? grid : freeGrid)
  pressed('grid-toggle', !el('grid').hidden)
  pressed('guide-toggle', visible)
  pressed('stamp', seal)
  setIcon('guide-toggle', visible ? 'eye' : 'hidden')
  cursor.classList.toggle('sealing', seal)
  el('undo').disabled = !sheet.canUndo
  el('redo').disabled = !sheet.canRedo
  el('fresh').disabled = sheet.empty
  el('save').disabled = sheet.empty
  showHint()
}

function changeSheet() {
  finishing.discard()
  const key = (mode === 'free' ? 'free' : lesson) + (water ? '-water' : '-paper')
  if (!sheets.has(key)) sheets.set(key, new Sheet())
  sheet = sheets.get(key)!
  seal = false
  stopWatching()
  if (water) sheet.evaporate(performance.now())
  sheet.draw(marks)
  marks.canvas.style.opacity = water ? String(sheet.opacity(performance.now())) : '1'
  el('sheet').classList.toggle('cloth', water)
  update()
}

function switchMode(next: typeof mode) {
  if (writing()) return
  stopWatching()
  lab.stop()
  menu(false)
  mode = next
  if (mode === 'lab') el('natural-controls').prepend(el('script-picker'), el('assistance-options'))
  else {
    el('speed-options').after(el('assistance-options'))
    el('free-info').after(el('script-picker'))
  }
  el('assistance-options').hidden = mode !== 'lab' && model !== 'Natural'
  for (const id of ['practice', 'free', 'lab']) pressed(id, id === next)
  el('desk').hidden = mode === 'lab'
  el('experiment').hidden = mode !== 'lab'
  if (mode === 'lab') return lab.show()
  el('lesson').hidden = mode !== 'practice'
  el('guide-toggle').hidden = mode !== 'practice'
  el('free-info').hidden = mode !== 'free'
  changeSheet()
}

function commit(mark: Mark) {
  sheet.add(mark)
  if ('model' in mark && mark.model === 'Natural') {
    const remaining = finishing.enqueue(mark, () => {
      // Include coalesced events and the release point, even on a quick tap.
      const tip = live.extend(mark)
      marks.drawImage(canvas, 0, 0, SIDE, SIDE)
      return tip.ink
    })
    if (remaining !== undefined) level(remaining)
  } else {
    finishing.flush()
    drawMark(marks, mark)
  }
  marks.canvas.style.opacity = '1'
  update()
}

function level(value: number) {
  const wasLow = ink < 0.15
  ink = clamp(value)
  const label = Math.round(ink * 100) + '%'
  if (inkLabel.textContent !== label) inkLabel.textContent = label
  const offset = (100 * (1 - ink)).toFixed(1)
  if (inkRing.style.strokeDashoffset !== offset) inkRing.style.strokeDashoffset = offset
  if (wasLow !== (ink < 0.15)) stone.parentElement!.classList.toggle('low', ink < 0.15)
}

function hover(e: PointerEvent) {
  if (e.pointerType === 'touch' || writing()) return
  cursor.style.display = 'block'
  cursor.style.left = e.offsetX + 'px'
  cursor.style.top = e.offsetY + 'px'
  const contact = model === 'Physical' ? initialLoad(pressure.valueAsNumber / 100) : 0.55
  cursor.style.setProperty('--diameter', (seal ? 48 : Math.max(6, size.valueAsNumber * contact)) * 100 / SIDE + '%')
}

let physical: PhysicalBrush | undefined
let painted = 0, lifting = 0

function onPaper(points: Sample[], now?: number) {
  const pose = physical!.advance(points, now)
  painted = paintFrames(writingLayer, physical!.record, painted)
  placePhysical(canvas, pose)
  sound.stroke(pose.speed, pose.pressure, pose.ink)
  level(pose.ink)
}

function finishMark() {
  liftBrush()
  commit(active)
  live.reset()
  lab.remember(active)
  sound.stop()
  document.body.classList.remove('writing')
}

// A release starts a short physical lift. Finish any remaining contact
// before the next action, so rapid strokes, undo and refill cannot race it.
function settleLift() {
  if (!physical || !lifting) return
  cancelAnimationFrame(lifting)
  lifting = 0
  paintFrames(writingLayer, physical.record, painted)
  keepPhysicalLayer(active, canvas)
  level(physical.record.ink)
  physical = undefined
  finishMark()
}

function beginLift(samples: Sample[]) {
  const brush = physical!
  brush.release(samples)
  const { record } = brush
  const start = performance.now()
  painted = paintFrames(writingLayer, record, painted, record.releaseTime)
  const tick = (now: number) => {
    const elapsed = record.releaseTime + Math.max(0, now - start)
    if (elapsed >= record.duration) return settleLift()
    painted = paintFrames(writingLayer, record, painted, elapsed)
    const pose = brush.liftPoses.get(painted - 1)
    if (pose) {
      placePhysical(canvas, pose)
      sound.stroke(pose.speed, pose.pressure, pose.ink)
      level(pose.ink)
    }
    lifting = requestAnimationFrame(tick)
  }
  lifting = requestAnimationFrame(tick)
}

document.addEventListener('pointerdown', settleLift, true)
document.addEventListener('pointerup', () => sound.resume(), true)
document.addEventListener('click', e => {
  if ((e.target as Element).closest('button')) settleLift()
}, true)
window.addEventListener('keydown', e => {
  if (e.code === 'Space' || e.key.startsWith('Arrow') || e.ctrlKey || e.metaKey || e.key === 'Escape') settleLift()
}, true)
canvas.addEventListener('pointerenter', hover)
canvas.addEventListener('pointermove', hover)
canvas.onpointerleave = () => { cursor.style.display = 'none' }
listen(canvas, {
  hover,
  start(point) {
    stopDip()
    canvas.focus({ preventScroll: true })
    stopWatching()
    menu(false)
    sound.unlock()
    cursor.style.display = 'none'
    if (seal) {
      seal = false
      sound.seal()
      commit({ x: point.x, y: point.y, glyph: '静' })
      return false
    }
    active = { ...brush(), samples: [point], practicingYong: mode === 'practice' && lessons[lesson].glyph === '永' }
    sound.touch(active.ink)
    if (model === 'Physical') {
      physical = new PhysicalBrush(active)
      painted = 0
      onPaper(active.samples)
    } else {
      placeBrush(canvas, point, 0)
      finishing.prepare()
    }
    document.body.classList.add('writing')
    update()
    el('reference').classList.add('ghost')
    return true
  },
  preview(samples, dwell) {
    if (physical) return onPaper(samples, dwell?.t)
    if (active.script && mode === 'practice' && guide) active.studyRole = lessonRole(samples)
    const tip = live.extend({ ...active, samples }, dwell)
    placeBrush(canvas, tip, tip.r)
    sound.stroke(tip.speed, tip.r * 2 / active.size, tip.ink)
    level(tip.ink)
  },
  finish(samples) {
    active.samples = samples
    if (physical) return beginLift(samples)
    if (active.script && mode === 'practice' && guide) active.studyRole = lessonRole(samples)
    finishMark()
  }
})
window.addEventListener('blur', settleLift)
window.addEventListener('resize', settleLift)
document.addEventListener('visibilitychange', () => { if (document.hidden) settleLift() })

for (const name of ['practice', 'free', 'lab'] as const) el(name).onclick = () => switchMode(name)
el('compare').onclick = () => switchMode('lab')
for (const style of tipStyles) el(style).onclick = () => selectTip(style)
for (const name of models) {
  const button = document.createElement('button')
  button.id = name
  button.onclick = () => selectModel(name)
  el('models').append(button)
}
size.oninput = smoothness.oninput = speedMix.oninput = pressure.oninput = refreshPreview
assistance.oninput = () => {
  refreshPreview()
  if (mode === 'lab') lab.adjust()
}
el('settings').onclick = el('handle').onclick = () => menu(options.hidden)
window.addEventListener('resize', () => {
  if (!options.hidden) fitMenu()
})
document.addEventListener('pointerdown', e => {
  if (!options.hidden && !(e.target as Element).closest('#settings, #handle, #options, #language')) menu(false)
})
function labelSurface() {
  el('surface-info').textContent = water ? t('The sheet fades 30 seconds after your last mark.', '停笔后，笔迹会在 30 秒内逐渐消失。')
    : t('Ink stays until you change sheets.', '宣纸上的笔迹不会随时间淡去。')
}
for (const name of ['water', 'paper']) {
  el(name).onclick = () => {
    if (writing()) return
    water = name === 'water'
    pressed('water', water)
    pressed('paper', !water)
    labelSurface()
    changeSheet()
  }
}
setInterval(() => {
  if (!water || mode === 'lab' || sheet.empty || writing() || lifting || wiki.open) return
  const now = performance.now()
  marks.canvas.style.opacity = String(sheet.opacity(now))
  if (sheet.evaporate(now)) {
    finishing.discard()
    clear(marks)
    update()
  }
}, 160)

function step(direction: number) {
  if (writing()) return
  lesson = (lesson + direction + lessons.length) % lessons.length
  loadLesson(lesson, script)
  changeSheet()
}
el('previous').onclick = () => step(-1)
el('next').onclick = () => step(1)
el('watch').onclick = () => {
  if (writing()) return
  seal = false
  if (watching()) stopWatching()
  else watch(update, sound)
  update()
}
el('grid-toggle').onclick = () => {
  if (mode === 'practice') grid = !grid
  else freeGrid = !freeGrid
  update()
}
el('guide-toggle').onclick = () => {
  stopWatching()
  guide = !guide
  update()
}
el('stamp').onclick = () => {
  stopWatching()
  seal = !seal
  update()
}
for (const command of ['undo', 'redo', 'fresh'] as const) {
  el(command).onclick = () => {
    if (writing()) return
    sheet[command]()
    changeSheet()
  }
}
el('save').onclick = () => {
  if (sheet.empty || writing()) return
  finishing.flush()
  const output = layer()
  output.fillStyle = water ? '#e7e7dd' : '#fcfaf2'
  output.fillRect(0, 0, SIDE, SIDE)
  output.globalAlpha = Number(marks.canvas.style.opacity)
  output.drawImage(marks.canvas, 0, 0, SIDE, SIDE)
  savePng(output.canvas, mode === 'practice' ? lessons[lesson].name : 'free')
}

let dipFrame = 0, dipTime = 0
function soak(now: number) {
  level(ink + Math.max(0, now - dipTime) / 1850)
  dipTime = now
  sound.dip(ink)
  if (ink >= 1) return stopDip()
  dipFrame = requestAnimationFrame(soak)
}
function startDip() {
  if (dipFrame || writing() || mode === 'lab') return
  sound.unlock()
  stone.parentElement!.classList.add('dipping')
  dipTime = performance.now()
  dipFrame = requestAnimationFrame(soak)
}
function stopDip() {
  if (dipFrame && model === 'Physical') refreshPreview()
  cancelAnimationFrame(dipFrame)
  dipFrame = 0
  stone.parentElement!.classList.remove('dipping')
  sound.stopDip()
  showHint()
}
stone.onpointerdown = e => {
  if (e.button || !e.isPrimary) return
  stone.setPointerCapture(e.pointerId)
  startDip()
}
stone.onpointerup = stone.onpointercancel = stone.onlostpointercapture = stopDip
stone.onclick = e => {
  if (!e.detail && !writing()) {
    level(1)
    stopDip()
  }
}
window.addEventListener('blur', stopDip)

function labelSound() {
  pressed('sound', sound.enabled)
  setIcon('sound', sound.enabled ? 'wave' : 'mute')
  el('sound').querySelector('span')!.textContent = sound.enabled ? t('Sound on', '音效开') : t('Sound off', '音效关')
}
el('sound').onclick = () => {
  sound.toggle()
  labelSound()
}
el('help').onclick = () => {
  help.showModal()
  help.scrollTop = 0
}
el('close').onclick = () => help.close()
// The Android host disallows embedded documents. Keep its offline desk intact.
el('wiki-open').hidden = android
el('wiki-open').onclick = () => {
  if (writing()) return
  stopDip()
  menu(false)
  if (watching()) {
    stopWatching()
    update()
  }
  if (mode === 'lab') lab.stop()
  const paused = water && mode !== 'lab' && !sheet.empty ? sheet.page : undefined
  const start = performance.now()
  openWiki(mode === 'practice' ? lessons[lesson].glyph : '', script, (glyph, selectedScript) => {
    if (paused) paused.born += performance.now() - start
    const target = lessons.findIndex(item => item.glyph === glyph)
    if (target === -1) return
    lesson = target
    if (selectedScript) {
      setScript(selectedScript)
      selectModel('Natural')
      guide = true
    }
    loadLesson(lesson, script)
    switchMode('practice')
    canvas.focus({ preventScroll: true })
    canvas.scrollIntoView({ block: 'nearest' })
  })
}
el('fullscreen').hidden = !document.fullscreenEnabled
el('fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
function labelFullscreen() {
  setIcon('fullscreen', document.fullscreenElement ? 'shrink' : 'expand')
  const label = document.fullscreenElement ? t('Exit full screen', '退出全屏') : t('Full screen', '全屏')
  el('fullscreen').setAttribute('aria-label', label)
  el('fullscreen').title = label
}
document.onfullscreenchange = labelFullscreen

window.addEventListener('keydown', e => {
  if (help.open || wiki.open || mode === 'lab' || writing()) return
  if (e.key === 'Escape') {
    stopWatching()
    menu(false)
    seal = false
    update()
  }
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
  if (e.code === 'Space' && (!document.activeElement?.matches('button:focus-visible') || e.target === stone)) {
    e.preventDefault()
    if (!e.repeat) startDip()
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    el(e.shiftKey ? 'redo' : 'undo').click()
  } else if (mode === 'practice' && e.key === 'ArrowLeft') step(-1)
  else if (mode === 'practice' && e.key === 'ArrowRight') step(1)
})
window.addEventListener('keyup', e => {
  if (e.code === 'Space') stopDip()
})

setScript()
loadLesson(lesson)
level(ink)
changeSheet()
const refreshOffline = import.meta.env.MODE === 'pages' ? setupOffline() : undefined
setupLanguage(el('language'), () => {
  refreshOffline?.()
  labelLesson(lesson)
  labelSound()
  labelFullscreen()
  labelSurface()
  for (const name of models) el(name).textContent = brushName(name)
  selectModel(model)
  lab.localize()
  if (!options.hidden) fitMenu()
})

connectAndroid(() => {
  if (help.open) help.close()
  else if (writing()) return true
  else if (!options.hidden) menu(false)
  else if (watching() || seal) {
    stopWatching()
    seal = false
    update()
  } else if (mode === 'lab') switchMode(el('lesson').hidden ? 'free' : 'practice')
  else return false
  return true
})
