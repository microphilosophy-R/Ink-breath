import test from 'node:test'
import assert from 'node:assert/strict'
import { brushKeys, makeBrushSet } from '../src/presets.ts'

test('the desk starts on Natural and offers three assisted scripts and one physical brush', () => {
  const rack = makeBrushSet()
  assert.equal(rack.key, 'natural')
  assert.deepEqual(brushKeys.map(key => {
    const { model, script, assistance } = rack.current(key)
    assert.ok(Object.hasOwn(rack.current(key), 'script'))
    return [model, script, assistance]
  }), [
    ['Natural', undefined, .5],
    ['Natural', 'regular', 1],
    ['Natural', 'clerical', 1],
    ['Natural', 'running', 1],
    ['Physical', undefined, 0]
  ])
})

test('each brush retains its own tuning and earlier snapshots survive edits and resets', () => {
  const rack = makeBrushSet()
  rack.select('regular')
  const defaults = rack.current()
  const patch = { size: 82, assistance: 0, smoothness: .8, tipStyle: 'Flat', speedMix: .9 }
  rack.tune(patch)
  const recorded = rack.current()
  assert.deepEqual(recorded, { ...defaults, ...patch })
  rack.tune({ size: 72 })
  rack.select('running')
  assert.deepEqual(rack.current(), { ...defaults, script: 'running' })
  rack.tune({ size: 28 })
  rack.select('regular')
  assert.deepEqual(rack.current(), { ...recorded, size: 72 })
  rack.reset()
  assert.deepEqual(rack.current(), defaults)
  assert.equal(rack.current('running').size, 28)
  assert.equal(recorded.size, 82)
  assert.equal(makeBrushSet().current('running').size, 56)
})

test('manual ends require zero assistance and are discarded when assistance resumes', () => {
  const rack = makeBrushSet()
  for (const key of brushKeys.filter(key => key !== 'physical')) {
    rack.select(key)
    rack.tune({ tipStyle: 'Pointed' })
    assert.equal(rack.current().tipStyle, 'Auto')
    rack.tune({ assistance: 0, tipStyle: 'Pointed' })
    assert.equal(rack.current().tipStyle, 'Pointed')
    rack.tune({ tipStyle: 'Flat' })
    assert.equal(rack.current().tipStyle, 'Flat')
    rack.tune({ assistance: .01 })
    assert.equal(rack.current().tipStyle, 'Auto')
    rack.tune({ assistance: 0 })
    assert.equal(rack.current().tipStyle, 'Auto')
  }
})

test('physical pressure is independent of script assistance, speed response and ends', () => {
  const rack = makeBrushSet()
  rack.select('physical')
  const defaults = rack.current()
  rack.tune({ startPressure: .95, assistance: 1, speedMix: .1, tipStyle: 'Flat', script: 'clerical', model: 'Natural' })
  assert.deepEqual(rack.current(), { ...defaults, startPressure: .95 })
  rack.select('clerical')
  rack.tune({ startPressure: .2, assistance: .6 })
  assert.equal(rack.current().startPressure, .5)
  assert.equal(rack.current('physical').startPressure, .95)
})
