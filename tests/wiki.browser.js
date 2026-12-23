async page => {
  // After npm run wiki, use playwright-cli run-code --filename tests/wiki.browser.js
  const context = await page.context().browser().newContext({ viewport: { width: 1340, height: 1060 } })
  const problems = []
  const origin = 'https://wiki.test/'
  const check = (ok, message) => { if (!ok) throw Error(message) }
  try {
    const wiki = await context.newPage()
    wiki.setDefaultTimeout(6000)
    wiki.on('pageerror', e => problems.push(e.message))
    await context.route('**/*', route => {
      if (route.request().url() === origin) return route.fulfill({ path: 'output/calligraphy-wiki.html' })
      problems.push(route.request().url())
      return route.abort()
    })
    await wiki.goto(origin)
    const checkImages = async selector => {
      await wiki.waitForFunction(selector => {
        const list = document.querySelectorAll(selector)
        return list.length && Array.from(list).every(c => {
          const pixels = c.getContext('2d').getImageData(0,0,c.width,c.height).data
          for (let i=3; i<pixels.length; i+=4*101) if (pixels[i]) return true
          return false
        })
      }, selector, {timeout: 5000})
    }
    const plates = wiki.locator('.plates article')
    const zoom = wiki.locator('dialog[open]')
    const paths = scope => scope.locator('button.paths')
    const ink = scope => scope.locator('.ink canvas').evaluate(c => c.toDataURL())
    const hasPath = scope => scope.locator('.ink canvas').evaluate(c => {
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      return pixels.some((v, i) => i % 4 === 0 && v > 170 && pixels[i + 1] < 95)
    })
    const checkLayout = async scope => {
      const width = wiki.viewportSize().width
      const fits = await wiki.evaluate(() => {
        const dialog = document.querySelector('dialog[open]')
        return document.body.scrollWidth <= innerWidth && (!dialog || dialog.scrollWidth <= dialog.clientWidth)
      })
      check(fits, 'Horizontal overflow at ' + width)
      check(await scope.evaluateAll(items => items.every(item => {
        const image = item.querySelector('.ink canvas').getBoundingClientRect()
        const button = item.querySelector('.paths').getBoundingClientRect()
        const x = button.left + button.width / 2, y = button.top + button.height / 2
        return button.width && button.height && x > image.left && x < image.right && y > image.top && y < image.bottom
      })), 'Path button outside the study image at ' + width)
    }
    check(await wiki.locator('.all, .modes, [data-mode], nav a').count() === 0, 'Legacy wiki controls remain')
    for (const [i, key] of ['mountain', 'person', 'water'].entries()) {
      await wiki.locator('[data-character=' + key + ']').click()
      await checkImages('main canvas')
      check(await plates.count() === 3 && await plates.locator('.art canvas, .ink canvas').count() === 6,
        'Expected three pairs for ' + key)
      check(await plates.locator('.paths[aria-pressed=false]').count() === 3, 'New character should hide all paths')
      const plate = plates.nth(i)
      const before = await ink(plate)
      await paths(plate).click()
      check(await paths(plate).getAttribute('aria-pressed') === 'true' && await hasPath(plate), 'Missing red path')
      for (let j = 0; j < 3; j++) {
        if (i !== j) check(!await hasPath(plates.nth(j)), 'Path changed a different script')
      }
      await plate.locator('.enlarge').click()
      await checkImages('dialog[open] canvas')
      check(await paths(zoom).getAttribute('aria-pressed') === 'true' && await hasPath(zoom), 'Zoom lost the path')
      await paths(zoom).click()
      check(!await hasPath(zoom), 'Path still visible in zoom')
      await wiki.keyboard.press('Escape')
      await zoom.waitFor({ state: 'hidden' })
      check(await paths(plate).getAttribute('aria-pressed') === 'false' && await ink(plate) === before,
        'Hiding a path in zoom did not restore the original study')
      // Leave a path visible to check that it cannot leak into the next character.
      await paths(plate).click()
    }
    for (const width of [320,390,768,1024,1440]) {
      await wiki.setViewportSize({width,height:844})
      for (const language of ['en','zh-Hans']) {
        if (await wiki.locator('html').getAttribute('lang') !== language) await wiki.locator('.language').click()
        await checkLayout(plates)
        await plates.first().locator('.enlarge').click()
        await checkLayout(zoom)
        await zoom.locator('.close').click()
      }
    }
    if (problems.length) throw Error(problems.join(', '))
    return 'Nine comparisons passed with independent paths, synchronized zoom and responsive layouts in both languages.'
  } finally {
    await context.close()
  }
}
