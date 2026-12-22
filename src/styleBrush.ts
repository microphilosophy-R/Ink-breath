import { clamp, defaultSmoothness, lerp, type Script, type Stroke, type StudyRole, type Tip } from './model.ts'
import type { Part } from './calligraphy.ts'

export const softness = { regular: .05, clerical: .94, running: .48 }

// Radius in sheet units by fraction of stroke travelled. The same right
// fall serves both 人 and 水. A quiet bar never inherits its terminal flare.
export type Profile = [fraction: number, radius: number][]
export const contacts: Record<Script, Record<StudyRole, Profile>> = {
  regular: {
    stem: [[0,9],[.1,56],[.2,66],[.36,51],[.87,42],[1,29]],
    side: [[0,5],[.13,48],[.23,55],[.39,49],[.88,39],[1,16]],
    base: [[0,10],[.08,48],[.23,37],[.32,31],[.38,34],[.54,24],[.87,25],[1,19]],
    sweep: [[0,4],[.09,39],[.35,31],[.72,18],[1,1]],
    fall: [[0,11],[.2,23],[.53,49],[.67,62],[.74,67],[.94,16],[1,1]],
    hook: [[0,4],[.1,40],[.27,27],[.7,29],[.8,36],[.85,35],[1,1]],
    bend: [[0,2],[.09,19],[.32,15],[.41,35],[.53,30],[.85,13],[1,1]],
    flick: [[0,2],[.14,38],[.33,26],[.79,11],[1,1]]
  },
  clerical: {
    stem: [[0,23],[.09,31],[.21,26],[.35,14],[.49,11],[.75,17],[1,15]],
    side: [[0,9],[.18,23],[.63,17],[1,11]],
    base: [[0,14],[.08,23],[.21,21],[.29,20],[.56,14],[.75,14],[1,16]],
    sweep: [[0,17],[.13,29],[.48,23],[.81,17],[1,8]],
    fall: [[0,13],[.15,20],[.35,20],[.57,26],[.72,42],[.8,48],[.95,17],[1,1]],
    hook: [[0,16],[.08,23],[.53,18],[.91,16],[1,5]],
    bend: [[0,21],[.16,19],[.33,12],[.56,10],[.76,17],[.94,31],[1,24]],
    flick: [[0,8],[.19,27],[.6,17],[1,9]]
  },
  running: {
    stem: [[0,1],[.15,25],[.26,42],[.4,28],[.76,23],[1,8]],
    side: [[0,1],[.15,23],[.53,42],[.68,37],[.87,15],[1,1]],
    base: [[0,1],[.1,16],[.22,28],[.29,37],[.41,18],[.64,10],[.85,15],[1,6]],
    sweep: [[0,8],[.09,27],[.26,20],[.53,13],[.81,8],[1,.6]],
    fall: [[0,1],[.14,10],[.41,23],[.69,31],[.86,19],[1,.6]],
    hook: [[0,.6],[.15,12],[.23,27],[.47,17],[.8,15],[.92,26],[1,1]],
    bend: [[0,1],[.13,10],[.28,14],[.4,19],[.76,31],[.89,25],[1,2]],
    flick: [[0,.6],[.14,28],[.29,31],[.53,20],[.94,5],[1,1]]
  }
}

// Free writing reuses whole-stroke contacts for simple sweeps. A hook
// recognized after a vertical needs only the short final release of the hook.
const methods: Record<Script, Record<Part['method'], Profile>> = {
  regular: {
    侧: [[0,2],[.3,22],[.68,43],[.86,36],[1,10]],
    勒: [[0,11],[.07,35],[.19,19],[.77,17],[.94,39],[1,25]],
    努: contacts.regular.stem,
    趯: [[0,40],[.25,26],[.68,10],[1,1]],
    策: [[0,21],[.16,34],[.48,19],[1,1]],
    掠: contacts.regular.sweep, 啄: contacts.regular.flick, 磔: contacts.regular.fall
  },
  clerical: {
    侧: [[0,13],[.18,24],[.65,28],[.9,21],[1,13]],
    勒: [[0,21],[.06,29],[.24,14],[.56,15],[.84,46],[.94,24],[1,1]],
    努: contacts.clerical.side,
    趯: [[0,21],[.65,17],[1,6]],
    策: [[0,16],[.12,22],[.67,13],[.88,19],[1,4]],
    掠: contacts.clerical.sweep, 啄: contacts.clerical.flick, 磔: contacts.clerical.fall
  },
  running: {
    侧: [[0,1],[.28,29],[.52,21],[1,1]],
    勒: [[0,1],[.1,26],[.34,17],[.7,11],[.88,7],[1,.6]],
    努: contacts.running.stem,
    趯: [[0,18],[.25,12],[.72,4],[1,.6]],
    策: [[0,5],[.14,23],[.48,10],[1,.6]],
    掠: contacts.running.sweep, 啄: contacts.running.flick, 磔: contacts.running.fall
  }
}

