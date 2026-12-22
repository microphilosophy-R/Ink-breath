import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { initialLoad, PhysicalBrush, physicalRecord } from '../src/physical.ts'

const point = (x, t, y = 250) => ({ x, y, t })
const line = (ms, steps = 30) => Array.from({ length: steps + 1 }, (_, i) =>
  point(130 + 240 * i / steps, 30 + i * ms / steps))
const stroke = (samples, settings) => ({ samples, model: 'Physical', size: 56, ink: 0.9, seed: 7, ...settings })
const preview = (samples, settings) => new PhysicalBrush(stroke(samples, settings)).advance(samples)

// Measure the footprint perpendicular to a horizontal pull, on both sides
// of the handle path. The nominal radius alone can hide a gap or offset.
function edges({ contacts }) {
  const above = Math.max(...contacts.map(p => 250 - p.y + p.r))
  const below = Math.max(...contacts.map(p => p.y - 250 + p.r))
  return { above, below, width: above + below }
}

test('coincident samples and abrupt reversals keep the brush in reach above the paper', () => {
  const samples = [point(80, 10, 580), point(570, 10, 30), point(90, 11, 500),
    point(90, 11, 500), point(580, 15, 20), point(62, 50, 501)]
  const brush = new PhysicalBrush(stroke(samples, { smoothness: 1, ink: 0.03 }))
  for (let i = 1; i <= samples.length; i++) {
    const p = brush.advance(samples.slice(0, i))
    assert.ok(p.root.z > 0 && p.contacts.length > 0)
    for (const chain of [p.spine, ...p.bundles]) {
      const a = chain[0], b = chain.at(-1)
      assert.ok(chain.length > 2 && chain.every(n => [n.x, n.y, n.z].every(Number.isFinite) && n.z >= 0))
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1.5 * p.size)
    }
    for (const { id, x, y, r } of p.contacts) {
      assert.deepEqual(p.bundles[id].at(-1), { x, y, z: 0 })
      assert.ok(r > 0)
    }
  }
  brush.release(samples)
  let ink = 0.03, time = 0
  for (const frame of brush.record.frames) {
    assert.ok(frame.ink >= 0 && frame.ink <= ink && frame.t >= time)
    assert.ok([frame.speed, frame.pressure, frame.t].every(Number.isFinite))
    assert.ok(frame.patches.every(Number.isFinite))
    ink = frame.ink
    time = frame.t
  }
  assert.equal(ink, 0)
})

test('entry load lowers the handle and movement changes drag independently of load', () => {
  assert.deepEqual([initialLoad(0), initialLoad(), initialLoad(1)], [0.02, 0.5, 1])
  const light = preview([point(100, 0)], { startPressure: 0 })
  const firm = preview([point(100, 0)], { startPressure: 1 })
  assert.ok(firm.pressure > light.pressure && firm.root.z < light.root.z)
  assert.ok(edges(firm).width > edges(light).width)
  for (const smoothness of [0, 0.5, 1]) {
    const slow = preview(line(950), { smoothness })
    const fast = preview(line(120), { smoothness })
    assert.ok(fast.speed > slow.speed && fast.spine.at(-1).x < slow.spine.at(-1).x)
    assert.equal(fast.pressure, slow.pressure)
    assert.equal(fast.root.z, slow.root.z)
    assert.ok(Math.abs(edges(slow).width - edges(fast).width) < 1)
  }
  const flick = [...line(630), point(425, 690)]
  assert.ok(preview(flick, { smoothness: 0 }).speed > preview(flick, { smoothness: 1 }).speed)
})

test('tip, light and planted entries keep their individual widths on holds and pulls', () => {
  const taps = [], pulls = []
  for (const startPressure of [0, 0.5, 1]) {
    const samples = [point(80, 0)]
    const brush = new PhysicalBrush(stroke(samples, { startPressure, ink: 1, smoothness: 1 }))
    const first = brush.advance(samples)
    const width = edges(first).width, ink = first.ink
    taps.push(width)
    const held = brush.advance(samples, 1300)
    assert.equal(edges(held).width, width)
    assert.equal(held.ink, ink)
    for (let i = 0; i <= 100; i++) samples.push(point(80 + 4 * i, 1300 + 10 * i))
    pulls.push(edges(brush.advance(samples)).width)
  }
  assert.ok(taps[0] < taps[1] && taps[1] < taps[2])
  assert.ok(pulls.every((width, i) => Math.abs(width - taps[i]) < 1))
})

