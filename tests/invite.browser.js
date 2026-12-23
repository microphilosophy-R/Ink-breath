async page => {
  // After npm run build, run playwright-cli run-code --filename tests/invite.browser.js
  const origin = 'https://desk.test'
  const errors = []
  const contexts = []
  const check = (ok, message) => { if (!ok) throw Error(message) }
  async function open(hash = '', mobile = false) {
    const context = await page.context().browser().newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1340, height: 900 },
      locale: mobile ? 'zh-CN' : 'en-US', isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce'
    })
    contexts.push(context)
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      return url.origin === origin ? route.fulfill({ path: 'dist' + url.pathname }) : route.abort()
    })
    const desk = await context.newPage()
    desk.setDefaultTimeout(6000)
    desk.on('pageerror', error => errors.push(error.message))
    await desk.addInitScript(native => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text } } })
      Object.defineProperty(navigator, 'share', { value: native ? async data => { window.shared = data } : undefined })
    }, mobile)
    await desk.goto(origin + '/index.html' + hash)
    return desk
  }
  async function selection(desk, glyph, brush) {
    check(await desk.locator('#practice').getAttribute('aria-pressed') === 'true', 'Expected Practice')
    check(await desk.locator('#glyph').textContent() === glyph, 'Expected ' + glyph)
    check(await desk.locator('#brush-rack [aria-pressed=true]').getAttribute('data-brush') === brush, 'Expected ' + brush)
  }
  const marks = desk => desk.locator('#marks').evaluate(canvas => canvas.toDataURL())
  try {
    const sender = await open()
    const click = id => sender.locator('#' + id).click()
    await click('free')
    check(await sender.locator('#invite').isHidden(), 'Invite appeared outside Practice')
    await click('practice')
    await click('next')
    await click('next')
    await sender.locator('#brush-rack [data-brush=clerical]').click()
    const blank = await marks(sender)
    await click('stamp')
    await click('writing')
    const sealed = await marks(sender)
    check(sealed !== blank, 'Expected a mark on the sender’s sheet')
    await click('invite')
    await sender.locator('#invite-dialog[open]').waitFor()
    check(await sender.locator('#invite-share').isHidden(), 'Share button visible without native sharing')
    await sender.keyboard.press('Escape')
    await sender.locator('#invite-dialog').waitFor({ state: 'hidden' })
    await selection(sender, '山', 'clerical')
    check(await marks(sender) === sealed, 'Escape changed the sender’s sheet')

    await click('invite')
    const link = await sender.locator('#invite-link[readonly]').inputValue()
    await click('invite-copy')
    await sender.waitForFunction(url => window.copied === url, link)
    check(link === 'https://microphilosophy-r.github.io/Ink-breath/#practice=%E5%B1%B1&brush=clerical', 'Unexpected invite URL')
    check(await marks(sender) === sealed, 'Copy changed the sender’s sheet')

    const friend = await open(new URL(link).hash, true)
    check(await friend.locator('html').getAttribute('lang') === 'zh-CN', 'Invite overrode the recipient’s language')
    await selection(friend, '山', 'clerical')
    check(await marks(friend) === blank, 'The invitation carried marks')
    await friend.locator('#language').tap()
    check(await friend.locator('html').getAttribute('lang') === 'en', 'Could not switch language')
    await friend.locator('#invite').tap()
    await friend.locator('#invite-share').waitFor()
    check(await friend.locator('#invite-link').inputValue() === link, 'Language changed the prompt')
    await friend.locator('#invite-share').tap()
    const shared = await friend.evaluate(() => window.shared)
    check(shared.url === link && !shared.files && shared.text.includes('山'), 'Share should send a practice link only')
    await friend.evaluate(() => {
      navigator.clipboard.writeText = async () => { throw new DOMException('Denied', 'NotAllowedError') }
    })
    await friend.locator('#invite-copy').tap()
    const field = friend.locator('#invite-link')
    await field.waitFor()
    check(await field.evaluate(el => el.selectionStart === 0 && el.selectionEnd === el.value.length),
      'Blocked clipboard should leave the link selected for manual copying')
    await friend.locator('#invite-close').tap()
    await friend.locator('#invite-dialog').waitFor({ state: 'hidden' })
    await selection(friend, '山', 'clerical')
    for (const [width, height] of [[320, 568], [390, 660], [590, 680], [390, 844]]) {
      await friend.setViewportSize({ width, height })
      check(await friend.evaluate(() => {
        const rect = id => document.getElementById(id).getBoundingClientRect()
        return rect('previous').right <= rect('title').left && rect('title').right <= rect('next').left &&
          document.getElementById('title').scrollWidth <= Math.ceil(rect('title').width) &&
          rect('next').right <= rect('watch').left && rect('invite').right <= rect('stone').left
      }), `Lesson controls overlap at ${width} × ${height}`)
    }
    await friend.evaluate(() => { location.hash = 'practice=月&brush=regular' })
    await friend.waitForFunction(() => document.getElementById('glyph').textContent === '月')
    await selection(friend, '月', 'regular')

    const invalid = await open('#practice=山&brush=clerical&extra=1')
    await selection(invalid, '永', 'natural')
    check(await marks(invalid) === blank, 'Invalid prompt left marks')
    check(!errors.length, errors.join(', '))
    return 'Invitation copied, opened on a clean sheet in another locale and ignored when malformed.'
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
}
