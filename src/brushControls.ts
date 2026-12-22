import { clear, context, drawMark } from './ink.ts'
import { writing } from './input.ts'
import { penName, t } from './language.ts'
import { lerp, tipStyles, type TipStyle } from './model.ts'
import { brushKeys, makeBrushSet, type BrushKey } from './presets.ts'
import { el, onTap, pressed } from './ui.ts'

const swatch = context(el<HTMLCanvasElement>('swatch'))
const previewSamples = [
  [42, 91, 0], [89, 73, 190], [181, 52, 325], [265, 41, 416],
  [292, 40, 501], [322, 92, 650], [358, 92, 754], [470, 76, 923], [596, 36, 1020]
].map(([x, y, t]) => ({ x, y, t }))
// Keep the tap separate and fit even a fully planted size 94 brush. Use
// one preview scale across sizes so the slider still shows their ratio.
const physicalScale = 0.70
const physicalSamples = previewSamples.flatMap((p, i) => {
  const a = previewSamples[i - 1] ?? p
  const n = Math.max(1, Math.ceil((p.t - a.t) / 15))
  return Array.from({ length: n }, (_, j) => {
    const u = (j + 1) / n
    return { x: 210 + lerp(a.x, p.x, u) * 1.07, y: lerp(a.y, p.y, u), t: lerp(a.t, p.t, u) * 1.2 }
  })
})

export function guidance(style: TipStyle | 'Physical') {
  switch (style) {
    case 'Auto': return [t('Slow down for a broad stroke.', '慢写笔画粗。'), t('Speed up for a fine line.', '快写笔画细。')]
    case 'Pointed': return [t('Both ends taper to a point.', '起笔与收笔皆为尖锋。'), t('Take your time on the turns.', '转折处不妨放慢。')]
    case 'Flat': return [t('Both ends keep their full width.', '起笔与收笔均保持原宽。'), t('Slow down for a wider stroke.', '慢写笔画更粗。')]
    case 'Physical': return [t('Trace the path first.', '先画出笔画走向。'), t('Hold to advance, release to pause.', '按住行进，松开暂停。')]
  }
}

function writingTip(key: BrushKey) {
  switch (key) {
    case 'regular': return t('Try a firm stop on a horizontal.', '写一横，收笔时稍作停顿。')
    case 'clerical': return t('Let a long horizontal turn up at the end.', '长横铺毫，收笔微微上挑。')
    case 'running': return t('Sweep through the turn and lift lightly.', '顺势转折，轻提收锋。')
    case 'physical': return t('Lift gently at the end of a line.', '试着在横画末端缓缓提笔。')
    case 'natural': return t('Try different brushes on the same sheet.', '在同一张纸上试试不同的笔。')
  }
}

