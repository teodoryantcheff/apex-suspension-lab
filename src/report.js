import './report.css'
import { results } from './results.js'
import { scenarios } from './runs.js'
import { label, spec } from './setup.js'
import { edits, step, verdict } from './verdict.js'

// The result card, the A/B results and the list of differing settings. Each part
// of the page is rebuilt only when its own content changes, so focus and an
// active slider drag survive frequent updates.

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const icon = (path) => `<svg class="rp-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`
const PLAY = 'M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z'
const PLUS = 'M5 12h14M12 5v14'
const NEXT = 'm9 18 6-6-6-6'
const DOWN = 'm6 9 6 6 6-6'

// The three results that answer each test's question. Others follow on request.
const main = {
  bump: ['Front settling time', 'Rear settling time', 'Peak upward body acceleration'],
  panic: ['Stopping distance', 'Peak front travel used', 'Lowest rear tire load'],
  trail: ['Peak front travel used', 'Shortest trail', 'Lowest front grip reserve'],
  exit: ['Speed at the end', 'Peak rear slip', 'Lowest rear grip reserve'],
  corner: ['Lowest front grip reserve', 'Front tire off the road', 'Rear tire off the road'],
  jump: ['Time airborne', 'Peak front travel used', 'Peak rear travel used'],
}
const rough = ['Front tire off the road', 'Rear tire off the road', 'Peak upward body acceleration']
for (const id of ['curbs', 'rocks', 'wash']) main[id] = rough
const SHOWN = 3
// A fall comes first, then the result behind the headline if it is not listed.
function leading(course, rows, top) {
  const names = main[course] || rows.map((row) => row.label)
  let picks = [...new Set(['Outcome', ...names])]
    .filter((name) => rows.some((row) => row.label === name))
    .slice(0, SHOWN)
  if (top && !picks.includes(top)) picks = [...picks.slice(0, SHOWN - 1), top]
  const order = (row) => picks.indexOf(row.label)
  const first = rows.filter((row) => order(row) >= 0).sort((a, b) => order(a) - order(b))
  return [first, rows.filter((row) => order(row) < 0)]
}

// "34%" becomes a number with a small unit. Phrases stay as they are.
function split(cell) {
  const [, value, unit] = /^(-?[\d.]+)\s*(\D*)$/.exec(cell) || []
  return value ? { value, unit } : { phrase: cell }
}
const figure = (cell, showUnit) => {
  const { phrase, value, unit } = split(cell)
  if (phrase) return `<td class="rp-phrase">${escape(phrase)}</td>`
  return `<td>${value}${showUnit ? `<small>${escape(unit)}</small>` : `<small class="rp-spoken">${escape(unit)}</small>`}</td>`
}
// `rows` come from results(), newest first. The table reads oldest first.
function table(groups, heads) {
  const two = heads.length > 1
  const line = ({ label: name, cells }) => {
    const [now, before] = cells
    // A phrase in the row's last cell leaves the unit to the number beside it.
    return `<tr><th scope="row">${escape(name)}</th>${two ? figure(before, !!split(now).phrase) : ''}${figure(now, true)}</tr>`
  }
  const body = ([first, rest]) =>
    `<tbody>${first.map(line).join('')}</tbody>${rest?.length ? `<tbody class="rp-rest">${rest.map(line).join('')}</tbody>` : ''}`
  return `<thead><tr><th scope="col">Result</th>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>${body(groups)}`
}
const noteHTML = (notes) =>
  notes.map((n) => `<b>${escape(n.title)}</b><span>${escape(n.text)}</span>`).join('')

// The settings a recording was made with. Scripted rider inputs replace the
// rider's own, and are not part of the setup.
const recorded = (track) => track[0].p
function sides(course, { track, previous, from, to }) {
  const used = [previous, track].map((frames) => frames && recorded(frames))
  // Edits made after the run must not appear in its explanation.
  const current =
    from && to && !edits(from, used[0] || from, course).length && !edits(to, used[1], course).length
  return current ? { from, to } : { from: used[0], to: used[1] }
}

