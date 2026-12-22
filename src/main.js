import './theme.css'
import './style.css'
import {
  createIcons,
  Motorbike,
  ChevronDown,
  RotateCcw,
  CircleHelp,
  Box,
  Layers,
  Mouse,
  Minus,
  Plus,
  Maximize,
  Minimize,
  SlidersHorizontal,
  Settings2,
  DraftingCompass,
  Activity,
  Pause,
  Play,
  ArrowUpRight,
  X,
  Gauge,
  CircleGauge,
  Disc3,
  Axis3d,
  Columns2,
  Bookmark,
  Copy,
  Flag,
  UserRound,
  ScanLine,
  StepBack,
  StepForward,
  Focus,
  RotateCw,
  GraduationCap,
  Sun,
  Undo2,
  Redo2,
} from 'lucide'
const icons = {
  Motorbike,
  ChevronDown,
  RotateCcw,
  CircleHelp,
  Box,
  Layers,
  Mouse,
  Minus,
  Plus,
  Maximize,
  Minimize,
  SlidersHorizontal,
  Settings2,
  DraftingCompass,
  Activity,
  Pause,
  Play,
  ArrowUpRight,
  X,
  Gauge,
  CircleGauge,
  Disc3,
  Axis3d,
  Columns2,
  Bookmark,
  Copy,
  Flag,
  UserRound,
  ScanLine,
  StepBack,
  StepForward,
  Focus,
  RotateCw,
  GraduationCap,
  Sun,
  Undo2,
  Redo2,
}
import { preset, bikes, surfaces, clamp } from './physics.js'
import { createView } from './view.js'
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)]
const icon = (name) => '<i data-lucide="' + name + '"></i>'
const refresh = () => createIcons({ icons })
import { Player, affectsRun, plan, rideKeys } from './playback.js'
import { compute } from './compute.js'
import * as setups from './setup.js'
import { results } from './results.js'
import { scenarios } from './runs.js'
import { tuning } from './tuning.js'
import { telemetry } from './telemetry.js'
import './lab.css'
import { demos, lift, peakIndex, visualPose } from './motion.js'
import { catalog, experiment, showLesson } from './classroom.js'
import { showGuide } from './guide.js'
import { internals } from './internals.js'
const $dialog = $('dialog')
const options = { magnify: true, mode: 'studio', layout: 'single', rider: false, cutaway: false, road: false }
let a = preset('Supersport'),
  b = null,
  edit = 0,
  p = a,
  tab = 0,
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
await document.fonts.load('900 24px Orbitron')
const view = createView(
  $('#viewport'),
  () => activate('#views', 0),
  () => {
    dirty = true
  },
)
function activate(id, index) {
  all(id + ' button').forEach((el, i) => el.classList.toggle('active', i === index))
}
function slider(key, label, max, unit, min = 0, step = 1, symbol = '') {
  return `<div class="field"><div><label for="${key}">${symbol ? icon(symbol) : ''}${label}</label><output for="${key}"></output></div>
    <input type="range" id="${key}" min="${min}" max="${max}" step="${step}" value="${p[key]}" data-unit="${unit}"></div>`
}
function section(title, reset = false) {
  return (
    '<h3>' +
    title +
    (reset ? '<button title="Reset these controls" id="revert">' + icon('rotate-ccw') + '</button>' : '') +
    '</h3>'
  )
}
function updateSlider(el) {
  const t = ((el.value - el.min) / (el.max - el.min)) * 100
  const center = el.min < 0 ? 50 : 0
  el.style.setProperty('--from', Math.min(t, center) + '%')
  el.style.setProperty('--to', Math.max(t, center) + '%')
  el.previousElementSibling.querySelector('output').innerHTML =
    el.value + '<span>' + el.dataset.unit + '</span>'
}
function fields() {
  p = edit ? b : a
  activate('#editSetup', edit)
  const host = $('#controls')
  host.className = 'tab' + tab
  host.scrollTop = 0
  if (tab > 0) {
    tuning(host, p, tab, change)
    return
  }
  host.innerHTML =
    section('Rider inputs', true) +
    slider('speed', 'Entry speed', 250, 'km/h', 0, 1, 'gauge') +
    slider('gas', 'Throttle', 100, '%', 0, 1, 'circle-gauge') +
    slider('front', 'Front brake', 100, '%', 0, 1, 'disc-3') +
    slider('rear', 'Rear brake', 100, '%', 0, 1, 'disc-3') +
    slider('lean', 'Lean angle', 60, '°', -60, 1, 'axis-3d') +
    '<div class="ends"><span>Left</span><span>Upright</span><span>Right</span></div>' +
    '<div class="surface"><label for="road">Road surface</label><div class="select"><div id="sample"></div><select id="road">' +
    surfaces.map(([name], i) => '<option value="' + i + '">' + name + '</option>').join('') +
    '</select>' +
    icon('chevron-down') +
    '</div></div>'
  host.insertAdjacentHTML(
    'beforeend',
    `<details class="more"><summary>More ride settings</summary>
  <label><input id="hold" type="checkbox" ${p.hold ? 'checked' : ''}>Hold entry speed</label>
  ${slider('steer', 'Steering trim', 8, '°', -8, 0.1)}
  ${slider('bump', 'Bump height', 120, 'mm', 10)}
  <label><input id="asphalt" type="checkbox" ${options.road ? 'checked' : ''}>Textured road</label>
  </details>
  <details class="more"><summary>Steering & stability</summary>
  <label><input id="manual" type="checkbox" ${p.manual ? 'checked' : ''}>Manual bar torque</label>
  <p>Manual turns off the balance aid. Lean target and steering trim apply only with assistance. Double-click torque to release.</p>
  ${slider('barTorque', 'Bar torque', 25, 'N·m', -25, 0.5)}
  ${slider('damper', 'Steering damper', 15, 'N·m·s/rad', 0, 0.5)}
  ${slider('rigidity', 'Frame stiffness', 180, '%', 40)}
  <label><input id="crashes" type="checkbox" ${p.crashes ? 'checked' : ''}>Simulate loss of control</label>
  <p>On impact, reset the ride to try again. This is a simplified crash model.</p>
  </details>`,
  )
  const road = $('#road')
  road.value = p.road
  function swatch() {
    $('#sample').style.backgroundColor = ['#434448', '#242d3b', '#918d83', '#966544', '#baa687'][p.road]
  }
  swatch()
  road.onchange = () => {
    p.road = +road.value
    swatch()
    change('road')
  }
  $('#hold').onchange = (e) => {
    p.hold = e.target.checked
    change('hold')
  }
  function steeringMode() {
    $('#lean').disabled = $('#steer').disabled = p.manual
  }
  steeringMode()
  for (const id of ['manual', 'crashes']) {
    $('#' + id).onchange = (e) => {
      p[id] = e.target.checked
      steeringMode()
      change(id)
    }
  }
  $('#asphalt').onchange = (e) => {
    options.road = e.target.checked
    dirty = true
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
    for (const key of rideKeys) {
      a[key] = initial[key]
      if (b) b[key] = initial[key]
    }
    fields()
    goLive()
    settle()
  }
  refresh()
}
// A run is calculated in the background. `request` is the one in progress and
// `stale` marks a recording that no longer matches the edited settings.
let archived = null,
  request = null,
  stale = false,
  runNote = ''
