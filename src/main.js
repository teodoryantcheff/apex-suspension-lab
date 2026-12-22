import './theme.css'
import './style.css'
import {
  createIcons,
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  ChartLine,
  ChevronDown,
  ChevronRight,
  CircleQuestionMark,
  Columns2,
  Copy,
  Disc3,
  DraftingCompass,
  Flag,
  Focus,
  Gauge,
  GraduationCap,
  Layers,
  Maximize,
  Minimize,
  Minus,
  Motorbike,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  ScanLine,
  Settings2,
  SlidersHorizontal,
  StepBack,
  StepForward,
  Sun,
  Undo2,
  UserRound,
  X,
} from 'lucide'
import { preset, bikes, surfaces } from './physics.js'
import { createView } from './view.js'
import { Player, affectsRun, plan, rideKeys } from './playback.js'
import { compute } from './compute.js'
import * as setups from './setup.js'
import { results } from './results.js'
import { scenarios } from './runs.js'
import { sections, parts, partOf, partValue } from './parts.js'
import { tuning } from './tuning.js'
import { telemetry } from './telemetry.js'
import { demos, lift, peakIndex, visualPose } from './motion.js'
import { moments } from './moments.js'
import { diagram } from './overlay.js'
import { focus, overlays } from './focus.js'
import { gauges } from './gauges.js'
import { labelRoom } from './labels.js'
import { gallery } from './gallery.js'
import { report, versus, differences } from './report.js'
import { timeline } from './timeline.js'
import { catalog, experiment, showLesson } from './classroom.js'
import { showGuide } from './guide.js'
import { showLibrary } from './library.js'
import { internals } from './internals.js'

const icons = {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  ChartLine,
  ChevronDown,
  ChevronRight,
  CircleQuestionMark,
  Columns2,
  Copy,
  Disc3,
  DraftingCompass,
  Flag,
  Focus,
  Gauge,
  GraduationCap,
  Layers,
  Maximize,
  Minimize,
  Minus,
  Motorbike,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  ScanLine,
  Settings2,
  SlidersHorizontal,
  StepBack,
  StepForward,
  Sun,
  Undo2,
  UserRound,
  X,
}
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)]
const icon = (name) => '<i data-lucide="' + name + '"></i>'
const refresh = () => createIcons({ icons })
const $dialog = $('dialog')
const options = { magnify: true, mode: 'studio', layout: 'single', rider: false, cutaway: false, road: false }
let a = preset('Naked sport'),
  b = null,
  edit = 0,
  p = a,
  dirty = true,
  last = 0,
  inspecting = '',
  analysis = false,
  labSession = null
let player = new Player(a),
  sim = player.a
$('#bike').innerHTML = Object.keys(bikes)
  .map((name) => '<option>' + name + '</option>')
  .join('')
// The lettering on the bikes is painted once, so its font has to be ready.
await document.fonts.load('900 24px Orbitron')
const view = createView(
  $('#viewport'),
  () => activate('#views', -1),
  () => {
    dirty = true
  },
)
function activate(id, index) {
  all(id + ' button').forEach((el, i) => {
    el.classList.toggle('active', i === index)
    el.setAttribute('aria-pressed', i === index)
  })
  if (id === '#views') $('#viewPick').value = $('#viewPick').options[index + 1].value
}
// aria-current has no meaning while it is empty.
function setCurrent(el, on) {
  if (on) el.setAttribute('aria-current', 'true')
  else el.removeAttribute('aria-current')
}

// ---- Screens -------------------------------------------------------------
// One canvas serves every screen that shows the motorcycle. Panels move around it.
const pages = ['tests', 'lessons']
const areas = { ride: 'ride', part: 'ride', tests: 'tests', result: 'tests', lessons: 'lessons', lesson: 'lessons', bench: 'bench', compare: 'bench' }
let screen = '',
  part = 'fork',
  group = 0,
  section = 'chassis',
  benchShot = 'Side',
  shot = '3D',
  lastView = 'ride'
// Phones, also on their side.
const small = matchMedia('(max-width: 860px), (max-height: 500px)')
const hasCanvas = () => !pages.includes(screen)

// What the panels cover, so the camera can frame the bike beside them. The numbers
// follow the layout in style.css.
function insets() {
  if (small.matches) return { top: sideBySide() ? 46 : screen === 'result' ? 104 : screen === 'part' ? 40 : 20 }
  const cards = shownLayers().Suspension
  // The cutaway panel and its margin.
  const cut = cutawayOpen() ? 272 : 0
  if (document.body.classList.contains('big')) return sideBySide() ? {} : { left: cards ? 240 : 0, right: cut }
  const strip = innerHeight < 800 ? 220 : 288
  return {
    ride: { top: 76, bottom: 150, left: 200, right: 70 + cut },
    part: { top: 40, bottom: 90, left: cut || 150, right: 450 },
    result: { top: 76, bottom: strip, left: cards ? 262 : 200, right: 410 + cut },
    lesson: { top: cards ? 196 : 100, bottom: 90, left: 30, right: 440 + cut },
    bench: { top: cards ? 172 : demos[player.course]?.steering ? 116 : 66, bottom: 50, right: cut },
    // Split, each bike stands beside its own damper.
    compare: { top: 66, bottom: 170, ...(cut && (options.layout === 'split' ? { left: innerHeight <= 700 ? 104 : 140 } : { right: cut })) },
  }[screen]
}
function frameCamera(glide) {
  view.setInset(insets() ?? {})
  view.setView(shot, glide)
  dirty = true
}
function setCamera(name, glide = true) {
  shot = name
  inspecting = name.endsWith('tire') ? name : ''
  if (screen === 'bench') benchShot = name
  $('#inspect').setAttribute('aria-pressed', !!inspecting)
  $('#inspect').title =
    inspecting === 'Front tire' ? 'Inspect rear tire' : inspecting ? 'Return to 3D' : 'Inspect front tire'
  activate('#views', ['3D', 'Side', 'Front', 'Rear'].indexOf(name))
  frameCamera(glide)
}
window.addEventListener('resize', () => screen && hasCanvas() && frameCamera(false))

function place(selector, host, first = false) {
  const el = $(selector),
    to = $(host)
  if (el.parentElement === to) return
  if (first) to.prepend(el)
  else to.append(el)
}
function show(next) {
  const from = screen
  if (labSession && next !== 'lesson') exitLesson()
  // A comparison or a result can be gone by the time its screen is asked for.
  if (next === 'compare' && !b) next = 'bench'
  if (next === 'result') next = b ? 'compare' : player.course || request ? next : 'ride'
  if (from === next) return
  settle()
  // Leaving the lessons cancels one that is still being prepared.
  if (from === 'lessons') lessonToken++
  if (from && from !== 'lesson' && !pages.includes(from)) lastView = from
  // Rides are live. What was tested last becomes the "before" of the next test.
  if (['ride', 'part'].includes(next) && (player.course || request)) {
    if (!b) adopt()
    goLive()
  }
  if (next === 'ride') testPicked = false
  screen = next
  document.body.dataset.screen = next
  for (const el of all('#screens button')) {
    if (el.dataset.go === areas[next]) el.setAttribute('aria-current', 'page')
    else el.removeAttribute('aria-current')
  }
  closePopups()
  place('.bike', next === 'tests' ? '#testsBike' : next === 'bench' ? '#railPick' : '#bikeSlot')
  place('#testPick', next === 'part' ? '#testbar' : '#stripHead', true)
  place('#runScenario', next === 'part' ? '#testbar' : next === 'tests' ? '#testFoot' : '#stripHead')
  place('#readouts', next === 'bench' ? '#setupPanel' : '#stage')
  place('#returnLive', next === 'bench' ? '.transport' : '#hud')
  arrange()
  const sub = next === 'part' || next === 'result'
  $('#back').hidden = $('#title').hidden = !sub
  $('#back span').textContent = next === 'part' ? 'Whole bike' : 'All tests'
  if (next === 'ride') section = 'inputs'
  else if (next === 'bench' && from !== 'compare') section = lastSection
  showComparison()
  fields()
  $('#title').textContent = next === 'part' ? parts[part].title : scenarios[player.course || request?.course]?.[0] ?? ''
  if (next === 'ride') setCamera('3D', !!from)
  else if (next === 'part') setCamera(parts[part].shot)
  else if (next === 'result') setCamera(demos[player.course]?.camera ?? '3D')
  else if (next === 'bench') setCamera(benchShot, false)
  else if (next === 'compare') setCamera('Side', false)
  if (next === 'tests') drawGallery()
  if (next === 'lessons') drawLessons()
  window.scrollTo(0, 0)
  dirty = true
}
// Where the cards and the cutaway live. On a phone they sit below the picture.
function arrange() {
  place('#gauges', small.matches ? '#stage' : '#hud')
  place('#sectionView', small.matches ? 'main' : screen === 'part' ? '#hud' : '#stage')
  place('#sectionViewB', small.matches ? 'main' : '#stage')
}
small.addEventListener('change', arrange)
for (const el of all('[data-go]')) el.onclick = () => show(el.dataset.go)
$('#chooseTest').onclick = () => show('tests')
$('#back').onclick = () => show(screen === 'part' ? 'ride' : 'tests')
$('#allSettings').onclick = () => {
  lastSection = parts[part].section
  show('bench')
}

