import { preset, bikes, surfaces, clamp, rad } from './physics.js'

// Setting names, limits and the compact form used for autosave, links and files.
// Everything read back from storage, a link or a file goes through restore().

// key suffix or full key -> [label, min, max, step, unit]
export const SPEC = {
  k: ['Spring rate', 4, 45, 0.5, 'N/mm'],
  p: ['Preload', 0, 65, 1, 'mm'],
  prog: ['Progression', 0, 60, 1, '%'],
  t: ['Wheel travel', 80, 330, 1, 'mm'],
  c: ['Low-speed compression', 5, 120, 1, '%'],
  hi: ['High-speed compression', 5, 120, 1, '%'],
  b: ['Low-speed rebound', 5, 120, 1, '%'],
  hb: ['High-speed rebound', 5, 120, 1, '%'],
  seal: ['Seal breakaway force', 0, 60, 1, 'N'],
  viscosity: ['Oil viscosity at 40 °C', 5, 40, 1, 'cSt'],
  startOil: ['Initial oil temperature', 10, 125, 1, '°C'],
  shim: ['Shim stiffness', 50, 180, 5, '%'],
  charge: ['Gas precharge', 0, 18, 0.5, 'bar'],
  buffer: ['End-stop zone', 0, 30, 1, '%'],
  mount: ['Upper eye offset', -45, 45, 1, 'mm'],
  sprocket: ['Front sprocket height', 370, 580, 1, 'mm'],
  oil: ['Air gap (oil level)', 70, 180, 1, 'mm'],
  ratio: ['Leverage ratio', 1.8, 3.4, 0.05, ':1'],
  rising: ['Linkage rising rate', 0, 30, 1, '%'],
  stroke: ['Shock stroke', 30, 150, 1, 'mm'],
  r: ['Wheel radius', 270, 380, 1, 'mm'],
  bar: ['Cold pressure', 1.2, 3.5, 0.05, 'bar'],
  temp: ['Start temperature', 10, 110, 1, '°C'],
  u: ['Unsprung mass', 6, 40, 0.5, 'kg'],
  mu: ['Peak grip', 0.6, 1.5, 0.01, 'µ'],
  power: ['Drive force', 0.3, 1.3, 0.01, 'g'],
  engine: ['Engine braking', 0, 100, 1, '%'],
  shift: ['Fore / aft shift', -150, 150, 1, 'mm'],
  tuck: ['Tuck', 0, 100, 1, '%'],
  hang: ['Hang off', -250, 250, 1, 'mm'],
  cda: ['Drag area', 0.2, 0.9, 0.01, 'm²'],
  base: ['Wheelbase', 1300, 1750, 1, 'mm'],
  rake: ['Rake angle', 20, 36, 0.1, '°'],
  offset: ['Triple clamp offset', 0, 70, 0.5, 'mm'],
  trail: ['Trail', 65, 160, 1, 'mm'],
  height: ['Seat height', 690, 995, 1, 'mm'],
  pivot: ['Swingarm pivot height', 300, 560, 1, 'mm'],
  armAngle: ['Swingarm angle', 0, 22, 0.5, '°'],
  kg: ['Bike mass', 90, 350, 1, 'kg'],
  rider: ['Rider mass', 0, 140, 1, 'kg'],
  bias: ['Front weight bias', 35, 65, 0.5, '%'],
  cg: ['Center of mass height', 430, 850, 1, 'mm'],
  speed: ['Entry speed', 0, 250, 1, 'km/h'],
  gas: ['Throttle', 0, 100, 1, '%'],
  front: ['Front brake', 0, 100, 1, '%'],
  rear: ['Rear brake', 0, 100, 1, '%'],
  lean: ['Lean angle', -60, 60, 1, '°'],
  steer: ['Steering trim', -8, 8, 0.1, '°'],
  bump: ['Bump height', 10, 120, 1, 'mm'],
  barTorque: ['Bar torque', -25, 25, 0.5, 'N·m'],
  damper: ['Steering damper', 0, 15, 0.5, 'N·m·s/rad'],
  rigidity: ['Frame stiffness', 40, 180, 1, '%'],
}
export const spec = (key) => SPEC[key] || SPEC[key.slice(1)]
const choices = {
  compound: ['Tire compound', ['Soft', 'Medium', 'Hard']],
  gear: ['Gear', ['', '1', '2', '3', '4', '5', '6']],
  road: ['Road surface', surfaces.map(([name]) => name)],
}
const switches = {
  hold: 'Hold entry speed',
  manual: 'Manual bar torque',
  crashes: 'Simulate loss of control',
}
const paired = new Set(
  'k p prog t c hi b hb seal viscosity startOil shim charge buffer r bar temp u'.split(' '),
)
export function label(key) {
  if (choices[key]) return choices[key][0]
  if (switches[key]) return switches[key]
  if (SPEC[key]) return SPEC[key][0]
  const name = spec(key)?.[0]
  if (!name) return key
  const end = paired.has(key.slice(1)) ? { f: 'Front ', r: 'Rear ' }[key[0]] : ''
  return end ? end + name[0].toLowerCase() + name.slice(1) : name
}
function shown(key, value) {
  if (choices[key]) return choices[key][1][value]
  if (typeof value === 'boolean') return value ? 'on' : 'off'
  return String(+value.toFixed(2))
}
export const changedKeys = (from, to) => Object.keys(to).filter((key) => key !== 'name' && from[key] !== to[key])
// Summarize an edit, for example "Rear low-speed rebound 65 → 80 %".
export function describe(from, to) {
  if (from.name !== to.name) return to.name
  let keys = changedKeys(from, to)
  // Trail and offset are two views of the same dimension.
  if (keys.includes('trail')) keys = keys.filter((key) => key !== 'offset')
  if (!keys.length) return ''
  const [key] = keys
  const name = choices[key] || switches[key] ? '' : spec(key)[4]
  const unit = ['', '°', ':1'].includes(name) ? name : ' ' + name
  const more = keys.length > 1 ? ` and ${keys.length - 1} more` : ''
  return `${label(key)} ${shown(key, from[key])} → ${shown(key, to[key])}${unit}${more}`
}

