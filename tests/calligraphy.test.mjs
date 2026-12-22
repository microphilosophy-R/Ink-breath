import assert from 'node:assert/strict'
import test from 'node:test'
import { naturalRoute, simulate } from '../src/brush.ts'
import { example, lessons } from '../src/lessons.ts'

function gesture(points, extra = {}) {
  const samples = points.map(([x, y, t], i) => ({ x, y, t: t ?? 150 * i }))
  return { ...example, size: 56, samples, ...extra }
}

const yong = lessons[0].strokes.map(keys => gesture(keys.map(([x,y]) => [x,y]), { practicingYong: true }))

test('the five 永 routes identify all eight methods, independent of brush size and smoothing', () => {
  for (const size of [10, 56, 94]) {
    for (const smoothness of [0, 1]) {
      const labels = yong.map(s => naturalRoute({ ...s, size, smoothness }).join(''))
      assert.deepEqual(labels, ['侧', '勒努趯', '策掠', '啄', '磔'])
    }
  }
})

test('free writing uses the route, including a flick after a pause and minor jitter', () => {
  for (const [points, expected] of [
    [[[25,15],[65,58]], '侧'],
    [[[100,120],[178,121],[252,119],[412,110]], '勒'],
    [[[120,80],[127,450],[127,450,400],[73,391,460]], '努趯'],
    [[[120,100],[400,100],[400,380],[337,325]], '勒努趯'],
    [[[120,400],[300,320]], '策'],
    [[[410,100],[351,300],[90,530]], '掠'],
    [[[280,170],[200,240]], '啄'],
    [[[120,120],[250,280],[400,370],[455,372]], '磔']
  ]) assert.equal(naturalRoute(gesture(points)).join(''), expected)
})

test('short horizontal folds remain distinct from dots', () => {
  for (const size of [56,94]) {
    const route = points => naturalRoute(gesture(points, { size })).join('')
    assert.equal(route([[100,100],[180,100],[180,180]]), '勒努')
    assert.equal(route([[100,100],[180,100],[180,180],[150,155]]), '勒努趯')
    assert.equal(route([[100,100],[142,125],[164,157],[147,152]]), '侧')
  }
})

test('a tight hook remains one turn across different pointer speeds and sample densities', () => {
  for (const interval of [10, 40, 50, 60, 75, 100]) {
    const points = [[115.2,140.8]]
    for (const [x,y,count] of [[371.2,121.6,18],[371.2,524.8,24],[294.4,480,8]]) {
      const [a,b] = points.at(-1)
      for (let i = 1; i <= count; i++) points.push([a + (x-a)*i/count, b + (y-b)*i/count])
    }
    points.push(points.at(-1))
    const stroke = gesture(points.map(([x,y],i) => [x,y,i*interval]))
    assert.equal(naturalRoute(stroke).join(''), '勒努趯')
  }
})

test('off is exact, half assistance interpolates and no setting changes path, timing or ink', () => {
  for (const stroke of [...yong, example]) {
    const original = simulate(stroke)
    assert.deepEqual(simulate({ ...stroke, assistance: 0 }), original)
    const half = simulate({ ...stroke, assistance: .5 })
    const full = simulate({ ...stroke, assistance: 1 })
    assert.ok(full.some((p,i) => Math.abs(p.r - original[i].r) > 3))
    for (const [i, tip] of full.entries()) {
      const { r, offsetX, offsetY, ...path } = tip
      const { r: before, ...unmodified } = original[i]
      assert.deepEqual(path, unmodified)
      assert.ok(r > 0 && r < stroke.size)
      assert.ok(Math.abs(half[i].r - (before + r) / 2) < 1e-8)
      assert.equal(half[i].offsetX, offsetX / 2)
      assert.equal(half[i].offsetY, offsetY / 2)
    }
  }
})

test('the right fall develops an asymmetric foot and the hook stays connected', () => {
  const foot = simulate({ ...yong[4], assistance: 1 })
  const heel = foot.find(p => p.distance >= .8 * foot.at(-1).distance)
  assert.ok(heel.offsetY > 5 && heel.r > 21 && foot.at(-1).r < 1)
  const hook = simulate({ ...yong[1], assistance: 1 })
  assert.ok(hook.filter(p => p.distance < 530).every(p => p.r > 8))
  assert.ok(hook.at(-1).r < 1)
})

test('explicit end settings take priority and a fast Auto vertical can still taper', () => {
  for (const tipStyle of ['Pointed', 'Flat']) {
    const stroke = { ...yong[1], tipStyle }
    const before = simulate(stroke), after = simulate({ ...stroke, assistance: 1 })
    for (const i of [0, -1]) assert.equal(before.at(i).r, after.at(i).r)
  }
  const end = points => simulate(gesture(points, { assistance: 1 })).at(-1).r
  assert.ok(end([[220,100],[220,500]]) < 2)
  assert.ok(end([[220,100],[220,500],[220,500,480]]) > 15)
})

test('taps, uncertain routes and Physical ignore assistance', () => {
  for (const stroke of [
    gesture([[25,25]]), gesture([[20,20],[23,23]]), gesture([[500,300],[80,300]]),
    gesture([[30,30],[240,30],[240,240],[30,240],[30,30]]),
    { ...yong[4], model: 'Physical' }
  ]) assert.deepEqual(simulate({ ...stroke, assistance: 1 }), simulate(stroke))
})