// ---- Settings ------------------------------------------------------------
let lastSection = 'chassis'
$('#rail').innerHTML =
  '<div id="railPick"></div>' +
  Object.entries(sections)
    .map(([id, { area, title }], i, list) => {
      const heading = area !== list[i - 1]?.[1].area ? `<h2>${area}</h2>` : ''
      return `${heading}<button data-section="${id}">${title}<i></i></button>`
    })
    .join('')
$('#rail').onclick = (e) => {
  const id = e.target.closest('[data-section]')?.dataset.section
  if (!id) return
  settle()
  section = lastSection = id
  fields()
}
$('#parts').innerHTML = Object.entries(parts)
  .map(([id, { title }]) => `<button data-part="${id}">${title}<i></i></button>`)
  .join('')
// Tabs between the groups of one part. They sit below the panel's title.
const $groups = document.createElement('nav')
$groups.id = 'groups'
$groups.setAttribute('aria-label', 'Settings group')
function openPart(id, tab = 0) {
  settle()
  part = id
  group = tab
  if (screen !== 'part') return show('part')
  $('#title').textContent = parts[id].title
  fields()
  setCamera(parts[id].shot)
}
$('#parts').onclick = (e) => {
  const id = e.target.closest('[data-part]')?.dataset.part
  if (id) openPart(id)
}
function slider(key, label, min, max, unit, step = 1) {
  return `<div class="field"><div><label for="${key}">${label}</label><output for="${key}"></output></div>
    <input type="range" id="${key}" min="${min}" max="${max}" step="${step}" value="${p[key]}" data-unit="${unit}"></div>`
}
const check = (id, label) =>
  `<label class="check"><input id="${id}" type="checkbox" ${p[id] ? 'checked' : ''}>${label}</label>`
const roadPicker = () =>
  '<div class="surface"><label for="road">Road surface</label><div class="select"><select id="road">' +
  surfaces.map(([name], i) => `<option value="${i}" ${i === p.road ? 'selected' : ''}>${name}</option>`).join('') +
  `</select>${icon('chevron-down')}</div></div>`
const inputs = () =>
  slider('speed', 'Entry speed', 0, 250, 'km/h') +
  slider('gas', 'Throttle', 0, 100, '%') +
  slider('front', 'Front brake', 0, 100, '%') +
  slider('rear', 'Rear brake', 0, 100, '%') +
  slider('lean', 'Lean angle', -60, 60, '°')
const rideForms = {
  inputs: () =>
    inputs() +
    (screen === 'ride' ? roadPicker() : slider('steer', 'Steering trim', -8, 8, '°', 0.1)) +
    (screen === 'ride' ? '' : check('hold', 'Hold entry speed')),
  stability: () =>
    slider('damper', 'Steering damper', 0, 15, 'N·m·s/rad', 0.5) +
    slider('rigidity', 'Frame stiffness', 40, 180, '%') +
    check('manual', 'Manual bar torque') +
    slider('barTorque', 'Bar torque', -25, 25, 'N·m', 0.5) +
    '<p>Manual turns off the balance aid. Lean target and steering trim apply only with assistance. Double-click torque to release.</p>' +
    check('crashes', 'Simulate loss of control') +
    '<p>On impact, reset the ride to try again. This is a simplified crash model.</p>',
  road: () => roadPicker() + slider('bump', 'Bump height', 10, 120, 'mm'),
}
function updateSlider(el) {
  const t = ((el.value - el.min) / (el.max - el.min)) * 100
  const center = el.min < 0 ? 50 : 0
  el.style.setProperty('--from', Math.min(t, center) + '%')
  el.style.setProperty('--to', Math.max(t, center) + '%')
  el.previousElementSibling.querySelector('output').innerHTML =
    el.value + '<span>' + el.dataset.unit + '</span>'
}
// Each part offers the test that shows it best, until the rider picks or runs one.
let testPicked = false
function suggestTest() {
  if (testPicked) return
  const [, , view = {}] = parts[part].tabs[group]
  $('#scenario').value = view.test || parts[part].test
  $('#scenario').title = scenarios[$('#scenario').value][3]
}
// On a phone the parts and sections are rows that scroll sideways.
function reveal(el) {
  const row = el?.parentElement
  if (small.matches && row) row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.offsetWidth) / 2
}
function fields() {
  reveal($(`#rail [data-section="${section}"]`))
  if (screen === 'part') reveal($(`#parts [data-part="${part}"]`))
  p = edit && b ? b : a
  activate('#editSetup', edit)
  labelSettings()
  const inPart = screen === 'part'
  const host = $('#controls')
  host.scrollTop = 0
  const id = screen === 'ride' ? 'inputs' : section
  host.className = inPart ? 'inPart' : 'in-' + id
  if (inPart) {
    suggestTest()
    const { tabs } = parts[part]
    const [title, name] = tabs[group]
    tuning(host, p, title, [name], change)
    if (tabs.length < 2) return
    $groups.innerHTML = tabs
      .map(([title], i) => `<button aria-pressed="${i === group}">${title}</button>`)
      .join('')
    host.querySelector('h3').after($groups)
    return
  }
  const { title, groups } = sections[id]
  if (groups) return tuning(host, p, title, groups, change)
  host.innerHTML =
    `<h3><span>${title}</span><button title="Reset these controls" id="revert">${icon('rotate-ccw')}<span>Preset</span></button></h3>` +
    rideForms[id]()
  const steeringMode = () => {
    for (const el of [$('#lean'), $('#steer')]) if (el) el.disabled = p.manual
  }
  steeringMode()
  if ($('#road'))
    $('#road').onchange = (e) => {
      p.road = +e.target.value
      change('road')
    }
  for (const el of all('#controls input[type="checkbox"]'))
    el.onchange = () => {
      p[el.id] = el.checked
      steeringMode()
      change(el.id)
    }
  for (const el of all('#controls input[type="range"]')) {
    updateSlider(el)
    el.oninput = () => {
      p[el.id] = +el.value
      updateSlider(el)
      change(el.id)
    }
    el.ondblclick = () => {
      el.value = preset(p.name)[el.id]
      el.oninput()
    }
  }
  $('#revert').onclick = () => {
    const initial = preset(p.name)
    const keys = all('#controls input, #controls select')
      .map((el) => el.id)
      .filter((key) => p[key] !== initial[key])
    for (const key of keys) {
      p[key] = initial[key]
      // Rider inputs are shared by both sides of a comparison.
      change(key)
    }
    // On a live ride this also returns to the entry speed.
    if (!player.course && !request && $('#speed')) goLive()
    fields()
    settle()
  }
  refresh()
}
$groups.onclick = (e) => {
  const button = e.target.closest('button')
  if (!button) return
  settle()
  group = [...$groups.children].indexOf(button)
  fields()
  $groups.children[group].focus({ preventScroll: true })
  // The tab can open the cutaway.
  frameCamera(true)
}
function labelSettings() {
  for (const el of all('#rail [data-section]')) {
    setCurrent(el, el.dataset.section === section)
    el.lastElementChild.textContent = sections[el.dataset.section].value(p)
  }
  for (const el of all('#parts [data-part]')) {
    setCurrent(el, screen === 'part' && el.dataset.part === part)
    el.lastElementChild.textContent = partValue(el.dataset.part, p)
  }
}

