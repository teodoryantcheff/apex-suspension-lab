// Nothing may cover a reading: opens every screen with its menus, the cutaway and
// all overlays, at several window sizes, and measures what overlaps.
import { chromium } from 'playwright'
import { build } from 'vite'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const outDir = await mkdtemp(join(tmpdir(), 'apex-layout-'))
await build({ logLevel: 'warn', build: { outDir, emptyOutDir: true } })
const url = pathToFileURL(join(outDir, 'index.html')).href
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: (process.env.CHROMIUM_ARGS ?? '--enable-unsafe-swiftshader').split(' '),
})

// Runs in the page. Returns each pair of a reading and something that touches it.
function overlaps() {
  const seen = (e) => e.checkVisibility() && e.getBoundingClientRect().width > 0
  const readings = [
    ...document.querySelectorAll(
      '#overlay text, .sg, #speedo, #title, #inputsNow, #bikeSlot .bike, #motion, #callouts button, #stage #readouts > div, .side > :first-child',
    ),
  ]
  const panels = [
    ...document.querySelectorAll(
      '#viewTools, .popup, .cut, #compare, #strip, #setupPanel, #reportPanel, #lesson, #parts, #testbar, #screens, #library',
    ),
  ]
  const found = []
  const stage = document.querySelector('#stage').getBoundingClientRect()
  const all = [...readings.filter(seen), ...panels.filter(seen)]
  const stageHolds = (e) => document.querySelector('#stage').contains(e)
  const count = readings.filter(seen).length
  // On a phone a menu lies over the panels below the picture, never over the picture.
  const phone = innerWidth <= 860 || innerHeight <= 500
  const name = (e) => (e.id ? '#' + e.id : e.className.baseVal === undefined ? '.' + e.className : '') + ' ' + (panels.includes(e) ? '' : e.textContent.trim().slice(0, 30))
  for (let i = 0; i < count; i++) {
    const a = all[i].getBoundingClientRect()
    if (all[i].closest('#overlay') && (a.left < stage.left - 1 || a.right > stage.right + 1 || a.top < stage.top - 1 || a.bottom > stage.bottom + 1))
      found.push(`${name(all[i])} leaves the picture`)
    for (let k = i + 1; k < all.length; k++) {
      if (phone && (all[i].matches('.cut') || all[k].matches('.popup')) && !stageHolds(all[i])) continue
      if (all[i].contains(all[k]) || all[k].contains(all[i])) continue
      // Lines of one label.
      const group = all[i].closest('#overlay g')
      if (group && group === all[k].closest('#overlay g')) continue
      const b = all[k].getBoundingClientRect()
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3)
        found.push(`${name(all[i])} and ${name(all[k])}`)
    }
  }
  return found
}

let looks = 0
const faults = [],
  errors = []
async function visit(label, viewport, steps) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 0.4, reducedMotion: 'reduce' })
  page.setDefaultTimeout(+process.env.TIMEOUT || 60000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(url)
  await page.waitForSelector('#overlay circle', { state: 'attached' })
  const click = (selector) => page.evaluate((s) => document.querySelector(s).click(), selector)
  const tools = {
    click,
    go: (name) => click(`#screens [data-go="${name}"]`),
    everything: () =>
      page.evaluate(() => {
        for (const el of document.querySelectorAll('#layerMenu input')) if (!el.checked) el.click()
      }),
    async run(id, moment = 0) {
      await page.evaluate((id) => (document.querySelector('#scenario').value = id), id)
      await click('#runScenario')
      await page.waitForFunction(
        () =>
          document.querySelector('#runScenario').getAttribute('aria-busy') === 'false' &&
          +document.querySelector('#scrub').max > 100,
      )
      await page.evaluate((i) => document.querySelectorAll('#jump button')[i].click(), moment)
    },
    async change(section, id, value) {
      await click('[data-edit="1"]')
      await click(`#rail [data-section="${section}"]`)
      await page.evaluate(
        ([id, value]) => {
          const el = document.getElementById(id)
          el.value = value
          for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true }))
        },
        [id, value],
      )
      await page.waitForFunction(() => document.querySelector('#runScenario').getAttribute('aria-busy') === 'false')
    },
    until: (screen) => page.waitForFunction((name) => document.body.dataset.screen === name, screen),
    async look(what) {
      // Two drawn frames: one that lays out the change and one that places the labels.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))))
      looks++
      for (const fault of await page.evaluate(overlaps)) faults.push(`${label}, ${what}: ${fault}`)
    },
  }
  await steps(tools)
  await page.close()
}

