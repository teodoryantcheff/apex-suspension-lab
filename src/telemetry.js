import './telemetry.css'
import { scenarios } from './runs.js'
import { results } from './results.js'

// Interactive telemetry for the suspension lab. telemetry(host, state) is called every
// animation frame while the dialog is open: the DOM skeleton is built once, heavy chart
// geometry is cached per data set and only the cursor and readouts update per frame.

const W = 460,
  L = 56,
  R = 456,
  PW = R - L
const G = 9.81
const deg = 180 / Math.PI
const COL = { f: '#fa550f', r: '#25262a', b: '#2f7de1', x: '#14a37f' }

const num = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '—')
const pct = (v) => (Number.isFinite(v) ? Math.round(v * 100) + '%' : '—')
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// Channel definitions: each returns [front, rear] (or a single value) for a snapshot.
const CHANNELS = [
  {
    id: 'travel',
    title: 'Suspension travel',
    unit: 'mm',
    pair: (s) => [s.f.travel, s.r.travel],
    zero: true,
    note: 'Wheel travel from full extension. Flat tops at the stroke limit mean bottoming.',
  },
  {
    id: 'velocity',
    title: 'Wheel travel velocity',
    unit: 'mm/s',
    pair: (s) => [s.f.velocity, s.r.velocity],
    sym: true,
    note: 'Positive is compression. Spikes above ~135 mm/s move into high-speed damping.',
  },
  {
    id: 'load',
    title: 'Tire normal load',
    unit: 'N',
    pair: (s) => [s.f.normal, s.r.normal],
    zero: true,
    note: 'Near zero means the wheel is unloaded: wheelie, stoppie or airborne over a bump.',
  },
  {
    id: 'grip',
    title: 'Grip demand',
    unit: '%',
    pair: (s) => [s.f.use * 100, s.r.use * 100],
    zero: true,
    limit: 100,
    note: 'Combined friction-circle use. Above 100% the tire slides.',
  },
  {
    id: 'accel',
    title: 'Acceleration',
    unit: 'g',
    single: [
      ['Long.', (s) => s.g, COL.f],
      ['Lateral', (s) => s.lateral, COL.r],
      ['Vertical', (s) => s.verticalG ?? 0, COL.x],
    ],
    sym: true,
    note: 'Longitudinal (drive +), cornering and sprung-mass vertical acceleration.',
  },
  {
    id: 'speed',
    title: 'Speed & pitch',
    unit: 'km/h',
    single: [['Speed', (s) => s.speed * 3.6, COL.f]],
    second: ['Pitch °', (s) => s.pitch * deg, COL.r],
    zero: true,
    note: 'Road speed with chassis pitch (dashed, right scale). Nose-down pitch shows as dive.',
  },
  {
    id: 'slip',
    title: 'Slip angle',
    unit: '°',
    pair: (s) => [Math.abs(s.f.angle || 0) * deg, Math.abs(s.r.angle || 0) * deg],
    zero: true,
    note: 'Lateral slip of each tire. Rear above front indicates oversteer / rear step-out.',
  },
  {
    id: 'steering',
    title: 'Steering and frame twist',
    unit: '°',
    sym: true,
    single: [
      ['Bars', (s) => s.steer * deg, COL.f],
      ['Frame', (s) => s.flex * deg, COL.r],
    ],
    note: 'Positive angles point right. Frame twist changes the front wheel heading relative to the bars.',
  },
  {
    id: 'torque',
    title: 'Steering torque',
    unit: 'N·m',
    sym: true,
    single: [
      ['Rider', (s) => s.barTorque, COL.f],
      ['Gyro', (s) => s.gyroTorque, COL.r],
      ['Alignment', (s) => s.alignTorque, COL.x],
    ],
    note: 'The rider channel includes steering assistance when enabled. The damper additionally opposes rotation.',
  },
  {
    id: 'roll',
    title: 'Roll response',
    unit: '°',
    single: [
      ['Bike', (s) => s.lean, COL.f],
      ['Rider', (s) => s.riderLean, COL.r],
    ],
    note: 'The torso follows the frame with a delay and can lean independently.',
  },
  {
    id: 'pressure',
    title: 'Damper pressure',
    unit: 'bar',
    zero: true,
    pair: (s) => [s.f.hydraulics.pressure, s.r.hydraulics.pressure],
    note: 'Estimated high-side oil pressures in the two dampers.',
  },
  {
    id: 'oil',
    title: 'Oil temperature',
    unit: '°C',
    pair: (s) => [s.f.hydraulics.heat, s.r.hydraulics.heat],
    note: 'Oil heats as the damper dissipates energy. Lower viscosity changes the bleed response.',
  },
  {
    id: 'flow',
    title: 'Damper oil flow',
    unit: 'L/min',
    sym: true,
    pair: (s) => [s.f.hydraulics.flow, s.r.hydraulics.flow],
    note: 'Positive flow indicates compression. Reverse flow indicates rebound.',
  },
  {
    id: 'temp',
    title: 'Tire temperature',
    unit: '°C',
    pair: (s) => [s.f.temperature, s.r.temperature],
    note: 'Carcass temperature. Grip peaks near the working window and fades either side.',
  },
]

