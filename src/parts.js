import { sag, surfaces } from './physics.js'

// The settings, arranged the way a rider thinks about the motorcycle. Bench
// lists the sections. The close-up view shows a part and one group at a time.
// Rounding must not leave a minus sign on zero.
const n = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d).replace(/^-(?=[0.]+$)/, '') : '–')
const compound = (p) => ['Soft', 'Medium', 'Hard'][p.compound]
const posture = (p) =>
  p.tuck > 5 ? 'Tucked' : Math.abs(p.hang) > 10 ? 'Hanging off' : Math.abs(p.shift) > 10 ? (p.shift > 0 ? 'Forward' : 'Back') : 'Centered'

export const sections = {
  inputs: { area: 'Ride', title: 'Rider inputs', value: (p) => p.speed + ' km/h' },
  stability: {
    area: 'Ride',
    title: 'Steering & stability',
    value: (p) => (p.manual ? 'Manual' : 'Damper ' + p.damper),
  },
  road: { area: 'Ride', title: 'Road surface', value: (p) => surfaces[p.road][0] },
  fork: {
    area: 'Suspension',
    title: 'Front fork',
    value: (p) => p.fk + ' N/mm',
    groups: ['f.spring', 'f.sag', 'f.damping', 'f.internals', 'f.oil'],
  },
  shock: {
    area: 'Suspension',
    title: 'Rear shock',
    value: (p) => p.rk + ' N/mm',
    groups: ['r.spring', 'r.sag', 'r.damping', 'r.internals'],
  },
  linkage: { area: 'Suspension', title: 'Linkage', value: (p) => n(p.ratio, 2) + ' :1', groups: ['linkage'] },
  compound: { area: 'Tires & drive', title: 'Compound', value: compound, groups: ['compound'] },
  frontTire: {
    area: 'Tires & drive',
    title: 'Front tire',
    value: (p) => n(p.fbar, 2) + ' bar',
    groups: ['f.tire'],
  },
  rearTire: {
    area: 'Tires & drive',
    title: 'Rear tire',
    value: (p) => n(p.rbar, 2) + ' bar',
    groups: ['r.tire'],
  },
  drivetrain: { area: 'Tires & drive', title: 'Drivetrain', value: (p) => 'Gear ' + p.gear, groups: ['drive'] },
  chassis: {
    area: 'Geometry',
    title: 'Chassis',
    value: (p) => `${n(p.rake, 1)}° / ${n(p.trail)} mm`,
    groups: ['chassis'],
  },
  mass: { area: 'Geometry', title: 'Mass & balance', value: (p) => p.kg + p.rider + ' kg', groups: ['mass'] },
  rider: { area: 'Rider', title: 'Body position', value: posture, groups: ['body'] },
}

const shaft = (end) => (s) => ['Damper speed', n(s[end].hydraulics?.shaft), 'mm/s']
const springs = (end) => (s) =>
  `${s.p[end + 'k']} N/mm spring, ${n((100 * sag(s.p, end)) / s.p[end + 't'])}% sag`