// ---- Runs ----------------------------------------------------------------
// A run is calculated in the background. `request` is the one in progress and
// `stale` marks a recording that no longer matches the edited settings.
let request = null,
  stale = false,
  runNote = ''
// The setup that results are compared with, and its last recording.
let baseline = { ...a },
  baselineRun = null
function adopt() {
  baseline = { ...(player.settings[0] && player.course ? player.settings[0] : a) }
}
function setRequest(next) {
  request = next
  for (const el of all('#runScenario, #runAgain')) el.setAttribute('aria-busy', !!next)
  if (screen === 'tests') drawGallery()
  dirty = true
}
function goLive(resume = true) {
  setRequest(null)
  stale = false
  if (!rateChosen) player.rate = +($('#rate').value = '1')
  player.live(a, b)
  player.previous = null
  if (resume) player.play()
  dirty = true
}
function change(key) {
  if (rideKeys.includes(key) && b) a[key] = b[key] = p[key]
  if (key === 'height') view.setSeat(p, edit)
  if (screen === 'bench' && ['tuck', 'shift', 'hang'].includes(key)) toggle('rider', true)
  const course = request?.course || player.course
  if (course && affectsRun(course, key)) {
    stale = true
    // A run that is still being calculated will arrive without this edit.
    if (request) request.outdated = true
  }
  else if (request && !player.course) {
    // The coming run scripts this input. Leave it to finish.
  } else if (player.review || player.a.crash || player.b?.crash || ['fr', 'rr', 'hold'].includes(key)) goLive()
  leaveResult()
  labelSettings()
  dirty = true
  clearTimeout(settling)
  if (!dragging) settling = setTimeout(settle, 250)
}

// An edit is complete when a drag ends or typing stops. It then becomes one undo
// step and repeats the scenario on screen.
let settling = 0,
  dragging = false
function settle() {
  clearTimeout(settling)
  if (!committed) return
  commit()
  if (stale) run(request?.course || player.course, request ? request.keep : true)
}
$('#controls').addEventListener(
  'pointerdown',
  (e) => {
    dragging = !!e.target.closest('input[type="range"],[data-graph]')
  },
  true,
)
function release() {
  if (!dragging) return
  dragging = false
  // Let the control deliver its last value first.
  clearTimeout(settling)
  settling = setTimeout(settle, 0)
}
for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, release)
$('#controls').addEventListener('change', release)

const capture = () => ({ a: { ...a }, b: b && { ...b }, edit })
const past = [],
  future = []
let committed = null
const sessionKey = 'apex.session.v1'
function saveSession() {
  if (labSession) return
  try {
    localStorage.setItem(
      sessionKey,
      JSON.stringify(setups.packSession({ a, b, edit, scenario: $('#scenario').value })),
    )
  } catch {
    // Private windows can refuse storage. The session still works.
  }
}
function showHistory(text) {
  $('#undo').disabled = !past.length
  $('#redo').disabled = !future.length
  $('#lastEdit').textContent = $('#lastEdit').title = text
}
function summarize(from, to) {
  if (!from.b !== !to.b) return to.b ? 'Comparison opened' : 'Comparison closed'
  const first = setups.describe(from.a, to.a)
  if (first || !to.b) return (to.b && !setups.describe(from.b, to.b) ? 'A · ' : '') + first
  return 'B · ' + setups.describe(from.b, to.b)
}
const matches = (x, y) => (x && y ? !setups.changedKeys(x, y).length && x.name === y.name : x === y)
// Returns whether the setups changed since the last undo step.
function commit(text) {
  if (labSession) return false
  const now = capture()
  const changed = !matches(committed.a, now.a) || !matches(committed.b, now.b)
  if (changed) {
    past.push(committed)
    if (past.length > 100) past.shift()
    future.length = 0
    showHistory(text || summarize(committed, now))
    $('#toast').hidden = true
  }
  committed = now
  saveSession()
  return changed
}
let toastTimer = 0
function toast(text, undo = false) {
  const host = $('#toast')
  host.querySelector('span').textContent = text
  host.querySelector('button').hidden = !undo
  host.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (host.hidden = true), undo ? 8000 : 4000)
}
$('#toast button').onclick = () => timeTravel(past, future)
const sideBySide = () => !!b && ['bench', 'compare'].includes(screen)
function showComparison() {
  options.layout = sideBySide() ? $('#layout').value : 'single'
  $('#compare').setAttribute('aria-pressed', !!b)
  $('#layout').hidden = !sideBySide()
  $('.comparison').hidden = !b
  dirty = true
}
// A comparison that appears or ends moves the results to the matching screen.
function followComparison() {
  if (b && screen === 'result') show('compare')
  else if (!b && screen === 'compare') show(player.course || request ? 'result' : 'bench')
  else showComparison()
}
// Another motorcycle has no recording yet, so there is no result to show.
function leaveResult() {
  if (screen === 'result' && !player.course && !request) show('ride')
}
// Show replaced setups. Keep the scenario on screen when both are the same bikes.
function applySetups(course) {
  if (!course) return rebuild()
  fields()
  view.setSeat(a, 0)
  if (b) view.setSeat(b, 1)
  stale = true
  run(course, true)
}
function timeTravel(from, to) {
  if (labSession) return
  settle()
  if (!from.length) return
  const old = committed
  const course = request?.course || player.course
  committed = from.pop()
  to.push(old)
  a = { ...committed.a }
  b = committed.b && { ...committed.b }
  edit = committed.edit
  $('#bike').value = a.name
  if (a.name !== old.a.name) baseline = { ...a }
  const sameBikes = a.name === old.a.name && !b === !old.b
  applySetups(sameBikes ? course : '')
  if (!sameBikes && course && a.name === old.a.name) run(course)
  followComparison()
  leaveResult()
  const [earlier, later] = from === past ? [committed, old] : [old, committed]
  showHistory((from === past ? 'Undid: ' : 'Redid: ') + summarize(earlier, later))
  $('#toast').hidden = true
  saveSession()
}
$('#undo').onclick = () => timeTravel(past, future)
$('#redo').onclick = () => timeTravel(future, past)
function rebuild() {
  setRequest(null)
  stale = false
  player = new Player(a, b)
  player.rate = +$('#rate').value
  fields()
  view.build(a)
  dirty = true
}
function reset() {
  settle()
  const before = committed
  const tuned = [before.a, before.b].some((p) => p && !matches(p, preset(p.name)))
  a = preset($('#bike').value)
  baseline = { ...a }
  if (b) b = { ...a }
  edit = 0
  rebuild()
  if (hasCanvas()) frameCamera(false)
  const text = (before.a.name === a.name ? 'Reset to ' : 'Changed bike to ') + a.name
  if (commit(text) && tuned) toast(text + '. Your previous setup was replaced.', true)
  leaveResult()
}
$('#bike').onchange = reset
$('#reset').onclick = () => {
  chosen = {}
  rateChosen = false
  $('#rate').value = '1'
  $('#scenario').value = 'trail'
  testPicked = false
  options.mode = $('#sceneMode').value = 'studio'
  options.magnify = true
  options.road = $('#asphalt').checked = false
  toggle('rider', false)
  toggle('cutaway', false)
  reset()
}
$('#scenario').innerHTML = Object.entries(scenarios)
  .map(([id, [label]]) => '<option value="' + id + '">' + label + '</option>')
  .join('')
