import test from 'node:test'
import assert from 'node:assert/strict'
import { listen, writing } from '../src/input.ts'

function setup(t) {
  const win = new EventTarget()
  const doc = new EventTarget()
  const env = { window: win, document: doc, requestAnimationFrame: () => 1, cancelAnimationFrame() {} }
  for (const [name, value] of Object.entries(env)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name])
  }
  t.after(() => win.dispatchEvent(new Event('blur')))

  const captures = [], marks = [], hover = []
  function surface(start = () => true, preview = () => {}) {
    const paper = Object.assign(new EventTarget(), {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 640 }),
      setPointerCapture: id => captures.push(id)
    })
    listen(paper, {
      start, preview,
      finish: points => marks.push(points), hover: e => hover.push(e.pointerType)
    })
    return (type, x, extra = {}) => {
      const event = Object.assign(new Event(type), {
        pointerType: 'mouse', isPrimary: true, button: 0, pointerId: 1, clientX: x, clientY: 200, ...extra
      })
      paper.dispatchEvent(event)
      return event.timeStamp
    }
  }
  return { surface, win, doc, captures, marks, hover }
}

test('a faster display skips duplicate frames but still previews dwell and every new sample', t => {
  const { surface, marks } = setup(t)
  let next
  globalThis.requestAnimationFrame = callback => { next = callback; return 1 }
  globalThis.cancelAnimationFrame = () => { next = undefined }
  const calls = []
  const send = surface(undefined, (points, dwell) => calls.push([points.length, dwell?.t]))
  send('pointerdown', 30)
  const start = send('pointermove', 40)
  next(start + 5)
  next(start + 13)
  next(start + 37)
  next(start + 40)
  const moved = send('pointermove', 45)
  next(moved + 5)
  send('pointerup', 50)
  assert.deepEqual(calls, [[2, undefined], [2, start + 40], [3, undefined]])
  assert.equal(next, undefined)
  assert.equal(marks[0].length, 4)
  const again = send('pointerdown', 45)
  next(again + 5)
  assert.deepEqual(calls.at(-1), [1, undefined])
  send('pointerup', 45)
})

test('hover and keyboard shortcuts never start or change a stroke', t => {
  const { surface, win, marks, captures } = setup(t)
  const send = surface()
  const key = (type, code) => win.dispatchEvent(Object.assign(new Event(type), {
    code, key: code === 'KeyF' ? 'f' : 'Shift'
  }))
  send('pointermove', 10)
  key('keydown', 'KeyF')
  key('keydown', 'ShiftLeft')
  send('pointermove', 20, { shiftKey: true })
  assert.equal(writing(), false)
  assert.deepEqual(captures, [])

  send('pointerdown', 30, { shiftKey: true })
  key('keyup', 'KeyF')
  key('keyup', 'ShiftLeft')
  assert.equal(writing(), true)
  send('pointerup', 50)
  send('pointermove', 70)
  assert.deepEqual(marks[0].map(p => p.x), [30, 50])
  assert.ok(marks[0].every(p => !('press' in p) && !('fine' in p)))
})

test('only the captured primary pointer can move or finish a drag', t => {
  const { surface, captures, marks, hover } = setup(t)
  const send = surface(), other = surface()
  send('pointerdown', 0, { button: 2 })
  send('pointerdown', 0, { isPrimary: false })
  send('pointerdown', 10)
  other('pointerdown', 5, { pointerId: 2 })
  send('pointermove', 65, { pointerId: 2 })
  send('pointerup', 90, { pointerId: 2 })
  assert.equal(writing(), true)
  assert.deepEqual(captures, [1])
  send('pointermove', 40, {
    getCoalescedEvents: () => [20, 30].map(clientX => ({ clientX, clientY: 200, timeStamp: 0 }))
  })
  send('pointerup', 50)
  send('lostpointercapture', 55)
  assert.equal(writing(), false)
  assert.equal(marks.length, 1)
  assert.deepEqual(marks[0].map(p => p.x), [10, 20, 30, 40, 50])
  assert.deepEqual(hover, ['mouse'])
})

test('an interrupted drag closes once and permits the next contact', t => {
  const { surface, win, doc, marks, hover } = setup(t)
  const send = surface()
  for (const event of ['pointercancel', 'lostpointercapture', 'blur', 'resize', 'visibilitychange']) {
    send('pointerdown', 10)
    send('pointermove', 30)
    if (event === 'visibilitychange') {
      doc.hidden = true
      doc.dispatchEvent(new Event(event))
      doc.hidden = false
    } else if (event === 'blur' || event === 'resize') win.dispatchEvent(new Event(event))
    else send(event, 0)
    assert.equal(writing(), false)
    send('pointerup', 40)
  }
  assert.equal(marks.length, 5)
  assert.ok(marks.every(points => points.at(-1).x === 30))
  for (const pointerType of ['touch', 'pen']) {
    send('pointerdown', 50, { pointerType })
    send('pointerup', 60, { pointerType })
  }
  assert.deepEqual(hover, ['pen'])
})

test('a seal placement consumes the press without capturing the brush', t => {
  const { surface, captures, marks, hover } = setup(t)
  const send = surface(() => false)
  send('pointerdown', 20)
  send('pointermove', 30)
  send('pointerup', 40)
  assert.equal(writing(), false)
  assert.deepEqual(captures, [])
  assert.deepEqual(marks, [])
  assert.deepEqual(hover, [])
})
