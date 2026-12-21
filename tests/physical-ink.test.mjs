import test from 'node:test'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { bundleCount, firstOuter, physicalRecord } from '../src/physical.ts'
import { paintFrames } from '../src/physicalInk.ts'

// Same handle positions, elapsed milliseconds and brush as the hook in docs/brush.md.
function hook(ink) {
  const samples = [{ x: 91, y: 102, t: 0 }]
  for (const [x, y, dt] of [
    [109,114,80], [127,117,45], [177,107,91], [252,88,123], [268,87,57], [284,102,73],
    [278,128,68], [273,210,133], [272,310,189], [273,384,202], [270,412,143],
    [264,422,53], [264,422,475], [251,414,30], [216,387,32], [140,338,33]
  ]) {
    const a = samples.at(-1)
    const n = Math.ceil(dt / 9)
    for (let i = 1; i <= n; i++) {
      samples.push({ x: a.x + (x - a.x) * i / n, y: a.y + (y - a.y) * i / n, t: a.t + dt * i / n })
    }
  }
  return physicalRecord({ model: 'Physical', ink, size: 60, seed: 12, smoothness: 0.25, startPressure: 0.5, samples })
}

// Record contact discs and connecting lines without a DOM or native canvas.
function render(record, hz) {
  const discs = []
  let lines = 0
  const ctx = {
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, fill() {}, stroke() {},
    lineTo() { lines++ },
    arc(x, y, r) { discs.push([x, y, r]) }
  }
  let next = 0
  if (hz) {
    for (let ms = 0; ms < record.duration; ms += 1000 / hz) next = paintFrames(ctx, record, next, ms)
  }
  assert.equal(paintFrames(ctx, record, next), record.frames.length)
  return { discs, lines }
}

test('the hook in 永 narrows through the lift and a refill restores the wet contacts', () => {
  const wet = hook(1)
  const dry = hook(0.19)
  assert.ok(isDeepStrictEqual(wet, hook(1)))
  assert.ok(dry.ink < 0.19 && dry.ink > 0)
  for (const record of [wet, dry]) {
    const before = record.frames.findLast(frame => frame.t <= record.releaseTime).patches
    const last = record.frames.findLast(frame => frame.patches[2] > 0).patches
    assert.ok(last[0] < before[0] && last[1] < before[1], 'tip should continue up and left')
    assert.ok(last[2] < before[2] && last[2] < 0.25)
    assert.notDeepEqual([last[0], last[1]], [140, 338], 'tip snapped to the pointer')
  }
  // Measure channels across the downstroke and lower turn, avoiding the
  // section where the final flick and downstroke cross the same row twice.
  function gaps(discs, row) {
    const spans = discs.filter(([, y, r]) => Math.abs(y - row) < r)
      .map(([x, y, r]) => {
        const half = Math.sqrt(r * r - (y - row) ** 2)
        return [x - half, x + half]
      }).sort((a, b) => a[0] - b[0])
    assert.ok(spans.length)
    let right = spans[0][1], empty = 0
    for (const [a, b] of spans) {
      empty += Math.max(0, a - right)
      right = Math.max(right, b)
    }
    return empty
  }
  const rows = [180, 200, 220, 240, 260, 280, 300, 320, 400, 410, 420]
  const wetDiscs = render(wet).discs, dryDiscs = render(dry).discs
  assert.ok(rows.every(y => gaps(wetDiscs, y) === 0))
  assert.ok(rows.filter(y => gaps(dryDiscs, y) > 1).length >= rows.length / 2)
})

test('replaying dry contacts at different display rates preserves the footprint order', () => {
  const dry = hook(0.19)
  const all = render(dry)
  for (const hz of [30, 60, 120]) assert.ok(isDeepStrictEqual(render(dry, hz), all))
})

test('a bundle that touches down again never connects across an airborne gap', () => {
  const frames = [10, 0, 70].map((x, t) => ({ t, ink: 0.8, pressure: 0.5, patches: [x, 20, x ? 2 : 0, 0.8] }))
  const { lines, discs } = render({ frames, seed: 9 })
  assert.equal(lines, 0)
  assert.deepEqual(discs, [[10, 20, 2], [70, 20, 2]])
})

test('only overlapping neighbours on the wet rim share a contact edge', () => {
  function land(gap, neighbour, ink) {
    const patches = new Float32Array(4 * bundleCount)
    patches.set([10, 20, 1, ink], firstOuter * 4)
    patches.set([10 + gap, 20, 1, ink], (firstOuter + neighbour) * 4)
    const frames = [{ t: 0, ink, pressure: 0.5, patches }]
    return render({ frames, seed: 7, smoothness: 0.25 }).lines
  }
  assert.ok(land(1.5, 1, 0.9) > 0)
  assert.equal(land(2.1, 1, 0.9), 0)
  assert.equal(land(1.5, 2, 0.9), 0)
  assert.equal(land(1.5, 1, 0.2), 0)
})
