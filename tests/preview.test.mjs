import assert from 'node:assert/strict'
import test from 'node:test'
import { simulate } from '../src/brush.ts'
import { livePreview, liveTip, paint } from '../src/ink.ts'

function drawing(t) {
  const calls = { copies: 0, hairs: 0, sweeps: 0 }
  function surface() {
    const ctx = {
      save() {}, restore() {}, clearRect() {}, setTransform() {}, beginPath() {},
      ellipse() {}, clip() {}, moveTo() {}, lineTo() {},
      drawImage() { calls.copies++ },
      fill(path) { if (path) calls.sweeps++ },
      stroke() { calls.hairs++ }
    }
    ctx.canvas = { width: 1280, height: 1280, getContext: () => ctx }
    return ctx
  }
  const doc = { createElement: () => surface().canvas }
  const path = class { moveTo() {} lineTo() {} closePath() {} }
  for (const [name, value] of Object.entries({ document: doc, Path2D: path })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name])
  }
  return { ctx: surface(), calls }
}

const wet = {
  model: 'Natural', seed: 4, ink: .9, size: 56, assistance: .5,
  samples: [{ x: 410, y: 200, t: 0 }, { x: 250, y: 215, t: 300 }]
}

test('recognizing a late turn discards the cached preview and revises the entire path', t => {
  const { ctx, calls } = drawing(t)
  const live = livePreview(ctx)
  assert.deepEqual(live.extend(wet), liveTip(simulate(wet), wet.size))
  assert.equal(calls.copies, 1)
  const turn = { ...wet, samples: [...wet.samples, { x: 100, y: 295, t: 680 }] }
  const tips = simulate(turn)
  assert.equal(tips[0].offsetX, 0)
  assert.deepEqual(live.extend(turn), liveTip(tips, turn.size))
  assert.equal(calls.copies, 1, 'old unassisted ink must not show under the new shape')
  live.reset()
  live.extend({ ...wet, samples: wet.samples.slice(0, 1) })
  assert.equal(calls.copies, 1)
})

test('wet previews use one fill while dry previews and finished ink retain bristles', t => {
  const { ctx, calls } = drawing(t)
  const tips = simulate(wet)
  paint(ctx, tips, wet.seed, true)
  assert.equal(calls.sweeps, 1)
  assert.equal(calls.hairs, 0)
  paint(ctx, simulate({ ...wet, ink: .17 }), wet.seed, true)
  assert.equal(calls.hairs, 46)
  paint(ctx, tips, wet.seed)
  assert.equal(calls.hairs, 46 + 94)
})
