import assert from 'node:assert/strict'
import test from 'node:test'
import { models, sample, simulate } from '../src/brush.ts'

test('the brush menu and comparison use Natural and Physical only', () => {
  assert.deepEqual(models, ['Natural', 'Physical'])
})

function trace(samples, model = 'Natural', lifted = true, ink = 0.9, smoothness = 0) {
  return simulate({ samples, model, ink, size: 56, seed: 7, smoothness }, lifted)
}

function line(steps, length, ms) {
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: 100 + length * i / steps, y: 250, t: ms * i / steps
  }))
}

test('normalize all devices to the same timed path and ignore pressure', () => {
  const rect = { left: 20, top: 30, width: 320, height: 320 }
  const point = { clientX: 100, clientY: 190, timeStamp: 20, pressure: 0.5 }
  for (const pointerType of ['mouse', 'touch', 'pen']) {
    const down = sample({ ...point, pointerType }, rect)
    assert.deepEqual(down, { x: 160, y: 320, t: 20 })
    const up = sample({ ...point, pointerType, pressure: 0, timeStamp: 19 }, rect, down)
    assert.deepEqual(up, down)
  }
})

test('a dry tap leaves a dot and dwelling enlarges it without moving', () => {
  const tap = trace(line(1, 0, 0), 'Natural', true, 0)
  const held = trace(line(1, 0, 220), 'Natural', true, 0)
  assert.ok(tap[0].r > 0)
  assert.equal(held.length, 1)
  assert.equal(held[0].distance, 0)
  assert.ok(held[0].r > 2 * tap[0].r)
})

test('a flick tapers inside the gesture while a planted finish stays broad', () => {
  const flick = line(8, 300, 160)
  const preview = trace(flick, 'Natural', false)
  const final = trace(flick)
  const stop = trace([...flick, { ...flick.at(-1), t: 360 }])
  assert.ok(final.at(-1).r < preview.at(-1).r / 2)
  assert.ok(stop.at(-1).r > preview.at(-1).r)
  assert.equal(final.at(-1).x, 400)
  assert.ok(final.every((p, i) => !i || p.x >= final[i - 1].x))
  const next = trace([{ x: 32, y: 35, t: 161 }])
  assert.deepEqual([next[0].x, next[0].y, next[0].distance], [32, 35, 0])
})

test('a turn alone adds no weight at equal speed for either speed response setting', () => {
  const run = line(10, 160, 200)
  const straight = [...run, { x: 276, y: 250, t: 220 }]
  const corner = [...run, { x: 260, y: 266, t: 220 }]
  for (const speedMix of [0, 0.5, 1]) {
    const width = samples => simulate({ samples, model: 'Natural', size: 56, ink: 0.9, seed: 7, speedMix }, false).at(-1).r
    assert.ok(width(line(10, 160, 500)) > width(run))
    assert.equal(width(corner), width(straight))
  }
})

test('speed controls the settled width across the whole adjustment range', () => {
  const width = (length, smoothness) => trace(line(100, length, 1000), 'Natural', false, 0.9, smoothness).at(-1).r
  for (const smoothness of [0, 0.25, 0.5, 0.75, 1]) {
    assert.ok(width(200, smoothness) > 2 * width(1200, smoothness))
    assert.ok(Math.abs(width(200, smoothness) - width(200, 0)) < 0.01)
    assert.ok(Math.abs(width(1200, smoothness) - width(1200, 0)) < 0.01)
  }
})

test('Smooth eases the change in width on acceleration', () => {
  const samples = [...line(60, 160, 800), { x: 450, y: 250, t: 900 }]
  const width = smoothness => trace(samples, 'Natural', false, 0.9, smoothness).at(-1).r
  assert.ok(width(0) < width(0.5) && width(0.5) < width(1))
})

test('60 and 120 Hz recordings of the same motion agree within a sheet unit', () => {
  const a = trace(line(60, 400, 1000))
  const b = trace(line(120, 400, 1000))
  const radiusAt = (path, x) => path.reduce((best, p) =>
    Math.abs(p.x - x) < Math.abs(best.x - x) ? p : best).r
  for (const x of [130, 200, 350, 475, 500]) {
    assert.ok(Math.abs(radiusAt(a, x) - radiusAt(b, x)) < 1, 'width at x=' + x)
  }
  assert.ok(Math.abs(a.at(-1).ink - b.at(-1).ink) < 0.001)
})

