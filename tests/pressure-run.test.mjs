import test from 'node:test'
import assert from 'node:assert/strict'
import { PressureRun, timePath } from '../src/pressureRun.ts'

const path = [{ x: 20, y: 10, t: 100 }, { x: 120, y: 10, t: 400 },
  { x: 120, y: 10, t: 700 }, { x: 100, y: 160, t: 1000 }]

test('a quick path retains its turn and the stationary portion of a horizontal', () => {
  assert.deepEqual(timePath(path).map(p => p.t), [0, 1200, 2400, 3600])
  assert.equal(path[0].t, 100)
  const run = new PressureRun(path, .5)
  run.control(0, 0)
  run.control(1200, -1)
  run.control(1700, 0)
  assert.equal(run.last.load, .25)
  run.advance(2160)
  assert.deepEqual(run.last, { x: 120, y: 10, load: .25, t: 2160 })
  run.advance(4000)
  assert.equal(run.done, true)
  assert.deepEqual(run.last, { x: 100, y: 160, load: .25, t: 3600 })
})

test('no input freezes time, pressure and position before, between and after steps', () => {
  const run = new PressureRun(path, .5)
  run.advance(5400)
  assert.equal(run.samples.length, 1)
  run.control(7100, 1)
  run.control(7101)
  assert.equal(run.last.t, 60)
  assert.equal(run.last.load, .53)
  const paused = structuredClone(run.samples)
  run.advance(87700)
  assert.deepEqual(run.samples, paused)
  run.control(87700, 0)
  run.control(87820)
  assert.equal(run.last.t, 180)
  assert.equal(run.last.load, .53)
  assert.ok(run.last.x > paused.at(-1).x)
  run.control(88000, -1)
  run.control(88000)
  run.advance(88888)
  assert.equal(run.last.load, .5)
  assert.equal(run.last.t, 240)
})

test('waiting between controls does not add a pause to the pressure recording', () => {
  function write(wait) {
    const run = new PressureRun(path, .5)
    run.control(0, 1)
    run.control(265)
    run.control(265 + wait, 0)
    run.control(680 + wait, -1)
    run.advance(4200 + wait)
    assert.ok(run.done)
    return run.samples
  }
  assert.deepEqual(write(0), write(60000))
})

test('button changes between animation frames are repeatable and lift ends the path once', () => {
  function write(step) {
    const run = new PressureRun(path, .5)
    let now = 0
    for (const [when, direction] of [[28, 1], [118, 0], [337, -1], [1800, 0]]) {
      while (now + step < when) run.advance(now += step)
      run.control(when, direction)
      now = when
    }
    assert.ok(run.done)
    assert.equal(run.last.load, 0)
    assert.equal(run.last.t, 1399)
    assert.equal(run.last.x, 120)
    const end = run.samples.length
    run.control(2300, 1)
    run.advance(2400)
    assert.equal(run.samples.length, end)
    return run.samples
  }
  assert.deepEqual(write(7), write(175))
})

test('a dot accepts pressure while stationary and full pressure releases without a delay', () => {
  const run = new PressureRun([path[0]], .5)
  run.control(0, 1)
  run.control(1300, -1)
  assert.equal(run.last.load, 1)
  run.advance(1500)
  assert.equal(run.last.load, .9)
  run.advance(3400)
  assert.deepEqual(run.last, { x: 20, y: 10, t: 3300, load: 0 })
})

test('coincident timestamps retain the direction of a fast gesture', () => {
  const run = new PressureRun(path.map(p => ({...p, t: 1})), .4)
  run.control(0, 0)
  run.advance(3600)
  assert.ok(run.samples.some(p => p.x === 120 && p.y === 10))
  assert.ok(run.samples.every(p => p.load === .4))
  assert.equal(run.last.x, 100)
})
