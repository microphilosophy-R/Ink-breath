import { clamp, SIDE, type Sample, type Stroke } from './model.ts'
import { guidance, makeBrushControls } from './brushControls.ts'
import { liftBrush, placeBrush, placePhysical } from './follower.ts'
import { finishQueue } from './finish.ts'
import { clear, context, drawMark, keepPhysicalLayer, layer, livePreview, type Mark } from './ink.ts'
import { writing } from './input.ts'
import { cancelPressure, listenWithPressure } from './pressure.ts'
import { android, connectAndroid, savePng } from './android.ts'
import { parseInvite } from './invite.ts'
import { invitation, openInvitation } from './inviteDialog.ts'
import { setupOffline } from './offline.ts'
import { makeLab } from './lab.ts'
import { setupLanguage, t } from './language.ts'
import { lessons } from './lessons.ts'
import { initialLoad, PhysicalBrush } from './physical.ts'
import { paintFrames } from './physicalInk.ts'
import { labelLesson, lessonRole, loadLesson, stopWatching, watch, watching } from './reference.ts'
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
const cursor = el('cursor')
const help = el<HTMLDialogElement>('instructions')
const stone = el('stone')
const inkLabel = el('level')
const inkRing = document.getElementById('level-ring')!
let mode: 'practice' | 'free' | 'lab' = 'practice'
let lesson = 0
let water = false
let guide = true
let grid = true, freeGrid = false
let seal = false
let ink = 0.88, seed = 123
let active: Stroke
let sheet: Sheet
const controls = makeBrushControls(() => ink, () => {
  if (mode === 'lab') lab.adjust()
  else {
    stopWatching()
    seal = false
    if (mode === 'practice') loadLesson(lesson, settings().script)
    update()
  }
})
const { settings } = controls
const brush = () => ({ ...settings(), ink, seed: ++seed })
const lab = makeLab(brush, controls, sound)

function showHint() {
  const { model, tipStyle } = settings()
  const behavior = model === 'Natural' ? tipStyle : model
  const strokeHint = behavior === 'Auto' ? t('Slow for broad strokes · Fast for fine lines', '慢写笔画粗 · 快写笔画细') : guidance(behavior)[0]
  el('hint').textContent = seal ? t('Tap the sheet to place your seal', '轻点纸面钤印')
    : watching() ? t('Watch the stroke order', '观看笔顺演示')
    : ink < 0.15 ? t('Hold the inkstone or Space to refill', '按住砚台或空格键蘸墨')
    : model === 'Physical' ? t('① Trace a path   ② Control pressure', '① 画走向　② 控制提按')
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
  mode = next
  for (const id of ['practice', 'free', 'lab']) pressed(id, id === next)
  el('desk').hidden = mode === 'lab'
  el('experiment').hidden = mode !== 'lab'
  if (mode === 'lab') {
    controls.refreshPreview()
    return lab.show()
  }
  controls.refreshRack()
  if (mode === 'practice') loadLesson(lesson, settings().script)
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
  const { model, startPressure, size } = settings()
  const contact = model === 'Physical' ? initialLoad(startPressure) : 0.55
  cursor.style.setProperty('--diameter', (seal ? 48 : Math.max(6, size * contact)) * 100 / SIDE + '%')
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

function setDeskWriting(active: boolean) {
  el('brush-rack').inert = active
  document.body.classList.toggle('writing', active)
}

function finishMark() {
  liftBrush()
  commit(active)
  live.reset()
  lab.remember(active)
  sound.stop()
  setDeskWriting(false)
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
let beforeSketch = 0
listenWithPressure(canvas, {
  hover,
  startPressure: () => !seal && settings().model === 'Physical' ? settings().startPressure : undefined,
  pause: () => sound.stop(),
  sketch() {
    stopDip()
    stopWatching()
    setDeskWriting(true)
    beforeSketch = ink
    cursor.style.display = 'none'
    update()
    el('reference').classList.add('ghost')
  },
  discard() {
    physical = undefined
    sound.stop()
    liftBrush()
    live.reset()
    level(beforeSketch)
    setDeskWriting(false)
    update()
  },
  start(point) {
    stopDip()
    canvas.focus({ preventScroll: true })
    stopWatching()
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
    if (active.model === 'Physical') {
      physical = new PhysicalBrush(active)
      painted = 0
      onPaper(active.samples)
    } else {
      placeBrush(canvas, point, 0)
      finishing.prepare()
    }
    setDeskWriting(true)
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

function labelSurface() {
  setIcon('surface', water ? 'water' : 'paper')
  const name = water ? t('Water cloth', '水写布') : t('Xuan paper', '宣纸')
  const hint = water ? t('Switch to Xuan paper', '换用宣纸')
    : t('Switch to water cloth · Ink fades in 30 seconds', '换用水写布 · 笔迹将在 30 秒内淡去')
  el('surface-label').textContent = name
  el('surface').title = hint
  el('surface').setAttribute('aria-label', name + ' · ' + hint)
}
el('surface').onclick = () => {
  if (writing()) return
  water = !water
  labelSurface()
  changeSheet()
}
setInterval(() => {
  if (!water || mode === 'lab' || sheet.empty || writing() || lifting || wiki.open || invitation.open) return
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
  loadLesson(lesson, settings().script)
  changeSheet()
}
el('previous').onclick = () => step(-1)
el('next').onclick = () => step(1)
el('invite').onclick = () => {
  if (writing()) return
  stopDip()
  stopWatching()
  update()
  const page = sheet.page
  const start = performance.now()
  invitation.onclose = () => {
    if (water) page.born += performance.now() - start
  }
  openInvitation({ glyph: lessons[lesson].glyph, brush: controls.key })
}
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
  if (watching()) {
    stopWatching()
    update()
  }
  if (mode === 'lab') lab.stop()
  const paused = water && mode !== 'lab' && !sheet.empty ? sheet.page : undefined
  const start = performance.now()
  openWiki(mode === 'practice' ? lessons[lesson].glyph : '', settings().script, (glyph, selectedScript) => {
    if (paused) paused.born += performance.now() - start
    const target = lessons.findIndex(item => item.glyph === glyph)
    if (target === -1) return
    lesson = target
    if (selectedScript) {
      controls.select(selectedScript)
      guide = true
    }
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
  if (help.open || wiki.open || invitation.open || mode === 'lab' || writing()) return
  if (e.key === 'Escape') {
    stopWatching()
    seal = false
    update()
  }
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

function followInvitation() {
  const prompt = parseInvite(location.hash)
  if (!prompt || writing() || help.open || wiki.open || invitation.open) return
  settleLift()
  stopDip()
  lesson = lessons.findIndex(item => item.glyph === prompt.glyph)
  guide = true
  controls.select(prompt.brush)
  switchMode('practice')
}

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
  controls.localize()
  showHint()
  lab.localize()
})

followInvitation()
window.addEventListener('hashchange', followInvitation)

connectAndroid(() => {
  if (cancelPressure()) return true
  if (invitation.open) invitation.close()
  else if (help.open) help.close()
  else if (writing()) return true
  else if (watching() || seal) {
    stopWatching()
    seal = false
    update()
  } else if (mode === 'lab') switchMode(el('lesson').hidden ? 'free' : 'practice')
  else return false
  return true
})