function series(frames, ch) {
  if (!frames?.length) return []
  if (ch.pair) return [0, 1].map((k) => frames.map((s) => [s.time, ch.pair(s)[k]]))
  return ch.single.map(([, fn]) => frames.map((s) => [s.time, fn(s)]))
}

function extent(lists, ch) {
  let lo = Infinity,
    hi = -Infinity
  for (const l of lists)
    for (const [, v] of l)
      if (Number.isFinite(v)) {
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
  if (!Number.isFinite(lo)) {
    lo = 0
    hi = 1
  }
  if (ch.zero) lo = Math.min(0, lo)
  if (ch.limit) hi = Math.max(hi, ch.limit * 1.1)
  if (ch.sym) {
    const m = Math.max(Math.abs(lo), Math.abs(hi), 1e-3)
    lo = -m
    hi = m
  }
  if (hi - lo < 1e-6) hi = lo + 1
  const pad = (hi - lo) * 0.06
  return [ch.zero && lo === 0 ? 0 : lo - pad, hi + pad]
}

function poly(list, t0, span, y) {
  let out = ''
  const step = Math.max(1, Math.floor(list.length / 600))
  for (let i = 0; i < list.length; i += step) {
    const [t, v] = list[i]
    const x = L + ((t - t0) / span) * PW
    if (x < L - 0.5 || x > R + 0.5 || !Number.isFinite(v)) continue
    out += x.toFixed(1) + ',' + y(v).toFixed(1) + ' '
  }
  return out.trim()
}

function axis(lo, hi, top, h, unit) {
  const y = (v) => top + h - ((v - lo) / (hi - lo)) * h
  let s = ''
  for (let i = 0; i <= 2; i++) {
    const v = lo + ((hi - lo) * i) / 2
    const d = Math.abs(hi - lo) < 3 ? 2 : Math.abs(hi - lo) < 30 ? 1 : 0
    s += `<text x="0" y="${(y(v) + 4).toFixed(1)}" class="tmTick">${num(v, d)} ${unit}</text><path d="M${L} ${y(v).toFixed(1)}H${R}" class="tmGrid"/>`
  }
  if (lo < 0 && hi > 0) s += `<path d="M${L} ${y(0).toFixed(1)}H${R}" class="tmZero"/>`
  return { s, y }
}

// Build chart geometry (everything except the cursor).
function chartSVG(ch, ctx) {
  const { frames, other, previous, t0, span, compare } = ctx
  const H = 118,
    top = 6,
    h = H - 22
  const main = series(frames, ch)
  const alt = compare ? series(other, ch) : []
  const prev = !compare && previous ? series(previous, ch) : []
  const [lo, hi] = extent([...main, ...alt, ...prev], ch)
  const { s: grid, y } = axis(lo, hi, top, h, ch.unit)
  let body = grid
  if (ch.limit) body += `<path d="M${L} ${y(ch.limit).toFixed(1)}H${R}" class="tmLimit"/>`
  if (ch.id === 'travel') {
    const p = frames[0]?.p
    if (p)
      for (const [k, e] of [
        [0, 'f'],
        [1, 'r'],
      ]) {
        const max = p[e + 't']
        if (max <= hi)
          body += `<path d="M${L} ${y(max).toFixed(1)}H${R}" class="tmLimit" stroke="${k ? COL.r : COL.f}"/>`
      }
  }
  const colors = ch.pair ? [COL.f, COL.r] : ch.single.map((c) => c[2])
  // Polyline order is kept stable: previous first, then current, per channel.
  const pt0 = previous?.[0]?.time ?? 0
  const ot0 = other?.[0]?.time ?? t0
  main.forEach((list, k) => {
    if (prev[k])
      body += `<polyline points="${poly(prev[k], pt0, span, y)}" fill="none" stroke="${colors[k]}" stroke-opacity=".5" stroke-dasharray="4 3" stroke-width="1.5"/>`
    if (alt[k])
      body += `<polyline points="${poly(alt[k], ot0, span, y)}" fill="none" stroke="${colors[k]}" stroke-opacity=".55" stroke-dasharray="1.5 2.5" stroke-width="2"/>`
    body += `<polyline points="${poly(list, t0, span, y)}" fill="none" stroke="${colors[k]}" stroke-width="${ch.id === 'travel' ? 2.5 : 1.8}"/>`
  })
  if (ch.second) {
    const [, fn, c] = ch.second
    const l2 = frames.map((s) => [s.time, fn(s)])
    const [a, b] = extent([l2], { sym: true })
    const y2 = (v) => top + h - ((v - a) / (b - a)) * h
    body += `<path d="${'M' + poly(l2, t0, span, y2).replace(/ /g, 'L')}" fill="none" stroke="${c}" stroke-dasharray="5 3" stroke-width="1.5"/>`
    body += `<text x="${R}" y="${top + 9}" text-anchor="end" class="tmTick">±${num(b, 1)}°</text>`
  }
  // Event marks (bottoming/topping) on travel.
  if (ch.id === 'travel')
    for (const s of frames) {
      if (s.f.bottom || s.r.bottom) {
        const x = L + ((s.time - t0) / span) * PW
        if (x >= L && x <= R) body += `<path d="M${x.toFixed(1)} ${top}v4" class="tmEvent"/>`
      }
    }
  // time axis
  const ticks = span <= 4 ? 0.5 : span <= 10 ? 1 : span <= 30 ? 5 : 10
  for (let t = 0; t <= span + 1e-6; t += ticks) {
    const x = L + (t / span) * PW
    body += `<text x="${x.toFixed(1)}" y="${H - 3}" text-anchor="middle" class="tmTick">${num(t, ticks < 1 ? 1 : 0)}</text>`
  }
  return { svg: body, H, y }
}

// ---------- Diagnosis ----------
function analyse(frames) {
  const ev = []
  if (!frames?.length) return { ev, stats: null }
  const p = frames[0].p || {}
  const add = (key, i, sev, title, text) => {
    const last = ev.findLast((e) => e.key === key)
    if (last && frames[i].time - last.end < 0.25) {
      last.end = frames[i].time
      last.n++
      return last
    }
    const e = { key, start: frames[i].time, end: frames[i].time, n: 1, sev, title, text }
    ev.push(e)
    return e
  }
  const st = {
    fMax: 0,
    rMax: 0,
    fMin: Infinity,
    rMin: Infinity,
    vMax: 0,
    gMin: 0,
    gMax: 0,
    lat: 0,
    fUse: 0,
    rUse: 0,
    fTemp: 0,
    rTemp: 0,
    fPack: 0,
    rPack: 0,
    pitchMin: 0,
    pitchMax: 0,
  }
  frames.forEach((s, i) => {
    const { f, r } = s
    st.fMax = Math.max(st.fMax, f.travel)
    st.rMax = Math.max(st.rMax, r.travel)
    st.fMin = Math.min(st.fMin, f.travel)
    st.rMin = Math.min(st.rMin, r.travel)
    st.vMax = Math.max(st.vMax, Math.abs(f.velocity), Math.abs(r.velocity))
    st.gMin = Math.min(st.gMin, s.g)
    st.gMax = Math.max(st.gMax, s.g)
    st.lat = Math.max(st.lat, Math.abs(s.lateral))
    st.fUse = Math.max(st.fUse, f.use)
    st.rUse = Math.max(st.rUse, r.use)
    st.fTemp = Math.max(st.fTemp, f.temperature)
    st.rTemp = Math.max(st.rTemp, r.temperature)
    st.fPack = Math.max(st.fPack, f.packing || 0)
    st.rPack = Math.max(st.rPack, r.packing || 0)
    st.pitchMin = Math.min(st.pitchMin, s.pitch)
    st.pitchMax = Math.max(st.pitchMax, s.pitch)
    const total = Math.max(1, f.normal + r.normal)
    if (s.crash) {
      add(
        'fall',
        i,
        'bad',
        s.crash + ' · simulated',
        s.crash === 'High-side'
          ? 'The rear tire recovered lateral force during a slide. Watch the reversal in roll.'
          : s.crash === 'Rollover'
            ? 'The center of mass passed the support contact. The model stops rotation at this threshold.'
            : 'The modeled bike exceeded its stability limit. The slide is a first-impact approximation.',
      )
      return
    }
    if (Math.max(f.hydraulics.cavitation, r.hydraulics.cavitation) > 0.08)
      add(
        'void',
        i,
        'warn',
        'Damper cavitation',
        'Low estimated pressure reduced damping. Inspect oil flow and pressure in Cutaway.',
      )
    if (f.bottom)
      add(
        'fb',
        i,
        'bad',
        'Front bottoming',
        'The fork reached the end of its stroke. Add front compression (high-speed for bumps), spring rate, preload or oil level.',
      )
    if (r.bottom)
      add(
        'rb',
        i,
        'bad',
        'Rear bottoming',
        'The shock used all of its stroke. Increase rear spring rate, preload or high-speed compression.',
      )
    // Weight transfer alone can unload one end until its spring fully extends it.
    // Damping only affects how quickly that happens. The end stays extended for a
    // moment after the acceleration stops, which still belongs to the same event.
    const lasting = (key) => {
      const e = ev.findLast((e) => e.key === key)
      return !!e && s.time - e.end < 0.25
    }
    if (f.top && (s.g > 0.1 || lasting('fe')))
      add(
        'fe',
        i,
        'info',
        'Front fully extended',
        'Acceleration moved weight rearward and the spring pushed the fork to full extension. Less drive, less front preload or moving the rider forward keeps some travel in reserve.',
      )
    else if (f.top)
      add(
        'ft',
        i,
        'warn',
        'Front topping out',
        'The fork hit full extension. Add front rebound damping or reduce preload.',
      )
    if (r.top && (s.g < -0.1 || lasting('re')))
      add(
        're',
        i,
        'info',
        'Rear fully extended',
        'Braking moved weight forward and the spring pushed the shock to full extension. Gentler braking, less rear preload or moving the rider back keeps some travel in reserve.',
      )
    else if (r.top) add('rt', i, 'warn', 'Rear topping out', 'The shock fully extended. Add rear rebound damping.')
    if (f.normal / total < 0.03 && r.normal > 0.5 * total && s.g > 0.05)
      add(
        'wh',
        i,
        'warn',
        'Wheelie',
        'The front tire carried almost no load. Try less drive or move the simulated rider forward to see how load transfer changes.',
      )
    if (r.normal / total < 0.03 && f.normal > 0.5 * total && s.g < -0.1)
      add(
        'st',
        i,
        'warn',
        'Stoppie',
        'The rear tire unloaded under braking. Brake more progressively or move the rider back.',
      )
    if (f.normal < 1 && r.normal < 1) add('air', i, 'info', 'Airborne', 'Both tires left the road.')
    else if ((f.normal < 1 || r.normal < 1) && Math.abs(s.g) <= 0.05)
      add(
        f.normal < 1 ? 'fu' : 'ru',
        i,
        'info',
        (f.normal < 1 ? 'Front' : 'Rear') + ' wheel unloaded',
        'The tire lost contact over the bump. Less rebound or compression damping helps it follow the road.',
      )
    if (f.use > 1.02 && Math.abs(s.lateral) > 0.15)
      add(
        'wo',
        i,
        'bad',
        'Front washout risk',
        'Front grip demand exceeded the friction circle while cornering. Reduce lean or front braking, warm the tire or check pressure.',
      )
    else if (f.use > 1.02)
      add(
        'lk',
        i,
        'bad',
        'Front tire saturated',
        'Front braking demand exceeded available grip (lock-up risk). Brake more progressively.',
      )
    if (r.use > 1.02 && (Math.abs(s.sideSpeed || 0) > 0.3 || Math.abs(s.lateral) > 0.15))
      add(
        'rs',
        i,
        'bad',
        'Rear slide risk',
        'The rear exceeded its grip while cornering. Reduce throttle or lean, or soften rear rebound to keep the tire loaded.',
      )
    else if (r.use > 1.02)
      add(
        'ws',
        i,
        'warn',
        'Rear grip limit',
        'Rear drive or braking demand exceeded grip (wheelspin or lock-up).',
      )
  })
  const sagF = p.ft ? frames[0].f.travel : 0
  if (st.fPack > 0.35 || st.rPack > 0.35) {
    const i = frames.findIndex((s) => (s.f.packing || 0) > 0.35 || (s.r.packing || 0) > 0.35)
    add(
      'pk',
      Math.max(0, i),
      'warn',
      'Packing down',
      'The suspension was still deep in its travel at the next hit. Compare a run with less rebound damping to check recovery.',
    )
  }
  if (p.ft && st.fMax - sagF > p.ft * 0.32 && st.gMin < -0.3) {
    const i = frames.findIndex((s) => s.f.travel === st.fMax)
    add(
      'dv',
      Math.max(0, i),
      'info',
      'Brake dive',
      `Front compressed ${num(st.fMax - sagF)} mm under braking. More front low-speed compression or spring reduces dive.`,
    )
  }
  return { ev, stats: st }
}

// ---------- DOM ----------
const VIEWS = [
  ['Ride', ['travel', 'velocity', 'load']],
  ['Grip', ['grip', 'slip', 'accel', 'temp']],
  ['Chassis', ['steering', 'torque', 'roll', 'speed']],
  ['Dampers', ['pressure', 'flow', 'oil']],
  ['All', CHANNELS.map((c) => c.id)],
]

function frameAt(frames, time) {
  let lo = 0,
    hi = frames.length - 1
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (frames[m].time < time) lo = m + 1
    else hi = m
  }
  return lo
}
function skeleton(host) {
  host.innerHTML = `<div class="tm">
  <div class="tmBar">
    <div class="tmSeg" role="tablist">${VIEWS.map(([n], i) => `<button data-view="${i}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div>
    <div class="spacer"></div><small id="range"></small>
  </div>
  <div id="tmResult"></div>
  <div class="tmKpis" id="tmKpis"></div>
  <h3>Suspension travel</h3><div class="legend tmLegend" id="tmLegend"></div>
  <div class="tmChart" data-ch="travel"><svg viewBox="0 0 ${W} 118" id="trace"></svg><svg viewBox="0 0 ${W} 118" class="tmCursor"></svg></div>
  <p id="previous"></p>
  <div id="tmCharts"></div>
  <div class="tmScrub"><button class="tmStep" data-step="-10" aria-label="Back 0.1 s">‹‹</button><button class="tmStep" data-step="-1" aria-label="Back one frame">‹</button>
    <input type="range" id="tmScrub" min="0" max="0" value="0" aria-label="Scrub time"/><button class="tmStep" data-step="1" aria-label="Forward one frame">›</button><button class="tmStep" data-step="10" aria-label="Forward 0.1 s">››</button><output id="tmTime"></output></div>
  <h3>Diagnosis</h3><div id="tmDiag" class="tmDiag"></div>
  <h3>Readout at cursor</h3><div id="numbers"></div>
  <div class="tmActions"><button id="rerun">Run bump test</button><small id="tmHint">Click or drag a chart to scrub. Arrow keys step frames.</small></div>
</div>`
  return host.firstElementChild
}

let state = null

export function telemetry(host, opts) {
  const {
    a,
    b = null,
    frames = [],
    other = null,
    previous = null,
    index = 0,
    seek,
    rerun,
    course = '',
    finished = false,
    change = '',
    reference = 'Previous',
    busy = false,
  } = opts || {}
  if (!host) return
  let root = host.querySelector(':scope > .tm')
  if (!root || !state || state.host !== host) {
    root = skeleton(host)
    state = { host, view: 0, key: '', geo: {}, ana: null }
    root.querySelectorAll('[data-view]').forEach((btn) =>
      btn.addEventListener('click', () => {
        state.view = +btn.dataset.view
        root.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x === btn))
        state.key = ''
        telemetry(host, state.opts)
      }),
    )
    host.querySelector('#rerun').addEventListener('click', () => state.opts.rerun?.())
    const scrub = host.querySelector('#tmScrub')
    scrub.addEventListener('input', () => state.opts.seek?.(+scrub.value))
    root.querySelectorAll('.tmStep').forEach((btn) =>
      btn.addEventListener('click', () => {
        const n = state.opts.frames?.length || 0
        state.opts.seek?.(Math.max(0, Math.min(n - 1, (state.opts.index || 0) + +btn.dataset.step)))
      }),
    )
    root.addEventListener('keydown', (e) => {
      if (e.target.matches('input')) return
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (!d) return
      e.preventDefault()
      const n = state.opts.frames?.length || 0
      state.opts.seek?.(Math.max(0, Math.min(n - 1, (state.opts.index || 0) + d * (e.shiftKey ? 10 : 1))))
    })
    root.addEventListener('pointerdown', (e) => {
      const chart = e.target.closest('.tmChart')
      if (!chart) return
      chart.setPointerCapture(e.pointerId)
      const move = (ev) => {
        const box = chart.getBoundingClientRect()
        const x = ((ev.clientX - box.left) / box.width) * W
        const o = state.opts,
          fr = o.frames
        if (!fr?.length) return
        o.seek?.(frameAt(fr, state.t0 + ((x - L) / PW) * state.span))
      }
      move(e)
      chart.onpointermove = move
      chart.onpointerup = chart.onpointercancel = () => (chart.onpointermove = null)
    })
    root.tabIndex = -1
  }
  state.opts = opts
  const compare = !!(b && other?.length)
  const cur = frames[Math.max(0, Math.min(frames.length - 1, index))] || a
  const t0 = frames[0]?.time ?? 0
  const tEnd = frames[frames.length - 1]?.time ?? t0
  const span = Math.max(
    0.5,
    Math.ceil(
      Math.max(
        tEnd - t0,
        previous?.length ? previous[previous.length - 1].time - previous[0].time : 0,
        compare ? other[other.length - 1].time - other[0].time : 0,
      ) *
        10 -
        1e-6,
    ) / 10,
  )
  state.t0 = t0
  state.span = span

  // Range label (tests rely on 'Last bump' at a finished bump).
  const label = course === 'bump' && finished ? 'Last bump' : scenarios[course]?.[0] || 'Live'
  host.querySelector('#range').textContent = label + ' · ' + num(span, span < 10 ? 1 : 0) + ' s'
  const rerunButton = host.querySelector('#rerun')
  rerunButton.setAttribute('aria-busy', busy)
  rerunButton.textContent = busy
    ? 'Calculating…'
    : course
      ? 'Repeat ' + scenarios[course][0].toLowerCase()
      : 'Run bump test'

  // Rebuild geometry only when data changes.
  const key = [
    state.view,
    frames.length,
    t0,
    tEnd,
    compare && other.length,
    previous?.length,
    previous?.[0]?.time,
    frames[0]?.p?.ft,
  ].join('|')
  if (key !== state.key || state.source !== frames) {
    state.source = frames
    state.key = key
    const ctx = { frames, other, previous, t0, span, compare }
    const travel = chartSVG(CHANNELS[0], ctx)
    host.querySelector('#trace').innerHTML = travel.svg
    state.geo = { travel }
    const ids = VIEWS[state.view][1].filter((id) => id !== 'travel')
    host.querySelector('#tmCharts').innerHTML = ids
      .map((id) => {
        const ch = CHANNELS.find((c) => c.id === id)
        const g = chartSVG(ch, ctx)
        state.geo[id] = g
        const leg = ch.pair
          ? '<span>Front</span><span>Rear</span>'
          : ch.single.map(([n, , c]) => `<span style="--c:${c}">${n}</span>`).join('') +
            (ch.second ? `<span class="dash" style="--c:${ch.second[2]}">${ch.second[0]}</span>` : '')
        return `<section class="tmPanel"><h3 title="${esc(ch.note)}">${ch.title}</h3><div class="legend tmLegend">${leg}<div class="spacer"></div><small>${esc(ch.note)}</small></div>
        <div class="tmChart" data-ch="${id}"><svg viewBox="0 0 ${W} ${g.H}">${g.svg}</svg><svg viewBox="0 0 ${W} ${g.H}" class="tmCursor"></svg></div></section>`
      })
      .join('')
    host.querySelector('#tmLegend').innerHTML =
      '<span>Front</span><span>Rear</span>' +
      (compare ? '<span class="dot">Setup B</span>' : previous ? '<span class="dash">Previous</span>' : '') +
      '<span class="tick">Bottoming</span>'
    host.querySelector('#previous').textContent = compare
      ? 'Dotted lines show setup B on the same course.'
      : previous
        ? course === 'bump' || !course
          ? 'Dashed lines show the previous bump test.'
          : 'Dashed lines show the previous run.'
        : ''
    if (previous && !compare && change) host.querySelector('#previous').textContent += ' ' + change + '.'
    state.ana = analyse(frames)
    state.anaB = compare ? analyse(other) : previous ? analyse(previous) : null
    renderDiag(host, state, compare)
    renderResult(
      host,
      course ? results(course, compare ? [other, frames] : previous ? [frames, previous] : [frames]) : [],
      compare ? 'B' : reference,
    )
  }

  // Cursor + scrubber
  const ct = cur?.time ?? t0
  const cx = L + ((ct - t0) / span) * PW
  host.querySelectorAll('.tmChart').forEach((c) => {
    const g = state.geo[c.dataset.ch]
    const svg = c.querySelector('.tmCursor')
    if (!g || !cur) {
      svg.innerHTML = ''
      return
    }
    const ch = CHANNELS.find((x) => x.id === c.dataset.ch)
    const vals = ch.pair ? ch.pair(cur) : ch.single.map(([, fn]) => fn(cur))
    const colors = ch.pair ? [COL.f, COL.r] : ch.single.map((s) => s[2])
    svg.innerHTML =
      `<path d="M${cx.toFixed(1)} 4V${g.H - 14}" class="tmCur"/>` +
      vals
        .map((v, k) =>
          Number.isFinite(v)
            ? `<circle cx="${cx.toFixed(1)}" cy="${g.y(v).toFixed(1)}" r="3.2" fill="${colors[k]}" stroke="white" stroke-width="1.5"/>`
            : '',
        )
        .join('')
  })
  const scrub = host.querySelector('#tmScrub')
  scrub.max = Math.max(0, frames.length - 1)
  scrub.style.setProperty('--to', (100 * index) / Math.max(1, frames.length - 1) + '%')
  if (document.activeElement !== scrub) scrub.value = index
  scrub.disabled = frames.length < 2
  host.querySelector('#tmTime').textContent = num(ct - t0, 2) + ' s'

  renderKpis(
    host,
    compare
      ? [
          ['A', cur, state.ana],
          ['B', b, state.anaB],
        ]
      : [['', cur, state.ana]],
  )
  renderNumbers(host, cur, compare ? b : null)
}

// Each side is [label, sample at the cursor, analysis].
function renderKpis(host, sides) {
  if (!sides[0][1]) return
  const tile = (title, value, sub, level = () => 0) => {
    const cls = ['', 'warn', 'bad'][Math.max(...sides.map(level))]
    const values = sides.map((side) => `<b>${side[0] && `<i>${side[0]}</i>`}${value(side)}</b>`).join('')
    return `<div class="tmKpi ${cls}"><small>${title}</small>${values}<span>${sub}</span></div>`
  }
  const used = ([, s, ana], e) => Math.round((100 * ana.stats[e + 'Max']) / s.p[e + 't'])
  const both = (fn) => sides.map(fn).join(' / ')
  host.querySelector('#tmKpis').innerHTML =
    tile('Speed', ([, s]) => num(s.speed * 3.6) + ' km/h', 'pitch ' + both(([, s]) => num(s.pitch * deg, 1) + '°')) +
    tile(
      'Travel used',
      (side) => used(side, 'f') + ' / ' + used(side, 'r') + '%',
      'front / rear peak',
      (side) => {
        const most = Math.max(used(side, 'f'), used(side, 'r'))
        return most >= 98 ? 2 : most > 90 ? 1 : 0
      },
    ) +
    tile(
      'Peak grip',
      ([, , { stats }]) => pct(stats.fUse) + ' / ' + pct(stats.rUse),
      'front / rear',
      ([, , { stats }]) => {
        const most = Math.max(stats.fUse, stats.rUse)
        return most > 1 ? 2 : most > 0.85 ? 1 : 0
      },
    ) +
    tile(
      'Accel range',
      ([, , { stats }]) => num(stats.gMin, 2) + ' … ' + num(stats.gMax, 2) + ' g',
      'lat ' + both(([, , { stats }]) => num(stats.lat, 2)) + ' g',
    )
}

// The first column is the run on screen. With two setups, A comes first and the
// last column describes B relative to A.
function renderResult(host, rows, name) {
  const el = host.querySelector('#tmResult')
  el.hidden = !rows.length
  if (!rows.length) return
  const compare = name === 'B'
  const pair = rows[0].cells.length > 1
  const head = compare ? ['A', 'B', 'B vs A'] : pair ? ['This run', name, 'Change'] : ['This run']
  el.innerHTML = `<table><thead><tr><th scope="col">Result</th>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows
    .map(({ label, cells, change, better }) => {
      const shown = compare ? cells.toReversed() : cells
      const cls = better === null ? '' : better ? 'better' : 'worse'
      return `<tr><th scope="row">${label}</th>${shown.map((c) => `<td>${c}</td>`).join('')}${pair ? `<td class="${cls}">${change}${cls && `<span class="srOnly"> (${cls})</span>`}</td>` : ''}</tr>`
    })
    .join('')}</tbody></table>`
}

// Live analysis repeats several times a second. Keep the card for an ongoing
// event in place so that it can still be clicked while its times change.
const single = ['pk', 'dv'] // these occur at most once per recording
function updateCards(list, cards, events, t0, seekTo) {
  const put = (el, text) => {
    if (el.textContent !== text) el.textContent = text
  }
  const next = events.map((event) => {
    const { key, sev, title, text, start, end } = event
    const i = cards.findIndex(
      ({ event: e }) => e.key === key && (single.includes(key) || (start <= e.end + 0.25 && end >= e.start)),
    )
    const card = i < 0 ? { el: document.createElement('button') } : cards.splice(i, 1)[0]
    const { el } = card
    if (i < 0) {
      el.append(...['b', 'span', 'p'].map((tag) => document.createElement(tag)))
      el.onclick = () => seekTo(card.event.start)
    }
    card.event = event
    el.className = 'tmIssue ' + sev
    put(el.children[0], title)
    put(el.children[1], num(start - t0, 2) + ' s' + (end > start ? ' – ' + num(end - t0, 2) + ' s' : ''))
    put(el.children[2], text)
    return card
  })
  for (const { el } of cards) el.remove()
  next.forEach(({ el }, i) => {
    if (list.children[i] !== el) list.insertBefore(el, list.children[i] ?? null)
  })
  return next
}
function renderDiag(host, st, compare) {
  const el = host.querySelector('#tmDiag')
  const names = compare ? ['Setup A', 'Setup B'] : ['']
  if (el.dataset.sides !== String(names.length)) {
    el.dataset.sides = names.length
    el.innerHTML =
      names
        .map(
          (name) =>
            `<section>${name && `<h4>${name}</h4>`}<div class="tmIssues"></div><div class="tmIssue ok"><b>No issues detected</b><p>Travel stayed inside the stroke, both tires kept load and grip demand stayed inside the friction circle.</p></div></section>`,
        )
        .join('') + '<ul class="tmDelta"></ul>'
    st.cards = names.map(() => [])
  }
  names.forEach((_, i) => {
    const events = (i ? st.anaB : st.ana).ev
    const section = el.children[i]
    st.cards[i] = updateCards(section.querySelector('.tmIssues'), st.cards[i], events, st.t0, (time) =>
      st.opts.seek?.(frameAt(st.opts.frames, time)),
    )
    section.querySelector('.ok').hidden = events.length > 0
  })
  let html = ''
  if (st.anaB?.stats && st.ana.stats) {
    const A = st.ana.stats,
      B = st.anaB.stats
    const d = (k, l, u, f = 1) => {
      const v = (A[k] - B[k]) * f
      return `<li>${l}${compare ? ' (A)' : ''}: <b>${v >= 0 ? '+' : ''}${num(v, 1)} ${u}</b> vs ${compare ? 'B' : 'previous'}</li>`
    }
    html = `${d('fMax', 'Peak front travel', 'mm')}${d('rMax', 'Peak rear travel', 'mm')}${d('vMax', 'Peak travel speed', 'mm/s')}${d('fUse', 'Front grip peak', '%', 100)}${d('rUse', 'Rear grip peak', '%', 100)}`
  }
  el.lastElementChild.innerHTML = html
}

function renderNumbers(host, s, b) {
  if (!s) return
  const p = s.p || {}
  const force = (v, x) => Math.round(v * (x.p.kg + x.p.rider) * G) + ' N'
  const cols = b ? [s, b] : [s]
  const pair = (label, fn) =>
    '<div class="' +
    (b ? 'quad' : '') +
    '">' +
    label +
    cols.map((x) => '<b>' + fn(x.f, x) + '</b><b>' + fn(x.r, x) + '</b>').join('') +
    '</div>'
  const row = (label, fn) =>
    '<div class="single' +
    (b ? ' dual' : '') +
    '">' +
    label +
    cols.map((x) => '<b>' + fn(x) + '</b>').join('') +
    '</div>'
  const flag = (w) => (w.bottom ? ' ⟂' : w.top ? ' ⟙' : '')
  host.querySelector('#numbers').innerHTML =
    (b
      ? '<div class="quad">' + '<b>A front</b><b>A rear</b><b>B front</b><b>B rear</b></div>'
      : pair('', (w, x) => (w === x.f ? 'Front' : 'Rear'))) +
    pair('Travel', (w) => w.travel.toFixed(1) + ' mm' + flag(w)) +
    pair('Wheel travel velocity', (w) => Math.round(w.velocity) + ' mm/s') +
    pair('Normal load', (w) => Math.round(w.normal) + ' N') +
    pair('Tire deflection', (w) => Math.max(0, w.deflection || 0).toFixed(1) + ' mm') +
    pair('Drive / brake', (w, x) => force(w.fx, x)) +
    pair('Lateral force', (w, x) => force(w.fy, x)) +
    pair('Grip demand', (w) => Math.round(w.use * 100) + '%') +
    pair('Slip angle', (w) => num((w.angle || 0) * deg, 1) + '°') +
    pair('Long. slip', (w) => num((w.slip || 0) * 100, 1) + '%') +
    pair('Caliper temp', (w) => num(w.caliperTemp, 1) + ' °C') +
    pair('Brake disc temp', (w) => num(w.discTemp, 1) + ' °C') +
    pair('Tire temp', (w) => num(w.temperature) + ' °C') +
    pair('Pressure', (w) => num(w.pressure, 2) + ' bar') +
    pair('Packing', (w) => pct(w.packing || 0)) +
    row('Longitudinal acceleration', (x) => x.g.toFixed(2) + ' g') +
    row('Cornering acceleration', (x) => x.lateral.toFixed(2) + ' g') +
    row('Aerodynamic drag', (x) => num(x.drag) + ' N') +
    row('Turn radius', (x) => (isFinite(x.radius) && x.speed > 0.1 ? x.radius.toFixed(1) + ' m' : '—')) +
    row('Chassis pitch', (x) => ((x.pitch * 180) / Math.PI).toFixed(1) + '°') +
    row('Lean', (x) => num(x.lean || 0, 1) + '°') +
    row('Side speed', (x) => num(x.sideSpeed || 0, 2) + ' m/s') +
    row('Steering angle', (x) => num(x.steer * deg, 2) + '°') +
    row('Yaw rate', (x) => num(x.yawRate * deg, 1) + '°/s') +
    row('Distance', (x) => num(x.distance / 1000, 1) + ' m') +
    row('Lift aid · drive cut', (x) => pct(x.driveCut)) +
    row('Lift aid · brake cut', (x) => pct(x.brakeCut)) +
    row('Chain pull', (x) => num(x.chain) + ' N') +
    row('Swingarm angle', (x) => num(x.armAngle, 1) + '°') +
    row('Steering velocity', (x) => num(x.steerRate * deg, 1) + '°/s') +
    row('Steering torque', (x) => num(x.barTorque, 1) + ' N·m') +
    row('Frame twist', (x) => num(x.flex * deg, 3) + '°') +
    row('Rider lean', (x) => num(x.riderLean, 1) + '°') +
    pair('Damper pressure', (w) => num(w.hydraulics.pressure, 1) + ' bar') +
    pair('Oil temperature', (w) => num(w.hydraulics.heat, 1) + ' °C') +
    pair('Oil flow', (w) => num(w.hydraulics.flow, 1) + ' L/min') +
    pair('Cavitation', (w) => pct(w.hydraulics.cavitation)) +
    pair('Seal friction', (w) => num(w.hydraulics.friction, 1) + ' N') +
    pair('Stroke', (w) => num(w.stroke, 1) + ' mm') +
    pair('Damping force', (w) => num(w.damping) + ' N') +
    pair('Camber thrust demand', (w, x) => force(w.camber, x)) +
    row('Wheelbase', (x) => Math.round(x.wheelbase) + ' mm')
}
