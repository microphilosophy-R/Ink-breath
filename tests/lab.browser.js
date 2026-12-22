async page => {
  // After npm run build, run playwright-cli run-code --filename tests/lab.browser.js
  const origin = 'https://desk.test'
  const brushes = ['natural', 'regular', 'clerical', 'running', 'physical']
  for (const mobile of [false, true]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1340, height: 900 }
    const context = await page.context().browser().newContext({
      viewport, isMobile: mobile, hasTouch: mobile, locale: mobile ? 'zh-CN' : 'en-US'
    })
    const check = (ok, message) => { if (!ok) throw Error(viewport.width + 'px: ' + message) }
    try {
      const desk = await context.newPage()
      const errors = []
      desk.setDefaultTimeout(8000)
      desk.on('pageerror', error => errors.push(error.message))
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        return url.origin === origin ? route.fulfill({ path: 'dist' + url.pathname }) : route.abort()
      })
      await desk.goto(origin + '/index.html')
      const id = key => desk.locator('#' + key)
      const trial = key => desk.locator(`#trials .trial[data-key=${key}]`)
      const pressed = async button => await button.getAttribute('aria-pressed') === 'true'
      const checkActions = async count => {
        const { total, misplaced } = await desk.locator('#trials .trial:visible').evaluateAll(cards => {
          const bottom = Math.max(...cards.map(card => card.getBoundingClientRect().bottom))
          const misplaced = ['replay', 'recording', 'example', 'yong'].filter(key => {
            const box = document.getElementById(key)?.getBoundingClientRect()
            return !box?.width || !box.height || box.top < bottom - .5
          })
          return { total: cards.length, misplaced }
        })
        check(total === count, 'Expected ' + count + ' visible papers, got ' + total)
        check(!misplaced.length, 'Controls missing or above the last paper: ' + misplaced.join(', '))
      }
      const select = async key => {
        const button = trial(key).locator('.trial-select')
        if (mobile) await button.tap()
        else await button.click()
        await trial(key).locator('.trial-select[aria-pressed=true]').waitFor()
        check(await desk.locator('.trial-select[aria-pressed=true]').count() === 1,
          'Expected one active brush, ' + key)
      }
      // Sample the visible papers after the animation-frame batched slider update.
      const ink = () => desk.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const sums = {}
        for (const card of document.querySelectorAll('#trials .trial')) {
          if (!card.getClientRects().length) continue
          const canvas = card.querySelector('canvas')
          const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
          let sum = 0
          for (let i = 3; i < data.length; i += 4) sum += data[i]
          sums[card.dataset.key] = sum
        }
        return sums
      })
      await id('sound').click()
      await id('lab').click()
      await checkActions(5)
      check(await id('yong').inputValue() === '' && await pressed(id('example')), 'Expected Example alone at launch')
      check(!await desk.locator('#models, #script-style, #lab-mode').count(), 'Old model or script chooser remains')
      await select('regular')
      const initial = await ink()
      check(brushes.every(key => initial[key] > 0) && !('original' in initial), 'Expected five painted papers')
      await id('size').press('Home')
      const smaller = await ink()
      check(smaller.regular < initial.regular / 2, 'Changing size had no effect on Regular')
      for (const key of brushes) {
        if (key !== 'regular') check(smaller[key] === initial[key], 'Regular size leaked into ' + key)
      }
      await id('reset-brush').click()

      await id('compare-picker').click()
      const option = key => desk.locator(`#compare-options input[value=${key}]`)
      check(await option('regular').isChecked() && await option('regular').isDisabled(), 'Active brush can be hidden')
      await option('running').uncheck()
      check(!await trial('running').isVisible(), 'Unchecked brush still visible')
      await checkActions(4)
      await option('clerical').uncheck()
      await checkActions(3)
      await option('physical').uncheck()
      await checkActions(2)
      if (!await id('compare-options').isVisible()) await id('compare-picker').click()
      await id('only-current').click()
      await checkActions(1)
      check(await trial('regular').isVisible(), 'Current only lost the active brush')
      if (!await id('compare-options').isVisible()) await id('compare-picker').click()
      await id('all-brushes').click()
      if (await id('compare-options').isVisible()) await id('compare-picker').click()
      await checkActions(5)

      await id('yong').selectOption('5')
      check(await id('yong').inputValue() === '5' && !await pressed(id('example')), 'Yong and Example both selected')
      await id('show-original').check()
      const assisted = await ink()
      await checkActions(6)
      check(assisted.original > 0 && assisted.regular !== assisted.original, 'Missing unassisted reference')
      check(!await id('tip-options').isVisible(), 'Manual ends compete with assistance')
      await id('assistance').press('Home')
      const zero = await ink()
      check(zero.regular === assisted.original && zero.original === assisted.original, 'Zero assistance mismatch')
      await id('Flat').click()
      check(await pressed(id('Flat')), 'Could not edit ends at 0%')
      await id('assistance').press('End')
      check(!await id('tip-options').isVisible() && await pressed(id('Auto')), 'Manual override survived assistance')
      await select('physical')
      check(await id('pressure').isVisible() && !await trial('original').isVisible()
        && !await id('assistance').isVisible() && !await id('tip-options').isVisible(), 'Wrong Physical controls')

      // Draw on a different sheet, then recall the gesture for all five brushes.
      const paper = trial('running').locator('canvas')
      await paper.scrollIntoViewIfNeeded()
      const { x, y, width } = await paper.boundingBox()
      await desk.mouse.move(x + width * .2, y + width * .5)
      await desk.mouse.down()
      await desk.mouse.move(x + width * .8, y + width * .5, { steps: 12 })
      await desk.mouse.up()
      await desk.locator('#pressure-panel[data-phase=ready]').waitFor()
      if (mobile) await id('pressure-down').tap()
      else await desk.keyboard.press('f')
      await desk.locator('#pressure-panel[data-phase=paused]').waitFor()
      check(await id('pressure-load').evaluate(meter => meter.value > .5), 'The pressure step had no effect')
      const device = mobile ? await context.newCDPSession(desk) : null
      if (device) {
        const button = id('pressure-start')
        await button.tap({ trial: true })
        const { x, y, width, height } = await button.boundingBox()
        await device.send('Input.dispatchTouchEvent', {
          type: 'touchStart', touchPoints: [{ x: x + width / 2, y: y + height / 2 }]
        })
      } else await desk.keyboard.down('Space')
      await desk.locator('#pressure-panel[data-phase=running]').waitFor()
      await id('pressure-panel').waitFor({ state: 'hidden', timeout: 15000 })
      if (device) await device.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      else await desk.keyboard.up('Space')
      await desk.locator('#recording[aria-pressed=true]').waitFor()
      await id('brush-follower').waitFor({ state: 'hidden' })
      const finished = await ink()
      await id('example').click()
      await id('recording').click()
      const drawn = await ink()
      for (const key of brushes) {
        check(drawn[key] > 0 && drawn[key] !== initial[key], 'No recorded ink for ' + key)
        check(drawn[key] === finished[key], 'Recalling the pressure pass changed ' + key)
      }
      const idle = await id('replay').textContent()
      await id('replay').click()
      check(await id('replay').textContent() !== idle, 'Replay did not start')
      await desk.waitForFunction(label => document.getElementById('replay').textContent === label, idle)
      const replayed = await ink()
      for (const key of brushes) check(replayed[key] === drawn[key], 'Replay changed ' + key)
      check(await desk.evaluate(() => document.body.scrollWidth <= innerWidth), 'Lab overflows')
      check(!errors.length, errors.join(', '))
    } finally {
      await context.close()
    }
  }
  return 'Desktop and phone passed five-brush comparison, isolated tuning, selection, stroke ends, pressure and replay.'
}