const unitOf = (key) => spec(key)?.[4] || ''
function setValue(input, value) {
  if (+input.value !== value) input.value = value
  const { min, max } = input
  const share = (v) => (100 * (Math.min(max, Math.max(min, v)) - min)) / (max - min)
  input.style.setProperty('--p', share(+input.value) + '%')
  return share
}

export function report(host, handlers = {}) {
  host.innerHTML = `<section class="rp" aria-label="Result">
  <div class="rp-body">
    <div class="rp-verdict" aria-live="polite"><h2></h2><p></p></div>
    <table></table>
    <button type="button" class="rp-link rp-all" aria-expanded="false"><span>All results</span>${icon(DOWN)}</button>
    <div class="rp-settings"><div class="rp-list"></div>
      <button type="button" class="rp-link rp-details" hidden></button>
      <button type="button" class="rp-link rp-more">${icon(PLUS)}<span></span></button></div>
    <div class="rp-note" hidden></div>
  </div>
  <div class="rp-actions">
    <button type="button" class="rp-run">${icon(PLAY)}<span></span></button>
    <button type="button" class="rp-compare">Compare</button>
  </div>
</section>`
  const root = host.firstElementChild
  const $ = (selector) => root.querySelector(selector)
  const body = $('.rp-body'),
    list = $('.rp-list'),
    more = $('.rp-more span'),
    details = $('.rp-details'),
    run = $('.rp-run')
  let state = {},
    shown = {},
    stickyRun = null,
    rows = new Map(), // setting key -> its row
    active = '', // key of the slider being dragged
    spoken = ''

  $('.rp-all').onclick = (e) => {
    const open = root.classList.toggle('rp-open')
    e.currentTarget.setAttribute('aria-expanded', open)
    e.currentTarget.firstElementChild.textContent = open ? 'Fewer results' : 'All results'
  }
  run.onclick = () => state.busy || handlers.onAgain?.()
  $('.rp-compare').onclick = () => handlers.onCompare?.()
  $('.rp-more').onclick = () => handlers.onMore?.()
  details.onclick = () => handlers.onDetails?.()

  function summary() {
    const { course, track, previous } = state
    const ready = scenarios[course] && track?.length
    body.hidden = !ready
    if (!ready) return
    if (shown.course === course && shown.track === track && shown.previous === previous) return
    const tracks = [track, previous].filter((frames) => frames?.length)
    const { title, text, notes, row } = verdict(course, track, previous, sides(course, state))
    $('h2').textContent = title
    $('.rp-verdict p').textContent = text
    const groups = leading(course, results(course, tracks), row)
    $('table').innerHTML = table(groups, tracks.length > 1 ? ['Before', 'Now'] : ['Now'])
    $('.rp-all').hidden = !groups[1].length
    $('.rp-note').hidden = !notes.length
    $('.rp-note').innerHTML = noteHTML(notes)
    if (shown.course !== course) body.scrollTop = 0
    shown = { course, track, previous }
  }

  function sliderRow(key) {
    const el = document.createElement('label')
    el.className = 'rp-set'
    el.innerHTML = `<span>${label(key)}</span><output></output><span class="rp-slide"><input type="range" data-key="${key}" step="${spec(key)[3]}"><i></i></span>`
    const input = el.querySelector('input')
    const edit = (done) => {
      paint(key, +input.value, rows.get(key).old)
      handlers.onEdit?.(key, +input.value, done)
    }
    input.addEventListener('pointerdown', () => (active = key))
    input.addEventListener('pointercancel', () => (active = ''))
    input.addEventListener('input', () => edit(false))
    input.addEventListener('change', () => {
      active = ''
      edit(true)
    })
    // A press without a change ends here.
    input.addEventListener('pointerup', () => setTimeout(() => active === key && (active = '')))
    return { el, input, output: el.querySelector('output'), tick: el.querySelector('i') }
  }
  // Choices and switches change through onMore. They are listed here for reference.
  function choiceRow(key) {
    const el = document.createElement('div')
    el.className = 'rp-set rp-choice'
    el.innerHTML = `<span>${label(key)}</span><output></output>`
    return { el, output: el.querySelector('output') }
  }
  function paint(key, value, old) {
    const row = rows.get(key)
    if (!row.input) {
      const text = step(key, state.from, state.to)
      if (row.output.textContent !== text) row.output.textContent = text
      return
    }
    if (row.value === value && row.old === old && +row.input.value === value) return
    Object.assign(row, { value, old })
    const share = setValue(row.input, value)
    row.output.innerHTML = `${+(+row.input.value).toFixed(2)}<small>${unitOf(key)}</small>`
    row.tick.style.setProperty('--at', share(old) / 100)
    row.tick.title = `Before: ${+old.toFixed(2)} ${unitOf(key)}`
    row.input.setAttribute('aria-valuetext', `${row.input.value} ${unitOf(key)}, before ${+old.toFixed(2)}`)
  }
  function settings() {
    const { from, to, course, track } = state
    // Inputs that the test scripts have no effect here.
    const changed = edits(from, to, course)
    // A slider that returns to its old value stays until the next run, and one in
    // use stays for as long as it is held or focused.
    const fresh = stickyRun !== track
    stickyRun = track
    const held = (key) => key === active || rows.get(key).el.contains(document.activeElement)
    const kept = [...rows.keys()].filter(
      (key) => from && to && (held(key) || changed.includes(key) || !fresh),
    )
    const keys = [...kept, ...changed.filter((key) => !kept.includes(key))].slice(
      0,
      Math.max(SHOWN, kept.filter(held).length),
    )
    for (const [key, row] of rows)
      if (!keys.includes(key)) {
        row.el.remove()
        rows.delete(key)
      }
    for (const key of keys) {
      if (!rows.has(key)) {
        const row = spec(key) ? sliderRow(key) : choiceRow(key)
        rows.set(key, row)
        list.append(row.el)
        if (row.input) {
          // Trail and offset can move each other past their own slider ends.
          const [, min, max] = spec(key)
          row.input.min = Math.min(min, from[key], to[key])
          row.input.max = Math.max(max, from[key], to[key])
        }
      }
      if (key !== active) paint(key, to[key], from[key])
    }
    const rest = changed.filter((key) => !keys.includes(key)).length
    details.hidden = !rest
    const text = `and ${rest} more`
    if (details.textContent !== text) details.textContent = text
    const prompt = keys.length ? 'Change something else' : 'Change a setting'
    if (more.textContent !== prompt) more.textContent = prompt
  }

  function update(next) {
    state = { ...state, ...next }
    summary()
    if (!body.hidden) settings()
    root.classList.toggle('rp-stale', !!state.stale)
    const text = state.busy ? 'Running…' : 'Run again'
    if (text !== spoken) {
      spoken = text
      run.querySelector('span').textContent = text
      run.setAttribute('aria-busy', !!state.busy)
      // A disabled button would drop keyboard focus.
      run.setAttribute('aria-disabled', !!state.busy)
    }
    $('.rp-compare').hidden = !state.canCompare
  }
  update({})
  return { update, dispose: () => host.replaceChildren() }
}