const shoulder = { regular: 42, clerical: 22, running: 17 }
const freeWidth = { regular: 1.2, clerical: 1, running: .72 }

// In 横折 and 横折钩 the brush is already planted at the turn. Follow the
// downstrokes in 永 and 月 without repeating the heavy entry of 山's stem.
const foldedVertical: Record<Script, Profile> = {
  regular: [[0,42],[.16,31],[.6,30],[.9,33],[1,29]],
  clerical: methods.clerical.努,
  running: [[0,17],[.16,20],[.6,16],[.86,21],[1,8]]
}

// Work in distance along the recorded path. A known lesson stroke uses its
// profile through all bends, including the fork in clerical 山. Otherwise a
// shared shoulder joins adjacent recognized segments without adding a lift.
export function applyScript(path: Tip[], stroke: Stroke, script: Script, parts: Part[]) {
  const total = path.at(-1)!.distance
  if (total < 6) return
  const { size, studyRole, tipStyle } = stroke
  const strength = clamp(stroke.assistance ?? 0) * clamp(total / 100)
  const explicit = tipStyle === 'Pointed' || tipStyle === 'Flat'
  // Loops and unfamiliar turns still have a script-specific footprint.
  // Keep their pressure response local so the stable preview stays cached.
  if (!studyRole && !parts.length) {
    const blend = clamp(stroke.assistance ?? 0)
    for (const p of path) {
      const distance = explicit ? Math.min(p.distance, total - p.distance) : p.distance
      p.r *= lerp(1, freeWidth[script], blend * clamp(distance / (size * .5)))
      p.smoothness = lerp(p.smoothness ?? defaultSmoothness, softness[script], blend)
    }
    return
  }
  const scale = size / 76 // the brush size used to author the study profiles
  let index = 0
  function section(profile: Profile, start: number, end: number, method?: Part['method']) {
    const length = end - start
    const bar = script === 'clerical' && method === '勒'
    // Reserve the lifted tail for a final long bar or a right fall.
    const flare = script !== 'clerical' || end < total ? 0
      : bar ? clamp(length / size - 2.5) : method === '磔' ? 1 : 0
    let next = 1
    while (index < path.length && path[index].distance <= end) {
      const p = path[index++]
      const t = (p.distance - start) / length
      while (next < profile.length - 1 && t > profile[next][0]) next++
      const a = profile[next - 1], b = profile[next]
      let radius = lerp(a[1], b[1], (t - a[0]) / (b[0] - a[0]))
      if (bar && t > .56) radius = lerp(15, radius, flare)
      const join = Math.max(0, start ? 1 - 2 * (p.distance - start) / size : 0,
        end < total ? 1 - 2 * (end - p.distance) / size : 0)
      const width = scale * lerp(radius, shoulder[script], join)
      const ends = explicit ? clamp(2 * Math.min(p.distance, total - p.distance) / size) : 1
      const amount = strength * ends
      const target = studyRole ? width : .85 * width + .15 * Math.min(p.r, width * 1.5)
      p.r = lerp(p.r, target, amount)
      p.smoothness = lerp(p.smoothness ?? defaultSmoothness, softness[script], strength)
      // Roll the belly down then gather upwards. Zero offsets also tell the
      // live preview that the pressure on earlier points is still revisable.
      let roll = 0
      if (flare && t > .56) roll = flare * (t < .82 ? .17 * (t - .56) / .26 : lerp(.17, -.20, (t - .82) / .18))
      if (script === 'regular' && method === '磔') roll = .11 * clamp(1 - Math.abs(t - .74) / .2)
      p.offsetX = 0
      p.offsetY = size * amount * roll * (1 - join)
    }
  }
  if (studyRole) section(contacts[script][studyRole], 0, total)
  else for (const [i, { method, start, end }] of parts.entries()) {
    const folded = method === '努' && parts[i - 1]?.method === '勒'
    section(folded ? foldedVertical[script] : methods[script][method], start, end, method)
  }
}
