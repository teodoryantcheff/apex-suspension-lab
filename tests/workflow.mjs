// Editing, comparing, undoing and sharing in the standalone page.
import { chromium } from 'playwright'
import { build } from 'vite'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Build outside dist so this can run beside the other browser tests.
const outDir = await mkdtemp(join(tmpdir(), 'apex-'))
await build({ logLevel: 'warn', build: { outDir, emptyOutDir: true } })
const url = pathToFileURL(join(outDir, 'index.html')).href
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: (process.env.CHROMIUM_ARGS ?? '--enable-unsafe-swiftshader').split(' '),
})
const errors = []
async function open(address = url, size = { width: 1280, height: 720 }) {
  const context = await browser.newContext({ deviceScaleFactor: 0.4, viewport: size })
  await context.setOffline(true)
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (e) => e.type() === 'error' && errors.push(e.text()))
  await page.goto(address)
  await page.waitForSelector('#overlay circle', { state: 'attached' })
  return page
}
// DOM clicks keep these checks independent of rendering speed.
const click = (page, selector) => page.evaluate((s) => document.querySelector(s).click(), selector)
const slide = (page, name, value) =>
  page.evaluate(
    ([id, value]) => {
      const el = document.getElementById(id)
      el.value = value
      el.dispatchEvent(new Event('input', { bubbles: true }))
    },
    [name, value],
  )
const go = (page, name) => click(page, `#screens [data-go="${name}"]`)
const section = (page, name) => click(page, `#rail [data-section="${name}"]`)
const idle = (page) =>
  page.waitForFunction(() => document.querySelector('#runScenario').getAttribute('aria-busy') === 'false')
const run = async (page, id) => {
  await page.selectOption('#scenario', id)
  await click(page, '#runScenario')
  await idle(page)
  await page.waitForFunction(() => +document.querySelector('#scrub').max > 100)
}
const text = (page, selector) => page.textContent(selector)
const edited = (page, value) =>
  page.waitForFunction((v) => document.querySelector('#lastEdit').textContent.includes(v), value)

async function editing() {
  const page = await open()
  await go(page, 'bench')
  await run(page, 'wash')
  assert.ok(page.workers().length > 0, 'runs are calculated in a worker')
  await slide(page, 'scrub', 210)
  await page.waitForFunction(() => document.querySelector('#clock').textContent === '2.10 s')
  await section(page, 'fork')
  // A setting change repeats the scenario and stays at the same moment.
  const travel = await text(page, '#overlay')
  await slide(page, 'fb', 110)
  await edited(page, 'Front low-speed rebound 65 → 110 %')
  await idle(page)
  await page.waitForFunction((old) => document.querySelector('#overlay').textContent !== old, travel)
  assert.equal(await text(page, '#clock'), '2.10 s')
  assert.equal(await page.inputValue('#scenario'), 'wash')
  // The outcome of the repeat is shown against the previous run.
  assert.match(await text(page, '#result'), /Front tire off the road [\d.]+ s/)
  await click(page, '#details')
  await page.waitForFunction(() => document.querySelector('#previous')?.textContent.includes('65 → 110'))
  await click(page, '#close')
  // Undo returns the value and repeats the run. Redo applies it again.
  await click(page, '#undo')
  assert.equal(await page.inputValue('#fb'), '65')
  await idle(page)
  assert.equal(await text(page, '#clock'), '2.10 s')
  await page.keyboard.press('Control+Shift+Z')
  assert.equal(await page.inputValue('#fb'), '110')
  // Inputs scripted by the scenario return to live riding.
  await section(page, 'inputs')
  await slide(page, 'gas', 20)
  await page.waitForFunction(() => document.querySelector('#clock').textContent === 'Live')
  assert.equal(await page.isVisible('#result'), false)
  // Reset can be undone.
  await click(page, '#reset')
  await page.waitForFunction(() => !document.querySelector('#toast').hidden)
  await click(page, '#toast button')
  await section(page, 'fork')
  assert.equal(await page.inputValue('#fb'), '110')
  // The session survives a reload.
  await page.reload()
  await page.waitForSelector('#overlay circle', { state: 'attached' })
  await go(page, 'bench')
  await section(page, 'fork')
  assert.equal(await page.inputValue('#fb'), '110')
  // A test after the reload is compared with the preset.
  await click(page, '#parts [data-part="fork"]')
  await page.selectOption('#scenario', 'trail')
  await click(page, '#runScenario')
  await page.waitForFunction(() => document.body.dataset.screen === 'result')
  assert.match(await text(page, '#reportPanel'), /Before/)
  console.log('Edits repeat the scenario, undo and survive a reload')
}

