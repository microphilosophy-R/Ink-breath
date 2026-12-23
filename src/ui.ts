import { t } from './language.ts'

export function el<T extends HTMLElement = HTMLButtonElement>(id: string) {
  return document.getElementById(id) as T
}

// Some touch browsers omit the compatibility click on the first tap after
// drawing. Handle a released tap once, only when it ends on the same button.
export function onTap(button: HTMLButtonElement, activate: () => void, signal?: AbortSignal) {
  button.addEventListener('click', activate, { signal })
  button.addEventListener('touchend', e => {
    e.preventDefault()
    const touch = e.changedTouches[0]
    if (touch && !button.disabled && button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) activate()
  }, { signal, passive: false })
}

const icons: Record<string, string> = {
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  wave: 'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',
  mute: 'M3 10v4m4-8v11m5-6v10m0-18v3m5 1v4m4-1v4M2 2l20 20',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink: 'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9.5 9.25a2.55 2.55 0 1 1 4.1 2.05Q12 12.3 12 13.6M12 16.7h.01',
  left: 'M14.5 6.5 9 12l5.5 5.5',
  right: 'M9.5 6.5 15 12l-5.5 5.5',
  down: 'm6 9 6 6 6-6',
  play: 'm7 4 12 8-12 8Z',
  stop: 'M6 6h12v12H6Z',
  paper: 'M3 5Q11 2.5 21 4L20 14Q19 18 13 20H3Q4.5 12.5 3 5ZM12 20Q15 18 14 14Q17 15 20 13',
  share: 'M9 7 12 4 15 7M12 4v11M7 10H4v11h16V10h-3',
  copy: 'M8 8h12v13H8zM4 16V3h12',
  water: 'M12 2C10 6 5 10 5 14a7 7 0 1 0 14 0c0-4-5-8-7-12ZM8.5 14a3.5 3.5 0 0 0 3.5 3.5',
  grid: 'M3 3h18v18H3ZM12 3v18M3 12h18M3 3l18 18M21 3 3 21',
  eye: 'M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  hidden: 'M2 2l20 20M10 5q6-1 12 7l-3 4M6 7l-4 5q6 9 14 6m-7-8a3.5 3.5 0 0 0 5 5',
  stamp: 'M4 17v-2a2 2 0 0 1 2-2h3q1.5-2 0-5a3.4 3.4 0 1 1 6 0q-1.5 3 0 5h3a2 2 0 0 1 2 2v2ZM4 21h16',
  undo: 'M8 5 3 10l5 5M3 10h11q7 0 7 8',
  redo: 'M16 5l5 5-5 5m5-5H10q-7 0-7 8',
  clear: 'M4 10a8.3 8.3 0 1 1 1.3 7M4 4v6h6',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  close: 'M5 5l14 14M19 5 5 19',
  check: 'm4 12 5 5L20 6'
}

export function icon(name: string) {
  const fill = name === 'play' || name === 'stop' ? 'currentColor' : 'none'
  const seal = name === 'paper' ? '<rect x="7" y="7" width="3.5" height="3.5" rx=".5" fill="var(--red)" stroke="none"/>' : ''
  return `<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor"
    stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="${fill}">
    <path d="${icons[name]}" />${seal}</svg>`
}

export function setIcon(id: string, name: string) {
  el(id).querySelector('i')!.innerHTML = icon(name)
}

export function pressed(id: string, value: boolean) {
  el(id).setAttribute('aria-pressed', String(value))
}

export function setPlaying(id: string, playing: boolean) {
  setIcon(id, playing ? 'stop' : 'play')
  const label = playing ? t('Stop', '停止') : id === 'watch' ? t('Watch', '演示') : t('Replay', '回放')
  el(id).querySelector('span')!.textContent = label
  if (id === 'watch') {
    el(id).title = playing ? t('Stop stroke order', '停止笔顺演示') : t('Watch stroke order', '演示笔顺')
    el(id).setAttribute('aria-label', el(id).title)
  }
}

document.querySelectorAll<HTMLElement>('i[data-icon]').forEach(i => {
  i.innerHTML = icon(i.dataset.icon!)
})
