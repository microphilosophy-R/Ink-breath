import test from 'node:test'
import assert from 'node:assert/strict'
import { inviteUrl, parseInvite } from '../src/invite.ts'
import { lessons } from '../src/lessons.ts'
import { brushKeys } from '../src/presets.ts'

test('links carry only the character and brush in the public desk fragment', () => {
  const link = inviteUrl({ glyph: '山', brush: 'clerical', strokes: [1, 2], language: 'en' })
  assert.equal(link, 'https://microphilosophy-r.github.io/Ink-breath/#practice=%E5%B1%B1&brush=clerical')
  assert.deepEqual(parseInvite('#brush=clerical&practice=山'), { glyph: '山', brush: 'clerical' })
})

test('every lesson and brush round-trips through a browser-style hash', () => {
  for (const { glyph } of lessons) {
    for (const brush of brushKeys) {
      const invite = { glyph, brush }
      assert.deepEqual(parseInvite(new URL(inviteUrl(invite)).hash), invite)
    }
  }
})

test('unknown characters and brushes cannot generate invitations', () => {
  assert.throws(() => inviteUrl({ glyph: '山水', brush: 'regular' }), RangeError)
  assert.throws(() => inviteUrl({ glyph: '月', brush: 'other' }), RangeError)
})

test('invalid, duplicated or extra fields do not open a practice prompt', () => {
  for (const hash of [
    '', '#', '#practice=永', '#brush=natural', 'practice=永&brush=natural',
    '#?practice=永&brush=natural', '#practice=永&&brush=natural', '#practice=永&brush=natural&',
    '#practice=&brush=natural', '#practice=月&brush=', '#practice=%E5%&brush=natural',
    '#practice=墨&brush=natural', '#practice=永&brush=Regular', '#practice=永&brush=unknown',
    '#practice=永&practice=永&brush=natural', '#practice=水&brush=natural&brush=regular',
    '#practice=心&brush=physical&strokes=123', '#practice=山&brush=running%26ink%3D1'
  ]) assert.equal(parseInvite(hash), undefined, hash)
})