async function comparing() {
  const page = await open()
  await go(page, 'bench')
  await click(page, '#compare')
  await click(page, '[data-edit="1"]')
  await section(page, 'fork')
  for (const [key, value] of [['fk', 4], ['fp', 0], ['fc', 5], ['fhi', 5]]) await slide(page, key, value)
  await run(page, 'panic')
  await click(page, '#moment')
  await page.waitForFunction(() => /Stopping distance A [\d.]+ m · B [\d.]+ m/.test(document.querySelector('#result').textContent))
  await click(page, '#result')
  await page.waitForFunction(() => document.querySelectorAll('#tmDiag section').length === 2)
  const [a, b] = await page.locator('#tmDiag section').allTextContents()
  assert.ok(a.startsWith('Setup A') && !a.includes('Front bottoming'))
  // Braking extends the rear and a parked bike asks nothing of its tires.
  assert.ok(a.includes('Rear fully extended') && !a.includes('topping out') && !a.includes('saturated'))
  assert.ok(b.startsWith('Setup B') && b.includes('Front bottoming'))
  assert.match(await text(page, '#tmKpis .bad'), /A.*B100/)
  assert.match(await text(page, '#tmResult'), /ResultABB vs AStopping distance[\d.]+ m[\d.]+ m/)
  await click(page, '#close')
  // The card shows the fork of the edited side, B, at its stop.
  await page.waitForFunction(() => /Bottomed/.test(document.querySelector('#gauges .sg').textContent))
  // Closing and restoring the comparison keeps B.
  await click(page, '#keepA')
  assert.equal(await page.isVisible('.comparison'), false)
  await click(page, '#toast button')
  await go(page, 'bench')
  await section(page, 'fork')
  assert.equal(await page.inputValue('#fk'), '4')
  await idle(page)
  console.log('Comparison diagnoses both setups')
}

// Defects a review found once.
async function reviewed() {
  const page = await open()
  // A shock that runs out of stroke early uses all of its travel, on every screen.
  await go(page, 'bench')
  await section(page, 'linkage')
  await slide(page, 'stroke', 30)
  await run(page, 'jump')
  await click(page, '#details')
  await page.waitForFunction(() => document.querySelector('#tmKpis')?.textContent.includes('Travel used'))
  const used = await page.evaluate(() => [...document.querySelectorAll('#tmKpis .tmKpi')].find((el) => el.textContent.startsWith('Travel used')).textContent)
  assert.match(used, /100%/)
  assert.match(await text(page, '#tmResult'), /Peak rear travel used100%/)
  await click(page, '#close')
  // Filtering the tests never leaves a hidden one selected.
  await go(page, 'tests')
  await click(page, '[data-group="bumps"]')
  const chosen = await page.inputValue('#scenario')
  assert.ok(await page.isVisible(`[data-test="${chosen}"]`))
  // A phone shows Run without scrolling, and its picture scrolls away on its side.
  await page.setViewportSize({ width: 390, height: 844 })
  const box = await page.locator('#runScenario').boundingBox()
  assert.ok(box.y + box.height <= 844)
  await page.setViewportSize({ width: 844, height: 390 })
  await go(page, 'ride')
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  assert.ok(await page.evaluate(() => document.querySelector('#stage').getBoundingClientRect().bottom < 200))
  console.log('Reviewed defects stay fixed')
}

async function live() {
  const page = await open(url, { width: 1000, height: 700 })
  await page.selectOption('#road', '4')
  await slide(page, 'lean', 45)
  await slide(page, 'speed', 120)
  await page.waitForTimeout(1500)
  await click(page, '#details')
  await page.waitForSelector('#tmDiag .tmIssues button')
  for (let i = 0; i < 3; i++) {
    // Press and release at normal speed while the live analysis keeps updating.
    const card = page.locator('#tmDiag .tmIssues button').first()
    await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const { x, y } = await card.boundingBox()
    await page.mouse.move(x + 30, y + 12)
    await page.mouse.down()
    await page.waitForTimeout(150)
    await page.mouse.up()
    await page.waitForFunction(() => document.querySelector('#pause').title === 'Resume simulation')
    await click(page, '#returnLive')
    await page.waitForTimeout(700)
  }
  console.log('Live diagnosis cards can be selected')
}