test('coincident timestamps stay finite and depleted ink never goes negative', () => {
  assert.deepEqual(trace([]), [])
  const path = trace(line(6, 500, 0), 'Natural', true, 0.02)
  assert.ok(path.every(({ x, y, r, speed, distance, ink }) =>
    [x, y, r, speed, distance, ink].every(Number.isFinite)))
  assert.ok(path.every((p, i) => p.ink >= 0 && (!i || p.ink <= path[i - 1].ink)))
  assert.equal(path.at(-1).ink, 0)
})

test('a stationary pen cannot drain the brush by repeating the same sample', () => {
  const held = steps => trace(line(steps, 0, 60000)).at(-1)
  const sparse = held(1), frequent = held(1000)
  assert.ok(Math.abs(sparse.ink - frequent.ink) < 0.002)
  assert.ok(frequent.ink > 0.88)
})

test('slow and fast releases stay sharp through a short delay or minor drift', () => {
  for (const duration of [180, 2100]) {
    const move = line(60, 340, duration)
    for (const delay of [0, 35, 70, 110]) {
      const path = trace([...move, { ...move.at(-1), x: 440.6, t: duration + delay }])
      assert.ok(path[0].r < 0.1 && path.at(-1).r < 0.1)
      assert.ok(path.every(p => p.x + p.r <= 440.7), 'no earlier footprint protrudes through the tip')
    }
    assert.ok(trace([...move, { ...move.at(-1), t: duration + 215 }]).at(-1).r > 12)
  }
})

test('tip settings preserve intentional stops and allow a slow pointed hook', () => {
  const samples = [...line(20, 180, 500), { x: 280, y: 320, t: 710 }, { x: 258, y: 303, t: 810 },
    { x: 258, y: 303, t: 1120 }]
  const stroke = { model: 'Natural', samples, size: 66, seed: 42, ink: 0.9 }
  const pointed = simulate({ ...stroke, tipStyle: 'Pointed' })
  const flat = simulate({ ...stroke, tipStyle: 'Flat' })
  assert.ok(pointed[0].r < 0.1 && pointed.at(-1).r < 0.1)
  assert.ok(flat[0].r > 10 && flat.at(-1).r > 10)
  assert.deepEqual(pointed.map(p => [p.x, p.y]), flat.map(p => [p.x, p.y]))
  assert.ok(simulate({ ...stroke, samples: line(1, 0, 250), tipStyle: 'Pointed' })[0].r > 10)
})

test('a mouse can plant the entry and lift for a point', () => {
  const planted = trace([{ x: 100, y: 250, t: 0 }, { x: 106, y: 250, t: 250 },
    { x: 350, y: 250, t: 635 }])
  assert.ok(planted.slice(0, 20).some(p => p.r > 10))
  assert.ok(planted.at(-1).r < 0.1)
})

test('a fast stroke widens gradually into a planted stop', () => {
  const samples = [...line(20, 320, 200), { x: 420, y: 250, t: 410 }]
  const path = trace(samples)
  const shoulder = path.find(p => p.distance > 300)
  const stop = path.at(-1)
  assert.ok(shoulder.r < stop.r)
  assert.ok(stop.r < shoulder.r + 6)
  assert.ok(path.filter(p => p.distance >= 300).every((p, i, tail) =>
    !i || p.r - tail[i - 1].r <= 0.5 * (p.distance - tail[i - 1].distance)))
})

test('adjustment rounds corners and Auto tips progressively without shifting either endpoint', () => {
  const samples = [...line(40, 200, 500), { x: 300, y: 450, t: 1000 }]
  let gap = -1, entry = 0, exit = 0
  for (const smoothness of [0, 0.25, 0.5, 0.75, 1]) {
    const path = trace(samples, 'Natural', true, 0.9, smoothness)
    const first = path[0], last = path.at(-1)
    const corner = Math.min(...path.map(p => Math.hypot(p.x - 300, p.y - 250)))
    assert.deepEqual([first.x, first.y, last.x, last.y], [100, 250, 300, 450])
    assert.ok(corner > gap && first.r > entry && last.r > exit)
    assert.ok(path.every((p, i) => !i || p.x >= path[i - 1].x - 1e-6 && p.y >= path[i - 1].y - 1e-6))
    gap = corner
    entry = first.r
    exit = last.r
  }
  assert.ok(gap > 12 && exit > 10)
  const pointed = simulate({ samples, size: 56, ink: 0.9, seed: 7, model: 'Natural', smoothness: 1, tipStyle: 'Pointed' })
  assert.ok(pointed.at(-1).r < 0.1)
})
