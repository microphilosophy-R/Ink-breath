// All distances are in a 640 × 640 writing space. Times are milliseconds.
export const SIDE = 640
export const models = ['Natural', 'Physical'] as const
export type Model = typeof models[number]
export const scripts = ['regular', 'clerical', 'running'] as const
export type Script = typeof scripts[number]
export type StudyRole = 'stem' | 'base' | 'side' | 'sweep' | 'fall' | 'hook' | 'bend' | 'flick'
export const tipStyles = ['Auto', 'Pointed', 'Flat'] as const
export type TipStyle = typeof tipStyles[number]
export type Sample = {
  x: number
  y: number
  t: number
  // Normalized Physical brush load. Zero lifts the tip. Omission holds the last load.
  load?: number
}
export type Stroke = {
  samples: Sample[], ink: number, size: number, model: Model, seed: number, tipStyle?: TipStyle
  smoothness?: number
  speedMix?: number
  assistance?: number
  script?: Script
  studyRole?: StudyRole
  practicingYong?: boolean
  startPressure?: number
}
export type Tip = {
  x: number, y: number, r: number, distance: number, speed: number, ink: number
  smoothness?: number
  // Offset the ink footprint without moving the recorded brush path.
  offsetX?: number
  offsetY?: number
}

export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const defaultSmoothness = 0.25
export const defaultSpeedMix = 0.5
export const defaultStartPressure = 0.5
