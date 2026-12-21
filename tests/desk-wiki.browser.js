async page => {
  // After npm run build, use playwright-cli run-code --filename tests/desk-wiki.browser.js
  const origin = 'https://desk.test'
  for (const mobile of [false, true]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1340, height: 900 }
    const context = await page.context().browser().newContext({
      viewport, isMobile: mobile, hasTouch: mobile, locale: mobile ? 'zh-CN' : 'en-US'
    })
    const errors = []
    const documents = []
    const check = (ok, message) => { if (!ok) throw Error(viewport.width + 'px: ' + message) }
    try {
      const desk = await context.newPage()
      desk.setDefaultTimeout(6000)
      desk.on('pageerror', error => errors.push(error.message))
      await context.route('**/*', route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== origin) {
          errors.push('External request to ' + url.href)
          return route.abort()
        }
        if (request.resourceType() === 'document') documents.push(url.pathname)
        return route.fulfill({ path: 'dist' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '') })
      })

      const fits = async selector => {
        const rect = await desk.locator(selector).boundingBox()
        check(rect && rect.x >= -1 && rect.y >= -1 && rect.x + rect.width <= viewport.width + 1
          && rect.y + rect.height <= viewport.height + 1, selector + ' outside the viewport')
      }
      const hasInk = () => {
        const marks = document.getElementById('marks')
        const ctx = marks.getContext('2d')
        const pixels = ctx.getImageData(marks.width / 2 - 12, marks.height / 2 - 12, 24, 24).data
        return pixels.some((value,i) => i % 4 === 3 && value > 0)
      }
      await desk.goto(origin + '/index.html')
      await fits('#wiki-open')
      await desk.locator('#sound').click()
      const paper = desk.locator('#writing')
      if (mobile) await paper.tap()
      else {
        const { x,y,width,height } = await paper.boundingBox()
        await desk.mouse.move(x + width * .2, y + height / 2)
        await desk.mouse.down()
        await desk.mouse.move(x + width * .8, y + height / 2, { steps: 16 })
        await desk.mouse.up()
      }
      await desk.waitForFunction(hasInk)
      check(documents.length === 1, 'Wiki loaded before the first visit')

      await desk.locator('#wiki-open').click()
      await desk.locator('#wiki-dialog[open]').waitFor()
      const wiki = desk.frameLocator('#wiki-frame')
      await wiki.locator('[data-character=person]').click()
      await wiki.locator('[data-character=person][aria-pressed=true]').waitFor()
      check(await wiki.locator('.plates .enlarge').count() === 3, 'Expected three script comparisons')
      const language = await wiki.locator('html').getAttribute('lang')
      check(language.split('-')[0] === (mobile ? 'zh' : 'en'), 'Wiki language differs from the desk')
      check(await wiki.locator('body').evaluate(body => body.scrollWidth <= innerWidth), 'Wiki overflows')
      await fits('#wiki-frame')
      await fits('#wiki-close')
      await wiki.locator('.enlarge').first().click()
      await wiki.locator('dialog[open] .close').click()
      await desk.locator('#wiki-close').click()
      await desk.locator('#wiki-dialog').waitFor({ state: 'hidden' })
      check(await desk.evaluate(hasInk), 'Opening the wiki lost the stroke')
      await desk.locator('#undo').click()
      check(!await desk.evaluate(hasInk), 'Undo failed after leaving the wiki')
      await desk.locator('#redo').click()

      // Opening the selected lesson must leave the first sheet in its own history.
      await desk.locator('#wiki-open').click()
      await wiki.locator('[data-character=water]').click()
      await desk.locator('#wiki-practice').filter({ hasText: '水' }).click()
      await desk.locator('#wiki-dialog').waitFor({ state: 'hidden' })
      check(await desk.locator('#glyph').textContent() === '水', 'The selected character did not reach the desk')
      check(!await desk.evaluate(hasInk), 'Ink from 永 leaked onto 水')
      await desk.locator('#previous').click()
      check(await desk.evaluate(hasInk), 'Returning to 永 lost the original stroke')
      check(!errors.length, errors.join(', '))
    } finally {
      await context.close()
    }
  }
  return 'Desktop and phone wiki checks passed, including language, ink, undo and lesson handoff.'
}