export function compact(p) {
  const initial = preset(p.name)
  return { bike: p.name, set: Object.fromEntries(changedKeys(initial, p).map((key) => [key, p[key]])) }
}
// Return a complete setup, or null when the bike is unknown. Unrecognized and
// malformed settings keep the preset value. Numbers are limited to slider range.
export function restore(data) {
  if (!data || typeof data !== 'object' || !Object.hasOwn(bikes, data.bike)) return null
  const p = preset(data.bike)
  const values = data.set && typeof data.set === 'object' ? data.set : {}
  const accepted = []
  for (const key of Object.keys(p)) {
    if (key === 'name' || !Object.hasOwn(values, key) || values[key] === p[key]) continue
    const value = values[key]
    if (switches[key]) {
      if (typeof value !== 'boolean') continue
      p[key] = value
    } else if (choices[key]) {
      if (!Number.isInteger(value) || !choices[key][1][value]) continue
      p[key] = value
    } else {
      if (typeof value !== 'number' || !Number.isFinite(value) || !spec(key)) continue
      // The trail slider can move the offset beyond its own slider.
      const [, min, max] = key === 'offset' ? ['', -150, 200] : spec(key)
      p[key] = clamp(value, min, max)
    }
    accepted.push(key)
  }
  if (accepted.some((key) => ['rake', 'offset', 'trail', 'fr'].includes(key)))
    p.trail = (p.fr * Math.sin(p.rake * rad) - p.offset) / Math.cos(p.rake * rad)
  return p
}
export const fromFull = (setup) => restore(setup && { bike: setup.name, set: setup })

// A session holds one or two setups for the same bike and the chosen scenario.
export function packSession({ a, b, edit, scenario }) {
  return { v: 1, a: compact(a), ...(b ? { b: compact(b), edit } : {}), scenario }
}
export function unpackSession(data) {
  const a = restore(data?.a)
  if (!a) return null
  let b = restore(data.b)
  if (b?.name !== a.name) b = null
  return { a, b, edit: b && data.edit === 0 ? 0 : b ? 1 : 0, scenario: String(data.scenario ?? '') }
}
export function encodeLink(session) {
  return btoa(JSON.stringify(packSession(session))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
export function decodeLink(code) {
  try {
    return unpackSession(JSON.parse(atob(code.replaceAll('-', '+').replaceAll('_', '/'))))
  } catch {
    return null
  }
}
const FORMAT = 'apex-suspension-setups'
export const exportFile = (saves) =>
  JSON.stringify(
    { format: FORMAT, version: 1, setups: saves.map(({ name, setup }) => ({ name, ...compact(setup) })) },
    null,
    2,
  )
export function readSaves(list) {
  if (!Array.isArray(list)) return []
  return list.flatMap((item) => {
    const setup = item?.setup ? fromFull(item.setup) : restore(item)
    const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 42) : ''
    return setup && name ? [{ name, setup }] : []
  })
}
export function importFile(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  return data?.format === FORMAT && Array.isArray(data.setups) ? readSaves(data.setups) : null
}
