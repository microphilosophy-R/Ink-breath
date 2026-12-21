import { t } from './language.ts'

export const android = location.origin === 'https://appassets.androidplatform.net'
let port: MessagePort | undefined
let saving = false

// The native host transfers a dedicated export port only to the bundled page.
// Keep ordinary browsers and the single-file edition on their own download path.
export function connectAndroid(back: () => boolean) {
  if (!android) return
  document.getElementById('fullscreen')!.hidden = true
  window.addEventListener('ink-back', event => {
    if (back()) event.preventDefault()
  })
  window.addEventListener('message', event => {
    if (port || event.data !== 'ink-export' || event.ports.length !== 1) return
    port = event.ports[0]
    port.onmessage = result => {
      saving = false
      notify(result.data === 'saved'
        ? t('Saved to Pictures / Ink & Breath', '已保存到“图片 / Ink & Breath”')
        : t('Could not save PNG. Check free space.', '保存失败，请检查剩余空间。'))
    }
  })
  Object.assign(window, { inkDeskReady: true })
}

let dismiss = 0
function notify(text: string) {
  const message = document.getElementById('export-status')!
  message.textContent = text
  message.hidden = false
  clearTimeout(dismiss)
  dismiss = window.setTimeout(() => { message.hidden = true }, 3000)
}

export function savePng(canvas: HTMLCanvasElement, name: string) {
  if (android) {
    if (saving) return
    if (!port) return notify(t('Save is starting up. Try again.', '保存功能正在启动，请重试。'))
    port.postMessage(canvas.toDataURL('image/png'))
    saving = true
    return
  }
  const filename = 'ink-and-breath-' + name + '.png'
  const image = canvas.toDataURL('image/png')
  function download() {
    const link = document.createElement('a')
    link.download = filename
    link.href = image
    link.click()
  }
  // The iOS share sheet offers Save Image and Save to Files even offline.
  // Keep the handoff inside the tap and never share without a user action.
  if (import.meta.env.MODE === 'pages' && navigator.maxTouchPoints && navigator.canShare) {
    const bytes = Uint8Array.from(atob(image.split(',')[1]), c => c.charCodeAt(0))
    const files = [new File([bytes], filename, { type: 'image/png' })]
    if (navigator.canShare({ files })) {
      void navigator.share({ files }).catch(error => {
        if (error.name !== 'AbortError') download()
      })
      return
    }
  }
  download()
}