$('#scenario').value = 'trail'
$('#scenario').onchange = () => {
  testPicked = true
  $('#scenario').title = scenarios[$('#scenario').value][3]
  if (committed) saveSession()
}
$('#scenario').onchange()
testPicked = false
$('#rate').innerHTML = [0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 1.5, 2]
  .map((n) => '<option value="' + n + '">' + n + '×</option>')
  .join('')
$('#rate').value = '1'
let rateChosen = false
$('#rate').onchange = () => {
  if (!labSession) rateChosen = true
  player.rate = +$('#rate').value
}
// Without a comparison, a changed setup is also run as it was before.
function planRun(course) {
  const jobs = plan(a, b, course)
  if (b || labSession || baseline.name !== a.name) return { jobs }
  const changed = setups.changedKeys(baseline, a).some((key) => affectsRun(course, key))
  if (!changed) return { jobs }
  const [now, before] = plan(a, baseline, course)
  const known =
    baselineRun?.course === course &&
    baselineRun.duration === before.duration &&
    matches(baselineRun.settings, before.settings)
  return { jobs: [now], before, known: known && baselineRun.track }
}
// With `keep`, repeat the scenario from the current position after an edit.
async function run(course, keep = false) {
  if (!labSession) {
    commit()
    testPicked = true
  }
  clearTimeout(settling)
  const current = { course, keep }
  setRequest(current)
  const { jobs, before, known } = planRun(course)
  let tracks
  try {
    tracks = await compute(before && !known ? [...jobs, before] : jobs, () => request === current)
  } catch (error) {
    console.error(error)
    if (request !== current) return
    setRequest(null)
    toast('The simulation could not finish. Try Run again or reset the setup.')
    return
  }
  // A newer run, live riding or a lesson replaced this one.
  if (request !== current) return
  setRequest(null)
  stale = !!current.outdated
  const wasLive = !player.course
  const { position, paused, finished } = player
  const recorded = tracks.splice(jobs.length)
  player.load(jobs, tracks)
  player.previous = before ? known || recorded[0] : null
  if (before) baselineRun = { ...before, track: player.previous }
  runNote = before ? setups.describe(before.settings, jobs[0].settings) : ''
  dirty = true
  if (keep) {
    // After a finished replay, show the new run from the start.
    if (!finished) {
      player.position = Math.min(position, player.last)
      player.paused = paused
    }
    return
  }
  const demo = demos[course]
  if (!rateChosen) $('#rate').value = String(demo?.rate ?? (course === 'bump' ? 0.2 : 1))
  player.rate = +$('#rate').value
  if (['part', 'tests', 'ride'].includes(screen)) show(b ? 'compare' : 'result')
  else if (demo && (wasLive || !inspecting)) setCamera(demo.camera)
  if (screen === 'result') $('#title').textContent = scenarios[course][0]
}
$('#runScenario').onclick = () => run($('#scenario').value)
$('#returnLive').onclick = () => (['result', 'compare'].includes(screen) ? show('ride') : goLive())
$('#rebase').onclick = () => {
  const pending = request
  adopt()
  player.previous = null
  runNote = ''
  dirty = true
  // The run on its way was planned against the old reference.
  if (pending) run(pending.course, pending.keep)
}

// ---- Playback ------------------------------------------------------------
$('#magnify').onclick = () => {
  options.magnify = !options.magnify
  dirty = true
}
$('#moment').onclick = () => {
  const demo = demos[player.course]
  if (demo) seek(peakIndex(player.tracks[edit] ?? player.tracks[0], demo))
}
const peaks = new WeakMap() // peak frame of each finished recording
function showMotion(s) {
  const demo = demos[player.course]
  const hidden = !demo || !!inspecting || screen === 'part'
  $('#motion').hidden = hidden
  if (hidden) return
  $('#motion').classList.toggle('plain', !demo.steering && !demo.end)
  const mag = $('#magnify')
  mag.hidden = !demo.steering
  mag.setAttribute('aria-pressed', options.magnify)
  mag.textContent = options.magnify ? 'Steering ×10' : 'Steering ×1'
  const track = player.tracks[edit] ?? player.tracks[0]
  if (!peaks.has(track)) peaks.set(track, peakIndex(track, demo))
  const grounded = demo.end && !lift(track[peaks.get(track)], demo.end)
  const angle = (s.steer * 180) / Math.PI
  $('#motionValue').textContent =
    (b ? (edit ? 'B · ' : 'A · ') : '') +
    (demo.steering
      ? Math.abs(angle) < 0.005
        ? 'Bars straight'
        : `Bars ${angle < 0 ? 'left' : 'right'} ${Math.abs(angle).toFixed(2)}°`
      : demo.end
        ? (demo.end === 'f' ? 'Front' : 'Rear') +
          (grounded
            ? ' load ' + Math.round(s[demo.end].normal) + ' N'
            : ' lift ' + Math.round(lift(s, demo.end)) + ' mm')
        : 'Fork ' + Math.round(s.f.travel) + ' mm')
  $('#moment').textContent = grounded ? 'No lift, lowest load' : demo.title
}
function seek(i) {
  player.seek(i)
  dirty = true
}
$('#scrub').oninput = (e) => seek(+e.target.value)
$('#prev').onclick = () => seek(player.position - 1)
$('#next').onclick = () => {
  if (!player.course && player.position === player.last) {
    player.review = false
    player.paused = false
    player.fraction = 0
    player.tick(0.010001 / player.rate)
  }
  seek(player.position + 1)
}
$('#pause').onclick = () => {
  if (player.paused) player.play()
  else player.paused = true
  dirty = true
}
let jumps = [],
  jumpKey = []
function showJumps() {
  const track = player.course && !labSession ? (player.tracks[edit] ?? player.tracks[0]) : null
  if (jumpKey[0] === track && jumpKey[1] === screen) return jumps
  jumpKey = [track, screen]
  jumps = track ? moments(player.course, track) : []
  $('#jump').innerHTML = jumps
    .map(({ title, index }) => `<button data-index="${index}">${title}</button>`)
    .join('')
  $('#jumpPick').innerHTML =
    '<option value="">Jump to</option>' +
    jumps.map(({ title, index }) => `<option value="${index}">${title}</option>`).join('')
  $('#jump').hidden = $('#jumpPick').hidden = !jumps.length
  return jumps
}
$('#jump').onclick = (e) => {
  const index = e.target.closest('button')?.dataset.index
  if (index) seek(+index)
}

$('#jumpPick').onchange = (e) => {
  seek(+e.target.value)
  e.target.value = ''
}

// ---- View controls -------------------------------------------------------
$('#inspect').onclick = () =>
  setCamera(inspecting === 'Front tire' ? 'Rear tire' : inspecting ? '3D' : 'Front tire')
