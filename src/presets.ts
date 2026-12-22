import { defaultSmoothness, defaultSpeedMix, defaultStartPressure, scripts, type Model, type Script, type TipStyle } from './model.ts'

export const brushKeys = ['natural', ...scripts, 'physical'] as const
export type BrushKey = typeof brushKeys[number]

type Tuning = {
  size: number
  smoothness: number
  speedMix: number
  startPressure: number
  assistance: number
  tipStyle: TipStyle
}
export type BrushSettings = Readonly<Tuning & { model: Model, script: Script | undefined }>

function preset(key: BrushKey): BrushSettings {
  const script = key === 'natural' || key === 'physical' ? undefined : key
  return {
    model: key === 'physical' ? 'Physical' : 'Natural',
    script,
    size: 56,
    smoothness: defaultSmoothness,
    speedMix: defaultSpeedMix,
    startPressure: defaultStartPressure,
    assistance: script ? 1 : key === 'natural' ? .5 : 0,
    tipStyle: 'Auto'
  }
}

// Each slot keeps its own tuning for this session. Ink belongs to the desk.
export function makeBrushSet() {
  const brushes = new Map(brushKeys.map(key => [key, preset(key)]))
  let active: BrushKey = 'natural'
  const current = (key = active) => brushes.get(key)!

  return {
    get key() { return active },
    current,
    select(key: BrushKey) {
      active = key
    },
    tune(patch: Partial<Tuning>) {
      const pen = current()
      const physical = pen.model === 'Physical'
      const assistance = physical ? 0 : patch.assistance ?? pen.assistance
      // Replace this snapshot only. Restoring assistance also clears a manual end shape.
      brushes.set(active, {
        ...pen,
        size: patch.size ?? pen.size,
        smoothness: patch.smoothness ?? pen.smoothness,
        speedMix: physical ? pen.speedMix : patch.speedMix ?? pen.speedMix,
        startPressure: physical ? patch.startPressure ?? pen.startPressure : pen.startPressure,
        assistance,
        tipStyle: !physical && assistance === 0 ? patch.tipStyle ?? pen.tipStyle : 'Auto'
      })
    },
    reset() {
      brushes.set(active, preset(active))
    }
  }
}
