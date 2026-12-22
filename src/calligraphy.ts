import { clamp, lerp, type Stroke, type Tip } from './model.ts'
import { lessons } from './lessons.ts'

export const techniques = {
  侧: 'Dot', 勒: 'Horizontal', 努: 'Vertical', 趯: 'Hook',
  策: 'Rise', 掠: 'Long sweep', 啄: 'Short sweep', 磔: 'Right fall'
}
type Method = keyof typeof techniques
export type Part = { method: Method, start: number, end: number }

// Inspect a brush-sized stretch on either side of each point. A turn must
// survive this window, so closely spaced events and small tremors do not
// become separate strokes.
function corners(path: Tip[], span: number) {
  const last = path.length - 1
  const turns: number[] = []
  let left = 0, right = 0, best = 0, peak = 0
  let lastPeak = 0
  function addCorner() {
    // A tight reversal can shorten either chord enough to split one
    // turn into several peaks. Keep the sharpest within a single window.
    const previous = turns.at(-1)
    if (previous === undefined || path[best].distance - path[previous].distance >= span) {
      turns.push(best)
      lastPeak = peak
    } else if (peak > lastPeak) {
      turns[turns.length - 1] = best
      lastPeak = peak
    }
    peak = 0
  }
  for (let i = 1; i < last; i++) {
    const p = path[i]
    while (left + 1 < i && p.distance - path[left + 1].distance >= span) left++
    while (right < last && path[right].distance - p.distance < span) right++
    const a = path[left], b = path[right]
    const dx = p.x - a.x, dy = p.y - a.y, ex = b.x - p.x, ey = b.y - p.y
    const before = Math.hypot(dx, dy), after = Math.hypot(ex, ey)
    const bend = Math.min(before, after) < span * .52 ? 0 : 1 - (dx * ex + dy * ey) / (before * after)
    if (bend > .48) {
      if (bend > peak) { best = i; peak = bend }
    } else if (peak) addCorner()
  }
  if (peak) addCorner()
  return turns
}

export function recognize(path: Tip[], stroke: Stroke): Part[] {
  const first = path[0], last = path.at(-1)
  if (!last || last.distance < 6) return []
  const unit = clamp(stroke.size, 32, 80)
  const dx = last.x - first.x, dy = last.y - first.y
  // Only use lesson context as a tie-breaker when both endpoints match.
  const matches = (index: number) => {
    if (!stroke.practicingYong) return false
    const keys = lessons[0].strokes[index]
    const near = (p: Tip, [x, y]: typeof keys[number]) => Math.hypot(p.x - x, p.y - y) < 55
    return near(first, keys[0]) && near(last, keys.at(-1)!)
  }
  // A short 横折 can fit inside the dot bounds. A sustained horizontal
  // followed by a vertical distinguishes it from a dot folding back.
  const parts = recognizeParts(path, unit, matches(3))
  if (parts[0]?.method === '勒' && parts[1]?.method === '努') return parts
  const dot = matches(0)
  if (dy > 3 && dx > -3 && dy > dx * .34 && last.distance < (dot ? 245 : unit * 3.35)
    && path.every(p => Math.hypot(p.x - first.x, p.y - first.y) < (dot ? 155 : unit * 2.15))
    && path.some(p => p.x - first.x > dy * .38)) {
    return [{ method: '侧', start: 0, end: last.distance }]
  }
  return parts
}

