import './tuning.css'
import { mechanical, rearLimit, rearGeometry, rearRatio } from './suspension.js'
import {
  gearLimit,
  gearRatios,
  preset,
  bikes,
  clamp,
  rad,
  sag,
  calibrate,
  damping,
  spring,
  stroke,
  massProperties,
} from './physics.js'

// Tuning panel for tabs 1 (Setup), 2 (Tires & rider) and 3 (Geometry).
// p is the live setup and stays the source of truth; onChange(key) follows every edit.

const G = 9.81
const KNEE = 135
let end = 0 // 0 front, 1 rear; survives host rebuilds
const target = { f: 30, r: 32 } // sag target, % of travel

const svg = (d, extra = '') =>
  `<svg class="tn-i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`
const ICON = {
  reset: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  spring: svg('<path d="M6 3h12M6 21h12"/><path d="M7 6l10 2-10 2 10 2-10 2 10 2"/>'),
  damper: svg('<rect x="8" y="3" width="8" height="10" rx="1"/><path d="M12 13v8M9 21h6M12 3V1"/>'),
  target: svg(
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  ),
  link: svg(
    '<circle cx="5" cy="17" r="2"/><circle cx="19" cy="7" r="2"/><circle cx="12" cy="17" r="2"/><path d="M7 17h3M13.5 15.5 17.5 8.5"/>',
  ),
  drop: svg('<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>'),
  tire: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>'),
  gear: svg(
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  ),
  rider: svg('<circle cx="14" cy="4" r="2"/><path d="M8 21l3-6 3 2v4M6 12l4-4 4 2 3 4"/>'),
  frame: svg(
    '<circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><path d="M5 17l5-8h6l3 8M10 9 8 5h3"/>',
  ),
  mass: svg('<path d="M6 8h12l2 12H4z"/><circle cx="12" cy="5" r="2"/>'),
  wand: svg('<path d="M4 20 16 8M14 4v3M18 6h-3M19 10v3M21 12h-3"/>'),
}

// key suffix or full key -> [label, min, max, step, unit]
const SPEC = {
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
}
const spec = (key) => SPEC[key] || SPEC[key.slice(1)]
const decimals = (step) => (String(step).split('.')[1] || '').length
const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–')
const base = (p) => preset(bikes[p.name] ? p.name : Object.keys(bikes)[0])
const trailOf = (p) => (p.fr * Math.sin(p.rake * rad) - p.offset) / Math.cos(p.rake * rad)
const offsetOf = (p, trail) => p.fr * Math.sin(p.rake * rad) - trail * Math.cos(p.rake * rad)

function slider(p, key, opts = {}) {
  const [label, min, max, step, unit] = spec(key)
  const lo = opts.min ?? min,
    hi = opts.max ?? max
  const ends = opts.ends
    ? `<div class="tn-ends" aria-hidden="true">${opts.ends.map((s) => `<span>${s}</span>`).join('')}</div>`
    : ''
  const hint = opts.hint ? `<p class="tn-hint" id="${key}-hint">${opts.hint}</p>` : ''
  return `<div class="field tn-field${lo < 0 ? ' tn-center' : ''}"><div><label for="${key}">${opts.label || label}</label><output for="${key}" data-key="${key}"></output></div>
<input type="range" id="${key}" min="${lo}" max="${hi}" step="${step}" value="${p[key]}" data-unit="${unit}"${opts.hint ? ` aria-describedby="${key}-hint"` : ''}>${ends}${hint}</div>`
}
const group = (title, icon, body, id = '') =>
  `<section class="tn-group"${id ? ` id="${id}"` : ''}><h4>${icon}${title}</h4>${body}</section>`
const stat = (label, id, unit = '') =>
  `<div class="tn-stat"><span>${label}</span><b><span data-stat="${id}"></span><small>${unit}</small></b></div>`
const segmented = (name, label, items, value) =>
  `<div class="tn-seg" role="radiogroup" aria-label="${label}" data-seg="${name}">${items
    .map(
      ([v, text]) =>
        `<button type="button" role="radio" aria-checked="${v === value}" data-value="${v}">${text}</button>`,
    )
    .join('')}</div>`

