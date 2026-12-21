import { simulate, type Script, type StudyRole, type Sample, type Tip } from './brush.ts'
import { lessons, score } from './lessons.ts'
export { scripts, type Script } from './model.ts'

export const characters = ['mountain', 'person', 'water'] as const
export type Character = typeof characters[number]
const glyphs = { mountain: '山', person: '人', water: '水' }
const roles = {
  mountain: ['stem', 'base', 'side'],
  person: ['sweep', 'fall'],
  water: ['hook', 'bend', 'flick', 'fall']
} as const
export function studyCharacter(glyph: string) {
  return characters.find(key => glyphs[key] === glyph)
}

// Use the entry and the current contact to disambiguate, e.g. the two
// downward sides of 山. The guide never moves or appends a user's samples.
// Leaving it hands the stroke back to the ordinary direction recognizer.
export function matchStudyRole(key: Character, lines: Tip[][], samples: Sample[]): StudyRole | undefined {
  const start = samples[0], end = samples.at(-1)
  if (!end) return
  let best = Infinity
  let role: StudyRole | undefined
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const entry = Math.hypot(line[0].x - start.x, line[0].y - start.y)
    if (entry > 64 || entry >= best) continue
    // The guides are sampled every ~2 sheet units. Check a sparse subset
    // once per input frame, independent of the length of the recording.
    for (let j = 0; j < line.length; j += 8) {
      const distance = Math.hypot(line[j].x - end.x, line[j].y - end.y)
      if (distance <= 64 && entry + distance < best) {
        best = entry + distance
        role = roles[key][i]
      }
    }
  }
  return role
}

type Route = [number, number][]

// Original teaching paths on the desk's 640-unit sheet, independent of
// pressure. Each array ends at a real lift, including the running examples.
const guides: Record<Script, Record<Character, Route[]>> = {
  regular: {
    mountain: [
      [[276,147],[315,145],[333,158],[321,204],[317,327],[315,409]],
      [[79,292],[117,304],[133,332],[143,427],[98,440],[123,449],[206,432],[324,408],[443,396],[512,406]],
      [[484,242],[520,250],[547,264],[537,295],[524,382],[498,469],[479,482]]
    ],
    person: [
      [[246,151],[285,166],[272,191],[223,272],[154,366],[88,429],[46,453]],
      [[229,239],[251,272],[313,342],[395,401],[453,432],[504,440],[596,448]]
    ],
    water: [
      [[256,109],[294,119],[311,139],[307,215],[307,457],[298,511],[272,486],[224,442]],
      [[66,270],[80,285],[200,245],[250,224],[260,239],[227,282],[145,372],[64,451],[37,469]],
      [[426,142],[463,164],[453,180],[385,220],[316,249]],
      [[307,234],[360,312],[422,378],[480,412],[529,418],[602,431]]
    ]
  },
  clerical: {
    mountain: [
      [[304,180],[310,202],[302,288],[253,391],[306,286],[376,397]],
      [[76,320],[93,334],[117,419],[112,448],[221,406],[321,388],[410,409],[501,439]],
      [[569,311],[548,322],[527,369],[502,438]]
    ],
    person: [
      [[197,202],[180,228],[133,299],[83,346],[52,361]],
      [[143,284],[203,304],[302,351],[431,408],[499,424],[555,418],[598,395]]
    ],
    water: [
      [[290,193],[300,205],[303,271],[304,408],[304,428],[296,436]],
      [[164,267],[181,263],[217,261],[244,269],[234,312],[192,361],[133,383],[64,385]],
      [[433,223],[419,238],[369,264],[359,278]],
      [[357,270],[385,316],[424,358],[468,384],[501,395],[535,398],[605,395]]
    ]
  },
  running: {
    mountain: [
      [[218,119],[280,143],[319,181],[325,240],[312,413]],
      [[90,292],[121,330],[115,426],[122,471],[203,457],[313,414],[423,386],[522,402]],
      [[435,235],[491,253],[511,309],[532,388],[508,408],[390,371]]
    ],
    person: [
      [[268,148],[246,190],[192,279],[127,355],[59,417]],
      [[199,306],[277,344],[385,386],[488,430],[541,458],[591,491]]
    ],
    water: [
      [[209,190],[258,172],[268,201],[267,339],[266,415],[254,430],[208,403]],
      [[56,294],[111,284],[171,261],[161,298],[91,411],[62,449],[68,398]],
      [[370,155],[404,163],[408,182],[364,222],[274,289]],
      [[175,315],[246,300],[305,304],[416,352],[517,382],[586,370]]
    ]
  }
}

export function study(character: Character, script: Script, guided: boolean, amount = 1) {
  const lesson = lessons.find(l => l.glyph === glyphs[character])!
  return roles[character].map((role, i) => {
    const keys = guided
      ? guides[script][character][i].map(([x, y]): [number, number, number] => [x, y, 1])
      : lesson.strokes[i]
    // A pressure-free gesture travels at the same speed for every script.
    const samples = score(keys).map(({ x, y, distance }) => ({ x, y, t: distance / .75 }))
    const [x, y] = keys.at(-1)!
    const end = samples.at(-1)!
    samples.push({ x, y, t: end.t + Math.hypot(x - end.x, y - end.y) / .75 })
    return simulate({ samples, size: 76, ink: .93, model: 'Natural', seed: i + 3,
      script, studyRole: role, assistance: amount })
  })
}