function setRequest(next) {
  request = next
  $('#runScenario').setAttribute('aria-busy', !!next)
  dirty = true
}
function goLive(resume = true) {
  if (player.course) archived = { id: player.course, track: player.tracks[0], settings: player.settings }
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
  if (['rake', 'offset', 'trail'].includes(key)) enableLayer('Rake & trail')
  if (['bias', 'cg'].includes(key)) enableLayer('Weight & balance')
  if (['tuck', 'shift', 'hang'].includes(key)) toggle('rider', true)
  const course = request?.course || player.course
  if (course && affectsRun(course, key)) stale = true
  else if (request && !player.course) {
    // The coming run scripts this input. Leave it to finish.
  } else if (player.review || player.a.crash || player.b?.crash || ['fr', 'rr', 'hold'].includes(key)) goLive()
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
function showComparison() {
  options.layout = b ? $('#layout').value : 'single'
  $('#compare').setAttribute('aria-pressed', !!b)
  $('.comparison').hidden = !b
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
  showComparison()
  const sameBikes = a.name === old.a.name && !b === !old.b
  applySetups(sameBikes ? course : '')
  if (!sameBikes && course && a.name === old.a.name) run(course)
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
  archived = null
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
  if (b) b = { ...a }
  edit = 0
  rebuild()
  setCamera('3D')
  const text = (before.a.name === a.name ? 'Reset to ' : 'Changed bike to ') + a.name
  if (commit(text) && tuned) toast(text + '. Your previous setup was replaced.', true)
}
$('#bike').onchange = reset
$('#reset').onclick = () => {
  Object.keys(layers).forEach((key, i) => {
    layers[key] = i === 0
    menu.querySelectorAll('input')[i].checked = i === 0
  })
  rateChosen = false
  $('#rate').value = '1'
  $('#scenario').value = 'bump'
  options.mode = $('#sceneMode').value = 'studio'
  options.magnify = true
  options.road = false
  toggle('rider', false)
  toggle('cutaway', false)
  reset()
}
$('#scenario').innerHTML = Object.entries(scenarios)
  .map(([id, [label]]) => '<option value="' + id + '">' + label + '</option>')
  .join('')
$('#scenario').onchange = () => {
  $('#scenario').title = scenarios[$('#scenario').value][3]
  if (committed) saveSession()
}
$('#scenario').onchange()
$('#rate').innerHTML = [0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 1.5, 2]
  .map((n) => '<option value="' + n + '">' + n + '×</option>')
  .join('')
$('#rate').value = '1'
let rateChosen = false
$('#rate').onchange = () => {
  if (!labSession) rateChosen = true
  player.rate = +$('#rate').value
}
// With `keep`, repeat the scenario from the current position after an edit.
async function run(course, keep = false) {
  if (!labSession) commit()
  clearTimeout(settling)
  const current = { course, keep }
  setRequest(current)
  const jobs = plan(a, b, course)
  let tracks
  try {
    tracks = await compute(jobs, () => request === current)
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
  stale = false
  const wasLive = !player.course
  const { position, paused, finished } = player
  const before =
    player.course === course ? player.settings : wasLive && archived?.id === course ? archived.settings : []
  const changes = jobs.map(({ settings }, i) => before[i] && setups.describe(before[i], settings))
  runNote = changes[edit] || changes.find(Boolean) || ''
  player.load(jobs, tracks)
  if (wasLive && archived?.id === course) player.previous = archived.track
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
  if (demo && (wasLive || !inspecting)) setCamera(demo.camera)
  if (!rateChosen) $('#rate').value = String(demo?.rate ?? (course === 'bump' ? 0.2 : 1))
  player.rate = +$('#rate').value
}
$('#magnify').onclick = () => {
  options.magnify = !options.magnify
  dirty = true
}
$('#moment').onclick = () => {
  const demo = demos[player.course]
  if (demo) seek(peakIndex(player.tracks[edit], demo))
}
function showMotion(s) {
  const demo = demos[player.course]
  $('#motion').hidden = !demo || !!inspecting || options.cutaway
  if (!demo) return
  const mag = $('#magnify')
  mag.hidden = !demo.steering
  mag.setAttribute('aria-pressed', options.magnify)
  mag.textContent = options.magnify ? 'Steering ×10' : 'Steering ×1'
  const track = player.tracks[edit]
  const grounded = demo.end && !lift(track[peakIndex(track, demo)], demo.end)
  const angle = (s.steer * 180) / Math.PI
  $('#motionValue').textContent =
    (b ? (edit ? 'B · ' : 'A · ') : '') +
    (demo.steering
      ? Math.abs(angle) < 0.005
        ? 'Straight'
        : (angle < 0 ? 'Left ' : 'Right ') + Math.abs(angle).toFixed(2) + '°'
      : demo.end
        ? (demo.end === 'f' ? 'Front' : 'Rear') +
          (grounded
            ? ' load ' + Math.round(s[demo.end].normal) + ' N'
            : ' lift ' + Math.round(lift(s, demo.end)) + ' mm')
        : 'Fork ' + Math.round(s.f.travel) + ' mm')
  $('#moment').textContent = (grounded ? 'No lift · Min load' : demo.title) + ' ↦'
}
$('#runScenario').onclick = () => run($('#scenario').value)
$('#returnLive').onclick = () => goLive()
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
function setCamera(name) {
  inspecting = name.endsWith('tire') ? name : ''
  $('#inspect').setAttribute('aria-pressed', !!inspecting)
  $('#inspect').title =
    inspecting === 'Front tire' ? 'Inspect rear tire' : inspecting ? 'Return to 3D' : 'Inspect front tire'
  view.setView(name)
  activate('#views', ['3D', 'Side', 'Front', 'Rear'].indexOf(name))
  dirty = true
}
$('#inspect').onclick = () =>
  setCamera(inspecting === 'Front tire' ? 'Rear tire' : inspecting ? '3D' : 'Front tire')
all('#views button').forEach((el) => (el.onclick = () => setCamera(el.textContent.trim())))
all('#tabs button').forEach(
  (el, i) =>
    (el.onclick = () => {
      tab = i
      activate('#tabs', tab)
      fields()
    }),
)
function toggle(name, value) {
  options[name] = value
  $(name === 'rider' ? '#riderView' : '#cutaway').setAttribute('aria-pressed', value)
  dirty = true
}
$('#riderView').onclick = () => toggle('rider', !options.rider)
$('#cutaway').onclick = () => toggle('cutaway', !options.cutaway)
$('#compare').onclick = () => {
  settle()
  const lost = b && !matches(a, b)
  b = b ? null : { ...a }
  edit = b ? 1 : 0
  showComparison()
  view.rebuildB()
  fields()
  if (player.course) {
    // B starts as a copy of A, so both sides can share the recording.
    player.tracks = player.tracks.slice(0, 1)
    player.settings = player.settings.slice(0, 1)
    if (b) {
      player.tracks.push(player.tracks[0])
      player.settings.push(player.settings[0])
    }
    if (request) run(request.course, request.keep)
    dirty = true
  } else {
    const pending = request
    goLive(false)
    if (pending) run(pending.course)
  }
  commit()
  if (lost) toast('Comparison closed. Setup B was removed.', true)
}
$('#layout').onchange = (e) => {
  options.layout = e.target.value
  dirty = true
}
all('#editSetup button').forEach(
  (el, i) =>
    (el.onclick = () => {
      settle()
      edit = i
      fields()
      commit()
      dirty = true
    }),
)
$('#copy').onclick = () => {
  settle()
  if (edit) a = { ...b }
  else b = { ...a }
  commit(edit ? 'Copied B to A' : 'Copied A to B')
  applySetups(request?.course || player.course)
}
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
  $('#expand').innerHTML = icon(big ? 'minimize' : 'maximize')
  $('#expand').title = big ? 'Exit expanded view' : 'Expand view'
  refresh()
}
const layers = {
  'Suspension travel': true,
  'Tire contact patches': false,
  'Friction circles': false,
  'Weight & balance': false,
  'Rake & trail': false,
  'Lean angle': false,
  'Force vectors': false,
  'Path & heading': false,
}
const menu = $('#layerMenu')
function enableLayer(name) {
  menu.querySelectorAll('input')[Object.keys(layers).indexOf(name)].checked = true
  layers[name] = true
}
Object.keys(layers).forEach((name) => {
  const label = document.createElement('label')
  label.innerHTML = '<input type="checkbox" ' + (layers[name] ? 'checked' : '') + '>' + name
  label.firstChild.onchange = (e) => {
    layers[name] = e.target.checked
    dirty = true
  }
  menu.append(label)
})
$('#layers').onclick = () => {
  menu.hidden = !menu.hidden
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('#layerMenu,#layers')) menu.hidden = true
})
document.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase()
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
    if ($dialog.open || labSession) return
    e.preventDefault()
    if (key === 'y' || e.shiftKey) timeTravel(future, past)
    else timeTravel(past, future)
  }
  if (e.key === 'Escape') {
    if ($('dialog').open) return
    if (!menu.hidden) menu.hidden = true
    else if (document.body.classList.contains('big')) $('#expand').click()
    else if (labSession) exitLesson()
  }
})
$('#gauges').innerHTML = ['Front', 'Rear']
  .map(
    (name) => `<div><svg viewBox="0 0 70 42">
 <path d="M5 36a30 30 0 0 1 60 0" pathLength="100"/>
 <path d="M5 36a30 30 0 0 1 60 0" pathLength="100" class="meter"/>
 <text x="35" y="35" text-anchor="middle"></text></svg>${name}</div>`,
  )
  .join('')
