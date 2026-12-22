async page => {
  // Open the preview (default) or the published URL, then run
  // playwright-cli run-code --filename tests/pwa.browser.js
  const published = 'https://microphilosophy-r.github.io/Ink-breath/'
  const base = page.url().startsWith(published) ? published : 'http://127.0.0.1:4178/Ink-breath/'
  const phone = { width: 390, height: 844 }
  const tablet = { width: 820, height: 1180 }
  const context = await page.context().browser().newContext({
    viewport: phone, isMobile: true, hasTouch: true, locale: 'en-US', serviceWorkers: 'allow'
  })
  const errors = []
  const check = (ok, message) => { if (!ok) throw Error(base + ' ' + message) }
  context.on('page', tab => {
    tab.on('pageerror', e => errors.push(e.message))
    tab.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  })
  try {
    // Use the actual server. Neither Playwright routes nor test fixtures
    // should be able to answer a request once the browser is offline.
    const first = await context.newPage()
    const initial = await first.goto(base, { timeout: 90000 })
    check(initial.ok() && !initial.fromServiceWorker(), 'Expected a fresh online visit')
    await first.locator('#offline-status[data-state=ready]').waitFor({ state: 'attached', timeout: 120000 })
    const { scope, start } = await first.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration()
      const url = document.querySelector('link[rel=manifest]').href
      const manifest = await (await fetch(url)).json()
      return {
        scope: navigator.serviceWorker.controller && registration?.scope,
        start: new URL(manifest.start_url, url).href
      }
    })
    check(scope === base && start.startsWith(scope), 'Manifest launch or service worker outside project scope')
    check(first.frames().length === 1, 'Wiki already opened before disconnecting')
    await first.close()
    await context.setOffline(true)

    for (const viewport of [phone, tablet]) {
      const desk = await context.newPage()
      desk.setDefaultTimeout(10000)
      await desk.setViewportSize(viewport)
      await desk.addInitScript(() => {
        window.Worker = class extends Worker {
          constructor(...args) {
            super(...args)
            this.addEventListener('message', () => { window.finishedStyle = this.style })
          }
          postMessage(message, ...rest) {
            this.style = message.stroke?.script
            super.postMessage(message, ...rest)
          }
        }
      })
      const opened = await desk.goto(start)
      check(opened.ok() && opened.fromServiceWorker(), 'Offline launch failed')
      const reloaded = await desk.reload()
      check(reloaded.ok() && reloaded.fromServiceWorker(), 'Offline reload failed')
      await desk.locator('#offline-status[data-state=ready]').waitFor()
      check(await desk.evaluate(() => !navigator.onLine && !!navigator.serviceWorker.controller),
        'Expected an offline, controlled page')
      const fits = async selector => {
        const box = await desk.locator(selector).boundingBox()
        check(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1
          && box.y + box.height <= viewport.height + 1, selector + ' outside ' + viewport.width + 'px viewport')
        return box
      }
      await fits('#wiki-open')
      await fits('#brush-rack')
      await fits('.toolbar')
      check(await desk.evaluate(() => document.body.scrollWidth <= innerWidth), 'Desk overflows')
      await desk.locator('#sound').tap()
      await desk.locator('#free').tap()
      const brush = key => desk.locator(`#brush-rack button[data-brush=${key}]`)
      await brush('clerical').tap()
      check(await brush('clerical').getAttribute('aria-pressed') === 'true', 'Offline brush selection failed')
      const { x, y, width, height } = await fits('#writing')
      await desk.mouse.move(x + width * .2, y + height / 2)
      await desk.mouse.down()
      await desk.mouse.move(x + width * .8, y + height / 2, { steps: 16 })
      await desk.mouse.up()
      await desk.waitForFunction(() => window.finishedStyle === 'clerical')
      const hasInk = () => {
        const canvas = document.getElementById('marks')
        return canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] > 0
      }
      check(await desk.evaluate(hasInk), 'Offline worker left a blank sheet')

      // No wiki frame was ever opened online. Check the scans themselves.
      await desk.locator('#wiki-open').tap()
      const wiki = desk.frameLocator('#wiki-frame')
      await wiki.locator('[data-character=mountain]').tap()
      await fits('#wiki-frame')
      check(await wiki.locator('body').evaluate(body => body.scrollWidth <= innerWidth), 'Wiki overflows')
      const frame = desk.frames().find(f => f.parentFrame() === desk.mainFrame())
      await frame.waitForFunction(() => {
        const scans = document.querySelectorAll('.plates .art canvas')
        return scans.length === 3 && Array.from(scans).every(c =>
          c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3] > 0)
      })
      await wiki.locator('.plates [data-practice=running]').tap()
      await desk.locator('#wiki-dialog').waitFor({ state: 'hidden' })
      check(await brush('running').getAttribute('aria-pressed') === 'true' && await desk.locator('#glyph').textContent() === '山',
        'Offline wiki did not select the lesson and style')
      await desk.locator('#free').tap()
      check(await desk.evaluate(hasInk), 'Returning from wiki lost the freehand stroke')
      await desk.close()
    }
    check(!errors.length, errors.join(', '))
    return base + ' passed online setup, offline phone and tablet launch, reload, writing, worker and wiki checks.'
  } finally {
    await context.close()
  }
}