test('a pressure pass can press down, hold and lift to zero at one point', () => {
  const samples = [{ ...point(180, 30), load: 0.1 }]
  const brush = new PhysicalBrush(stroke(samples, { startPressure: 1 }))
  const entry = structuredClone(brush.advance(samples))
  assert.equal(entry.pressure, 0.1)
  samples.push({ ...point(180, 210), load: 0.9 })
  const pressed = structuredClone(brush.advance(samples))
  assert.equal(pressed.speed, 0)
  assert.ok(pressed.root.z < entry.root.z && edges(pressed).width > edges(entry).width * 4)
  assert.equal(brush.record.frames.find(f => f.t === 90).pressure, 0.5)
  samples.push(point(180, 510))
  assert.equal(brush.advance(samples).pressure, 0.9)
  samples.push({ ...point(180, 750), load: 0 })
  const raised = brush.advance(samples)
  assert.equal(raised.contacts.length, 0)
  assert.equal(raised.pressure, 0)
  const { frames } = brush.record
  const ramp = frames.filter(f => f.t >= 480)
  assert.ok(ramp.length > 10)
  for (const f of ramp) assert.ok(Math.abs(f.pressure - 0.9 * (720 - f.t) / 240) < 1e-8)
  const ink = raised.ink
  brush.release(samples)
  assert.equal(brush.record.ink, ink)
  assert.ok(frames.filter(f => f.t >= 720).every(f => f.patches.every(v => v === 0)))
  assert.ok(brush.pose.bundles.every(nodes => nodes.at(-1).z > 0))
})

test('a timed lift spans more paper on a faster path and still follows the same load curve', () => {
  const paths = [60, 240].map(distance => {
    const samples = [{ ...point(80, 0), load: 1 }, { ...point(80 + distance, 240), load: 0.1 }]
    const brush = new PhysicalBrush(stroke(samples))
    brush.release(samples)
    for (const frame of brush.record.frames) {
      if (frame.t <= 240) assert.ok(Math.abs(frame.pressure - (1 - 0.9 * frame.t / 240)) < 1e-8)
    }
    return brush.record.frames
  })
  const halfWay = frames => frames.find(f => f.t >= 120).patches[0] - 80
  assert.ok(halfWay(paths[1]) > 3 * halfWay(paths[0]))
  const release = frames => frames.filter(f => f.t > 240).map(f => f.pressure)
  assert.deepEqual(release(paths[0]), release(paths[1]))
})

test('incremental pressure previews and rebuilding a stroke agree through a pause and lift', () => {
  const samples = [[80, 0, 0.1], [240, 360, 0.8], [315, 494, 0.8], [315, 812, 0.8],
    [315, 870, 0.55], [330, 950, 0.25], [355, 1030, 0]].map(([x, t, load]) => ({ ...point(x, t), load }))
  const mark = stroke(samples)
  const expected = physicalRecord(structuredClone(mark))
  for (const hz of [30, 60, 120]) {
    const brush = new PhysicalBrush(mark)
    for (let now = 0; now < samples.at(-1).t; now += 1000 / hz) {
      brush.advance(samples.filter(p => p.t <= now), now)
    }
    brush.release(samples)
    assert.ok(isDeepStrictEqual(brush.record, expected))
  }
})

test('the inclined brush leaves unequal edges and dry bundles fan out with less coverage', () => {
  const wet = preview(line(900), { ink: 0.95 })
  const dry = preview(line(900), { ink: 0.09 })
  const { above, below } = edges(wet)
  assert.ok(above > 0 && below > 0 && Math.abs(above - below) > 0.1)
  const spread = p => Math.max(...p.contacts.map(c => c.y)) - Math.min(...p.contacts.map(c => c.y))
  const coverage = p => p.contacts.reduce((area, c) => area + c.r ** 2, 0)
  assert.ok(spread(dry) > spread(wet))
  assert.ok(coverage(dry) < coverage(wet))
})

test('friction lets the handle move before the tip and bundles slip independently', () => {
  const samples = [point(100, 80)]
  const brush = new PhysicalBrush(stroke(samples, { startPressure: 0.8 }))
  const first = structuredClone(brush.advance(samples))
  const anchored = []
  for (let i = 1; i <= 32; i++) {
    samples.push(point(100 + i, 80 + i * 9))
    const pose = brush.advance(samples)
    assert.ok(pose.root.x > first.root.x)
    anchored.push(pose.contacts.filter(({ id, x, y }) => {
      const start = first.bundles[id].at(-1)
      return Math.hypot(start.x - x, start.y - y) < 1e-6
    }).length)
  }
  assert.ok(anchored[0] > 0)
  assert.ok(anchored.some(n => n > 0 && n < first.contacts.length))
  assert.equal(anchored.at(-1), 0)
})