function setupHTML(p, e) {
  const front = e === 'f'
  return (
    `<nav id="ends" class="tn-ends-nav" aria-label="Suspension end"><button type="button" aria-pressed="${front}" class="${front ? 'active' : ''}">Front fork</button><button type="button" aria-pressed="${!front}" class="${front ? '' : 'active'}">Rear shock</button></nav>` +
    group(
      'Spring',
      ICON.spring,
      slider(p, e + 'k') +
        slider(p, e + 'p') +
        slider(p, e + 'prog', { hint: 'Extra rate added toward the end of travel.' }) +
        slider(p, e + 't') +
        `<div class="tn-stats">${stat('Wheel rate at sag', 'rate', 'N/mm')}${stat('Natural freq.', 'freq', 'Hz')}${stat('Force at bottom', 'bottom', 'kN')}</div>`,
    ) +
    group(
      'Sag',
      ICON.target,
      `<div class="tn-sag" aria-live="polite"><div class="tn-bar"><i data-bar="free"></i><i data-bar="static"></i><em data-bar="target"></em></div>
<div class="tn-stats">${stat('Free sag', 'free', 'mm')}${stat('Rider sag', 'static', 'mm')}${stat('Of travel', 'pct', '%')}</div></div>` +
        `<div class="field tn-field"><div><label for="tn-target">Target rider sag</label><output for="tn-target" data-key="tn-target"></output></div>
<input type="range" id="tn-target" min="15" max="45" step="1" value="${target[e]}" data-unit="%"></div>` +
        `<button type="button" class="tn-action" data-act="calibrate">${ICON.wand}Set preload for target sag</button>`,
    ) +
    group(
      'Damping',
      ICON.damper,
      `<figure class="tn-graph"><svg viewBox="0 0 300 170" role="img" aria-labelledby="tn-graph-cap" tabindex="-1" data-graph></svg>
<figcaption id="tn-graph-cap"><span>Force vs shaft velocity. Drag the curve to set low and high-speed damping.</span><b data-readout></b></figcaption></figure>` +
        slider(p, e + 'c') +
        slider(p, e + 'hi') +
        slider(p, e + 'b') +
        slider(p, e + 'hb') +
        `<div class="tn-stats">${stat('Critical ratio', 'zeta', 'ζ')}${stat('Knee', 'knee', 'mm/s')}</div>`,
    ) +
    group(
      'Damper internals',
      ICON.damper,
      slider(p, e + 'seal') +
        slider(p, e + 'viscosity') +
        slider(p, e + 'startOil', {
          hint: 'Higher oil temperatures reduce bleed resistance. Compare hot and cold runs.',
        }) +
        slider(p, e + 'shim', { hint: 'Stiffer valve shims resist opening as flow rises.' }) +
        slider(p, e + 'charge', {
          label: front ? 'Cartridge precharge' : 'Nitrogen precharge',
          hint: 'Low pressure can cause cavitation and loss of damping.',
        }) +
        slider(p, e + 'buffer', {
          label: front ? 'Hydraulic stop zone' : 'Bump rubber zone',
          hint: 'Percentage of usable wheel travel just before bottom out.',
        }) +
        '<p class="tn-hint">Open Cutaway for live oil flow, valve motion and pressure.</p>',
    ) +
    (front
      ? group(
          'Fork internals',
          ICON.drop,
          slider(p, 'oil', {
            hint: 'A smaller air gap means more oil and a stronger air spring near bottom out.',
          }) +
            `<div class="tn-stats">${stat('Fork stroke', 'fstroke', 'mm')}${stat('Air spring at bottom', 'air', 'N')}</div>`,
        )
      : group(
          'Linkage',
          ICON.link,
          slider(p, 'ratio') +
            slider(p, 'rising') +
            slider(p, 'stroke') +
            slider(p, 'mount') +
            slider(p, 'sprocket') +
            `<div class="tn-stats">${stat('Ratio at sag', 'atSag', ':1')}${stat('Chain angle', 'chainAngle', '°')}${stat('Axle offset', 'axleOffset', 'mm')}</div>` +
            `<div class="tn-stats">${stat('Usable travel', 'usable', 'mm')}${stat('Shock at sag', 'sstroke', 'mm')}</div><p class="tn-warn" data-warn hidden></p>`,
        ))
  )
}
function tiresHTML(p) {
  const tire = (e, name) =>
    group(
      name,
      ICON.tire,
      slider(p, e + 'r') +
        slider(p, e + 'bar') +
        slider(p, e + 'temp') +
        `<div class="tn-stats">${stat('Hot pressure', e + 'hot', 'bar')}${stat('Grip factor', e + 'grip', '%')}</div>`,
    )
  return (
    group(
      'Compound',
      ICON.tire,
      segmented(
        'compound',
        'Tire compound',
        [
          [0, 'Soft'],
          [1, 'Medium'],
          [2, 'Hard'],
        ],
        p.compound,
      ) +
        `<p class="tn-hint" data-stat="compound"></p>` +
        slider(p, 'mu'),
    ) +
    tire('f', 'Front tire') +
    tire('r', 'Rear tire') +
    group(
      'Drivetrain',
      ICON.gear,
      `<div class="tn-label">Gear</div>` +
        segmented(
          'gear',
          'Gear',
          [1, 2, 3, 4, 5, 6].map((g) => [g, String(g)]),
          p.gear,
        ) +
        slider(p, 'power') +
        slider(p, 'engine', { hint: 'Retarding force at the rear wheel when the throttle is closed.' }) +
        `<div class="tn-stats">${stat('Top of gear', 'top', 'km/h')}${stat('Drive at rear', 'drive', 'g')}</div>`,
    ) +
    group(
      'Body position',
      ICON.rider,
      slider(p, 'shift', { ends: ['Back', 'Neutral', 'Forward'] }) +
        slider(p, 'tuck', { ends: ['Upright', 'Full tuck'] }) +
        slider(p, 'hang', { ends: ['Left', 'Centered', 'Right'] }) +
        `<div class="tn-stats">${stat('Front load', 'bias', '%')}${stat('CoM height', 'cgnow', 'mm')}</div>`,
    )
  )
}
function geometryHTML(p) {
  return (
    group(
      'Chassis',
      ICON.frame,
      slider(p, 'base') +
        slider(p, 'rake') +
        slider(p, 'offset') +
        slider(p, 'trail', {
          hint: 'Trail follows rake, offset and front radius. Moving it changes the offset.',
        }) +
        slider(p, 'height') +
        slider(p, 'pivot') +
        slider(p, 'armAngle') +
        `<div class="tn-stats">${stat('Steering axis', 'axis', 'mm')}${stat('Swingarm', 'arm', '°')}</div>`,
    ) +
    group(
      'Mass & balance',
      ICON.mass,
      slider(p, 'kg') +
        slider(p, 'rider') +
        slider(p, 'bias') +
        slider(p, 'cg') +
        slider(p, 'fu') +
        slider(p, 'ru') +
        `<div class="tn-stats">${stat('Total', 'mass', 'kg')}${stat('Sprung', 'sprung', 'kg')}${stat('Front load', 'gbias', '%')}</div>`,
    )
  )
}

