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
            const { script, assistance, size, seed } = message.stroke
            window.recorded = { script, assistance, size, seed }
            super.postMessage(message)
          }
        }
      })
      await desk.goto(origin + '/index.html')
      await desk.locator('#sound').click()
      const rack = desk.locator('#brush-rack')
      const brush = key => rack.locator(`button[data-brush=${key}]`)
      async function atDesk(key) {
        check(await rack.locator('button[aria-pressed=true]').count() === 1
          && await brush(key).getAttribute('aria-pressed') === 'true', 'Expected only ' + key + ' selected')
        check(!await desk.locator('#experiment').isVisible()
          && !await desk.locator('#desk input[type=range], #desk #script-style, #desk #models, #desk #tips').count(),
          'Brush adjustments leaked onto the desk')
      }
      async function select(key) {
        if (mobile) await brush(key).tap()
        else await brush(key).click()
        await atDesk(key)
      }
      const labBrush = key => desk.locator(`#trials .trial[data-key=${key}] .trial-select`)
      const assistance = desk.locator('#experiment #assistance')
      const size = desk.locator('#experiment #size')
      await atDesk('natural')
      await desk.locator('#lab').click()
      check(await assistance.isVisible() && await assistance.inputValue() === '50', 'Default assistance changed')
      await desk.locator('#practice').click()
      await desk.locator('#wiki-open').click()
      const wiki = desk.frameLocator('#wiki-frame')
      await wiki.locator('[data-character=mountain]').click()
      await wiki.locator('.plates [data-practice=running]').click()
      await desk.locator('#wiki-dialog').waitFor({ state: 'hidden' })
      check(await desk.locator('#glyph').textContent() === '山', 'Wiki lost the selected lesson')
      await atDesk('running')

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
        await select(script)
        guides.push(await coverage('#reference'))
      }
      distinct(guides, '山 guides')
      await desk.locator('#free').click()
      await atDesk('running')

      // Give each brush the same full ink load, pen coordinates and timestamps.
      // Measure the preview before release and the worker result after release.
      const draw = async (script, strength, y = 320, diameter = 56) => {
        await atDesk(script)
        await desk.locator('#stone').press('Enter')
        const { preview, previous, recorded } = await desk.evaluate(async y => {
          const canvas = document.getElementById('writing')
          canvas.setPointerCapture = () => {}
          const { left, top, width } = canvas.getBoundingClientRect()
          const time = Math.ceil(performance.now())
          for (let i = 0; i <= 40; i++) {
            const e = new PointerEvent(i ? 'pointermove' : 'pointerdown', {
              pointerId: 2, pointerType: 'pen', isPrimary: true, button: 0, bubbles: true,
              clientX: left + (100 + 11*i)*width/640, clientY: top + y*width/640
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
            clientX: left + 540*width/640, clientY: top + y*width/640
          })
          Object.defineProperty(up, 'timeStamp', {value: time + 656})
          canvas.dispatchEvent(up)
          return { preview, previous: window.finished, recorded: window.recorded }
        }, y)
        check(recorded.script === script && recorded.assistance === strength / 100 && recorded.size === diameter,
          'Wrong brush sent to worker for ' + script)
        await desk.waitForFunction(previous => window.finished > previous, previous)
        return { preview, ink: await coverage('#marks'), seed: recorded.seed }
      }
      const strokes = []
      for (const script of scripts) {
        if (strokes.length) await desk.locator('#fresh').click()
        await select(script)
        strokes.push(await draw(script, 100))
      }
      distinct(strokes.map(s => s.preview), 'Free write previews')
      distinct(strokes.map(s => s.ink), 'Free write marks')
      await select('clerical')
      check(difference(strokes[2].ink, await coverage('#marks')) < .02, 'Changing style altered existing ink')
      await desk.locator('#undo').click()
      check(!(await coverage('#marks')).some(Boolean), 'Undo left ink behind')
      await desk.locator('#redo').click()
      check(difference(strokes[2].ink, await coverage('#marks')) < .02, 'Redo used the new style')

      // Keep the running stroke. Tune two other brushes in the lab and reset
      // just one of them, then switch away and back on the same sheet.
      await desk.locator('#lab').click()
      check(await labBrush('clerical').getAttribute('aria-pressed') === 'true', 'Lab lost the selected brush')
      await size.press('End')
      await assistance.press('ArrowLeft')
      if (mobile) await labBrush('regular').tap()
      else await labBrush('regular').click()
      check(await size.inputValue() === '56' && await assistance.inputValue() === '100', 'Brush edits leaked')
      await size.press('Home')
      await assistance.press('Home')
      await desk.locator('#reset-brush').click()
      check(await size.inputValue() === '56' && await assistance.inputValue() === '100', 'Reset failed')
      await desk.locator('#free').click()
      await atDesk('regular')
      await select('physical')
      await desk.locator('#lab').click()
      check(await desk.locator('#experiment #pressure').isVisible() && !await assistance.isVisible(),
        'Expected starting pressure for the physical brush')
      await desk.locator('#free').click()
      await atDesk('physical')
      await select('clerical')
      const mixed = await draw('clerical', 99, 500, 94)
      const split = 96 * 61
      check(difference(strokes[2].ink.slice(0, split), mixed.ink.slice(0, split)) < .02
        && mixed.ink.slice(split).some(Boolean), 'Two brushes did not share a sheet')
      await select('natural')
      await desk.locator('#undo').click()
      check(difference(strokes[2].ink, await coverage('#marks')) < .02, 'Mixed undo altered the first stroke')
      await desk.locator('#redo').click()
      check(difference(mixed.ink, await coverage('#marks')) < .02, 'Mixed redo lost brush settings')

      // Start fresh for each unassisted mark so the detailed renderer also
      // sees the same bristle seed. Each new stroke normally changes it.
      async function firstStroke(script) {
        await desk.reload()
        await desk.locator('#sound').click()
        await select(script)
        await desk.locator('#lab').click()
        await assistance.press('Home')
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
  return 'Desktop and phone passed wiki handoff, three 山 guides, brush tuning and reset, mixed strokes, undo/redo and zero assistance.'
}
