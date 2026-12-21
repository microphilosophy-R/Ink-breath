async page => {
  // Run after npm run build via playwright-cli run-code --filename tests/writing.browser.js
  const context = await page.context().browser().newContext({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }
  })
  const origin = 'https://appassets.androidplatform.net'
  const errors = []
  try {
    const desk = await context.newPage()
    desk.on('pageerror', e => errors.push(e.message))
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      return route.fulfill({ path: 'dist' + url.pathname,
        headers: { 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'" } })
    })
    await desk.addInitScript(() => {
      window.jobs = 0
      window.finished = 0
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args)
          this.addEventListener('message', () => window.finished++)
        }
        postMessage(...args) {
          window.jobs++
          super.postMessage(...args)
        }
      }
    })
    await desk.goto(origin + '/index.html')
    const results = await desk.evaluate(async () => {
      const get = id => document.getElementById(id)
      const paper = get('writing')
      const marks = get('marks').getContext('2d')
      const wait = () => new Promise(resolve => requestAnimationFrame(resolve))
      const check = (ok, msg) => { if (!ok) throw Error(msg) }
      const idle = async n => {
        for (let i = 0; i < 300 && window.finished < n; i++) await wait()
        check(window.finished >= n, 'No reply from ink worker')
      }
      const dark = (x, y) => marks.getImageData(2 * x, 2 * y, 1, 1).data[3] > 0
      const { left, top, width } = paper.getBoundingClientRect()
      // Dispatch complete, timed strokes within one task to exercise the
      // pending queue before the first worker reply can reach the desk.
      paper.setPointerCapture = () => {}
      function stroke(y) {
        for (let i = 0; i <= 40; i++) {
          const event = new PointerEvent(i === 0 ? 'pointerdown' : i === 40 ? 'pointerup' : 'pointermove', {
            pointerType: 'pen', pointerId: 2, isPrimary: true, button: 0, bubbles: true,
            clientX: left + (120 + i * 9) * width / 640, clientY: top + y * width / 640
          })
          Object.defineProperty(event, 'timeStamp', { value: performance.now() + i * 16 })
          paper.dispatchEvent(event)
        }
      }
      get('sound').click()
      stroke(110)
      stroke(220)
      check(dark(300,110) && dark(300,220), 'Pending mark missing')
      await idle(2)
      check(dark(300,110) && dark(300,220), 'Lost a finished stroke')
      stroke(330)
      get('undo').click()
      await wait()
      check(dark(300,220) && !dark(300,330), 'Undone ink returned')
      stroke(440)
      get('free').click()
      stroke(550)
      await idle(3)
      check(dark(300,550) && !dark(300,440), 'Ink crossed between pages')
      get('practice').click()
      check(!dark(300,550) && dark(300,440), 'Lost a stroke on a sheet change')
      const channel = new MessageChannel()
      const png = new Promise(resolve => { channel.port1.onmessage = e => resolve(e.data) })
      window.dispatchEvent(new MessageEvent('message', { data: 'ink-export', ports: [channel.port2] }))
      stroke(330)
      get('save').click()
      const saved = await Promise.race([png, new Promise(resolve => setTimeout(resolve, 3000))])
      check(saved?.startsWith('data:image/png'), 'No PNG')
      const bytes = Uint8Array.from(atob(saved.split(',')[1]), ch => ch.charCodeAt(0))
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const copy = document.createElement('canvas')
      copy.width = copy.height = 1280
      const ctx = copy.getContext('2d')
      ctx.drawImage(image,0,0)
      check(ctx.getImageData(600,660,1,1).data[0] < 100, 'PNG missing latest stroke')
      check(ctx.getImageData(600,1100,1,1).data[0] > 200, 'PNG includes another sheet')
      get('fresh').click()
      window.Worker = class { constructor() { throw Error('Worker unavailable') } }
      stroke(230)
      check(dark(300,230), 'Synchronous fallback lost stroke')
      return { jobs: window.jobs, finished: window.finished, saved: image.width }
    })
    if (errors.length) throw Error(errors.join(', '))
    return results
  } finally { await context.close() }
}