// With the cutaway and the menu open, one after the other and together.
async function open({ click, look }, what) {
  await look(what)
  await click('#cutaway')
  await look(what + ' with cutaway')
  await click('#layers')
  await look(what + ' with cutaway and menu')
  await click('#cutaway')
  await look(what + ' with menu')
  await click('#layers')
}
const visits = {
  async ride(t) {
    await t.click('#pause')
    await open(t, 'ride')
    await t.everything()
    await t.look('ride with every overlay')
  },
  async parts(t) {
    await t.click('#pause')
    for (const part of ['fork', 'shock', 'frontTire', 'geometry', 'rider', 'drivetrain']) {
      await t.click(`#parts [data-part="${part}"]`)
      await t.look(part)
      if (!['fork', 'shock', 'geometry'].includes(part)) continue
      await t.click(`#groups button:nth-child(${part === 'geometry' ? 2 : 3})`)
      await t.look(part + ' tab')
    }
  },
  async results(t) {
    for (const [test, moment] of [['panic', 1], ['jump', 2], ['wobble', 0], ['launch', 1], ['corner', 0]]) {
      await t.go('tests')
      await t.run(test, moment)
      await t.look(test)
    }
    await open(t, 'result')
    await t.everything()
    await t.look('result with every overlay')
  },
  async bench(t) {
    await t.go('bench')
    await t.click('#pause')
    await open(t, 'bench')
    await t.run('wobble')
    await t.look('bench steering test')
    await t.run('panic', 1)
    await t.everything()
    await t.look('bench with every overlay')
    await t.click('#inspect')
    await t.look('contact')
  },
  async compare(t) {
    await t.go('bench')
    await t.click('#compare')
    // A changed setup has the longest name.
    await t.change('fork', 'fk', 9)
    await t.run('panic', 1)
    await open(t, 'compare')
    await t.run('counter')
    await t.look('compare steering')
    await t.click('#cutaway')
    await t.look('compare steering with cutaway')
  },
  async lessons(t) {
    for (const i of [0, 1, 3, 8]) {
      await t.go('lessons')
      await t.click(`[data-lesson="${i}"]`)
      await t.until('lesson')
      await t.click('.ls-steps button:nth-child(2)')
      await t.look('lesson ' + (i + 1))
    }
    await open(t, 'lesson')
  },
}

try {
  const sizes = { desktop: [1440, 900], laptop: [1280, 720], short: [1366, 650], phone: [390, 844], landscape: [844, 390] }
  // Name window sizes or screens to check only those: npm run test:layout -- phone ride
  const asked = process.argv.slice(2)
  const pick = (all) => (asked.some((name) => all.includes(name)) ? all.filter((name) => asked.includes(name)) : all)
  const queue = pick(Object.keys(sizes)).flatMap((size) => pick(Object.keys(visits)).map((name) => [size, name]))
  const work = async () => {
    for (let next; (next = queue.shift()); ) {
      const [size, name] = next
      const [width, height] = sizes[size]
      await visit(size, { width, height }, visits[name])
    }
  }
  await Promise.all(Array.from({ length: +process.env.JOBS || 3 }, work))
  assert.deepEqual(errors, [])
  assert.deepEqual(faults, [], faults.length + ' readings are covered')
  console.log(`Every reading stays clear in ${looks} views`)
} finally {
  await browser.close()
  await rm(outDir, { recursive: true, force: true })
}