all('#views button').forEach((el) => (el.onclick = () => setCamera(el.textContent.trim())))
$('#viewPick').onchange = (e) => setCamera(e.target.value)
function toggle(name, value) {
  options[name] = value
  $(name === 'rider' ? '#riderView' : '#cutaway').setAttribute('aria-pressed', value)
  // The cutaway panel takes room beside the bike.
  if (name === 'cutaway' && screen && hasCanvas()) frameCamera(true)
  dirty = true
}
$('#riderView').onclick = () => toggle('rider', !options.rider)
$('#cutaway').onclick = () => toggle('cutaway', !options.cutaway)
$('#minus').onclick = () => {
  view.zoom(1.16)
  dirty = true
}
$('#plus').onclick = () => {
  view.zoom(1 / 1.16)
  dirty = true
}
$('#expand').onclick = () => {
  const big = document.body.classList.toggle('big')
  $('#expand').innerHTML = icon(big ? 'minimize' : 'maximize') + '<span>Expand</span>'
  $('#expand').title = big ? 'Exit expanded view' : 'Expand view'
  refresh()
  frameCamera(false)
}
// Every screen brings the overlays that suit it, see focus.js. A choice in the menu
// holds everywhere until the rider returns to automatic.
let chosen = {}
const menu = $('#layerMenu')
menu.innerHTML =
  overlays.map((name) => `<label><input type="checkbox">${name}</label>`).join('') +
  '<button id="autoLayers">Automatic</button>'
const crowding = ['Dimensions', 'Weight & balance', 'Rake & trail', 'Friction circles', 'Path & heading', 'Chain & swingarm']
const suited = () => {
  const { layers, ...rest } = focus({ screen, part, group, section, course: player.course || request?.course })
  return { ...rest, layers: lessonRun ? lessonRun.lesson.layers : layers }
}
function shownLayers() {
  const auto = suited().layers
  const shown = Object.fromEntries(overlays.map((name) => [name, chosen[name] ?? auto.includes(name)]))
  // Dimensions already include both.
  if (shown.Dimensions) shown['Rake & trail'] = false
  return shown
}
function chooseLayer(name, on) {
  const before = shownLayers().Suspension
  if (name) chosen[name] = on
  else chosen = {}
  // The suspension cards take room beside the bike.
  if (shownLayers().Suspension !== before) frameCamera(true)
  dirty = true
}
menu.onchange = (e) => chooseLayer(e.target.parentElement.textContent, e.target.checked)
$('#autoLayers').onclick = () => chooseLayer()
$('#dimensions').onclick = () => chooseLayer('Dimensions', !shownLayers().Dimensions)
let menuShows = ''
function showLayerMenu(shown, crowded) {
  const state = JSON.stringify([shown, chosen, crowded])
  if (state === menuShows) return
  menuShows = state
  menu.querySelectorAll('input').forEach((el, i) => {
    el.checked = shown[overlays[i]]
    el.disabled = crowded.includes(overlays[i])
  })
  $('#autoLayers').hidden = !Object.keys(chosen).length
  $('#dimensions').setAttribute('aria-pressed', shown.Dimensions)
}
const popups = [
  ['#layers', '#layerMenu'],
  ['#scene', '#sceneMenu'],
]
function openPopup(open) {
  for (const [button, box] of popups) {
    $(box).hidden = box !== open
    $(button).setAttribute('aria-expanded', box === open)
  }
  // The labels over the bike make room for the menu.
  dirty = true
}
for (const [button, box] of popups) $(button).onclick = () => openPopup($(box).hidden ? box : '')
function closePopups() {
  const open = popups.some(([, box]) => !$(box).hidden)
  if (open) openPopup('')
  return open
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.popup, #layers, #scene')) closePopups()
})
$('#sceneMode').onchange = (e) => {
  options.mode = e.target.value
  dirty = true
}
$('#asphalt').onchange = (e) => {
  options.road = e.target.checked
  dirty = true
}
document.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase()
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
    if ($dialog.open || labSession) return
    e.preventDefault()
    if (key === 'y' || e.shiftKey) timeTravel(future, past)
    else timeTravel(past, future)
  }
  if (e.key === 'Escape') {
    if ($dialog.open || closePopups()) return
    if (document.body.classList.contains('big')) $('#expand').click()
    else if (labSession) exitLesson('lessons')
    else if (screen === 'part') show('ride')
  }
})

// ---- Comparison ----------------------------------------------------------
// B is what is on the bike now. A is the setup it is compared with.
function openComparison() {
  settle()
  if (b) return show('compare')
  const before = player.course && player.previous && baseline.name === a.name ? { ...baseline } : null
  const pending = request
  const course = pending?.course || player.course
  runNote = ''
  b = { ...a }
  edit = 1
  if (before) a = before
  // Both sides ride with the same inputs.
  const shared = rideKeys.some((key) => a[key] !== b[key] && affectsRun(course || 'bump', key))
  for (const key of rideKeys) a[key] = b[key]
  if (player.course) {
    player.tracks = [before ? player.previous : player.tracks[0], player.tracks[0]]
    player.settings = [{ ...a }, { ...b }]
    player.previous = null
  } else goLive(false)
  view.build(a)
  commit()
  show('compare')
  if (course && (shared || pending)) run(course, pending ? pending.keep : true)
}
function closeComparison(side) {
  settle()
  const pending = request
  const lost = !matches(a, b)
  const [kept, other] = side ? [b, a] : [a, b]
  if (player.course) {
    const [ta, tb] = player.tracks
    player.tracks = [side ? tb : ta]
    player.settings = [{ ...kept }]
    player.previous = lost ? (side ? ta : tb) : null
    runNote = lost ? setups.describe(other, kept) : ''
  }
  a = { ...kept }
  baseline = { ...other }
  b = null
  edit = 0
  view.build(a)
  if (!player.course) goLive(false)
  commit()
  if (pending) run(pending.course, pending.keep)
  followComparison()
  fields()
  if (lost) toast(`Comparison closed. Setup ${side ? 'A' : 'B'} was removed.`, true)
}
$('#compare').onclick = openComparison
$('#keepA').onclick = () => closeComparison(0)
$('#keepB').onclick = () => closeComparison(1)
$('#layout').onchange = () => showComparison()
function editSide(i) {
  settle()
  edit = i
  fields()
  commit()
  dirty = true
}
all('#editSetup button').forEach((el, i) => (el.onclick = () => editSide(i)))
for (const el of all('[data-edit]'))
  el.onclick = () => {
    editSide(+el.dataset.edit)
    show('bench')
  }
function copySide(from) {
  settle()
  if (from) a = { ...b }
  else b = { ...a }
  commit(from ? 'Copied B to A' : 'Copied A to B')
  applySetups(request?.course || player.course)
}
$('#copy').onclick = () => copySide(edit)
$('#copyBack').onclick = () => copySide(1)
$('#saveB').onclick = () => {
  editSide(1)
  $('#library').click()
}

