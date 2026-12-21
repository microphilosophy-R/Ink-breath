import { SIDE } from './brush.ts'
import { liftBrush, placeBrush } from './follower.ts'
import { clear, context, layer, paint } from './ink.ts'
import { t } from './language.ts'
import { lessons, score } from './lessons.ts'
import type { BrushSound } from './sound.ts'
import { el, setPlaying } from './ui.ts'

const ref = context(el<HTMLCanvasElement>('reference'))
const complete = layer()
let sequence = lessons[0].strokes.map(score)
let animation = 0
let contact: BrushSound | undefined

function restore() {
  clear(ref)
  ref.drawImage(complete.canvas, 0, 0, SIDE, SIDE)
}

export function labelLesson(index: number) {
  const lesson = lessons[index]
  el('title').textContent = t(lesson.name, lesson.glyph)
  el('index').textContent = ('0' + (index + 1)).slice(-2) + ' / ' + ('0' + lessons.length).slice(-2)
  el('glyph').textContent = lesson.glyph
  el('pinyin').textContent = lesson.reading
  el('count').textContent = lesson.strokes.length + t(' strokes', ' 画')
  setPlaying('watch', watching())
}

export function loadLesson(index: number) {
  labelLesson(index)
  sequence = lessons[index].strokes.map(score)
  clear(complete)
  sequence.forEach((stroke, i) => paint(complete, stroke, 130 + i))
  restore()
}

export const watching = () => animation !== 0

function lift() {
  contact?.stop()
  contact = undefined
  liftBrush()
}

export function stopWatching() {
  if (!animation) return
  lift()
  cancelAnimationFrame(animation)
  animation = 0
  setPlaying('watch', false)
  restore()
}

export function watch(done: () => void, sound: BrushSound) {
  sound.unlock()
  setPlaying('watch', true)
  const prev = layer()
  let index = 0, start = performance.now()
  function tick(now: number) {
    const tips = sequence[index]
    const duration = 300 + tips.length * 3.1
    const elapsed = now - start
    const count = Math.min(tips.length, Math.max(1, Math.ceil(tips.length * elapsed / duration)))
    el('hint').textContent = t(`Stroke ${index + 1} of ${sequence.length}`, `第 ${index + 1} 笔，共 ${sequence.length} 笔`)
    clear(ref)
    ref.drawImage(prev.canvas, 0, 0, SIDE, SIDE)
    paint(ref, tips.slice(0, count), 130 + index)
    const tip = tips[count - 1]
    if (elapsed <= duration) {
      placeBrush(ref.canvas, tip, tip.r)
      if (!contact) {
        contact = sound
        sound.touch(tips[0].ink)
      }
      // Lesson scores carry authored widths but no timing. Match the speed
      // of the animated tip and use the desk's default 56-unit brush.
      if (count > 1) {
        const speed = (tip.distance - tips[count - 2].distance) * tips.length / duration
        sound.stroke(speed, Math.min(1, tip.r / 28), tip.ink)
      }
    } else if (contact) lift()
    if (elapsed > duration + 340) {
      clear(prev)
      prev.drawImage(ref.canvas, 0, 0, SIDE, SIDE)
      start = now
      if (++index === sequence.length) {
        stopWatching()
        done()
        return
      }
    }
    animation = requestAnimationFrame(tick)
  }
  animation = requestAnimationFrame(tick)
}
