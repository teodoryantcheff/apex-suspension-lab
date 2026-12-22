import { chromium } from 'playwright'
import { build } from 'vite'
import assert from 'node:assert/strict'

await build()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 0.55 })
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(new URL('../dist/index.html', import.meta.url).href)
  await page.waitForSelector('#overlay circle', { state: 'attached' })
  await page.evaluate(() => document.querySelector('#pause').click())
  const xy = await page.locator('#viewport canvas').boundingBox()
  const x = xy.x + 0.45 * xy.width,
    y = xy.y + 0.52 * xy.height
  assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).tagName, [x, y]), 'CANVAS')
  const before = await page.locator('#overlay circle').first().getAttribute('cx')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 132, y - 42, { steps: 4 })
  await page.mouse.up()
  await page.waitForFunction(
    (old) => Math.abs(+document.querySelector('#overlay circle').getAttribute('cx') - old) > 10,
    Number(before),
  )
  console.log('Chrome mouse drag changed the paused 3D projection')
  for (const course of ['counter', 'wobble', 'launch', 'endo']) {
    await page.evaluate((id) => {
      document.querySelector('#scenario').value = id
      document.querySelector('#runScenario').click()
    }, course)
    await page.waitForFunction(() => document.querySelector('#runScenario').getAttribute('aria-busy') === 'false')
    await page.evaluate(() => document.querySelector('#moment').click())
    await page.waitForFunction(
      // The pause button changes in the frame that shows the selected moment.
      (id) =>
        document.querySelector('#pause').title === 'Resume simulation' &&
        document.querySelector('#motionValue').textContent.startsWith(id),
      { counter: 'Bars left', wobble: 'Bars right', launch: 'Front', endo: 'Rear' }[course],
    )
    const label = await page.textContent('#motionValue')
    if (course === 'counter' || course === 'wobble') {
      assert.equal(await page.textContent('#magnify'), 'Steering ×10')
      await page.locator('#magnify').click()
      await page.waitForFunction(() => document.querySelector('#magnify').textContent === 'Steering ×1')
      assert.equal(await page.textContent('#motionValue'), label)
      await page.locator('#magnify').click()
    } else assert.ok(Number(label.match(/\d+/)[0]) > 250)
    console.log(course, label)
    if (process.env.APEX_CAPTURE)
      await page.screenshot({ path: process.env.APEX_CAPTURE + '/' + course + '.png' })
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