// ---- Results -------------------------------------------------------------
const chart = timeline($('#chart'), { onSeek: seek })
// The signal tabs share one row with the playback controls.
$('#layout').before(...chart.head.children)
chart.head.remove()
const edits = {
  onEdit(key, value, done) {
    dragging = !done
    p = edit && b ? b : a
    p[key] = value
    if (key === 'rake' || key === 'offset' || key === 'fr')
      p.trail = (p.fr * Math.sin((p.rake * Math.PI) / 180) - p.offset) / Math.cos((p.rake * Math.PI) / 180)
    if (key === 'trail')
      p.offset = p.fr * Math.sin((p.rake * Math.PI) / 180) - value * Math.cos((p.rake * Math.PI) / 180)
    change(key)
    if (done) settle()
  },
  onAgain: () => run(player.course),
  onCompare: openComparison,
  // Continue with the part that was changed.
  onMore() {
    const next = baseline.name === a.name && setups.changedKeys(baseline, a).map(partOf).find(Boolean)
    openPart(next || part, next && next !== part ? 0 : group)
  },
  onDetails: () => show('bench'),
}
const card = report($('#reportPanel'), edits)
const table = versus($('#versusPanel'), { onDetails: () => $('#details').click() })
const nameOf = (setup) => (matches({ ...setup, ...pick(preset(setup.name)) }, preset(setup.name)) ? 'Preset' : 'Changed setup')
const pick = (from) => Object.fromEntries(rideKeys.map((key) => [key, from[key]]))
function showResults() {
  const { course, tracks, previous } = player
  if (screen === 'result' && course)
    card.update({
      course,
      track: tracks[0],
      previous,
      from: previous ? baseline : null,
      to: a,
      stale,
      busy: !!request,
      canCompare: true,
    })
  if (screen === 'compare') {
    differences($('#differences'), { a, b })
    table.update({
      course,
      a: tracks[0],
      b: tracks[1],
      from: a,
      to: b,
      stale,
      busy: !!request,
    })
  }
}
let chartTime = 0
function showTimeline() {
  if (!['result', 'bench', 'compare'].includes(screen)) return
  const live = !player.course
  // The live trace grows on every frame. Redraw it a few times a second.
  const now = performance.now()
  if (live && !player.paused && now - chartTime < 200) return
  chartTime = now
  const pair = b ? [player.tracks[1], player.tracks[0]] : [player.tracks[0], player.previous]
  chart.update({
    tracks: (live ? pair.map((track) => track?.slice()) : pair).filter(Boolean),
    labels: b ? ['B', 'A'] : ['now', 'before'],
    position: player.position,
    moments: showJumps(),
    stale,
    grid: screen !== 'result',
  })
}
// Summarize the run beside its name in Bench. A comparison shows both setups.
let summarized = []
function showResult() {
  const el = $('#result')
  const shown = !!player.course && !labSession && screen === 'bench'
  el.hidden = !shown
  $('#rebase').hidden = !player.previous || !!labSession || !['bench', 'result'].includes(screen)
  if (!shown) return
  el.classList.toggle('stale', stale)
  const reference = player.tracks[1] ?? player.previous
  const sources = [player.tracks[0], reference, player.course]
  if (sources.every((source, i) => source === summarized[i])) return
  summarized = sources
  const [{ label, cells, change }] = results(player.course, sources.slice(0, 2).filter(Boolean))
  const text = player.tracks[1]
    ? // Phrases such as "Still at 17 km/h" continue the line here.
      cells.map((c, i) => 'AB'[i] + ' ' + c.replace(/^S/, 's')).join(' · ')
    : cells[0] + (change && change !== 'Same' ? ` (${change})` : '')
  el.innerHTML = `<span>${label}</span> <b>${text}</b>`
}
$('#result').onclick = () => $('#details').click()

// ---- Readouts ------------------------------------------------------------
const rideStats = [
  (s) => {
    const total = s.f.normal + s.r.normal
    const front = total ? Math.round((100 * s.f.normal) / total) : 0
    return ['Load front / rear', total ? `${front} / ${100 - front}` : '0 / 0', '%']
  },
  (s) => ['Grip reserve', [s.f, s.r].map(gripText).join(' / '), '%'],
  (s) => ['Ride height', Math.round(s.height), 'mm'],
]
const gripText = (w) => (w.normal < 1 ? 'Lift' : w.use > 1 ? 'Slip' : Math.round((1 - w.use) * 100))
// What to compare beside the suspension cards depends on the test.
const pair = {
  grip: (s) => ['Grip reserve', [s.f, s.r].map(gripText).join(' / '), '%'],
  geometry: (s) => ['Rake / trail', `${s.rake.toFixed(1)}° / ${Math.round(s.trail)}`, 'mm'],
  steering: (s) => ['Steering / lean', `${((s.steer * 180) / Math.PI).toFixed(1)}° / ${Math.round(s.lean)}`, '°'],
}
const sideStats = (course) => [
  ['counter', 'wobble'].includes(course) ? pair.steering : course === 'trail' ? pair.geometry : pair.grip,
]
// Rewrite only text that changed, to keep selections and layout calm.
function writeStats(host, list, s) {
  if (host.children.length !== list.length)
    host.innerHTML = list.map(() => '<div><dt></dt><dd><b></b><small></small></dd></div>').join('')
  list.forEach((read, i) => {
    const row = host.children[i]
    const targets = [row.querySelector('dt'), row.querySelector('b'), row.querySelector('small')]
    read(s).forEach((value, j) => {
      if (targets[j].textContent !== String(value)) targets[j].textContent = value
    })
  })
}
const setText = (selector, value) => {
  const el = $(selector)
  if (el.textContent !== value) el.textContent = value
}
function showReadouts(s) {
  setText('#speedNow', String(Math.round(s.speed * 3.6)))
  if (screen === 'result') {
    const does = [
      Math.abs(s.lean) >= 1 && `${Math.round(Math.abs(s.lean))}° lean`,
      s.p.front >= 1 && `${Math.round(s.p.front)}% front brake`,
      s.p.rear >= 1 && `${Math.round(s.p.rear)}% rear brake`,
      s.p.gas >= 1 && `${Math.round(s.p.gas)}% throttle`,
    ].filter(Boolean)
    setText('#inputsNow', does.slice(0, 2).join(', ') || 'Coasting')
  }
  if (screen === 'compare') {
    all('#sides .side').forEach((el, i) => {
      const [setup, frame] = i ? [b, player.b] : [a, player.a]
      if (!setup || !frame) return
      if (!el.firstChild) el.innerHTML = `<div><p><b>${'AB'[i]}</b><span></span></p><dl></dl></div><div></div>`
      const [head, cards] = el.children
      head.querySelector('span').textContent = nameOf(setup)
      writeStats(head.lastElementChild, sideStats(player.course), frame)
      cards.hidden = !shownLayers().Suspension
      gauges(cards, frame, { frames: player.tracks[i], index: player.position, live: !player.course })
    })
  } else writeStats($('#readouts'), screen === 'part' ? parts[part].stats : rideStats, s)
}
function showTransport() {
  const { paused, finished, position, last, course } = player
  const pause = $('#pause')
  const symbol = finished ? 'rotate-cw' : paused ? 'play' : 'pause'
  if (pause.dataset.symbol !== symbol) {
    pause.dataset.symbol = symbol
    pause.innerHTML = icon(symbol)
    pause.title = finished ? 'Replay' : paused ? 'Resume simulation' : 'Pause simulation'
    refresh()
  }
  const scrub = $('#scrub')
  scrub.max = last
  scrub.value = position
  scrub.style.setProperty('--to', (last ? position / last : 0) * 100 + '%')
  setText(
    '#clock',
    course || player.review
      ? ((position - last * (course ? 0 : 1)) * 0.01).toFixed(2) + ' s'
      : paused
        ? 'Paused'
        : 'Live',
  )
  $('#returnLive').hidden = !!labSession || (!course && !player.review)
}
// During a replay the sliders follow the recorded rider.
function showRecordedInputs(s) {
  const host = $('#controls')
  if (!['inputs', 'stability'].includes(section) || labSession || screen === 'part') return
  const show = (!!player.course || player.review) && !stale
  if (!show && !host.classList.contains('playback')) return
  host.classList.toggle('playback', show)
  host.querySelector('h3 span').textContent = show && section === 'inputs' ? 'Recorded inputs' : sections[section].title
  for (const key of ['manual', 'crashes']) if ($('#' + key)) $('#' + key).checked = !!(show ? s.p[key] : p[key])
  for (const key of ['speed', 'lean', 'front', 'rear', 'gas', 'steer', 'barTorque']) {
    const el = $('#' + key)
    if (!el) continue
    if (['lean', 'steer'].includes(key)) el.disabled = !!(show ? s.p.manual : p.manual)
    el.value = show ? s.p[key] : p[key]
    updateSlider(el)
  }
}
function stats(s) {
  showResult()
  showReadouts(s)
  showTransport()
  showRecordedInputs(s)
  showResults()
  showTimeline()
  if (updateLesson) updateLesson(player.position)
  if (analysis && $dialog.open)
    telemetry($('#content'), {
      a: player.a,
      b: player.b,
      frames: player.tracks[0],
      other: player.tracks[1],
      previous: player.previous,
      index: player.position,
      seek,
      rerun: () => {
        if (labSession) {
          player.seek(0)
          player.play()
          dirty = true
        } else run(player.course || $('#scenario').value)
      },
      course: player.course,
      next: $('#scenario').value,
      finished: player.finished,
      change: runNote,
      reference: labSession ? 'Other setup' : 'Previous',
      busy: !!request,
    })
}

