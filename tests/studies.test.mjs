import test from 'node:test'
import assert from 'node:assert/strict'
import { characters, scripts, study } from '../src/studies.ts'
import { catalogue } from '../docs/wiki/catalogue.ts'
import { readFileSync } from 'node:fs'

test('each character keeps its lifts and has three different contacts on the same route', () => {
  const strokeCounts = { mountain: 3, person: 2, water: 4 }
  for (const key of characters) {
    const neutral = study(key, 'regular', false, 0)
    const widths = []
    for (const script of scripts) {
      assert.deepEqual(study(key,script,false,0), neutral)
      const brush = study(key,script,false)
      const route = paths => paths.map(line => line.map(({x,y,distance}) => [x,y,distance]))
      assert.deepEqual(route(brush),route(neutral))
      widths.push(brush.flat().map(p => p.r))
      const guided = study(key,script,true)
      for (const paths of [brush,guided]) {
        assert.equal(paths.length,strokeCounts[key])
        for (const line of paths) {
          assert.ok(line.length > 1)
          for (const {x,y,r} of line) {
            assert.ok(r > 0 && x >= r && y >= r && x+r <= 640 && y+r <= 640)
          }
        }
      }
    }
    for (const [i,j] of [[0,1],[0,2],[1,2]]) {
      const meanChange = widths[i].reduce((sum,r,k) => sum + Math.abs(r - widths[j][k]),0) / widths[i].length
      assert.ok(meanChange > 4, key + ': distinct contact profiles')
    }
  }
})

test('guided 山 gives the regular pillars weight, the clerical centre a fork and the running base a rise', () => {
  const [stem] = study('mountain','regular',true)
  const [fork] = study('mountain','clerical',true)
  const [,base] = study('mountain','running',true)
  assert.ok(Math.max(...stem.map(p => p.r)) > 50)
  assert.ok(fork.some(p => p.x < 265 && p.y > 375))
  assert.ok(fork.at(-1).x > 360 && fork.at(-1).y > 375)
  assert.ok(Math.max(...base.map(p => p.y)) - base.at(-1).y > 60)
})

test('guided 人 has short left and flared right in clerical and an open join in running', () => {
  const [left, right] = study('person','clerical',true)
  assert.ok(left.at(-1).distance * 2 < right.at(-1).distance)
  assert.ok(Math.max(...right.map(p => p.y)) - right.at(-1).y > 24)
  const [a,b] = study('person','running',true)
  assert.ok(a.every(p => Math.hypot(p.x-b[0].x,p.y-b[0].y) > p.r+b[0].r))
})

test('guided 水 contrasts a hooked and an upright centre with a lateral last stroke', () => {
  const [hook] = study('water','regular',true)
  const [upright] = study('water','clerical',true)
  const sweep = study('water','running',true).at(-1)
  assert.ok(Math.max(...hook.map(p => p.y)) > 500)
  assert.ok(Math.max(...upright.map(p => p.x)) - Math.min(...upright.map(p => p.x)) < 20)
  assert.ok(sweep.at(-1).x - sweep[0].x > 4 * Math.abs(sweep.at(-1).y - sweep[0].y))
})

test('every caption points at an archived image and an earlier rendering', () => {
  for (const script of scripts) {
    for (const key of characters) {
      const { file, box, phrase } = catalogue[script].specimens[key]
      assert.ok(phrase.includes({ mountain: '山', person: '人', water: '水' }[key]))
      assert.ok(box.every(n => n > 0))
      const read = name => readFileSync(new URL('../docs/style-assets/' + name,import.meta.url))
      assert.equal(read(script + '/' + file).readUInt16BE(0),0xffd8)
      assert.equal(read('first-study/' + script + '-' + key + '.png').readUInt32BE(0),0x89504e47)
    }
  }
})