// Results of A and B side by side. State: { course, a, b, from, to, stale, busy }
// with the recordings of A and B and their setups.
export function versus(host, handlers = {}) {
  host.innerHTML = `<section class="rp rp-versus" aria-label="A and B results"><h2></h2><p aria-live="polite"></p><table></table><div class="rp-note" hidden></div>
  ${handlers.onDetails ? `<button type="button" class="rp-link">All telemetry${icon(NEXT)}</button>` : ''}</section><p class="rp-empty">Choose a test and press Run. The results of A and B appear here.</p>`
  const root = host.firstElementChild
  const $ = (selector) => root.querySelector(selector)
  if (handlers.onDetails) $('.rp-link').onclick = () => handlers.onDetails()
  let state = {},
    shown = {}
  function update(next) {
    state = { ...state, ...next }
    const { course, a, b, stale, busy } = state
    root.classList.toggle('rp-stale', !!stale)
    root.setAttribute('aria-busy', !!busy)
    const ready = scenarios[course] && a?.length && b?.length
    root.hidden = !ready
    root.nextElementSibling.hidden = !!ready
    if (!ready || (shown.course === course && shown.a === a && shown.b === b)) return
    const setups = sides(course, { track: b, previous: a, from: state.from, to: state.to })
    const { title, text, notes, row } = verdict(course, b, a, { ...setups, versus: true })
    $('h2').textContent = scenarios[course][0]
    $('p').textContent = `${title}. ${text}`
    $('table').innerHTML = table([leading(course, results(course, [b, a]), row).flat()], ['A', 'B'])
    $('.rp-note').hidden = !notes.length
    $('.rp-note').innerHTML = noteHTML(notes)
    shown = { course, a, b }
  }
  update({})
  return { update, dispose: () => host.replaceChildren() }
}

