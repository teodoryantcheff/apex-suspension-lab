import './gallery.css'
import { scenarios } from './runs.js'

// Scenario pictures, inlined at build time.
const pictures = import.meta.glob('../assets/tests/*.webp', {
  eager: true,
  query: '?inline',
  import: 'default',
})
const picture = (id) => pictures[`../assets/tests/${id}.webp`]

const groups = [
  ['', 'All'],
  ['braking', 'Braking'],
  ['corners', 'Cornering'],
  ['bumps', 'Bumps'],
  ['lift', 'Wheel lift'],
  ['stability', 'Stability'],
]
// [scenario, what it shows, groups], in the order of the grid.
const tiles = [
  ['panic', 'Stopping distance and dive', 'braking'],
  ['trail', 'Front grip at turn-in', 'braking corners'],
  ['endo', 'Braking lifts the rear', 'braking lift'],
  ['launch', 'Drive lifts the front', 'lift'],
  ['exit', 'Rear slip under throttle', 'corners'],
  ['corner', 'One bump at 42° of lean', 'corners bumps'],
  ['counter', 'Steer left to lean right', 'corners stability'],
  ['slide', 'Catch a slide, or fall', 'corners stability'],
  ['tuck', 'Brake too hard at lean', 'braking stability'],
  ['wobble', 'Does a wobble fade?', 'stability'],
  ['bump', 'First hit and settling time', 'bumps'],
  ['curbs', 'Repeated curbs at lean', 'bumps corners'],
  ['rocks', 'Tires leave the ground', 'bumps'],
  ['wash', 'Can rebound keep up?', 'bumps'],
  ['jump', 'Takeoff and landing', 'bumps lift'],
]

export function gallery(host, { current = '', busy = false, onSelect = () => {} } = {}) {
  host.innerHTML = `<div class="gl">
  <div class="gl-head"><div class="gl-filter" role="group" aria-label="Kind of test">${groups
    .map(([id, name]) => `<button type="button" data-group="${id}" aria-pressed="${!id}">${name}</button>`)
    .join('')}</div></div>
  <div class="gl-grid">${tiles
    .map(
      ([id, line]) => `<button type="button" class="gl-tile" data-test="${id}" aria-pressed="false">
    <img src="${picture(id)}" alt="" width="480" height="300" decoding="async" draggable="false">
    <b>${scenarios[id][0]}</b><span>${line}</span></button>`,
    )
    .join('')}</div>
</div>`
  const root = host.firstElementChild
  const buttons = [...root.querySelectorAll('[data-test]')]
  const filters = [...root.querySelectorAll('[data-group]')]
  function show(group) {
    for (const el of filters) el.setAttribute('aria-pressed', el.dataset.group === group)
    buttons.forEach((el, i) => (el.hidden = !!group && !tiles[i][2].split(' ').includes(group)))
  }
  for (const el of filters)
    el.onclick = () => {
      show(el.dataset.group)
      // Run always starts a test that can be seen.
      const seen = buttons.filter((tile) => !tile.hidden)
      if (!seen.some((tile) => tile.dataset.test === state.current)) onSelect(seen[0].dataset.test)
    }
  buttons.forEach((el) => (el.onclick = () => onSelect(el.dataset.test)))
  let state = { current: null, busy: null }
  function update(next) {
    const { current, busy } = { ...state, ...next }
    if (current === state.current && busy === state.busy) return
    state = { current, busy }
    buttons.forEach((el, i) => {
      const chosen = el.dataset.test === current
      el.setAttribute('aria-pressed', chosen)
      el.setAttribute('aria-busy', chosen && !!busy)
      el.lastElementChild.textContent = chosen && busy ? 'Running…' : tiles[i][1]
    })
  }
  update({ current, busy })
  // `head` holds the filter. Put a page title before it here.
  return { update, show, head: root.querySelector('.gl-head') }
}