test('uneven and sparse input preserve the width and drag of a constant-speed pull', () => {
  const times = [0, 6.5, 23, 54, 66.25, 128, 178, 180, 236, 241, 243,
    249, 286, 301, 360, 423, 440, 519, 527, 582, 594, 600]
  const uneven = times.map(t => point(130 + 0.4 * t, 30 + t))
  for (const [duration, path] of [[600, uneven], [1400, line(1400, 12)]]) {
    const regular = preview(line(duration))
    const actual = preview(path)
    assert.ok(Math.abs(edges(regular).width - edges(actual).width) < 1)
    assert.ok(Math.abs(regular.spine.at(-1).x - actual.spine.at(-1).x) < 1)
    assert.ok(Math.abs(regular.ink - actual.ink) < 0.002)
  }
})

test('an extra sample at the same position during a flick does not reset the speed', () => {
  const flick = line(120)
  const normal = edges(preview(flick)).width
  for (const delay of [0, 0.1]) {
    const repeated = flick.flatMap(p => [p, { ...p, t: p.t + delay }])
    assert.ok(Math.abs(edges(preview(repeated)).width - normal) < 1)
  }
})

test('a hold preserves load and settles once regardless of stationary event frequency', () => {
  const pull = line(120)
  const stop = pull.at(-1)
  const brush = new PhysicalBrush(stroke(pull))
  const { pressure, spine } = brush.advance(pull)
  const lag = stop.x - spine.at(-1).x
  assert.ok(lag > 0)
  const settled = structuredClone(brush.advance(pull, stop.t + 600))
  assert.equal(settled.pressure, pressure)
  assert.equal(settled.speed, 0)
  assert.ok(Math.abs(stop.x - settled.spine.at(-1).x) < lag)
  const count = brush.record.frames.length
  brush.advance(pull, stop.t + 60000)
  assert.equal(brush.record.frames.length, count)
  assert.equal(brush.pose.ink, settled.ink)
  const frequent = [...pull, ...Array.from({ length: 60 }, (_, i) => point(stop.x, stop.t + (i + 1) * 10))]
  const repeated = preview(frequent)
  assert.equal(repeated.speed, 0)
  assert.equal(repeated.pressure, pressure)
  assert.deepEqual(repeated.contacts, settled.contacts)
  assert.equal(repeated.ink, settled.ink)
})

test('uneven input, preview pauses and release match a fresh simulation without rewriting deposits', () => {
  const samples = [point(100, 22), point(109, 30.5), point(180, 71, 350), point(226, 92, 330),
    point(226, 345, 330), point(234, 516, 334), point(240, 517, 320), point(466, 569), point(466, 935)]
  const mark = stroke(samples, { smoothness: 0.47, ink: 0.42, startPressure: 0.72 })
  const brush = new PhysicalBrush(mark)
  for (let i = 1; i < samples.length; i++) {
    const prefix = samples.slice(0, i)
    brush.advance(prefix)
    for (let t = prefix.at(-1).t + 43; t < samples[i].t; t += 23) brush.advance(prefix, t)
  }
  const deposits = structuredClone(brush.record.frames)
  brush.release(samples)
  assert.ok(isDeepStrictEqual(brush.record.frames.slice(0, deposits.length), deposits))
  assert.equal(brush.record.releaseTime, samples.at(-1).t - samples[0].t)
  assert.equal(physicalRecord(mark), brush.record)
  const fresh = physicalRecord(structuredClone(mark))
  assert.ok(isDeepStrictEqual(brush.record, fresh), 'offline simulation differs from incremental preview')
  brush.release(samples)
  brush.advance(samples, 3000)
  assert.ok(isDeepStrictEqual(brush.record, fresh), 'finished deposits changed after another update')
})

test('a lift deposits through remaining contacts until every bundle has left the paper', () => {
  for (const startPressure of [0.5, 1]) {
    const samples = [point(160, 200)]
    const brush = new PhysicalBrush(stroke(samples, { startPressure }))
    brush.release(samples)
    const { record, liftPoses } = brush
    assert.ok(record.duration > record.releaseTime)
    let previous = brush.pose.bundles.map((_, i) => i)
    const total = previous.length
    let partial = false
    for (const [i, pose] of liftPoses) {
      const { patches, t } = record.frames[i]
      assert.ok(t > record.releaseTime)
      const ids = pose.contacts.map(c => c.id)
      assert.ok(ids.every(id => previous.includes(id)), 'an airborne bundle touched down again')
      for (let i = 0; i < total; i++) assert.equal(patches[i * 4 + 2] > 0, ids.includes(i))
      if (ids.length > 0 && ids.length < total) partial = true
      previous = ids
    }
    assert.ok(partial, 'all bundles released at once')
    assert.equal(previous.length, 0)
    assert.ok(brush.pose.bundles.every(nodes => nodes.at(-1).z > 0))
  }
})