function recognizeParts(path: Tip[], unit: number, shortSweep: boolean): Part[] {
  const first = path[0], last = path.at(-1)!
  const cuts = [0, ...corners(path, Math.max(unit * .74, Math.min(64, last.distance * .07))), path.length - 1]
  // A short down-right entry is part of 啄, even when the writer plants
  // the brush sharply before pulling left.
  const entry = path[cuts[1]]
  if (cuts.length === 3 && last.x < first.x && last.y > first.y && entry.x >= first.x && entry.y > first.y
    && entry.distance < last.distance * .32) cuts.splice(1, 1)
  if (cuts.length > 5) return []
  const parts: Part[] = []
  for (let i = 1; i < cuts.length; i++) {
    const a = path[cuts[i - 1]], b = path[cuts[i]]
    const x = b.x - a.x, y = b.y - a.y
    const length = b.distance - a.distance
    if (length < unit * .35 || Math.hypot(x, y) < length * .68) return []
    const angle = Math.atan2(y, x) * 180 / Math.PI
    let method: Method
    const previous = parts.at(-1)
    if (previous?.method === '努' && i === cuts.length - 1 && y < 0 && x <= 0
      && length < (a.distance - previous.start) * .78) method = '趯'
    else if (angle >= -62 && angle < -18) method = '策'
    else if (angle >= -18 && angle <= 16) method = '勒'
    else if (angle > 16 && angle < 70) method = '磔'
    else if (angle >= 70 && angle <= 104) method = '努'
    else if (angle > 104 && angle <= 167) {
      if (previous?.method === '勒') previous.method = '策'
      method = previous?.method === '策' || (length > unit * 4.2 && !shortSweep) ? '掠' : '啄'
    } else return []
    parts.push({ method, start: a.distance, end: b.distance })
  }
  return parts
}

// Radius and signed displacement of the footprint in brush radii. The
// displaced belly gives the two edges different contours, especially at
// the foot of 磔. Each row is [fraction of segment, radius, dx, dy].
const profiles: Record<Method, [number, number, number, number][]> = {
  侧: [[0,.04,0,0],[.28,.54,-.04,.03],[.62,1,-.16,.12],[.84,.86,-.06,-.12],[1,.26,0,0]],
  勒: [[0,.55,0,0],[.09,.77,0,.05],[.38,.46,0,0],[.82,.54,0,0],[.95,.82,.05,.1],[1,.68,0,0]],
  努: [[0,.66,0,0],[.1,.88,.09,0],[.32,.62,0,0],[.82,.67,0,0],[1,.78,0,0]],
  趯: [[0,1,0,0],[.32,.59,0,.07],[1,.02,0,0]],
  策: [[0,.76,0,0],[.18,.83,0,.08],[.64,.39,0,0],[1,.02,0,0]],
  掠: [[0,.72,0,0],[.15,.85,.06,0],[.47,.59,0,0],[.79,.26,0,0],[1,.02,0,0]],
  啄: [[0,.46,0,0],[.22,.92,.1,0],[.5,.55,0,0],[1,.02,0,0]],
  磔: [[0,.03,0,0],[.32,.37,0,0],[.64,.7,0,.06],[.8,1,0,.24],[.89,.56,0,.09],[1,.02,0,0]]
}

export function assist(path: Tip[], stroke: Stroke, parts: Part[]) {
  const strength = clamp(stroke.assistance ?? 0)
  if (!strength || !parts.length) return
  const radius = stroke.size / 2, total = path.at(-1)!.distance
  const explicit = stroke.tipStyle === 'Flat' || stroke.tipStyle === 'Pointed'
  // A fast vertical release can be a hanging needle (悬针竖). Let the
  // original Auto taper through instead of forcing a heavy stop (垂露竖).
  const flick = clamp((path.at(-1)!.speed - .45) / .55)
  let index = 0
  for (const p of path) {
    if (p.distance > parts[index].end) index++
    const { start, end, method } = parts[index]
    const t = (p.distance - start) / (end - start)
    const keys = profiles[method]
    let i = 1
    while (keys[i][0] < t) i++
    const a = keys[i - 1], b = keys[i]
    const u = (t - a[0]) / (b[0] - a[0])
    const at = (k: number) => lerp(a[k], b[k], u)
    // Both sides of a join tend to the same weighted shoulder.
    const join = Math.max(0, start > 0 ? 1 - (p.distance - start) / radius : 0,
      end < total ? 1 - (end - p.distance) / radius : 0)
    const ends = explicit ? clamp(Math.min(p.distance, total - p.distance) / radius)
      : method === '努' && end === total ? 1 - flick * clamp(1 - (total - p.distance) / (radius * 2)) : 1
    const amount = strength * ends
    // Retain some speed variation even with full assistance.
    const width = radius * lerp(at(1), 1, join)
    p.r = lerp(p.r, width * .85 + Math.min(p.r, width * 1.5) * .15, amount)
    p.offsetX = radius * amount * lerp(at(2), .09, join)
    p.offsetY = radius * amount * lerp(at(3), .07, join)
  }
}
