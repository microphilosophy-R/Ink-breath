async page => {
  // After npm run build, run playwright-cli run-code --filename tests/pressure.browser.js
  for (const touch of [false, true]) {
    const origin = touch ? 'https://appassets.androidplatform.net' : 'https://desk.test'
    const context = await page.context().browser().newContext({
      viewport: touch ? { width: 390, height: 844 } : { width: 1340, height: 900 },
      isMobile: touch, hasTouch: touch, locale: touch ? 'zh-CN' : 'en-US'
    })
    const check = (ok, message) => { if (!ok) throw Error(origin + ' ' + message) }
    try {
      const desk = await context.newPage()
      const errors = []
      desk.on('pageerror', error => errors.push(error.message))
      desk.setDefaultTimeout(8000)
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        return url.origin === origin ? route.fulfill({ path: 'dist' + url.pathname }) : route.abort()
      })
      await desk.goto(origin + '/index.html')
      const id = name => desk.locator('#' + name)
      const activate = control => touch ? control.tap() : control.click()
      const panel = id('pressure-panel')
      const phase = name => desk.locator('#pressure-panel[data-phase=' + name + ']').waitFor()
      const load = () => id('pressure-load').evaluate(meter => meter.value)
      const ink = (layer = 'marks') => id(layer).evaluate(canvas => {
        const { width, height } = canvas
        const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data
        let sum = 0, right = 0
        for (let i = 3; i < rgba.length; i += 4) {
          if (!rgba[i]) continue
          sum += rgba[i]
          right = Math.max(right, (i >> 2) % width)
        }
        return { sum, right: right / width }
      })
      await activate(id('sound'))
      await activate(id('free'))
      await activate(desk.locator('#brush-rack button[data-brush=physical]'))
      let originalLevel
      async function blank() {
        check(!(await ink()).sum && !(await ink('writing')).sum && await id('undo').isDisabled(),
          'A guide or cancelled stroke left ink or entered history')
        check(await id('level').textContent() === originalLevel, 'A guide or cancelled stroke used ink')
      }

      // A real touch stream exercises capture, release and the on-screen
      // buttons. A tap or an emulated mouse click cannot test a hold.
      const device = touch ? await context.newCDPSession(desk) : null
      const contact = (type, x, y) => device.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }]
      })
      async function trace() {
        const paper = id('writing')
        originalLevel = await id('level').textContent()
        await paper.scrollIntoViewIfNeeded()
        const { x, y, width } = await paper.boundingBox()
        const line = y + width * .45
        if (touch) {
          await contact('touchStart', x + width * .14, line)
          for (let i = 1; i <= 12; i++) await contact('touchMove', x + width * (.14 + i * .06), line)
          await contact('touchEnd')
        } else {
          await desk.mouse.move(x + width * .14, line)
          await desk.mouse.down()
          await desk.mouse.move(x + width * .86, line, { steps: 12 })
          await desk.mouse.up()
        }
        await phase('ready')
        await blank()
      }
      async function cancel() {
        if (touch) await id('pressure-cancel').tap()
        else await desk.keyboard.press('Escape')
        await panel.waitFor({ state: 'hidden' })
        await blank()
      }
      async function hold(direction) {
        if (touch) {
          const button = id('pressure-' + direction)
          await button.tap({ trial: true })
          const { x, y, width, height } = await button.boundingBox()
          await contact('touchStart', x + width / 2, y + height / 2)
          return () => contact('touchEnd')
        }
        const key = { down: 'f', up: 'd', start: 'Space' }[direction]
        await desk.keyboard.down(key)
        return () => desk.keyboard.up(key)
      }
      async function adjust(direction) {
        const before = await load()
        const release = await hold(direction)
        await desk.waitForFunction(({ before, sign }) => {
          const pressure = document.getElementById('pressure-load').value
          return sign * (pressure - before) > .12
        }, { before, sign: direction === 'down' ? 1 : -1 })
        await release()
        await phase('paused')
        const after = await load()
        check(after > 0 && after < 1, 'A short hold jumped to a pressure limit')
      }
      async function committed() {
        await panel.waitFor({ state: 'hidden', timeout: 15000 })
        await desk.locator('#undo:enabled').waitFor()
        return ink()
      }

      await trace()
      await cancel()
      await trace()
      if (touch) await id('pressure-down').tap()
      else await desk.keyboard.press('f')
      await phase('paused')
      const stepped = await load()
      const initialInk = (await ink('writing')).sum
      check(stepped > .5 && stepped < .8 && initialInk > 0, 'A tap should take one small step')

      // Wait longer than the entire short stroke. The unfinished mark,
      // pressure and ink supply must all stay still until the next input.
      const remaining = await id('level').textContent()
      await desk.waitForTimeout(3900)
      check(await panel.isVisible() && await load() === stepped && (await ink('writing')).sum === initialInk
        && await id('level').textContent() === remaining, 'The released brush kept moving or using ink')
      const pause = await hold('start')
      await phase('running')
      await desk.waitForTimeout(600)
      await pause()
      await phase('paused')
      check(await load() === stepped && (await ink('writing')).sum > initialInk, 'Constant-pressure travel failed')
      await adjust('up')
      await adjust('down')
      await activate(id('pressure-reset'))
      await phase('ready')
      await blank()
      check(await load() === .5 && await desk.locator('#sheet .pressure-path').isVisible(),
        'Retry lost the guide or kept the previous pressure')
      if (touch) await id('pressure-start').tap()
      else await desk.keyboard.press('Space')
      await phase('paused')
      await cancel()

      // Lifting directly from ready must finish the mark while the control
      // is still held. Releasing the control must not commit another mark.
      await trace()
      const stopLifting = await hold('up')
      await phase('running')
      const short = await committed()
      await stopLifting()
      check(await desk.locator('#brush-rack [data-brush=physical]').getAttribute('aria-pressed') === 'true',
        'Releasing over the uncovered rack changed brushes')
      check(short.sum > 0 && short.right < .6, 'A full lift did not stop the stroke early')
      await activate(id('undo'))
      check(!(await ink()).sum, 'Undo left ink on the sheet')
      await activate(id('redo'))
      check((await ink()).sum === short.sum, 'Redo changed the pressure stroke')
      await activate(id('undo'))

      check(await id('redo').isEnabled(), 'Undo lost the redo entry')
      await trace()
      const stopPressing = await hold('down')
      await phase('running')
      await desk.waitForFunction(() => document.getElementById('pressure-load').value >= .95)
      await stopPressing()
      await phase('paused')
      const stopTravel = await hold('start')
      const full = await committed()
      await stopTravel()
      check(await desk.locator('#brush-rack [data-brush=physical]').getAttribute('aria-pressed') === 'true',
        'Completing a stroke changed brushes')
      check(full.right > .75 && full.sum > short.sum, 'Redrawing did not follow the full path')
      check(await id('redo').isDisabled(), 'A new stroke kept the previous redo entry')
      check(!errors.length, errors.join(', '))
    } finally {
      await context.close()
    }
  }
  return 'Desktop keys and Android touch passed tap, hold, long pause, resume, retry, cancel, both automatic finishes and undo/redo.'
}