// ---- Drawing -------------------------------------------------------------
$('#callouts').innerHTML = Object.entries(parts)
  .filter(([, { anchor }]) => anchor)
  .map(([id, { title }]) => `<button data-part="${id}"><b>${title}</b><span></span></button>`)
  .join('')
$('#callouts').onclick = (e) => {
  const id = e.target.closest('[data-part]')?.dataset.part
  if (id) openPart(id)
}
// Place the part labels around the bike. Returns their leader lines.
function callouts({ points, project, W, H }, s, place) {
  const host = $('#callouts')
  host.hidden = screen !== 'ride' || small.matches || !!sim.crash
  if (host.hidden) return ''
  const area = insets()
  const middle = (project(points.front)[0] + project(points.rear)[0]) / 2
  const forward = project(points.front)[0] >= project(points.rear)[0] ? 1 : -1
  const columns = { '-1': [], 1: [] }
  for (const el of host.children) {
    const { anchor, side, rise, note } = parts[el.dataset.part]
    let point = points[anchor]
    // Point at the tread rather than the axle.
    if (anchor === 'front' || anchor === 'rear') {
      point = point.clone()
      point.x += side * 240
      point.y -= 190
    }
    const [x, y] = project(point)
    const text = note(s)
    if (el.lastChild.textContent !== text) el.lastChild.textContent = text
    const toward = side * forward
    const edge = middle + toward * Math.max(W * 0.2, 300)
    columns[toward].push({
      el,
      x,
      y,
      toward,
      tx: toward > 0 ? Math.max(x + 90, edge) : Math.min(x - 90, edge),
      ty: y - rise * H,
    })
  }
  let svg = ''
  for (const list of Object.values(columns)) {
    list.sort((l, r) => l.ty - r.ty)
    let floor = area.top + 34
    for (const label of list) {
      const { el, x, y, toward } = label
      const width = el.offsetWidth || 120
      const wanted = Math.max(floor, Math.min(label.ty, H - area.bottom - 60))
      floor = wanted + 58
      const spot = place(el.dataset.part, toward > 0 ? label.tx + 10 : label.tx - 10 - width, wanted - 22, width, 42, 8)
      const tx = toward > 0 ? spot.x - 10 : spot.x + width + 10,
        ty = spot.y + 22
      svg += `<path d="M${x} ${y}L${tx} ${ty}" stroke="#fff" stroke-opacity=".5"/><circle cx="${x}" cy="${y}" r="10" fill="#fff" fill-opacity=".18"/><circle cx="${x}" cy="${y}" r="4.5" fill="#fff"/>`
      el.style.transform = `translate(${spot.x}px, ${spot.y}px)`
      el.classList.toggle('left', toward < 0)
    }
  }
  return svg
}
let previousOverlay = '',
  previousChartTime = -Infinity
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.max(0, Math.min(0.15, (now - last) * 0.001))
  last = now
  if (($dialog.open && $('#userGuide')) || !hasCanvas()) return
  if (player.paused && !dirty) return
  const refreshCharts = dirty
  dirty = false
  player.tick(dt)
  if (analysis && $dialog.open) {
    if (!refreshCharts && !player.paused && !player.finished && now - previousChartTime < 80) return
    previousChartTime = now
  }
  sim = player.a
  if (!$dialog.open) draw()
  stats((edit && player.b) || sim)
}
// A paused live scene can preview geometry and terrain edits without
// rewriting the recorded inputs or advancing the suspension.
// While a repeat run is on its way, show the edit on the old recording.
function preview(frame, settings) {
  if (!frame || !settings) return frame
  if (stale && player.course && !labSession) {
    const recorded = Object.fromEntries(rideKeys.filter((k) => k !== 'road').map((k) => [k, frame.p[k]]))
    return { ...frame, p: { ...settings, ...recorded } }
  }
  return player.paused && !player.review ? { ...frame, p: settings } : frame
}
const cutawayOpen = () => options.cutaway || (screen === 'part' && !!suited().inside)
let cutEnd = 'f'
function showCutaway(both) {
  const open = cutawayOpen()
  document.body.classList.toggle('cut-open', open)
  const pairs = open && both && screen === 'compare' && !inspecting
  $('#sectionView').hidden = !open
  $('#sectionViewB').hidden = !pairs
  if (!open) return
  // A part shows its own damper. Elsewhere the panel offers both.
  const gauge = screen === 'part' && parts[part].gauge
  const view = {
    slim: !!pairs && !small.matches,
    end: gauge || cutEnd,
    onEnd: gauge
      ? undefined
      : (end) => {
          cutEnd = end
          dirty = true
        },
  }
  internals($('#sectionView'), pairs ? sim : (edit && player.b) || sim, view)
  if (pairs) internals($('#sectionViewB'), player.b, view)
}
function showGauges(shown) {
  const host = $('#gauges')
  host.hidden = !shown.Suspension || screen === 'compare' || !!inspecting
  if (host.hidden) return
  const i = edit && player.b ? 1 : 0
  gauges(host, player.b && i ? player.b : sim, {
    frames: player.tracks[i],
    index: player.position,
    live: !player.course,
    show: suited().ends,
    side: player.b ? 'AB'[i] : '',
  })
}
// Everything that lies over the picture, in its coordinates.
const panels =
  '#hud > :not(#gauges), .sg, #viewTools, .popup, #compare, .cut, #readouts > div, .side > *, #strip, #setupPanel, #testbar, #parts, #reportPanel, #lesson, .brand, #screens, header > button'
const labelSpots = [new Map(), new Map()]
function panelRects() {
  const origin = $('#viewport').getBoundingClientRect()
  const rects = []
  for (const el of all(panels)) {
    const { left, top, right, bottom } = el.getBoundingClientRect()
    if (right > left && bottom > top)
      rects.push({ left: left - origin.left, top: top - origin.top, right: right - origin.left, bottom: bottom - origin.top })
  }
  return rects
}
function draw() {
  const both = sideBySide() && player.b
  const active = !both && edit && player.b ? player.b : sim
  showMotion((edit && player.b) || sim)
  const magnify = options.magnify && !inspecting
  const scene = view.render(
    visualPose(preview(active, active === sim ? a : b), magnify),
    both ? visualPose(preview(player.b, b), magnify) : null,
    { ...options, cutaway: cutawayOpen(), rider: options.rider || (screen === 'part' && !!parts[part].rider) },
  )
  const shown = shownLayers()
  // Two bikes side by side on a phone have no room for the large drawings.
  const crowded = both && scene.W < 300 ? crowding : []
  for (const name of crowded) shown[name] = false
  showLayerMenu(shown, crowded)
  showCutaway(both)
  showGauges(shown)
  $('#sides').hidden = screen !== 'compare' || !both || !!inspecting
  const covers = panelRects()
  const { grip } = suited()
  // On these screens the top bar and the recording lie over the picture.
  const over = !small.matches && ['ride', 'part', 'result', 'lesson'].includes(screen) && !document.body.classList.contains('big')
  const describe = (side) => ({
    layers: shown,
    side,
    inspecting,
    frames: player.tracks[side === 'B' ? 1 : 0],
    focus: lessonRun?.lesson.focus,
    place: labelRoom(
      { left: 6, top: over ? 76 : 6, right: scene.W - 6, bottom: scene.H - (over ? insets().bottom : 6) },
      side === 'B' ? covers.map((r) => ({ ...r, left: r.left - scene.W, right: r.right - scene.W })) : covers,
      labelSpots[side === 'B' ? 1 : 0],
    ),
    grip,
    // This screen names the tire and shows the same values beside it.
    quiet: screen === 'part',
    // Compare names the bikes in its panels.
    badge: both && screen !== 'compare' ? side : '',
    // A close-up is too near for the scale beside the wheel.
    rulers: screen === 'part' ? [] : ['f', 'r'],
  })
  const first = describe(both ? 'A' : '')
  // Callouts are buttons, so they get the first pick of the free places.
  let svg = callouts(scene, active, first.place)
  svg += diagram(scene, active, first)
  if (scene.b)
    svg +=
      `<line x1="${scene.W}" x2="${scene.W}" y1="0" y2="${scene.H}" stroke="#ffffff30"/>` +
      `<g transform="translate(${scene.W},0)">${diagram(scene.b, player.b, describe('B'))}</g>`
  if (svg !== previousOverlay) {
    $('#overlay').innerHTML = svg
    previousOverlay = svg
  }
}