const meters = all('.meter'),
  gaugeText = all('#gauges text')
// Summarize the run beside its name. A comparison shows both setups.
let summarized = []
function showResult() {
  const el = $('#result')
  const shown = !!player.course && !labSession
  el.hidden = !shown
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
function stats(sim) {
  showResult()
  const { f, r } = sim
  const front = f.normal + r.normal > 0 ? Math.round((100 * f.normal) / (f.normal + r.normal)) : 0
  $('#fw').textContent = front + '%'
  $('#rw').textContent = (f.normal + r.normal > 0 ? 100 - front : 0) + '%'
  $('#frontBar').style.width = front + '%'
  $('#live-height').textContent = Math.round(sim.height)
  $('#live-rake').textContent = sim.rake.toFixed(1)
  $('#live-trail').textContent = Math.round(sim.trail)
  ;[f, r].forEach((w, i) => {
    const pct = w.normal < 1 ? 0 : Math.max(0, Math.round((1 - w.use) * 100))
    meters[i].style.strokeDasharray = pct + ' 100'
    gaugeText[i].textContent = w.normal < 1 ? 'Lift' : w.use > 1 ? 'Slip' : pct + '%'
    gaugeText[i].style.fill = w.use > 1 ? '#de3214' : 'currentColor'
  })
  const { paused, finished, position, last, course } = player
  if (updateLesson) updateLesson(position)
  if (tab === 0 && !labSession) {
    const show = (!!course || player.review) && !stale
    const host = $('#controls')
    if (show || host.classList.contains('playback')) {
      host.classList.toggle('playback', show)
      host.querySelector('h3').firstChild.nodeValue = show ? 'Recorded inputs' : 'Rider inputs'
      for (const key of ['manual', 'crashes']) {
        $('#' + key).checked = !!(show ? sim.p[key] : p[key])
      }
      $('#lean').disabled = $('#steer').disabled = $('#manual').checked
      for (const key of ['speed', 'lean', 'front', 'rear', 'gas', 'steer', 'barTorque']) {
        const el = $('#' + key)
        el.value = show ? sim.p[key] : p[key]
        updateSlider(el)
      }
    }
  }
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
  $('#clock').textContent =
    course || player.review
      ? ((position - last * (course ? 0 : 1)) * 0.01).toFixed(2) + ' s'
      : paused
        ? 'Paused'
        : 'Live'
  $('#returnLive').hidden = !course && !player.review
  $('.live').classList.toggle('paused', paused)
  $('.teleTitle strong').textContent =
    (b ? (edit ? 'B · ' : 'A · ') : '') + (course ? scenarios[course][0] : 'Live telemetry')
  $('#speedNow').textContent = Math.round(sim.speed * 3.6) + ' km/h'
  if (analysis && $dialog.open)
    telemetry($('#content'), {
      a: player.a,
      b: player.b,
      frames: player.tracks[0],
      other: player.tracks[1],
      previous: player.previous,
      index: position,
      seek,
      rerun: () => {
        if (labSession) {
          player.seek(0)
          player.play()
          dirty = true
        } else run(course || $('#scenario').value)
      },
      course,
      finished,
      change: runNote,
      reference: labSession ? 'Other setup' : 'Previous',
      busy: !!request,
    })
}
let previousOverlay = '',
  headingY = 87
// Place the travel headings below the motion controls when they would collide.
function placeHeading(center, width) {
  const motion = $('#motion')
  const inset = $('#stage').getBoundingClientRect().left - $('#viewport').getBoundingClientRect().left
  headingY = !motion.hidden && inset + motion.offsetWidth + 8 > center - width / 2 ? 131 : 87
}
function diagram({ points, patches, project, W, H, inspect }, sim, side = '') {
  const p = sim.p
  let svg = ''
  const line = (a, b, color = '#656971', dash = '') =>
    (svg +=
      '<path d="M' +
      a +
      ' L' +
      b +
      '" fill="none" stroke="' +
      color +
      '" stroke-width="1.5" stroke-dasharray="' +
      dash +
      '"/>')
  const dot = (a) =>
    (svg +=
      '<circle cx="' +
      a[0] +
      '" cy="' +
      a[1] +
      '" r="9" fill="#ff580e" opacity=".3"/><circle cx="' +
      a[0] +
      '" cy="' +
      a[1] +
      '" r="5" fill="#fa500c" stroke="white" stroke-width="2"/>')
  const mini = (x, y, text) => {
    const w = 14 + text.length * 6.8
    svg +=
      '<rect x="' +
      (x - w / 2) +
      '" y="' +
      (y - 12) +
      '" rx="6" width="' +
      w +
      '" height="24" fill="#191b20"/><text x="' +
      x +
      '" y="' +
      (y + 4) +
      '" fill="white" font-size="12" font-weight="550" text-anchor="middle">' +
      text +
      '</text>'
  }
  const { shock, fork, cg, seat } = points
  const forward = project(fork)[0] > project(shock)[0] ? 1 : -1
  if (layers['Suspension travel'] && !inspect && (!side || W > 540)) {
    for (const [pt, dir, name, w] of [
      [shock, -forward, 'Rear shock', sim.r],
      [fork, forward, 'Front fork', sim.f],
    ]) {
      const [x, y] = project(pt)
      const compact = W < 690,
        width = compact ? 85 : 106,
        h = compact ? 45 : 58
      const cx = clamp(x + dir * W * 0.247, width / 2 + W * 0.04, W * 0.96 - width / 2)
      const belowDemo =
        demos[sim.course] && !options.cutaway && side !== 'B' && cx - width / 2 < (compact ? 320 : 395)
      const cy = clamp(
        y - H * (compact ? 0.24 : 0.144),
        belowDemo ? (compact ? 133 : 156) : compact ? 99 : 121,
        H - h - 52,
      )
      const edge = cx - dir * width * 0.5,
        elbow = x + dir * Math.min(Math.abs(edge - x) * 0.78, Math.abs(y - cy) * 1.25)
      svg += `<path d="M${x},${y} L${elbow},${cy} H${edge}" stroke="#777b83" stroke-width="1.2" fill="none"/>`
      dot([x, y])
      svg += `<g transform="translate(${cx - width / 2} ${cy - h / 2})">
        <rect y="2" width="${width}" height="${h}" rx="10" fill="#282d35" opacity=".06"/>
        <rect width="${width}" height="${h}" rx="10" fill="white" fill-opacity=".97" stroke="#dedfe2"/>
        <text x="${compact ? 10 : 14}" y="${compact ? 17 : 21}" fill="#60646c" font-size="${compact ? 11 : 12}" font-weight="530">${name}</text>
        <text x="${compact ? 10 : 14}" y="${compact ? 36 : 45}" fill="#191b1f" font-size="${compact ? 16 : 21}" font-weight="650">${Math.round(w.travel)}<tspan font-size="12" font-weight="500" fill="#676a73"> mm</tspan></text></g>`
    }
  }
  if (layers['Tire contact patches'] || inspect) {
    patches.forEach((v, i) => {
      const w = i ? sim.r : sim.f,
        [x, y] = project(v)
      const length = Math.sqrt(Math.max(w.deflection, 0) * (i ? p.rr : p.fr) * 2)
      const outline = Array.from({ length: 41 }, (_, j) => {
        const t = (Math.PI * j) / 20,
          q = v.clone()
        q.x += length * Math.cos(t)
        q.z += w.width * Math.sin(t)
        return project(q)
      })
      const color = w.use > 1 ? '#e42711' : '#fa580f'
      if (w.normal > 0)
        svg +=
          '<polygon points="' +
          outline.join(' ') +
          '" fill="' +
          color +
          '" fill-opacity=".6" stroke="' +
          color +
          '" stroke-width="3"/>'
      mini(x, y + 21, (i ? 'R  ' : 'F  ') + Math.round(w.normal) + ' N')
    })
  }
  if (layers['Weight & balance']) {
    const a = project(cg),
      b = project(cg.clone().setY(0))
    line(a, b, '#fa550f', '6 4')
    dot(a)
    mini(a[0], a[1] - 22, 'CoM')
    const pt = project(seat),
      bt = project(seat.clone().setY(0))
    line(pt, bt, '#fa550f', '5 4')
    mini(bt[0], bt[1] - 10, Math.round(sim.height) + ' mm')
  }
  if (layers['Rake & trail']) {
    const v = patches[0].clone()
    v.x += sim.trail
    const a = project(v),
      end = v.clone()
    end.x -= 1000 * Math.tan((sim.rake * Math.PI) / 180)
    end.y += 1000 * Math.cos((sim.lean * Math.PI) / 180)
    end.z += 1000 * Math.sin((sim.lean * Math.PI) / 180)
    line(a, project(end), '#ff550c', '7 3')
    line(a, project(v.clone().setY(950)), '#6f737b', '4 4')
    line(a, project(patches[0]), '#fa550f')
    mini(a[0], a[1] - 28, Math.round(sim.trail) + ' mm')
    mini(a[0] - forward * 35, a[1] - 115, sim.rake.toFixed(1) + '°')
  }
  if (layers['Lean angle']) {
    const a = patches[0].clone().lerp(patches[1], 0.5),
      b = a.clone().setY(1100),
      c = b.clone()
    c.y *= Math.cos((sim.lean * Math.PI) / 180)
    c.z += 1100 * Math.sin((sim.lean * Math.PI) / 180)
    line(project(a), project(b), '#686b73', '5 4')
    line(project(a), project(c), '#fa550f')
    const [x, y] = project(c)
    mini(x, y, 'Lean ' + Math.round(sim.lean) + '°')
  }
  if (layers['Friction circles']) {
    for (const [w, side, name] of [
      [sim.f, forward, 'Front'],
      [sim.r, -forward, 'Rear'],
    ]) {
      const r = W < 600 ? 31 : 48,
        x = W / 2 + side * (r + 15),
        y = H - 62 - r
      const scale = w.limit ? r / w.limit : 0
      const color = w.use > 1 ? '#ce3410' : '#fa550f'
      svg += `<circle cx="${x}" cy="${y}" r="${r}" fill="white" fill-opacity=".92" stroke="${color}" stroke-width="2"/>`
      line([x - r, y], [x + r, y], '#aaa', '3 3')
      line([x, y - r], [x, y + r], '#aaa', '3 3')
      const tip = [x + w.fy * scale, y - w.fx * scale]
      line([x, y], tip, color)
      dot(tip)
      mini(x, y + r + 16, name + ' ' + (w.normal < 1 ? 'Lift' : Math.round(w.use * 100) + '%'))
    }
  }
  if (layers['Force vectors']) {
    patches.forEach((v, i) => {
      const w = i ? sim.r : sim.f
      for (const [key, axis, color, sign] of [
        ['load', 'y', '#058d80', 1],
        ['fx', 'x', '#fc550d', 1],
        ['fy', 'z', '#2564dd', 1],
      ]) {
        if (Math.abs(w[key]) < 0.015) continue
        const tip = v.clone()
        tip[axis] += clamp(w[key], -1, 1) * 490 * sign
        const from = project(v),
          to = project(tip)
        const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI
        svg +=
          '<path d="M' +
          from +
          'L' +
          to +
          '" stroke="' +
          color +
          '" stroke-width="3"/><path d="M0 0l-11 -5v10z" transform="translate(' +
          to +
          ') rotate(' +
          angle +
          ')" fill="' +
          color +
          '"/>'
      }
    })
  }
  if (side && !inspect)
    mini(W / 2, headingY, side + ' · F ' + Math.round(sim.f.travel) + ' / R ' + Math.round(sim.r.travel) + ' mm')
  if (inspect) {
    const w = inspecting === 'Front tire' ? sim.f : sim.r
    mini(
      W / 2,
      88,
      (side ? side + ' · ' : '') +
        inspecting +
        ' · ' +
        w.pressure.toFixed(2) +
        ' bar · ' +
        Math.round(w.temperature) +
        ' °C',
    )
  }
  if (layers['Path & heading']) {
    const frames = player.tracks[side === 'B' ? 1 : 0]
    const path = frames.filter((_, i) => i % 4 === 0)
    const xs = path.map((s) => s.north),
      ys = path.map((s) => s.east)
    const midX = (Math.max(...xs) + Math.min(...xs)) / 2,
      midY = (Math.max(...ys) + Math.min(...ys)) / 2
    const k = 81 / Math.max(3, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    const pt = (s) => [54 + (s.north - midX) * k, 51 - (s.east - midY) * k]
    svg +=
      '<g transform="translate(' +
      Math.max(W - 145, 10) +
      ' ' +
      (H - 220) +
      ')"><rect width="108" height="122" rx="10" fill="white" opacity=".95"/><polyline fill="none" stroke="#42485a" stroke-width="2" points="' +
      path.map(pt).join(' ') +
      '"/><path d="M0 -8L6 6 0 3 -6 6Z" fill="#fa550f" transform="translate(' +
      pt(sim) +
      ') rotate(' +
      (sim.yaw * 180) / Math.PI +
      ')"/><text x="54" y="112" text-anchor="middle" font-size="11">' +
      (sim.distance / 1000).toFixed(1) +
      ' m</text></g>'
  }
  if (lessonRun && !inspect) {
    const focus = lessonRun.lesson.focus
    const [x, y] = project(points[focus])
    svg += `<circle cx="${x}" cy="${y}" r="18" stroke="#fff" stroke-width="4" fill="none"/><circle cx="${x}" cy="${y}" r="18" stroke="#ff5407" stroke-width="2.5" fill="#ff540721"/>`
  }
  const lifting = demos[sim.course]?.end
  if (lifting && !inspect && !sim.crash && lift(sim, lifting) > 10) {
    const patch = patches[lifting === 'f' ? 0 : 1]
    const ground = project(patch),
      wheel = project(patch.clone().setY(patch.y + lift(sim, lifting)))
    line(ground, wheel, '#f9570d', '4 2')
    for (const [x, y] of [ground, wheel]) line([x - 9, y], [x + 9, y], '#f9570d')
  }
  if (sim.crash)
    mini(W / 2, H - 87, 'Simulated ' + sim.crash.toLowerCase() + ' · ' + sim.crashAge.toFixed(2) + ' s')
  else if (sim.driveCut > 0.03 || sim.brakeCut > 0.03)
    mini(
      W / 2,
      H - 87,
      (sim.driveCut ? 'Drive' : 'Brake') +
        ' cut · ' +
        Math.round(100 * Math.max(sim.driveCut, sim.brakeCut)) +
        '%',
    )
  else if (!sim.f.normal && !sim.r.normal) mini(W / 2, H - 87, 'Airborne')
  else if (sim.f.use > 1 || sim.r.use > 1) mini(W / 2, H - 87, 'Grip limit exceeded')
  return svg
}
let previousChartTime = -Infinity
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.max(0, Math.min(0.15, (now - last) * 0.001))
  last = now
  if ($dialog.open && $('#userGuide')) return
  if (player.paused && !dirty) return
  const refreshCharts = dirty
  dirty = false
  player.tick(dt)
  if (analysis && $dialog.open) {
    if (!refreshCharts && !player.paused && !player.finished && now - previousChartTime < 80) return
    previousChartTime = now
  }
  sim = player.a
  if (!$dialog.open) {
    // A paused live scene can preview geometry and terrain edits without
    // rewriting the recorded inputs or advancing the suspension.
    // While a repeat run is on its way, show the edit on the old recording.
    const preview = (frame, settings) => {
      if (!frame || !settings) return frame
      if (stale && player.course && !labSession) {
        const recorded = Object.fromEntries(rideKeys.filter((k) => k !== 'road').map((k) => [k, frame.p[k]]))
        return { ...frame, p: { ...settings, ...recorded } }
      }
      return player.paused && !player.review ? { ...frame, p: settings } : frame
    }
    showMotion((edit && player.b) || sim)
    const magnify = options.magnify && !inspecting && !options.cutaway
    const scene = view.render(
      visualPose(preview(sim, a), magnify),
      visualPose(preview(player.b, b), magnify),
      options,
    )
    const sectionHost = $('#sectionView')
    sectionHost.hidden = !options.cutaway
    if (options.cutaway) internals(sectionHost, (edit && player.b) || sim)
    if (scene.b) placeHeading(scene.W / 2, 165)
    let svg = diagram(scene, sim, scene.b ? 'A' : '')
    if (scene.b) {
      svg +=
        '<line x1="' +
        scene.W +
        '" x2="' +
        scene.W +
        '" y1="75" y2="' +
        (scene.H - 80) +
        '" stroke="#bcc2ca"/><g transform="translate(' +
        scene.W +
        ',0)">' +
        diagram(scene.b, player.b, 'B') +
        '</g>'
    } else if (player.b) {
      const other = player.b
      const tire = inspecting === 'Front tire' ? other.f : other.r
      const label = inspecting
        ? `B · ${inspecting} · ${tire.pressure.toFixed(2)} bar · ${Math.round(tire.temperature)} °C`
        : `B · Front ${Math.round(other.f.travel)} mm / Rear ${Math.round(other.r.travel)} mm`
      const width = 24 + label.length * 6.8
      if (!inspecting) placeHeading(scene.W / 2, width)
      svg += `<g transform="translate(${scene.W / 2},${inspecting ? 117 : headingY + 1})">
        <rect x="${-width / 2}" y="-12" width="${width}" height="24" rx="6" fill="#eaf3ff" />
        <text y="4" text-anchor="middle" fill="#155297" font-size="12" font-weight="650">${label}</text>
        </g>`
    }
    if (svg !== previousOverlay) {
      $('#overlay').innerHTML = svg
      previousOverlay = svg
    }
  }
  stats((edit && player.b) || sim)
}
function open(title, html) {
  $('.dialogHead strong').textContent = title
  $('#content').innerHTML = html
  $dialog.showModal()
  $dialog.scrollTop = 0
}
$dialog.onclose = () => {
  // Leaving the catalog cancels a lesson that is still being prepared.
  if ($('#catalog [aria-busy]')) lessonToken++
  analysis = false
  dirty = true
}
$('#close').onclick = () => $dialog.close()
$dialog.onclick = (e) => {
  if (e.target === $dialog) $dialog.close()
}
$('#details').onclick = () => {
  analysis = true
  open('Telemetry & diagnostics', '')
  dirty = true
}
const publicPage = 'https://apex-suspension-lab.pages.dev/'
$('#library').onclick = () => {
  const key = 'apex.lab.v1'
  let saves = []
  try {
    saves = setups.readSaves(JSON.parse(localStorage.getItem(key) || '[]'))
  } catch {}
  open(
    'Saved setups',
    `<p>Save the current ${b ? (edit ? 'B' : 'A') : ''} configuration in this browser.</p>
    <form id="save"><input aria-label="Setup name" maxlength="42" required placeholder="Setup name"><button>Save</button></form>
    <div class="share">
      <button id="copyLink">Copy link to ${b ? 'A and B' : 'current setup'}</button>
      <button id="exportSetups">Export saved</button><button id="importSetups">Import</button>
      <input id="importFile" type="file" accept=".json,application/json" hidden>
    </div>
    <p id="storageNote" role="status"></p><div id="saved"></div>`,
  )
  const say = (text) => ($('#storageNote').textContent = text)
  function save() {
    let stored = true
    try {
      localStorage.setItem(key, JSON.stringify(saves))
    } catch {
      stored = false
      say('Browser storage is unavailable. Export your setups to keep them.')
    }
    list()
    return stored
  }
  $('#copyLink').onclick = async () => {
    // A local copy cannot be opened from a link, so point to the public page.
    const page = location.protocol === 'file:' ? publicPage : location.href.split('#')[0]
    const url = page + '#s=' + setups.encodeLink({ a, b, edit, scenario: $('#scenario').value })
    try {
      await navigator.clipboard.writeText(url)
      say('Link copied. It contains the settings and selected scenario.')
    } catch {
      if (!$('#storageNote')) return
      $('#storageNote').innerHTML = 'Copy this link:<input id="shareLink" readonly aria-label="Setup link">'
      $('#shareLink').value = url
      $('#shareLink').select()
    }
  }
  $('#exportSetups').onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([setups.exportFile(saves)], { type: 'application/json' }))
    link.download = 'apex-setups.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  }
  $('#importSetups').onclick = () => $('#importFile').click()
  $('#importFile').onchange = async (e) => {
    const [file] = e.target.files
    if (!file) return
    const found = setups.importFile(await file.text().catch(() => ''))
    if (!$('#importFile')) return
    e.target.value = ''
    if (!found) return say('That file is not an APEX setup export.')
    const added = found.filter(
      (item) => !saves.some((old) => old.name === item.name && matches(old.setup, item.setup)),
    )
    saves.unshift(...added)
    if (save())
      say(added.length ? `Imported ${added.length} setup${added.length > 1 ? 's' : ''}.` : 'No new setups in that file.')
  }
  function list() {
    $('#exportSetups').disabled = !saves.length
    $('#saved').replaceChildren()
    saves.forEach(({ name, setup }, i) => {
      const row = document.createElement('div')
      row.innerHTML =
        '<div><strong></strong><small></small></div><button>Load</button><button>Delete</button>'
      row.querySelector('strong').textContent = name
      row.querySelector('small').textContent = setup.name + ' · ' + setup.fk + ' / ' + setup.rk + ' N/mm'
      const [load, del] = row.querySelectorAll('button')
      load.disabled = !!b && setup.name !== a.name
      if (load.disabled) load.title = 'Exit comparison first to switch motorcycles'
      load.onclick = () => {
        settle()
        const course = setup.name === a.name ? request?.course || player.course : ''
        const restored = { ...setup }
        if (edit) b = restored
        else a = restored
        if (b) for (const k of rideKeys) a[k] = b[k] = restored[k]
        $('#bike').value = a.name
        commit('Loaded ' + name)
        applySetups(course)
        $dialog.close()
      }
      del.onclick = () => {
        if (del.textContent === 'Delete') {
          del.textContent = 'Confirm'
          return
        }
        saves.splice(i, 1)
        save()
      }
      $('#saved').append(row)
    })
  }
  $('#save').onsubmit = (e) => {
    e.preventDefault()
    const input = $('#save input')
    if (!input.value.trim()) return
    saves.unshift({ name: input.value.trim(), setup: { ...p } })
    input.value = ''
    save()
  }
  list()
}
let lessonRun = null,
  lessonToken = 0,
  updateLesson = null