async function sharing() {
  const page = await open()
  await go(page, 'bench')
  await section(page, 'fork')
  await slide(page, 'fk', 23.5)
  await edited(page, '23.5')
  await page.selectOption('#scenario', 'trail')
  await click(page, '#library')
  await page.fill('#save input', 'Firm')
  await click(page, '#save button')
  await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error('denied'))))
  await click(page, '#copyLink')
  const link = await page.inputValue('#shareLink')
  assert.match(link, /^https:\/\/apex-suspension-lab\.pages\.dev\/#s=[\w-]+$/)
  const download = page.waitForEvent('download')
  await click(page, '#exportSetups')
  const file = await (await download).path()
  assert.equal(JSON.parse(await readFile(file, 'utf8')).setups[0].name, 'Firm')

  const other = await open(url + link.slice(link.indexOf('#')))
  await go(other, 'bench')
  await section(other, 'fork')
  assert.equal(await other.inputValue('#fk'), '23.5')
  assert.equal(await other.inputValue('#scenario'), 'trail')
  assert.ok(!other.url().includes('#'))
  await click(other, '#undo')
  assert.equal(await other.inputValue('#fk'), '17')
  await click(other, '#library')
  await other.setInputFiles('#importFile', file)
  await other.waitForFunction(() => document.querySelector('#saved').textContent.includes('Firm'))
  await other.setInputFiles('#importFile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await other.waitForFunction(() => document.querySelector('#storageNote').textContent.includes('not an APEX'))
  await other.evaluate(() => (location.hash = '#s=broken'))
  await other.waitForFunction(() => document.querySelector('#toast').textContent.includes('damaged'))
  console.log('Setups travel by link and file')
}

// Runs, comparisons, lessons and replaced setups that overlap.
async function states() {
  const page = await open()
  const screen = () => page.getAttribute('body', 'data-screen')
  const shows = (name) => page.waitForFunction((n) => document.body.dataset.screen === n, name)
  // A comparison that is undone from the lessons page cannot be returned to.
  await go(page, 'bench')
  await click(page, '#compare')
  await go(page, 'lessons')
  await page.keyboard.press('Control+z')
  await click(page, '[data-lesson="0"]')
  await shows('lesson')
  await page.focus('#lesson nav button:nth-child(2)')
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '35° turn')
  assert.equal(await page.isVisible('#library'), false)
  await click(page, '.ls-exit')
  assert.equal(await screen(), 'bench')
  // Opening or closing a comparison keeps a run that is still being calculated.
  await section(page, 'fork')
  await page.selectOption('#scenario', 'trail')
  await page.evaluate(() => {
    document.querySelector('#runScenario').click()
    document.querySelector('#compare').click()
  })
  await idle(page)
  await page.waitForFunction(() => document.querySelector('#scrub').max === '500')
  await go(page, 'ride')
  await go(page, 'bench')
  await page.evaluate(() => {
    document.querySelector('#runScenario').click()
    document.querySelector('#keepA').click()
  })
  await idle(page)
  await page.waitForFunction(() => document.querySelector('#scrub').max === '500')
  // An edit made while its run is calculated is recorded after the drag ends.
  await go(page, 'ride')
  await go(page, 'bench')
  await section(page, 'fork')
  await page.evaluate(() => {
    document.querySelector('#runScenario').click()
    const el = document.querySelector('#fk')
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    el.value = 24
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await idle(page)
  await page.waitForFunction(() => document.querySelector('#result').classList.contains('stale'))
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')))
  await page.waitForFunction(
    () =>
      document.querySelector('#runScenario').getAttribute('aria-busy') === 'false' &&
      !document.querySelector('#result').classList.contains('stale'),
  )
  // Keeping A turns the comparison around, in the charts too.
  await click(page, '#compare')
  assert.match(await text(page, '#differences'), /A 17.*B 24/)
  await click(page, '#keepA')
  await shows('result')
  await page.waitForFunction(() => /17.*instead of 24/.test(document.querySelector('#reportPanel').textContent))
  await click(page, '#details')
  await page.waitForFunction(() => document.querySelector('#previous')?.textContent.includes('24 → 17'))
  await click(page, '#close')
  // Another motorcycle has no result to show.
  await go(page, 'tests')
  await page.selectOption('#bike', 'Enduro')
  await click(page, '[data-test="panic"]')
  await click(page, '#runScenario')
  await shows('result')
  await page.keyboard.press('Control+z')
  await shows('ride')
  assert.equal(await page.inputValue('#bike'), 'Naked sport')
  // Preset leaves the settings of the other side alone.
  await go(page, 'bench')
  await section(page, 'stability')
  await slide(page, 'damper', 9)
  await click(page, '#compare')
  await click(page, '[data-edit="1"]')
  await slide(page, 'damper', 10)
  await click(page, '#revert')
  assert.equal(await page.inputValue('#damper'), '4')
  await click(page, '#editSetup button:first-child')
  assert.equal(await page.inputValue('#damper'), '9')
  // A tire keeps the chassis offset, and trail shows its real value.
  await section(page, 'chassis')
  await slide(page, 'rake', 36)
  await slide(page, 'offset', 0)
  assert.match(await text(page, 'output[data-key="trail"]'), /^2\d\d/)
  await section(page, 'frontTire')
  await click(page, '.tn-reset')
  await section(page, 'chassis')
  assert.equal(await page.inputValue('#offset'), '0')
  await click(page, '#details')
  await page.waitForFunction(() => document.querySelector('#rerun')?.textContent === 'Run emergency braking')
  console.log('Overlapping runs, comparisons and lessons keep their results')
}

try {
  // Separate pages do not share state. Two at a time keeps software WebGL usable.
  // Name one or more parts to run only those, for example: npm run test:workflow -- live
  const parts = { editing, comparing, live, sharing, states, reviewed }
  const chosen = process.argv.slice(2).filter((name) => parts[name])
  const queue = chosen.length ? chosen : Object.keys(parts)
  while (queue.length) await Promise.all(queue.splice(0, 2).map((name) => parts[name]()))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await rm(outDir, { recursive: true, force: true })
}