export function makeBrushControls(ink: () => number, changed: () => void) {
  const brushes = makeBrushSet()
  const settings = brushes.current
  const size = el<HTMLInputElement>('size')
  const smoothness = el<HTMLInputElement>('smoothness')
  const speedMix = el<HTMLInputElement>('speed-mix')
  const assistance = el<HTMLInputElement>('assistance')
  const pressure = el<HTMLInputElement>('pressure')
  const rack = brushKeys.map(key => {
    const button = document.createElement('button')
    button.dataset.brush = key
    button.innerHTML = '<span class="shaft" aria-hidden="true"></span><canvas width="160" height="64" aria-hidden="true"></canvas><span class="brush-name"></span>'
    onTap(button, () => select(key))
    el('brush-rack').append(button)
    return { key, button, mark: context(button.querySelector('canvas')!), dirty: true }
  })

  // Show the same horizontal gesture under each brush, at a fixed ink load.
  function refreshRack() {
    for (const slot of rack) {
      if (!slot.dirty) continue
      const pen = settings(slot.key)
      clear(slot.mark)
      drawMark(slot.mark, {
        ...pen, ink: .95, seed: 5, size: pen.size * 1.6,
        samples: [{ x: 70, y: 150, t: 0 }, { x: 290, y: 118, t: 310 }, { x: 570, y: 103, t: 700 }]
      })
      slot.dirty = false
    }
  }

  let swatchFrame = 0
  function renderSwatch() {
    swatchFrame = 0
    if (el('experiment').hidden) return
    const { model } = settings()
    clear(swatch)
    const sample = { ...settings(), ink: model === 'Physical' ? ink() : 0.94, seed: 7 }
    if (model === 'Physical') {
      swatch.save()
      swatch.translate(0, 66 * (1 - physicalScale))
      swatch.scale(physicalScale, physicalScale)
      drawMark(swatch, { ...sample, samples: [{ x: 60 / physicalScale, y: 66, t: 0 }] })
      drawMark(swatch, { ...sample, samples: physicalSamples })
      swatch.restore()
      swatch.fillStyle = '#85786442'
      swatch.fillRect(116, 28, 2, 76)
    } else drawMark(swatch, { ...sample, samples: previewSamples })
  }

  function refreshPreview() {
    el('size-value').textContent = size.value
    el('smooth-value').textContent = smoothness.value + '%'
    smoothness.setAttribute('aria-valuetext', t(smoothness.value + '% smooth', '平滑度 ' + smoothness.value + '%'))
    el('speed-value').textContent = speedMix.value + '%'
    el('assistance-value').textContent = assistance.value + '%'
    assistance.setAttribute('aria-valuetext', assistance.value + '%')
    speedMix.setAttribute('aria-valuetext', t(speedMix.value + '% direct response', '即时响应 ' + speedMix.value + '%'))
    el('pressure-value').textContent = pressure.value + '%'
    const pressures: Record<string, string> = { '2': t('Tip', '笔尖'), '50': t('Medium', '适中'), '100': t('Planted', '重按') }
    pressure.setAttribute('aria-valuetext', pressures[pressure.value] ?? pressure.value + '%')
    if (!el('experiment').hidden && !swatchFrame) swatchFrame = requestAnimationFrame(renderSwatch)
  }

  function sync() {
    const pen = settings()
    const physical = pen.model === 'Physical'
    el('writing').setAttribute('aria-label', physical
      ? t('Trace a path. Hold Lift, Press or Advance to move. Release to pause.', '先画走向，再按住提笔、下压或行笔。松开暂停。')
      : t('Writing paper. Drag slowly for broad strokes or quickly for fine strokes.', '书写区。慢写笔画粗，快写笔画细。'))
    el('lab-hint').textContent = physical
      ? t('Trace a path on any sheet, then control pressure for Physical.', '在任一张纸上画出走向，再控制仿真笔的提按。')
      : t('Draw on any sheet to compare strokes. Select a brush name to edit it.', '在任一张纸上试写即可对比，点笔名调整这支笔。')
    for (const { key, button } of rack) button.setAttribute('aria-pressed', String(brushes.key === key))
    el('brush-follower').dataset.brush = brushes.key
    for (const style of tipStyles) pressed(style, style === pen.tipStyle)
    el('pen-name').textContent = penName(brushes.key)
    el('speed-options').hidden = el('assistance-options').hidden = el('original-option').hidden = physical
    el('pressure-options').hidden = !physical
    el('tip-options').hidden = physical || pen.assistance > 0
    size.valueAsNumber = pen.size
    smoothness.valueAsNumber = Math.round(pen.smoothness * 100)
    speedMix.valueAsNumber = Math.round(pen.speedMix * 100)
    assistance.valueAsNumber = Math.round(pen.assistance * 100)
    pressure.valueAsNumber = Math.round(pen.startPressure * 100)
    swatch.canvas.setAttribute('aria-label', physical ? t('Tap and stroke at current ink level', '当前墨量下的点与笔画') : t('Live stroke preview', '笔画实时预览'))
    el('tip-info').textContent = physical
      ? t('Hold Lift (D), Press (F) or Advance (Space) to move. Advance keeps pressure steady. Tap to step or release to pause.',
        '按住「提笔」变细，「下压」变粗，「行笔」保持力度。轻点走一步，松开暂停。')
      : pen.assistance
        ? t('The brush shapes both ends. Set assistance to 0% to adjust them by hand.',
          `起收笔随${pen.script ? penName(pen.script) : '永字八法'}变化。辅助调至 0% 后可手动设置。`)
        : t('Assistance is off. Choose how both ends take shape.', '笔法辅助已关闭，可自行选择起收笔方式。')
    el('free-tip').textContent = writingTip(brushes.key)
    refreshPreview()
  }

  function select(key: BrushKey) {
    if (writing() || el('brush-rack').inert) return
    brushes.select(key)
    sync()
    changed()
  }

  function adjusted() {
    sync()
    rack.find(slot => slot.key === brushes.key)!.dirty = true
    changed()
  }
  for (const style of tipStyles) el(style).onclick = () => {
    if (writing()) return
    brushes.tune({ tipStyle: style })
    adjusted()
  }
  size.oninput = smoothness.oninput = speedMix.oninput = pressure.oninput = assistance.oninput = () => {
    if (writing()) return sync()
    brushes.tune({
      size: size.valueAsNumber, smoothness: smoothness.valueAsNumber / 100,
      speedMix: speedMix.valueAsNumber / 100, startPressure: pressure.valueAsNumber / 100,
      assistance: assistance.valueAsNumber / 100
    })
    adjusted()
  }
  el('reset-brush').onclick = () => {
    if (writing()) return
    brushes.reset()
    adjusted()
  }

  refreshRack()
  return {
    get key() { return brushes.key },
    settings, select, refreshPreview, refreshRack,
    localize() {
      for (const { key, button } of rack) button.querySelector('.brush-name')!.textContent = penName(key)
      sync()
    }
  }
}
