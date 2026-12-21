import { chromium } from 'playwright'
import { build } from 'vite'
import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }
import { scenarios } from '../src/runs.js'

await build()
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ deviceScaleFactor: 0.65, viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.context().setOffline(true)
  await page.goto(new URL('../dist/index.html', import.meta.url).href)
  await page.waitForSelector('#overlay circle')
  const click = (selector) => page.locator(selector).click()
  const slide = (name, value) =>
    page.locator('#' + name).evaluate((el, n) => {
      el.value = n
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, value)
  await click('#pause')
  await click('#tabs button:nth-child(2)')
  await slide('fc', 80)
  await click('#ends button:last-child')
  await slide('rb', 48)
  await click('#ends button:first-child')
  assert.equal(await page.inputValue('#fc'), '80')
  await click('#tabs button:last-child')
  await slide('height', 870)
  await slide('rake', 26)
  await slide('trail', 103)
  await click('#tabs button:first-child')
  await slide('lean', 40)
  await slide('front', 55)
  await page.selectOption('#road', '1')
  await click('#layers')
  await click('#layerMenu label:nth-child(3)')
  await click('#views button:last-child')
  await click('#pause')
  await page.waitForFunction(() =>
    document.querySelector('#overlay').textContent.includes('Grip limit exceeded'),
  )
  await click('#reset')
  await page.selectOption('#rate', '2')
  await click('#details')
  for (let i = 0; i < 2; i++) {
    await click('#rerun')
    // The first run's "Last bump" label can persist until the next render.
    if (i === 1) {
      await page.waitForFunction(() => document.querySelector('#previous').textContent.includes('previous bump'))
    }
    await page.waitForFunction(() => document.querySelector('#range').textContent.includes('Last bump'))
  }
  assert.equal(await page.locator('#trace polyline').count(), 4)
  await click('#close')
  await click('#compare')
  await click('#tabs button:nth-child(2)')
  await slide('fhi', 72)
  await click('#editSetup button:first-child')
  assert.equal(await page.inputValue('#fhi'), '28')
  await click('#editSetup button:last-child')
  await click('#library')
  await page.fill('#save input', 'Stiff fork')
  await click('#save button')
  await click('#close')
  await slide('fhi', 35)
  await click('#library')
  await click('#saved > div button:first-of-type')
  assert.equal(await page.inputValue('#fhi'), '72')
  await page.selectOption('#scenario', 'trail')
  await page.selectOption('#rate', '0.05')
  await click('#runScenario')
  await page.waitForFunction(() => document.querySelector('#scrub').max === '500')
  await slide('scrub', 275)
  await page.waitForFunction(() => document.querySelector('#clock').textContent === '2.75 s')
  const labels = await page.textContent('#overlay')
  assert.ok(labels.includes('A · F') && labels.includes('B · F'))
  await click('#next')
  await page.waitForFunction(() => document.querySelector('#clock').textContent === '2.76 s')
  await page.selectOption('#layout', 'ghost')
  await page.waitForFunction(() => document.querySelector('#overlay').textContent.includes('B · Front'))
  for (const id of ['#riderView', '#cutaway', '#inspect']) {
    await click(id)
    assert.equal(await page.getAttribute(id, 'aria-pressed'), 'true')
  }
  await page.waitForFunction(() => document.querySelector('#overlay').textContent.includes('Front tire'))
  await click('#inspect')
  await page.waitForFunction(() => document.querySelector('#overlay').textContent.includes('Rear tire'))
  await click('#inspect')
  await click('#sectionView [data-section="r"]')
  assert.match(await page.getAttribute('#sectionView canvas', 'aria-label'), /Shock internals/)
  await page.selectOption('#sceneMode', 'engineering')
  await click('#lessons')
  assert.equal(await page.locator('#catalog button').count(), 10)
  await click('[data-lesson="0"]')
  await click('.ls-steps button:nth-child(2)')
  await page.waitForFunction(() => parseFloat(document.querySelector('.ls-plot b').textContent) < 0)
  const checkpoint = await page.inputValue('#scrub')
  await click('#lesson nav button:nth-child(2)')
  assert.equal(await page.inputValue('#scrub'), checkpoint)
  await click('.ls-next')
  await page.waitForFunction(() => document.querySelector('#lesson h2').textContent !== 'Countersteering')
  assert.equal(await page.textContent('#lesson h2'), 'Trail braking')
  await click('.ls-exit')
  assert.equal(await page.inputValue('#fhi'), '72')
  assert.equal(await page.inputValue('#layout'), 'ghost')
  assert.equal(await page.inputValue('#sceneMode'), 'engineering')
  await page.waitForFunction(() => document.querySelector('#clock').textContent === '2.76 s')
  await click('#guide')
  const guide = page.locator('#userGuide')
  assert.match(await guide.locator('article').textContent(), /Emergency braking/)
  const repo = 'https://github.com/teodoryantcheff/apex-suspension-lab'
  assert.equal(await guide.locator('footer b').textContent(), 'v' + pkg.version)
  assert.equal(await guide.locator(`a[href="${repo}"]`).count(), 1)
  assert.equal(await guide.locator('a[href="https://github.com/teodoryantcheff"]').textContent(), 'teodoryantcheff')
  if (await guide.locator('time').count()) {
    assert.match(await guide.locator('time').textContent(), /^\d{4}-\d{2}-\d{2}$/)
    const link = guide.locator(`a[href^="${repo}/commit/"]`)
    assert.ok((await link.getAttribute('href')).startsWith(repo + '/commit/' + await link.textContent()))
  } else {
    assert.match(await guide.locator('footer').textContent(), /Git revision unavailable/)
  }
  await guide.getByRole('button', { name: 'Scenarios & replay' }).click()
  const directory = await guide.locator('article').textContent()
  for (const [label] of Object.values(scenarios)) assert.ok(directory.includes(label))
  await page.keyboard.press('Escape')
  assert.equal(await page.textContent('#clock'), '2.76 s')
  await click('#compare')
  await page.selectOption('#bike', 'Enduro')
  await click('#pause')
  await page.selectOption('#sceneMode', 'world')
  await click('#expand')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('#guide')
  await guide.locator('select').selectOption({ label: 'Compare & save' })
  assert.match(await guide.locator('article').textContent(), /Washboard/)
  assert.ok(await guide.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await click('#close')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log('Browser interactions, telemetry comparison and mobile layout passed')
} finally {
  await browser.close()
}
