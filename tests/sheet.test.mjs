import assert from 'node:assert/strict'
import test from 'node:test'
import { Sheet } from '../src/sheet.ts'

const seal = { x: 50, y: 60, glyph: '静' }
const stroke = { samples: [{ x: 2, y: 4, t: 100 }], size: 56, model: 'Natural', ink: 0.8, seed: 6 }

test('clear can be undone and redone without mixing the two pages', () => {
  const sheet = new Sheet()
  sheet.add(stroke)
  sheet.fresh()
  sheet.add(seal)
  sheet.undo()
  sheet.undo()
  assert.deepEqual(sheet.page.marks, [stroke])
  sheet.redo()
  assert.ok(sheet.empty)
  sheet.redo()
  assert.deepEqual(sheet.page.marks, [seal])
  sheet.undo()
  sheet.add(stroke)
  assert.equal(sheet.canRedo, false)
})

test('water cloth fades by elapsed time and fully evaporates', () => {
  const cloth = new Sheet()
  cloth.add(seal)
  const { born } = cloth.page
  assert.equal(cloth.opacity(born), 1)
  assert.ok(cloth.opacity(born + 20000) < cloth.opacity(born + 10000))
  assert.equal(cloth.evaporate(born + 29999), false)
  assert.equal(cloth.evaporate(born + 30000), true)
  assert.equal(cloth.empty, true)
  assert.equal(cloth.canUndo, false)
})