const TITLES = ['', 'Suspension', 'Tires & rider', 'Geometry']

export function tuning(host, p, tab, onChange) {
  const e = end ? 'r' : 'f'
  const root = document.createElement('div')
  root.className = 'tn tn-tab' + tab
  root.innerHTML =
    `<h3>${TITLES[tab] || ''}<button type="button" class="tn-reset" title="Reset this page to the preset" aria-label="Reset ${TITLES[tab]} to preset">${ICON.reset}</button></h3>` +
    (tab === 1 ? setupHTML(p, e) : tab === 2 ? tiresHTML(p) : geometryHTML(p))
  host.replaceChildren(root)
  const $ = (s) => root.querySelector(s)
  const all = (s) => [...root.querySelectorAll(s)]
  let scale = null // fixed graph scale during drags

  function change(key) {
    if (key === 'rake' || key === 'offset' || key === 'fr') {
      p.trail = trailOf(p)
      onChange(key)
      onChange('trail')
    } else if (key === 'trail') {
      p.offset = offsetOf(p, p.trail)
      onChange('trail')
      onChange('offset')
    } else onChange(key)
  }
  function paintSlider(el) {
    const t = ((el.value - el.min) / (el.max - el.min)) * 100
    const center = +el.min < 0 ? 50 : 0
    el.style.setProperty('--from', Math.min(t, center) + '%')
    el.style.setProperty('--to', Math.max(t, center) + '%')
    const out = root.querySelector(`output[data-key="${el.id}"]`)
    const d = decimals(el.step)
    const text = (+el.value).toFixed(d)
    if (out) out.innerHTML = text + '<span>' + el.dataset.unit + '</span>'
    el.setAttribute('aria-valuetext', text + ' ' + el.dataset.unit)
  }
  function sync(except) {
    for (const el of all('input[type=range]')) {
      if (el !== except && el.id in p) {
        const v = clamp(p[el.id], +el.min, +el.max)
        if (+el.value !== v) el.value = v
      }
      paintSlider(el)
    }
    for (const g of all('[data-seg]'))
      for (const b of g.children)
        b.setAttribute('aria-checked', String(+b.dataset.value === p[g.dataset.seg]))
    derived()
  }
  const put = (id, v) => {
    const el = root.querySelector(`[data-stat="${id}"]`)
    if (el) el.textContent = v
  }

  function derived() {
    const m = massProperties(p)
    if (tab === 1) {
      const t = p[e + 't'],
        s = sag(p, e),
        free = sag(p, e, 0)
      const corner = m.sprung * (e === 'f' ? m.balance : 1 - m.balance)
      const rate = (spring(p, e, s + 1) - spring(p, e, s - 1)) / 2
      put('rate', fmt(rate, 1))
      put('freq', fmt(Math.sqrt((rate * 1000) / corner) / (2 * Math.PI), 2))
      put('bottom', fmt(spring(p, e, t) / 1000, 2))
      put('free', fmt(free))
      put('static', fmt(s))
      put('pct', fmt((s / t) * 100))
      const w = (x) => clamp((x / t) * 100, 0, 100) + '%'
      $('[data-bar="free"]').style.width = w(free)
      $('[data-bar="static"]').style.width = w(s)
      $('[data-bar="target"]').style.left = target[e] + '%'
      put('zeta', fmt(p[e + 'c'] / 100, 2) + ' / ' + fmt(p[e + 'b'] / 100, 2))
      put('knee', fmt(KNEE / (e === 'f' ? Math.cos(p.rake * rad) : 2.55)))
      if (e === 'f') {
        put('fstroke', fmt(stroke(p, 'f', t)))
        const air = spring(p, 'f', t * 0.98) - spring({ ...p, oil: 1e9 }, 'f', t * 0.98)
        put('air', fmt(air))
      } else {
        const usable = rearLimit(p),
          geometry = rearGeometry(p, s)
        put('atSag', fmt(geometry.ratio, 2))
        put('chainAngle', fmt(geometry.chainAngle, 1))
        put('axleOffset', fmt(geometry.axleX, 1))
        put('usable', fmt(usable))
        put('sstroke', fmt(stroke(p, 'r', s), 1))
        const warn = $('[data-warn]')
        warn.hidden = usable >= t - 0.5
        warn.textContent = `Shock stroke limits wheel travel to ${fmt(usable)} of ${fmt(t)} mm.`
      }
      graph()
    } else if (tab === 2) {
      const optimum = [78, 65, 46][p.compound],
        factor = [1.055, 1, 0.93][p.compound]
      put('compound', `Works best near ${optimum} °C. Base grip ×${factor}.`)
      for (const x of ['f', 'r']) {
        const ref = x === 'r' ? 2.5 : 2.3
        const hot = (p[x + 'bar'] * (optimum + 273)) / (p[x + 'temp'] + 273)
        put(x + 'hot', fmt(hot, 2))
        const g = clamp(
          1 - 0.00011 * (p[x + 'temp'] - optimum) ** 2 - 0.075 * (p[x + 'bar'] - ref) ** 2,
          0.48,
          1,
        )
        put(x + 'grip', fmt(g * factor * 100))
      }
      const gear = gearRatios[p.gear]
      put('top', fmt(gearLimit(p.name, gear) * 3.6))
      put('drive', fmt(p.power * gear, 2))
      put('bias', fmt(m.bias * 100, 1))
      put('cgnow', fmt(m.cg))
    } else {
      put('axis', fmt(p.offset, 1) + ' off / ' + fmt(trailOf(p)) + ' tr')
      put('arm', fmt(Math.atan2(p.pivot - p.rr, p.base / 2 - 178) / rad + p.armAngle - 11, 1))
      put('mass', fmt(m.mass))
      put('sprung', fmt(m.sprung, 1))
      put('gbias', fmt(m.bias * 100, 1))
    }
  }

  // Force-velocity graph: x = shaft velocity mm/s, y = damper force N
  const VMAX = 600,
    X0 = 34,
    X1 = 292,
    Y0 = 10,
    Y1 = 150
  const vx = (v) => X0 + ((v + VMAX) / (2 * VMAX)) * (X1 - X0)
  const xv = (x) => ((x - X0) / (X1 - X0)) * 2 * VMAX - VMAX
  // Convert the wheel-referred damping curve to shaft coordinates using
  // virtual work. Show oil and shim effects at the chosen starting temperature.
  function shaftForce(q, v, s) {
    const ratio = e === 'f' ? Math.cos(q.rake * rad) : rearRatio(q, s)
    const wheelV = v * ratio
    const force = damping(q, e, wheelV, s)
    const h = mechanical(q, e, s, wheelV, 0, { damping: force })
    return (force + h.dampingCorrection) * ratio
  }
  const curve = (q, F) => {
    const s = sag(q, e)
    let d = ''
    for (let i = 0; i <= 80; i++) {
      const v = -VMAX + (i / 80) * 2 * VMAX
      d += (i ? 'L' : 'M') + vx(v).toFixed(1) + ' ' + F(shaftForce(q, v, s)).toFixed(1)
    }
    return d
  }
  function graph() {
    const g = $('[data-graph]')
    if (!g) return
    const s = sag(p, e)
    const peak = Math.max(...[-VMAX, VMAX].map((v) => Math.abs(shaftForce(p, v, s))), 50)
    const top = scale ?? Math.ceil((peak * 1.2) / 500) * 500
    const fy = (f) => (Y0 + Y1) / 2 - (f / top) * ((Y1 - Y0) / 2)
    const ref = base(p)
    const knee = KNEE / (e === 'f' ? Math.cos(p.rake * rad) : 2.55)
    const grid = [-1, -0.5, 0.5, 1]
      .map((k) => `<line x1="${X0}" x2="${X1}" y1="${fy(top * k)}" y2="${fy(top * k)}" class="g"/>`)
      .join('')
    g.innerHTML =
      grid +
      `<line x1="${X0}" x2="${X1}" y1="${fy(0)}" y2="${fy(0)}" class="axis"/><line x1="${vx(0)}" x2="${vx(0)}" y1="${Y0}" y2="${Y1}" class="axis"/>` +
      [knee, -knee]
        .map((k) => `<line x1="${vx(k)}" x2="${vx(k)}" y1="${Y0}" y2="${Y1}" class="knee"/>`)
        .join('') +
      `<text x="${X0 - 4}" y="${fy(top) + 4}" text-anchor="end">${fmt(top / 1000, 1)}k</text><text x="${X0 - 4}" y="${fy(-top) + 4}" text-anchor="end">−${fmt(top / 1000, 1)}k</text><text x="${X0 - 4}" y="${fy(0) + 4}" text-anchor="end">0</text>` +
      `<text x="${X1}" y="${Y1 + 15}" text-anchor="end">${VMAX} mm/s</text><text x="${X0}" y="${Y1 + 15}">−${VMAX}</text>` +
      `<text x="${X1 - 4}" y="${Y0 + 12}" text-anchor="end" class="lc">Compression</text><text x="${X0 + 4}" y="${Y1 - 4}" class="lr">Rebound</text>` +
      `<path d="${curve(ref, fy)}" class="ref"/><path d="${curve(p, fy)}" class="cur"/>` +
      `<circle r="4.5" class="dot" data-dot hidden/>`
    g.fy = fy
    g.top = top
  }
  function graphPoint(ev) {
    const g = $('[data-graph]'),
      r = g.getBoundingClientRect()
    const x = ((ev.clientX - r.left) / r.width) * 300,
      y = ((ev.clientY - r.top) / r.height) * 170
    const v = clamp(xv(x), -VMAX, VMAX)
    const f = (((Y0 + Y1) / 2 - y) / ((Y1 - Y0) / 2)) * g.top
    return { v, f }
  }
  function graphKey(v) {
    const s = sag(p, e)
    const hiKey = e + (v >= 0 ? 'hi' : 'hb')
    const probe = (k, val) => shaftForce({ ...p, [k]: val }, v, s)
    return probe(hiKey, 100) !== probe(hiKey, 0) ? hiKey : e + (v >= 0 ? 'c' : 'b')
  }
  function readout(v) {
    const g = $('[data-graph]'),
      s = sag(p, e)
    const f = shaftForce(p, v, s),
      dot = g.querySelector('[data-dot]')
    dot.removeAttribute('hidden')
    dot.setAttribute('cx', vx(v))
    dot.setAttribute('cy', g.fy(f))
    const k = graphKey(v)
    $('[data-readout]').textContent =
      `${fmt(Math.abs(v))} mm/s ${v >= 0 ? 'bump' : 'rebound'} · ${fmt(Math.abs(f))} N · ${spec(k)[0].toLowerCase()}`
  }

  // Events
  root.addEventListener('input', (ev) => {
    const el = ev.target
    if (el.type !== 'range') return
    if (el.id === 'tn-target') {
      target[e] = +el.value
      sync(el)
      return
    }
    p[el.id] = +el.value
    change(el.id)
    sync(el)
  })
  root.addEventListener('dblclick', (ev) => {
    const el = ev.target
    if (el.type !== 'range' || !(el.id in p)) return
    p[el.id] = base(p)[el.id]
    change(el.id)
    sync()
  })
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b) return
    if (b.parentElement.id === 'ends') {
      const i = [...b.parentElement.children].indexOf(b)
      if (i !== end) {
        end = i
        const top = host.scrollTop
        tuning(host, p, tab, onChange)
        host.scrollTop = top
        host.querySelector('#ends button:nth-child(' + (i + 1) + ')').focus()
      }
    } else if (b.closest('[data-seg]')) {
      const key = b.closest('[data-seg]').dataset.seg
      p[key] = +b.dataset.value
      change(key)
      sync()
    } else if (b.dataset.act === 'calibrate') {
      p[e + 'p'] = calibrate(p, e, (target[e] / 100) * p[e + 't'])
      change(e + 'p')
      sync()
    } else if (b.classList.contains('tn-reset')) {
      const initial = base(p)
      const keys = all('input[type=range]')
        .map((el) => el.id)
        .filter((k) => k in p)
      if (tab === 2) keys.push('compound', 'gear')
      for (const k of keys) p[k] = initial[k]
      if (keys.includes('rake') || keys.includes('fr')) p.offset = initial.offset
      for (const k of keys) onChange(k)
      if (tab !== 1) change('rake')
      sync()
    }
  })
  root.addEventListener('keydown', (ev) => {
    const seg = ev.target.closest?.('[data-seg]')
    if (!seg || !['ArrowLeft', 'ArrowRight'].includes(ev.key)) return
    ev.preventDefault()
    const items = [...seg.children],
      i = items.indexOf(ev.target)
    const next = items[(i + (ev.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length]
    next.focus()
    next.click()
  })
  const g = $('[data-graph]')
  if (g) {
    let drag = null
    g.addEventListener('pointerdown', (ev) => {
      const { v } = graphPoint(ev)
      drag = graphKey(v)
      scale = g.top
      g.setPointerCapture(ev.pointerId)
      ev.preventDefault()
      g.dispatchEvent(new PointerEvent('pointermove', ev))
    })
    g.addEventListener('pointermove', (ev) => {
      const pt = graphPoint(ev)
      if (drag && Math.abs(pt.v) > 8 && Math.sign(pt.v) === (/(c|hi)$/.test(drag) ? 1 : -1)) {
        const s = sag(p, e)
        const f0 = shaftForce({ ...p, [drag]: 0 }, pt.v, s)
        const f1 = shaftForce({ ...p, [drag]: 1 }, pt.v, s) - f0
        if (f1) {
          const [, min, max] = spec(drag)
          p[drag] = Math.round(clamp((pt.f - f0) / f1, min, max))
          change(drag)
          sync()
        }
      }
      readout(pt.v)
    })
    const stop = () => {
      drag = null
      scale = null
      graph()
    }
    g.addEventListener('pointerup', stop)
    g.addEventListener('pointercancel', stop)
    g.addEventListener('pointerleave', () => {
      if (!drag) {
        $('[data-readout]').textContent = ''
        g.querySelector('[data-dot]').setAttribute('hidden', '')
      }
    })
  }
  sync()
  return root
}
