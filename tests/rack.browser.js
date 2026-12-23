async page => {
  // After npm run build, run playwright-cli run-code --filename tests/rack.browser.js
  for (const mobile of [false, true]) {
    const origin = mobile ? 'https://appassets.androidplatform.net' : 'https://desk.test'
    const context = await page.context().browser().newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1340, height: 900 },
      isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce', locale: mobile ? 'zh-CN' : 'en-US'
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
      const rack = desk.locator('#brush-rack')
      if (mobile) {
        // Width-limited paper used to leave a large gap below the mode tabs.
        for (const [width, height] of [[360, 800], [412, 915], [390, 844]]) {
          await desk.setViewportSize({ width, height })
          const tabs = await desk.locator('nav').boundingBox()
          const lesson = await desk.locator('#lesson').boundingBox()
          const toolbar = await desk.locator('.toolbar').boundingBox()
          const gap = lesson.y - (tabs.y + tabs.height)
          check(gap >= 0 && gap < tabs.height, `Unexpected gap below tabs at ${width}px: ${gap}px`)
          check(toolbar.y + toolbar.height <= height, `Toolbar clipped at ${width}px`)
        }
      }
      const button = key => rack.locator('button[data-brush=' + key + ']')
      const activate = control => mobile ? control.tap() : control.click()
      const phase = name => desk.locator('#pressure-panel[data-phase=' + name + ']').waitFor()
      const device = mobile ? await context.newCDPSession(desk) : null
      const contact = (type, x, y) => device.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }]
      })
      async function state(key, locked) {
        const snapshot = await rack.evaluate(el => {
          const selected = el.querySelectorAll('[aria-pressed=true]')
          const active = selected[0]?.querySelector('.shaft').getBoundingClientRect().top
          const others = [...el.querySelectorAll('[aria-pressed=false] .shaft')]
          return { locked: el.inert, key: selected.length === 1 && selected[0].dataset.brush,
            raised: others.length === 4 && others.every(shaft => shaft.getBoundingClientRect().top > active + 1) }
        })
        check(snapshot.locked === locked && snapshot.key === key, 'Unexpected rack state ' + JSON.stringify(snapshot))
        if (!locked) check(snapshot.raised, key + ' did not rise above the other brushes')
      }
      async function stroke(key) {
        const { x, y, width } = await desk.locator('#writing').boundingBox()
        const line = y + width / 2
        if (mobile) await contact('touchStart', x + width * .2, line)
        else {
          await desk.mouse.move(x + width * .2, line)
          await desk.mouse.down()
        }
        await state(key, true)
        // Check native hit testing and keyboard focus. A programmatic click
        // bypasses inert, so the selection guard must also reject it.
        const protectedRack = await button('running').evaluate(other => {
          const rect = other.getBoundingClientRect()
          const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
          other.focus()
          other.click()
          return !other.contains(hit) && document.activeElement !== other
        })
        check(protectedRack, 'A second brush could receive input during a stroke')
        await state(key, true)
        if (mobile) {
          for (let i = 1; i <= 10; i++) await contact('touchMove', x + width * (.2 + .06 * i), line)
          await contact('touchEnd')
        } else {
          await desk.mouse.move(x + width * .8, line, { steps: 10 })
          await desk.mouse.up()
        }
      }

      await activate(desk.locator('#sound'))
      await activate(desk.locator('#free'))
      await state('natural', false)
      await stroke('natural')
      await state('natural', false)
      await activate(button('physical'))
      await state('physical', false)
      await stroke('physical')
      await phase('ready')
      await state('physical', true)
      if (mobile) await desk.locator('#pressure-down').tap()
      else await desk.keyboard.press('f')
      await phase('paused')
      await state('physical', true)
      await activate(desk.locator('#pressure-cancel'))
      await state('physical', false)
      await stroke('physical')
      await phase('ready')
      await desk.keyboard.down('d')
      await phase('running')
      await state('physical', true)
      await desk.locator('#pressure-panel').waitFor({ state: 'hidden' })
      await desk.keyboard.up('d')
      await desk.locator('#brush-follower').waitFor({ state: 'hidden' })
      await state('physical', false)
      await activate(button('running'))
      await state('running', false)
      check(!errors.length, errors.join(', '))
    } finally {
      await context.close()
    }
  }
  return 'Desktop and phone passed brush elevation, inert drawing and tracing, pressure pause, cancel, finish and reselection.'
}
