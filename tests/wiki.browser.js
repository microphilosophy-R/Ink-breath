async page => {
  // After npm run wiki, use playwright-cli run-code --filename tests/wiki.browser.js
  const context = await page.context().browser().newContext({ viewport: { width: 1340, height: 1060 } })
  const problems = []
  const origin = 'https://wiki.test/'
  try {
    const wiki = await context.newPage()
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
    const checkOverflow = async () => {
      if (await wiki.evaluate(() => document.body.scrollWidth > innerWidth ||
        [...document.querySelectorAll('dialog[open]')].some(d => d.scrollWidth > d.clientWidth))) {
        problems.push('Horizontal overflow at ' + wiki.viewportSize().width)
      }
    }
    for (const mode of ['guided','brush','first']) {
      await wiki.locator('[data-mode='+mode+']').click()
      await wiki.locator('.all').click()
      await checkImages('dialog .atlas canvas')
      if (await wiki.locator('dialog canvas').count() !== 18) problems.push('Expected nine pairs')
      await wiki.locator('dialog .atlas').screenshot({path:'output/playwright/wiki-'+mode+'.png'})
      await wiki.locator('.atlas button[data-select=water]').first().click()
      await wiki.locator('[data-character=water][aria-pressed=true]').waitFor()
      for (const key of ['mountain','person','water']) {
        await wiki.locator('[data-character='+key+']').click()
        await checkImages('main canvas')
        await wiki.locator('.enlarge').last().click()
        await checkImages('dialog canvas')
        await wiki.keyboard.press('Escape')
      }
    }
    await wiki.locator('[data-mode=guided]').click()
    await wiki.locator('.paths').click()
    const hasPaths = await wiki.locator('.ink canvas').first().evaluate(c => {
      const pixels = c.getContext('2d').getImageData(0,0,c.width,c.height).data
      return pixels.some((v,i) => i%4 === 0 && v > 170 && pixels[i+1] < 95)
    })
    if (!hasPaths) problems.push('No red path')
    for (const width of [320,390,768,1024,1440]) {
      await wiki.setViewportSize({width,height:844})
      for (const language of ['en','zh-Hans']) {
        if (await wiki.locator('html').getAttribute('lang') !== language) await wiki.locator('.language').click()
        await checkOverflow()
        await wiki.locator('.all').click()
        await checkOverflow()
        await wiki.locator('.close').click()
      }
    }
    if (problems.length) throw Error(problems.join(', '))
    return 'All three modes and nine pairs passed. No external requests or horizontal overflow in either language.'
  } finally {
    await context.close()
  }
}
