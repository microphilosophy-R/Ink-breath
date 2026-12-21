import assert from 'node:assert/strict'
import test from 'node:test'
import { PhysicalBrush, physicalRecord } from '../src/physical.ts'

const size = 56

// Measure across the pull. A trailing bundle can inflate the nominal radius
// without contributing anything to the width on the paper.
function pull(dx, dy, startPressure) {
  const samples = [{ x: 70, y: 70, t: 0 }]
  const brush = new PhysicalBrush({ model: 'Physical', size, seed: 7, ink: 0.88, startPressure, samples })
  function width() {
    const { contacts } = brush.advance(samples)
    const across = p => p.y * dx - p.x * dy
    return Math.max(...contacts.map(p => across(p) + p.r)) - Math.min(...contacts.map(p => across(p) - p.r))
  }
  function move(speed, ms) {
    const widths = []
    for (let elapsed = 0; elapsed < ms; elapsed += 10) {
      const { x, y, t } = samples.at(-1)
      samples.push({ x: x + dx * speed * 10, y: y + dy * speed * 10, t: t + 10 })
      widths.push(width())
    }
    return widths
  }
  return { entry: width(), move }
}

test('slow pulls sustain a broad stroke through small speed changes and still narrow on a flick', () => {
  for (const [dx, dy] of [[1, 0], [0, 1], [Math.SQRT1_2, Math.SQRT1_2]]) {
    const planted = pull(dx, dy, 1)
    const full = planted.entry
    assert.ok(full > size * 0.8, 'planted contact should span most of the brush')
    for (const stroke of [planted, pull(dx, dy, 0.5)]) {
      const { move } = stroke
      const opening = move(0.30, 300)
      // Give the lighter entry time to open. A planted stroke starts full.
      const slow = stroke === planted ? Math.min(...opening) : opening.at(-1)
      const cruise = move(0.40, 300)
      const bump = [...move(0.55, 40), ...move(0.35, 200)]
      const flick = move(1.9, 100)
      assert.ok(Math.min(slow, ...cruise) >= full * 0.90, 'lost width at writing speed')
      assert.ok(Math.min(...bump) >= full * 0.80, 'short speed change pinched the stroke')
      assert.ok(bump.at(-1) >= full * 0.90, 'did not recover the broad width')
      assert.ok(flick.at(-1) > 0 && flick.at(-1) < full * 0.30, 'acceleration should leave a thin contact')
    }
  }
})

test('a moving lift exposes a point beyond the ink already down in each direction', () => {
  for (let i = 0; i < 8; i++) {
    const dx = Math.cos(i * Math.PI / 4), dy = Math.sin(i * Math.PI / 4)
    const samples = Array.from({ length: 31 }, (_, n) => ({
      x: 320 + n * 6 * dx, y: 320 + n * 6 * dy, t: n * 6
    }))
    const { frames, releaseTime } = physicalRecord({ samples, model: 'Physical', size, seed: 7, ink: 0.88 })
    // A small last radius means little if it lands inside a round end.
    // Include the maximum bevel when bounding the ink deposited so far.
    let edge = -Infinity
    for (const { patches: p, t } of frames) {
      if (t > releaseTime) break
      for (let j = 0; j < p.length; j += 4) {
        if (p[j + 2]) edge = Math.max(edge, dx * p[j] + dy * p[j + 1] + 1.5 * p[j + 2])
      }
    }
    const last = frames.findLast(f => f.patches[2] > 0).patches
    const finish = last[0] * dx + last[1] * dy
    assert.ok(last[2] < 0.25 && finish > edge + 3, 'tip hidden under a broad end')
    assert.ok(finish <= 320 * (dx + dy) + 180 + size * 0.30, 'excessive overshoot')
  }
})

test('a fine wet brush stays together at high speed even with maximum smoothing', () => {
  const samples = Array.from({ length: 31 }, (_, i) => ({ x: 80 + i * 12, y: 250, t: i * 4 }))
  const brush = new PhysicalBrush({ samples, model: 'Physical', size, seed: 7, ink: 0.88, smoothness: 1 })
  const { contacts } = brush.advance(samples)
  assert.ok(contacts.length > 0)
  assert.ok(contacts.every(c => Math.abs(c.y - 250) < 1.5))
})
