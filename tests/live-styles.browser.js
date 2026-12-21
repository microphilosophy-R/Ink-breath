async page => {
  // After npm run build, run playwright-cli run-code --filename tests/live-styles.browser.js
  const origin = 'https://desk.test'
  const scripts = ['regular', 'clerical', 'running']
  for (const mobile of [false, true]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1340, height: 900 }
    const context = await page.context().browser().newContext({
      viewport, isMobile: mobile, hasTouch: mobile, locale: mobile ? 'zh-CN' : 'en-US'
    })
    const check = (ok, message) => { if (!ok) throw Error(viewport.width + 'px: ' + message) }
    const errors = []
    try {
      const desk = await context.newPage()
      desk.setDefaultTimeout(6000)
      desk.on('pageerror', error => errors.push(error.message))
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) return route.abort()
        return route.fulfill({ path: 'dist' + url.pathname })
      })
      await desk.addInitScript(() => {
        window.finished = 0
        window.coverage = canvas => {
          const small = document.createElement('canvas')
          small.width = small.height = 96
          const ctx = small.getContext('2d', { willReadFrequently: true })
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(canvas, 0, 0, 96, 96)
          return Array.from(ctx.getImageData(0,0,96,96).data.filter((_,i) => i % 4 === 3))
        }
        window.Worker = class extends Worker {
          constructor(...args) {
            super(...args)
            this.addEventListener('message', () => window.finished++)
          }
          postMessage(message) {
            const { script, assistance, seed } = message.stroke
            window.recorded = { script, assistance, seed }
            super.postMessage(message)
          }
        }
      })
      await desk.goto(origin + '/index.html')
      await desk.locator('#sound').click()
      const picker = desk.locator('#script-style')
      check(await picker.inputValue() === '', 'Default brush changed')
      await desk.locator('#wiki-open').click()
      const wiki = desk.frameLocator('#wiki-frame')
      await wiki.locator('[data-character=mountain]').click()
      await wiki.locator('.plates [data-practice=running]').click()
      await desk.locator('#wiki-dialog').waitFor({ state: 'hidden' })
      check(await desk.locator('#glyph').textContent() === '山', 'Wiki lost the selected lesson')
      check(await picker.inputValue() === 'running', 'Wiki lost the selected script')

      // Compare ink coverage, ignoring individual bristles and tiny raster differences.
      const coverage = selector => desk.locator(selector).evaluate(canvas => window.coverage(canvas))
      const difference = (a,b) => {
        const area = a.reduce((sum,v,i) => sum + Math.max(v,b[i]), 0)
        check(area > 0 && a.some(Boolean) && b.some(Boolean), 'Empty guide or stroke')
        return a.reduce((sum,v,i) => sum + Math.abs(v-b[i]), 0) / area
      }
      const distinct = (images, label) => {
        for (const [i,j] of [[0,1], [0,2], [1,2]]) {
          const delta = difference(images[i], images[j])
          check(delta > .08, label + ' too similar for ' + scripts[i] + ' and ' + scripts[j] + ' (' + delta + ')')
        }
      }
      const guides = []
      for (const script of scripts) {
        await picker.selectOption(script)
        guides.push(await coverage('#reference'))
      }
      distinct(guides, '山 guides')
      await desk.locator('#free').click()
      check(await picker.inputValue() === 'running', 'Free write lost the selected style')

      // Give each brush the same full ink load, pen coordinates and timestamps.
      // Measure the preview before release and the worker result after release.
      const draw = async (script, strength) => {
        await picker.selectOption(script)
        const { preview, previous, recorded } = await desk.evaluate(async strength => {
          const get = id => document.getElementById(id)
          get('fresh').click()
          get('stone').click()
          const slider = get('assistance')
          slider.value = strength
          slider.dispatchEvent(new Event('input', { bubbles: true }))
          const canvas = get('writing')
          canvas.setPointerCapture = () => {}
          const { left, top, width } = canvas.getBoundingClientRect()
          const time = Math.ceil(performance.now())
          for (let i = 0; i <= 40; i++) {
            const e = new PointerEvent(i ? 'pointermove' : 'pointerdown', {
              pointerId: 2, pointerType: 'pen', isPrimary: true, button: 0, bubbles: true,
              clientX: left + (100 + 11*i)*width/640, clientY: top + width/2
            })
            Object.defineProperty(e, 'timeStamp', { value: time + 16*i })
            canvas.dispatchEvent(e)
          }
          // Capture the first painted frame and lift before another frame
          // can add a dwell while Playwright reads the canvas.
          await new Promise(requestAnimationFrame)
          const preview = window.coverage(canvas)
          const up = new PointerEvent('pointerup', {
            pointerId: 2, pointerType: 'pen', isPrimary: true, button: 0, bubbles: true,
            clientX: left + 540*width/640, clientY: top + width/2
          })
          Object.defineProperty(up, 'timeStamp', {value: time + 656})
          canvas.dispatchEvent(up)
          return { preview, previous: window.finished, recorded: window.recorded }
        }, strength)
        check(recorded.script === script && recorded.assistance === strength / 100, 'Wrong brush sent to worker')
        await desk.waitForFunction(previous => window.finished > previous, previous)
        return { preview, ink: await coverage('#marks'), seed: recorded.seed }
      }
      const strokes = []
      for (const script of scripts) strokes.push(await draw(script, 100))
      distinct(strokes.map(s => s.preview), 'Free write previews')
      distinct(strokes.map(s => s.ink), 'Free write marks')
      await picker.selectOption('clerical')
      check(difference(strokes[2].ink, await coverage('#marks')) < .02, 'Changing style altered existing ink')
      await desk.locator('#undo').click()
      check(!(await coverage('#marks')).some(Boolean), 'Undo left ink behind')
      await desk.locator('#redo').click()
      check(difference(strokes[2].ink, await coverage('#marks')) < .02, 'Redo used the new style')
      // Start fresh for each unassisted mark so the detailed renderer also
      // sees the same bristle seed. Each new stroke normally changes it.
      async function firstStroke(script) {
        await desk.reload()
        await desk.locator('#sound').click()
        await desk.locator('#free').click()
        return draw(script, 0)
      }
      const a = await firstStroke('regular')
      const b = await firstStroke('running')
      check(a.seed === b.seed, 'Different bristle seeds for zero assistance')
      for (const layer of ['preview', 'ink']) {
        const delta = difference(a[layer],b[layer])
        check(delta < .001, 'Zero assistance changed ' + layer + ' (' + delta + ')')
      }
      check(!errors.length, errors.join(', '))
    } finally {
      await context.close()
    }
  }
  return 'Desktop and phone passed wiki handoff, three 山 guides, live and finished strokes, undo/redo and zero assistance.'
}