function applyLayers(enabled) {
  Object.keys(layers).forEach((key, i) => {
    layers[key] = enabled.includes(key)
    menu.querySelectorAll('input')[i].checked = layers[key]
  })
}
// Prepare both recordings before leaving the current ride.
async function startLesson(index) {
  const token = ++lessonToken
  const button = $dialog.open ? $(`[data-lesson="${index}"]`) : $('#lesson .ls-next')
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
  if ($dialog.open) $dialog.close()
  if (!labSession) {
    dragging = false
    settle()
    labSession = {
      request,
      stale,
      a,
      b,
      edit,
      player,
      archived,
      options: { ...options },
      camera: inspecting || $('#views .active')?.textContent.trim() || '3D',
      overlays: Object.keys(layers).filter((k) => layers[k]),
    }
  }
  setRequest(null)
  stale = false
  $('#toast').hidden = true
  lessonRun = prepared
  const { lesson } = lessonRun
  document.body.classList.add('inLesson')
  $('#setupPanel').hidden = true
  $('#lesson').hidden = false
  edit = 0
  b = null
  options.layout = 'single'
  toggle('cutaway', false)
  toggle('rider', !!lesson.rider)
  applyLayers(lesson.layers)
  $('#rate').value = String(lesson.speed)
  selectPass(0, true)
  view.build(a)
  setCamera(lesson.camera)
  if (matchMedia('(max-width:860px)').matches) window.scrollTo(0, 0)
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
  updateLesson = showLesson(panel, lessonRun, i, {
    seek,
    select: selectPass,
    leave: exitLesson,
    start: startLesson,
  })
  if (!replay) panel.querySelector('.ls-body').scrollTop = scroll
  dirty = true
}
function exitLesson() {
  if (!labSession) return
  lessonToken++
  const { camera, overlays, request: pending } = labSession
  ;({ a, b, player, edit, archived, stale } = labSession)
  Object.assign(options, labSession.options)
  toggle('rider', options.rider)
  toggle('cutaway', options.cutaway)
  $('#sceneMode').value = options.mode
  $('#rate').value = String(player.rate)
  applyLayers(overlays)
  labSession = lessonRun = updateLesson = null
  document.body.classList.remove('inLesson')
  $('#lesson').replaceChildren()
  $('#lesson').hidden = true
  $('#setupPanel').hidden = false
  fields()
  view.build(a)
  setCamera(camera)
  if (pending) run(pending.course, pending.keep)
}
$('#lessons').onclick = () => {
  open('Guided lessons', catalog())
  for (const btn of all('[data-lesson]')) btn.onclick = () => startLesson(+btn.dataset.lesson)
}
$('#sceneMode').onchange = (e) => {
  options.mode = e.target.value
  dirty = true
}

$('#guide').onclick = () => {
  open('APEX · User guide', '')
  showGuide($('#content'))
  refresh()
}

function openSession(session) {
  ;({ a, b, edit } = session)
  $('#bike').value = a.name
  if (scenarios[session.scenario]) $('#scenario').value = session.scenario
  $('#scenario').title = scenarios[$('#scenario').value][3]
  showComparison()
  rebuild()
  setCamera('3D')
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
  if (labSession) exitLesson()
  if ($dialog.open) $dialog.close()
  settle()
  openSession(session)
  if (commit('Opened a shared setup')) toast('Opened a shared setup.', true)
}
let stored = null
try {
  stored = setups.unpackSession(JSON.parse(localStorage.getItem(sessionKey)))
} catch {}
openSession(stored ?? { a, b, edit, scenario: 'bump' })
committed = capture()
if (stored && (b || !matches(a, preset(a.name)))) showHistory('Restored your last session')
openLink()
window.addEventListener('hashchange', openLink)
requestAnimationFrame(frame)
