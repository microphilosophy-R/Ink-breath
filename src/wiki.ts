import { el } from './ui.ts'
import { scripts, type Script } from './model.ts'

export const wiki = el<HTMLDialogElement>('wiki-dialog')

// Only create the document while reading. Closing releases its decoded scans
// and ink canvases without navigating or rebuilding the writing desk.
export function openWiki(glyph: string, script: Script | undefined, finish: (practiceGlyph?: string, style?: Script) => void) {
  const back = el('wiki-close')
  const practice = el('wiki-practice')
  const status = el<HTMLElement>('wiki-status')
  const loading = status.querySelector('p')!
  const retry = el('wiki-retry')
  const offline = document.getElementById('wiki-source')
  let frame: HTMLIFrameElement
  let selected = ''
  let selectedScript = script ?? 'regular'

  function load() {
    frame?.remove()
    frame = document.createElement('iframe')
    frame.id = 'wiki-frame'
    frame.title = el('wiki-title').textContent!
    frame.lang = document.documentElement.lang
    frame.dataset.glyph = glyph
    frame.dataset.script = selectedScript
    frame.hidden = true
    practice.disabled = true
    practice.querySelector('span')!.textContent = ''
    practice.querySelector('em')!.textContent = ''
    status.hidden = loading.hidden = false
    retry.hidden = true

    frame.addEventListener('wiki-selection', () => {
      selected = frame.dataset.glyph!
      selectedScript = scripts.find(key => key === frame.dataset.script) ?? selectedScript
      practice.querySelector('span')!.textContent = selected
      practice.querySelector('em')!.textContent = frame.dataset.scriptName!
      practice.disabled = false
      status.hidden = true
      frame.hidden = false
      if (frame.lang !== document.documentElement.lang) el('language').click()
    })
    frame.addEventListener('wiki-practice', () => leave(selected))
    frame.addEventListener('wiki-exit', () => leave())
    frame.onload = () => {
      if (!frame.hidden) return
      loading.hidden = true
      retry.hidden = false
    }
    if (offline) frame.srcdoc = JSON.parse(offline.textContent!)
    else frame.src = './docs/wiki/index.html'
    wiki.append(frame)
  }

  // Return the chosen lesson before the desk can receive another input.
  // The native dialog's close event would arrive on a later frame.
  function leave(target?: string) {
    wiki.close()
    frame.remove()
    back.onclick = practice.onclick = retry.onclick = wiki.oncancel = null
    finish(target, target ? selectedScript : undefined)
  }
  back.onclick = () => leave()
  practice.onclick = () => leave(selected)
  retry.onclick = load
  wiki.oncancel = event => {
    event.preventDefault()
    leave()
  }
  wiki.showModal()
  load()
}