// Parts of the motorcycle, in the order of the Bench rail.
const parts = [
  ['Rider inputs', 'speed gas front rear lean steer bump hold'],
  ['Steering', 'manual barTorque damper rigidity crashes'],
  ['Road', 'road'],
  ['Front fork', 'fk fp fprog ft fc fhi fb fhb fseal fviscosity fstartOil fshim fcharge fbuffer oil'],
  ['Rear shock', 'rk rp rprog rt rc rhi rb rhb rseal rviscosity rstartOil rshim rcharge rbuffer'],
  ['Linkage', 'ratio rising stroke mount sprocket'],
  ['Tires', 'compound mu fr fbar ftemp rr rbar rtemp'],
  ['Drivetrain', 'gear power engine'],
  ['Chassis', 'base rake offset trail height pivot armAngle'],
  ['Mass and balance', 'kg rider bias cg fu ru'],
  ['Body position', 'shift tuck hang cda'],
].map(([name, keys]) => [name, keys.split(' ')])
// "Spring rate" under "Front fork" needs no "Front".
const plain = (key, part) => {
  const name = label(key)
  if (!/fork|shock/.test(part)) return name
  const short = name.replace(/^(Front|Rear) /, '')
  return short[0].toUpperCase() + short.slice(1)
}

export function differences(host, { a, b } = {}) {
  const keys = a && b ? edits(a, b) : []
  // Two bikes differ everywhere, so there is no useful list of settings.
  const bikes = a && b && a.name !== b.name
  const signature = bikes ? a.name + b.name : keys.map((key) => key + a[key] + '>' + b[key]).join()
  if (host.dataset.differences === signature && host.firstElementChild?.matches('.df')) return
  host.dataset.differences = signature
  const row = (key, part) => {
    const [old, now] = step(key, a, b).split(' → ')
    return `<div><dt>${escape(plain(key, part))}</dt><dd><span>A ${escape(old)}</span>${icon(NEXT)}<b>B ${escape(now)}</b></dd></div>`
  }
  const groups = parts
    .map(([name, list]) => [name, list.filter((key) => keys.includes(key))])
    .filter(([, list]) => list.length)
  const body = bikes
    ? `<p>A is the ${escape(a.name)} and B is the ${escape(b.name)}.</p>`
    : groups.length
      ? groups
          .map(([name, list]) => `<h4>${name}</h4><dl>${list.map((key) => row(key, name)).join('')}</dl>`)
          .join('')
      : '<p>A and B are the same. Edit B to compare a change.</p>'
  host.innerHTML = `<div class="df"><h3>What differs</h3>${body}</div>`
}
