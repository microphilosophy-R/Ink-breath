import assert from 'node:assert/strict'
import test from 'node:test'
import { simulate } from '../src/brush.ts'

const point = (x, t, y = 250) => ({ x, y, t })
const natural = { model: 'Natural', size: 56, seed: 5, ink: 0.95, smoothness: 0.5 }
const hook = [point(80, 0), point(280, 350), point(280, 550, 370), point(280, 730, 265)]

test('Natural blends gradual and direct responses when speeding up and slowing down', () => {
  // Measure during travel so the taper does not hide the width response.
  const width = (samples, speedMix) =>
    simulate({ ...natural, samples, speedMix }, false).at(-1).r
  const faster = [point(80, 0), point(200, 480), point(320, 540)]
  const slower = [point(80, 0), point(200, 60), point(212, 120)]
  assert.ok(width(faster, 1) < width(faster, 0))
  assert.ok(width(slower, 1) > width(slower, 0))
  for (const samples of [faster, slower]) {
    const { speed } = simulate({ ...natural, samples }, false).at(-1)
    const direct = 0.85 + natural.size / 2 * (0.13 + 0.78 / (1 + (speed / 0.6) ** 1.55))
    assert.ok(Math.abs(width(samples, 1) - direct) < 1e-6)
    assert.ok(Math.abs(width(samples, 0.5) - (width(samples, 0) + direct) / 2) < 1e-6)
  }
})

test('the speed mix preserves Natural’s turns, reversal and chosen ends', () => {
  const draw = (speedMix, tipStyle) => simulate({ ...natural, samples: hook, speedMix, tipStyle })
  const positions = path => path.map(p => [p.x, p.y])
  const original = positions(draw(0, 'Auto'))
  for (const mix of [0.5, 1]) {
    const pointed = draw(mix, 'Pointed'), flat = draw(mix, 'Flat')
    assert.deepEqual(positions(pointed), original)
    assert.deepEqual(positions(flat), original)
    assert.ok(pointed[0].r < 0.1 && pointed.at(-1).r < 0.1)
    assert.ok(flat[0].r > 10 && flat.at(-1).r > 10)
  }
})

test('taps, short dabs and Physical ignore the Natural speed mix', () => {
  function unchanged(stroke) {
    assert.deepEqual(simulate({ ...stroke, speedMix: 1 }), simulate({ ...stroke, speedMix: 0 }))
  }
  unchanged({ ...natural, samples: [point(100, 0)] })
  unchanged({ ...natural, samples: [point(100, 0), point(100, 250)] })
  unchanged({ ...natural, samples: [point(100, 0), point(105, 30)] })
  unchanged({ ...natural, model: 'Physical', samples: hook })
})
