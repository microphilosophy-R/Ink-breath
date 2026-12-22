async page => {
  // Run via playwright-cli run-code --filename tests/sound.browser.js after npm run build.
  // Measure the app's audio bus, independently of the OS volume and microphone.
  const context = await page.context().browser().newContext({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }
  })
  try {
    const desk = await context.newPage()
    const origin = 'https://appassets.androidplatform.net'
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      return route.fulfill({ path: 'dist' + url.pathname })
    })
    await desk.addInitScript(() => {
      const connect = AudioNode.prototype.connect
      window.levels = []
      AudioNode.prototype.connect = function (dest, ...args) {
        if (dest === this.context.destination) {
          window.audioClock = this.context
          const meter = this.context.createAnalyser()
          meter.fftSize = 1024
          connect.call(this, meter)
          const samples = new Float32Array(meter.fftSize)
          setInterval(() => {
            meter.getFloatTimeDomainData(samples)
            const power = samples.reduce((sum, x) => sum + x * x, 0) / samples.length
            window.levels.push(Math.sqrt(power))
          }, 12)
        }
        return connect.call(this, dest, ...args)
      }
    })
    await desk.goto(origin + '/index.html')
    const tap = id => desk.locator('#' + id).tap()
    const measured = {}
    async function check(name, action, audible = true) {
      await desk.waitForTimeout(350) // Let the previous release tail fade.
      await desk.evaluate(() => { window.levels.length = 0 })
      await action()
      const levels = await desk.evaluate(() => window.levels)
      if (!levels.length) throw Error(name + ': audio engine never started')
      const rms = Math.max(...levels)
      measured[name] = rms
      if (audible ? rms < 0.006 : rms > 0.0001) throw Error(name + ': unexpected RMS ' + rms)
    }
    async function draw(includeContact = false) {
      const { x, y, width } = await desk.locator('#writing').boundingBox()
      await desk.mouse.move(x + width * 0.15, y + width * 0.4)
      await desk.mouse.down()
      // Measure only the movement for ordinary ink. A guide must be silent
      // from the moment the pointer touches the paper until it lifts.
      if (!includeContact) {
        await desk.waitForTimeout(230)
        await desk.evaluate(() => { window.levels.length = 0 })
      }
      for (let i = 1; i <= 20; i++) {
        await desk.mouse.move(x + width * (0.15 + 0.03 * i), y + width * 0.4)
        await desk.waitForTimeout(17)
      }
      await desk.mouse.up()
    }
    async function trace() {
      await draw(true)
      await desk.locator('#pressure-panel[data-phase=ready]').waitFor()
      await desk.waitForTimeout(120)
    }
    async function travel() {
      await desk.keyboard.down('Space')
      await desk.locator('#pressure-panel[data-phase=running]').waitFor()
      // Don't count the short initial rustle as sound during the stroke.
      await desk.waitForTimeout(230)
      await desk.evaluate(() => { window.levels.length = 0 })
      await desk.waitForTimeout(700)
      await desk.keyboard.up('Space')
      await desk.locator('#pressure-panel[data-phase=paused]').waitFor()
    }
    async function lift() {
      await desk.keyboard.down('d')
      await desk.locator('#pressure-panel').waitFor({ state: 'hidden', timeout: 15000 })
      await desk.keyboard.up('d')
    }
    await check('dot', async () => {
      await tap('writing')
      // A cold device can report "running" while the audio clock is still at 0.
      await desk.waitForFunction(() => window.audioClock?.currentTime >= 0.22, null, { timeout: 5000 })
    })
    await check('natural', draw)
    await check('lift', () => desk.waitForTimeout(160), false)
    const physical = desk.locator('#brush-rack button[data-brush=physical]')
    await physical.tap()
    if (await physical.getAttribute('aria-pressed') !== 'true') throw Error('Physical brush not selected')
    await check('trace', trace, false)
    await check('physical', travel)
    await check('paused', () => desk.waitForTimeout(600), false)
    await check('resume', lift)
    await tap('sound')
    await check('mute', async () => { await trace(); await lift() }, false)
    await tap('sound')
    await check('watch', async () => { await tap('watch'); await desk.waitForTimeout(450) })
    await tap('watch')
    await tap('lab')
    await check('replay', async () => { await tap('replay'); await desk.waitForTimeout(450) })
    return measured
  } finally {
    await context.close()
  }
}