// ---- Dialogs and pages ---------------------------------------------------
function open(title, html = '') {
  $('.dialogHead strong').textContent = title
  $('#content').innerHTML = html
  $dialog.showModal()
  $dialog.scrollTop = 0
}
$dialog.onclose = () => {
  analysis = false
  dirty = true
}
$('#close').onclick = () => $dialog.close()
$dialog.onclick = (e) => {
  if (e.target === $dialog) $dialog.close()
}
$('#details').onclick = () => {
  analysis = true
  open('Telemetry and diagnosis')
  dirty = true
}
$('#library').onclick = () => {
  open('Saved setups')
  showLibrary($('#content'), { a, b, edit, scenario: $('#scenario').value }, (name, restored) => {
    settle()
    const course = restored.name === a.name ? request?.course || player.course : ''
    if (restored.name !== a.name) baseline = { ...restored }
    if (edit) b = restored
    else a = restored
    if (b) for (const k of rideKeys) a[k] = b[k] = restored[k]
    $('#bike').value = a.name
    commit('Loaded ' + name)
    applySetups(course)
    leaveResult()
    $dialog.close()
    if (!hasCanvas()) toast('Loaded ' + name + '.')
  })
}
$('#guide').onclick = () => {
  open('User guide')
  showGuide($('#content'))
  refresh()
}
const tiles = gallery($('#gallery'), {
  onSelect(id) {
    $('#scenario').value = id
    $('#scenario').onchange()
    drawGallery()
  },
})
const heading = document.createElement('h1')
heading.textContent = 'What do you want to test?'
tiles.head.prepend(heading)
function drawGallery() {
  const id = $('#scenario').value
  const [title, speed, seconds, note] = scenarios[id]
  tiles.update({ current: id, busy: !!request })
  $('#testInfo b').textContent = title
  $('#testInfo span').textContent =
    (speed ? `Starts at ${speed} km/h and lasts ${seconds} s. ` : 'Uses your rider inputs. ') + note
}

// ---- Lessons -------------------------------------------------------------
let lessonRun = null,
  lessonToken = 0,
  updateLesson = null
function drawLessons() {
  if ($('#catalog')) return
  $('#lessonsPage').innerHTML = catalog()
  for (const btn of all('[data-lesson]')) btn.onclick = () => startLesson(+btn.dataset.lesson)
  refresh()
}
// Prepare both recordings before leaving the current ride.
async function startLesson(index) {
  const token = ++lessonToken
  const button = screen === 'lessons' ? $(`[data-lesson="${index}"]`) : $('#lesson .ls-next')
  button?.setAttribute('aria-busy', true)
  let prepared
  try {
    prepared = await experiment(index, () => token === lessonToken)
  } catch (error) {
    console.error(error)
    if (token === lessonToken) toast('The lesson could not be prepared. Try again.')
  }
  button?.removeAttribute('aria-busy')
  if (!prepared || token !== lessonToken) return
  if (!labSession) {
    dragging = false
    settle()
    labSession = { request, stale, a, b, edit, player, options: { ...options }, chosen }
  }
  setRequest(null)
  stale = false
  $('#toast').hidden = true
  lessonRun = prepared
  const { lesson } = lessonRun
  $('#lesson').hidden = false
  edit = 0
  b = null
  toggle('cutaway', false)
  toggle('rider', !!lesson.rider)
  chosen = {}
  $('#rate').value = String(lesson.speed)
  selectPass(0, true)
  view.build(a)
  show('lesson')
  setCamera(lesson.camera, false)
  if (small.matches) window.scrollTo(0, 0)
}
function selectPass(i, replay) {
  const { tracks, setups, lesson } = lessonRun
  const position = player.position
  a = p = setups[i]
  player = new Player(a)
  player.tracks = [tracks[i]]
  player.previous = tracks[1 - i]
  player.course = lesson.course
  player.review = true
  player.rate = +$('#rate').value
  if (!replay) player.seek(position)
  const panel = $('#lesson')
  const scroll = panel.querySelector('.ls-body')?.scrollTop || 0
  const focused = [...panel.querySelectorAll('button')].indexOf(document.activeElement)
  updateLesson = showLesson(panel, lessonRun, i, {
    seek,
    select: selectPass,
    leave: () => exitLesson(lastView),
    list: () => exitLesson('lessons'),
    start: startLesson,
  })
  if (!replay) panel.querySelector('.ls-body').scrollTop = scroll
  // The panel is rebuilt, so return keyboard focus to the same button.
  if (focused >= 0) panel.querySelectorAll('button')[focused]?.focus({ preventScroll: true })
  dirty = true
}
// Restore the ride and setups from before the lesson.
function exitLesson(next) {
  if (!labSession) return
  lessonToken++
  const { request: pending } = labSession
  chosen = labSession.chosen
  ;({ a, b, player, edit, stale } = labSession)
  Object.assign(options, labSession.options)
  toggle('rider', options.rider)
  toggle('cutaway', options.cutaway)
  $('#sceneMode').value = options.mode
  $('#rate').value = String(player.rate)
  labSession = lessonRun = updateLesson = null
  $('#lesson').replaceChildren()
  $('#lesson').hidden = true
  view.build(a)
  if (pending) run(pending.course, pending.keep)
  if (next) show(next)
}

// ---- Start ---------------------------------------------------------------
function openSession(session) {
  ;({ a, b, edit } = session)
  baseline = { ...a }
  $('#bike').value = a.name
  if (scenarios[session.scenario]) $('#scenario').value = session.scenario
  $('#scenario').title = scenarios[$('#scenario').value][3]
  rebuild()
  if (screen) followComparison()
}
// Shared links carry their settings after the # sign, which browsers keep local.
function openLink() {
  if (!location.hash.startsWith('#s=')) return
  const session = setups.decodeLink(location.hash.slice(3))
  try {
    history.replaceState(null, '', location.pathname + location.search)
  } catch {
    location.hash = ''
  }
  if (!session) return toast('This setup link is incomplete or damaged.')
  if ($dialog.open) $dialog.close()
  if (labSession) exitLesson()
  settle()
  openSession(session)
  show(b ? 'compare' : 'ride')
  if (commit('Opened a shared setup')) toast('Opened a shared setup.', true)
}
let stored = null
try {
  stored = setups.unpackSession(JSON.parse(localStorage.getItem(sessionKey)))
} catch {}
openSession(stored ?? { a, b, edit, scenario: 'trail' })
// Changes since the preset are the "before" of the first test.
if (stored && !b) baseline = preset(a.name)
committed = capture()
refresh()
show('ride')
if (stored && (b || !matches(a, preset(a.name)))) showHistory('Restored your last session')
openLink()
window.addEventListener('hashchange', openLink)
requestAnimationFrame(frame)
