import { t } from './language.ts'
import { el, setIcon } from './ui.ts'

export function setupOffline() {
  const status = el('offline-status')
  const retry = el('offline-retry')
  const installed = matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  el('install-ios').hidden = !!installed
  el('offline-guide').hidden = status.hidden = false
  status.onclick = () => el('help').click()

  let state: 'loading' | 'ready' | 'failed' | 'unsupported' = 'loading'
  function render() {
    const ready = state === 'ready'
    status.dataset.state = state
    status.title = t('Offline access and installation', '离线使用与安装')
    setIcon('offline-status', ready ? 'check' : state === 'loading' ? 'save' : 'help')
    status.querySelector('span')!.textContent = ready ? t('Ready offline', '可离线书写')
      : state === 'loading' ? t('Preparing…', '离线准备中…') : t('Online only', '仅限联网')
    retry.hidden = state !== 'failed'
    el('offline-message').textContent = ready
      ? t('The desk, all six lessons and the illustrated wiki are available offline on this device.',
        '书桌、六个例字和书法图鉴已保存在此设备上，可离线使用。')
      : state === 'loading'
        ? t('Keep this page open while the lessons and artwork download. You can write now.',
          '正在下载范字和碑帖。请保持页面打开，下载时也可书写。')
        : state === 'failed'
          ? t('The download did not finish. Check your connection and available storage, then try again.',
            '下载未完成，请检查网络连接和可用空间后重试。')
          : t('This browser cannot store the offline edition. Try opening this page in Safari.',
            '此浏览器无法保存离线版，请尝试用 Safari 打开。')
  }

  function setState(next: typeof state) {
    state = next
    render()
  }
  if (!('serviceWorker' in navigator)) {
    setState('unsupported')
    return render
  }

  const workers = navigator.serviceWorker
  const script = new URL('./sw.js', location.href).href
  const hasWorker = () => workers.controller?.scriptURL === script
  let attempt = 0
  async function prepare() {
    if (hasWorker()) return check()
    const id = ++attempt
    setState('loading')
    try {
      const registration = await workers.register(script, { scope: './', updateViaCache: 'none' })
      if (id !== attempt) return
      const installing = registration.installing
      if (installing) {
        installing.addEventListener('statechange', () => {
          if (installing.state === 'redundant' && !hasWorker() && id === attempt) setState('failed')
        })
      }
      // A fresh install will claim this tab on activation. On repeat visits
      // the active worker can verify local storage even without a network.
      if (hasWorker()) check()
      else if (!installing && !registration.active) setState('failed')
    } catch {
      if (id !== attempt) return
      if (hasWorker()) check()
      else setState('failed')
    }
  }
  function check() {
    const worker = workers.controller
    if (!worker || !hasWorker()) return setState('failed')
    const id = ++attempt
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = event => {
      port1.close()
      if (id === attempt) setState(event.data === true ? 'ready' : 'failed')
    }
    worker.postMessage('check-offline', [port2])
  }
  workers.addEventListener('controllerchange', check)
  retry.onclick = prepare
  window.addEventListener('online', () => { if (state === 'failed') void prepare() })
  void prepare()
  return render
}
