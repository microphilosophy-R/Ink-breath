import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate, scripts, naturalRoute } from '../src/brush.ts'
import { lessons } from '../src/lessons.ts'
import { study, studyCharacter, matchStudyRole } from '../src/studies.ts'
import { extraGuide } from '../src/extraGuides.ts'

const bar = {
  model: 'Natural', ink: .92, size: 56, seed: 21, assistance: 1,
  samples: [{ x: 100, y: 320, t: 0 }, { x: 540, y: 320, t: 640 }]
}
const at = (tips, u) => tips[Math.round(u * (tips.length - 1))]

test('the same freehand bar has a firm stop, a lifted flare and a fine exit', () => {
  const [regular, clerical, running] = scripts.map(script => simulate({ ...bar, script }))
  assert.ok(regular.at(-1).r > 12)
  assert.ok(at(clerical,.8).r > 2 * at(clerical,.3).r)
  assert.ok(at(clerical,.8).offsetY > 6 && clerical.at(-1).offsetY < 0)
  assert.ok(at(running,.8).r < at(running,.3).r * .65)
  assert.ok(running.at(-1).r < 1)
  const short = simulate({ ...bar, script: 'clerical', samples: [bar.samples[0], {x:210,y:320,t:160}] })
  assert.equal(at(short,.8).offsetY,0)
  assert.ok(at(short,.8).r < at(clerical,.8).r / 2)
})

test('横折 and 横折钩 carry the shoulder into a lighter downstroke', () => {
  for (const script of scripts) {
    for (const size of [10,56,94]) {
      for (const hook of [false,true]) {
        const samples = [{x:100,y:100,t:0},{x:380,y:100,t:380},{x:380,y:100,t:600},{x:380,y:400,t:1000}]
        if (hook) samples.push({x:320,y:350,t:1080})
        const stroke = { ...bar, script, size, samples }
        assert.equal(naturalRoute(stroke).join(''),hook ? '勒努趯' : '勒努')
        const tips = simulate(stroke)
        const shoulder = tips.find(p => p.distance >= 279).r
        const body = tips.filter(p => p.y >= 150 && p.y <= 340)
        const peak = Math.max(...body.map(p => p.r))
        assert.ok(peak < size * .5, `${script} downstroke diameter ${2*peak} at size ${size}`)
        if (script === 'regular') {
          assert.ok(peak < shoulder && peak > shoulder * .6)
          if (hook) assert.ok(tips.at(-1).r < size * .03)
        }
      }
    }
  }
})

test('style pressure interpolates without changing gesture, ink or timing', () => {
  const original = simulate({ ...bar, assistance: 0 })
  for (const script of scripts) {
    const stroke = { ...bar, script }
    assert.deepEqual(simulate({ ...stroke, assistance: 0 }), original)
    const full = simulate(stroke)
    const half = simulate({ ...stroke, assistance: .5 })
    assert.equal(full.length, original.length)
    for (const [i,p] of full.entries()) {
      const before = original[i]
      for (const k of ['x','y','distance','ink','speed']) assert.equal(p[k],before[k])
      assert.ok(Math.abs((before.r+p.r)/2 - half[i].r) < 1e-8)
      assert.ok(Math.abs(p.offsetY/2 - half[i].offsetY) < 1e-8)
    }
    for (const tipStyle of ['Flat','Pointed']) {
      const plain = simulate({ ...bar, tipStyle, assistance:0 })
      const styled = simulate({ ...stroke, tipStyle })
      for (const index of [0,-1]) assert.equal(styled.at(index).r, plain.at(index).r)
    }
  }
})

test('all six lessons have three distinct guides and preserve stroke counts', () => {
  for (const lesson of lessons) {
    const key = studyCharacter(lesson.glyph)
    const routes = scripts.map(script => {
      const lines = key ? study(key,script,true) : extraGuide(lesson.glyph, script)
      assert.equal(lines.length,lesson.strokes.length)
      for (const line of lines) {
        assert.ok(line.length > 1 && line.every(p => p.r>0 && p.x>0 && p.x<640 && p.y>0 && p.y<640))
      }
      return lines.map(line => [line[0].x,line[0].y,line.at(-1).x,line.at(-1).y])
    })
    assert.equal(new Set(routes.map(row => JSON.stringify(row))).size,3)
  }
})

test('the wiki profiles follow the corresponding gesture while leaving other paths alone', () => {
  const roles = { mountain:['stem','base','side'], person:['sweep','fall'], water:['hook','bend','flick','fall'] }
  for (const script of scripts) {
    for (const [key, expected] of Object.entries(roles)) {
      const guide = study(key, script, true)
      for (const [i,line] of guide.entries()) {
        const samples = line.map(({x,y,distance}) => ({x, y, t:distance / .75}))
        const studyRole = matchStudyRole(key,guide,samples)
        assert.equal(studyRole,expected[i])
        const styled = simulate({ ...bar, script, studyRole, size:76, samples })
        assert.equal(styled[0].offsetX,0)
        assert.ok(styled.every(p => p.r>0 && Number.isFinite(p.r)))
        assert.equal(matchStudyRole(key,guide,[samples[0], {x:638, y:1}]),undefined)
      }
    }
  }
})

test('taps and the Physical model are unaffected by the Natural style selection', () => {
  const tap = { ...bar, samples:bar.samples.slice(0,1) }
  assert.deepEqual(naturalRoute(tap),[])
  for (const base of [tap,{ ...bar, model:'Physical' }]) {
    const reference = simulate(base)
    for (const script of scripts) assert.deepEqual(simulate({ ...base,script }),reference)
  }
})

test('unrecognized gestures keep their movement, speed response and cached preview', () => {
  const loop = { ...bar, samples:[[90,90],[400,90],[400,410],[90,410],[90,90]].map(([x,y],i) => ({x,y,t:i*360})) }
  assert.deepEqual(naturalRoute(loop),[])
  const [regular, clerical, running] = scripts.map(script => simulate({ ...loop, script }))
  for (const path of [regular, clerical, running]) {
    assert.ok(path.every(p => p.offsetX === undefined && p.offsetY === undefined))
    assert.deepEqual(path.map(p => [p.x,p.y,p.speed]),regular.map(p => [p.x,p.y,p.speed]))
  }
  assert.ok(at(regular,.4).r > at(clerical,.4).r && at(clerical,.4).r > at(running,.4).r)
})