const tireLoad = (end) => (s) => ['Tire load', n(s[end].normal), 'N']
const oil = (end) => (s) => ['Oil temperature', n(s[end].hydraulics?.heat, 1), '°C']
const tire = (end) => [
  (s) => ['Pressure now', n(s[end].pressure, 2), 'bar'],
  (s) => ['Temperature', n(s[end].temperature), '°C'],
  // The load is written at the contact patch.
  (s) => (s[end].normal < 1 ? ['Grip left', 'Lift', ''] : ['Grip left', n(100 * Math.max(0, 1 - s[end].use)), '%']),
]
// `gauge` is the suspension card that belongs to a part and `layer` its overlay. A
// tab can bring its own overlay, or open the cutaway with `inside`.
// `test` is offered beside Run, for the part or for one of its tabs.
// `anchor` names a point from the bike model. `side` places its label on
// screen: forward (1) or behind (-1), with a rise in fractions of the height.
export const parts = {
  fork: {
    title: 'Front fork',
    section: 'fork',
    test: 'panic',
    shot: 'Front fork',
    anchor: 'fork',
    side: 1,
    rise: 0.1,
    gauge: 'f',
    note: springs('f'),
    tabs: [
      ['Spring', 'f.spring'],
      ['Sag', 'f.sag'],
      ['Damping', 'f.damping', { inside: true, test: 'bump' }],
      ['Internals', 'f.internals', { inside: true, test: 'bump' }],
      ['Oil level', 'f.oil', { inside: true, test: 'jump' }],
    ],
    stats: [shaft('f'), oil('f'), tireLoad('f')],
  },
  shock: {
    title: 'Rear shock',
    section: 'shock',
    test: 'bump',
    shot: 'Rear shock',
    anchor: 'shock',
    side: -1,
    rise: 0.09,
    gauge: 'r',
    note: springs('r'),
    tabs: [
      ['Spring', 'r.spring'],
      ['Sag', 'r.sag'],
      ['Damping', 'r.damping', { inside: true, test: 'wash' }],
      ['Internals', 'r.internals', { inside: true }],
      ['Linkage', 'linkage', { test: 'jump' }],
    ],
    stats: [
      (s) => ['Shock stroke', n(s.r.stroke), `of ${n(s.p.stroke)} mm`],
      oil('r'),
      tireLoad('r'),
    ],
  },
  frontTire: {
    title: 'Front tire',
    section: 'frontTire',
    test: 'trail',
    shot: 'Front tire',
    anchor: 'front',
    side: 1,
    rise: -0.1,
    note: (s) => `${n(s.p.fbar, 2)} bar, ${n(s.f.temperature)} °C`,
    tabs: [
      ['Pressure & size', 'f.tire'],
      ['Compound', 'compound'],
    ],
    stats: tire('f'),
  },
  rearTire: {
    title: 'Rear tire',
    section: 'rearTire',
    test: 'exit',
    shot: 'Rear tire',
    anchor: 'rear',
    side: -1,
    rise: -0.04,
    note: (s) => `${n(s.p.rbar, 2)} bar, ${n(s.r.temperature)} °C`,
    tabs: [
      ['Pressure & size', 'r.tire'],
      ['Compound', 'compound'],
    ],
    stats: tire('r'),
  },
  geometry: {
    title: 'Geometry',
    section: 'chassis',
    test: 'counter',
    shot: 'Side',
    layer: 'Dimensions',
    anchor: 'bars',
    side: 1,
    rise: 0.12,
    value: (p) => `${n(p.rake, 1)}° / ${n(p.trail)}`,
    note: (s) => `${n(s.rake, 1)}° rake, ${n(s.trail)} mm trail`,
    tabs: [
      ['Chassis', 'chassis'],
      ['Mass & balance', 'mass', { layer: 'Weight & balance', test: 'panic' }],
    ],
    stats: [
      (s) => ['Rake now', n(s.rake, 1), '°'],
      (s) => ['Trail now', n(s.trail), 'mm'],
      (s) => ['Ride height', n(s.height), 'mm'],
    ],
  },
  rider: {
    title: 'Rider',
    section: 'rider',
    test: 'panic',
    shot: '3D',
    rider: true,
    layer: 'Weight & balance',
    anchor: 'seat',
    side: -1,
    rise: 0.2,
    value: (p) => p.rider + ' kg',
    note: (s) => `${s.p.rider} kg, ${posture(s.p).toLowerCase()}`,
    tabs: [['Body position', 'body']],
    stats: [
      (s) => ['Front load', n((100 * s.f.normal) / Math.max(1, s.f.normal + s.r.normal)), '%'],
      (s) => ['Air drag', n(s.drag), 'N'],
      (s) => ['Speed', n(s.speed * 3.6), 'km/h'],
    ],
  },
  drivetrain: {
    title: 'Drivetrain',
    section: 'drivetrain',
    test: 'exit',
    shot: 'Drivetrain',
    // Chain pull works against squat.
    gauge: 'r',
    layer: 'Chain & swingarm',
    tabs: [['Engine & gear', 'drive']],
    stats: [
      (s) => ['Speed', n(s.speed * 3.6), 'km/h'],
      (s) => ['Rear slip', n(100 * s.r.slip), '%'],
      (s) => ['Chain angle', n(s.r.hydraulics?.geometry?.chainAngle, 1), '°'],
    ],
  },
}
export const partValue = (id, p) => (parts[id].value || sections[parts[id].section].value)(p)
// The close-up that contains a setting, for links from results.
export function partOf(key) {
  if (/^f(r|bar|temp)$/.test(key)) return 'frontTire'
  if (/^r(r|bar|temp)$/.test(key) || ['compound', 'mu'].includes(key)) return 'rearTire'
  if (['tuck', 'shift', 'hang', 'cda', 'rider'].includes(key)) return 'rider'
  if (['gear', 'power', 'engine'].includes(key)) return 'drivetrain'
  if (['base', 'rake', 'offset', 'trail', 'height', 'pivot', 'armAngle', 'kg', 'bias', 'cg', 'fu', 'ru'].includes(key))
    return 'geometry'
  if (['ratio', 'rising', 'stroke', 'mount', 'sprocket'].includes(key)) return 'shock'
  if (key === 'oil') return 'fork'
  const end = { f: 'fork', r: 'shock' }[key[0]]
  return /^[fr](k|p|prog|t|c|hi|b|hb|seal|viscosity|startOil|shim|charge|buffer)$/.test(key) ? end : ''
}
