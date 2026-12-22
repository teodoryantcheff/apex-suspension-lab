import './telemetry.css'
import { scenarios } from './runs.js'
import { results } from './results.js'
import { usable } from './travel.js'

// Interactive telemetry for the suspension lab. telemetry(host, state) is called every
// animation frame while the dialog is open: the DOM skeleton is built once, heavy chart
// geometry is cached per data set and only the cursor and readouts update per frame.

// Plot margins in pixels. Each chart is drawn at its own width so that text keeps its size.
const L = 40,
  EDGE = 4
const G = 9.81
const deg = 180 / Math.PI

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
      ['Long.', (s) => s.g],
      ['Lateral', (s) => s.lateral],
      ['Vertical', (s) => s.verticalG ?? 0],
    ],
    sym: true,
    note: 'Longitudinal (drive +), cornering and sprung-mass vertical acceleration.',
  },
  {
    id: 'speed',
    title: 'Speed & pitch',
    unit: 'km/h',
    single: [['Speed', (s) => s.speed * 3.6]],
    second: ['Pitch °', (s) => s.pitch * deg],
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
      ['Bars', (s) => s.steer * deg],
      ['Frame', (s) => s.flex * deg],
    ],
    note: 'Positive angles point right. Frame twist changes the front wheel heading relative to the bars.',
  },
  {
    id: 'torque',
    title: 'Steering torque',
    unit: 'N·m',
    sym: true,
    single: [
      ['Rider', (s) => s.barTorque],
      ['Gyro', (s) => s.gyroTorque],
      ['Alignment', (s) => s.alignTorque],
    ],
    note: 'The rider channel includes steering assistance when enabled. The damper additionally opposes rotation.',
  },
  {
    id: 'roll',
    title: 'Roll response',
    unit: '°',
    single: [
      ['Bike', (s) => s.lean],
      ['Rider', (s) => s.riderLean],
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

// The lines of a chart as [name, reading]. A third entry gives it a scale of its own.
function parts(ch) {
  if (ch.pair) return ['Front', 'Rear'].map((name, k) => [name, (s) => ch.pair(s)[k]])
  return ch.second ? [...ch.single, [...ch.second, true]] : ch.single
}

// With one recording the colors name the lines. With two they name the recording:
// setup A or the previous run is neutral, setup B or this run is accent.
function sides({ frames, other, previous, compare }) {
  if (compare)
    return [
      { frames, cls: 'tm-a' },
      { frames: other, cls: 'tm-b' },
    ]
  if (previous?.length)
    return [
      { frames: previous, cls: 'tm-prev' },
      { frames, cls: 'tm-now' },
    ]
  return [{ frames }]
}

function extent(values, ch) {
  let lo = Infinity,
    hi = -Infinity
  for (const v of values)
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

function poly(list, t0, span, x, y) {
  let out = ''
  const step = Math.max(1, Math.floor(list.length / 600))
  for (let i = 0; i < list.length; i += step) {
    const [t, v] = list[i]
    if (t - t0 < -0.005 || t - t0 > span + 0.005 || !Number.isFinite(v)) continue
    out += x(t - t0).toFixed(1) + ',' + y(v).toFixed(1) + ' '
  }
  return out.trim()
}

// Gridlines on round values: two to four of them inside the range.
function axis(lo, hi, top, h, R) {
  const y = (v) => top + h - ((v - lo) / (hi - lo)) * h
  const rough = (hi - lo) / 3.5
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = unit * [1, 2, 2.5, 5, 10].find((n) => n * unit >= rough)
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) + (step / unit === 2.5 && unit < 10 ? 1 : 0)
  let s = ''
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    const at = y(v).toFixed(1)
    s += `<text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="tmTick">${num(v + 0, digits)}</text>`
    s += `<path d="M${L} ${at}H${R}" class="${Math.abs(v) < step / 2 && lo < 0 ? 'tmZero' : 'tmGrid'}"/>`
  }
  return { s, y }
}

// Build chart geometry (everything except the cursor). One recording shares a
// single plot. Two recordings get a lane per line, so front and rear stay apart.
function chartSVG(ch, ctx, W) {
  const { t0, span } = ctx
  const R = W - EDGE
  const x = (t) => L + (t / span) * (R - L)
  const recordings = sides(ctx)
  const two = recordings.length > 1
  const lines = parts(ch).map(([name, read, own], k) => ({ name, read, own, k }))
  const lanes = two ? lines.map((line) => [line]) : [lines]
  const h = two ? 58 : 104,
    head = two || ch.second ? 18 : 6,
    gap = two ? 10 : 0
  const values = (line) => recordings.flatMap(({ frames }) => frames.map(line.read))
  const shared = extent(lines.filter((l) => !l.own).flatMap(values), ch)
  const p = ctx.frames[0]?.p
  let body = '',
    top = head
  const plots = lanes.map((lane) => {
    const own = two && lane[0].own
    const [lo, hi] = own ? extent(values(lane[0]), { sym: true }) : shared
    const { s: grid, y } = axis(lo, hi, top, h, R)
    body += grid
    if (two) body += `<text x="${L}" y="${top - 7}" class="tmLane">${lane[0].name}</text>`
    if (ch.limit) body += `<path d="M${L} ${y(ch.limit).toFixed(1)}H${R}" class="tmLimit"/>`
    const drawn = lane.map((line) => {
      let scale = y
      if (line.own && !two) {
        const [a, b] = extent(values(line), { sym: true })
        scale = (v) => top + h - ((v - a) / (b - a)) * h
        body += `<text x="${R}" y="${top - 7}" text-anchor="end" class="tmTick">±${num(b, 1)}°</text>`
      }
      const max = ch.id === 'travel' && p && usable(p, line.k ? 'r' : 'f')
      if (max && max <= hi) body += `<path d="M${L} ${scale(max).toFixed(1)}H${R}" class="tmLimit"/>`
      for (const side of recordings) {
        const list = side.frames.map((s) => [s.time, line.read(s)])
        const cls = side.cls || 'tm-c' + line.k
        body += `<polyline class="${cls}${line.own && !two ? ' own' : ''}" points="${poly(list, side.frames[0]?.time ?? 0, span, x, scale)}"/>`
      }
      return { ...line, y: scale }
    })
    // Event marks (bottoming) on travel.
    if (ch.id === 'travel')
      for (const side of recordings)
        if (side.cls !== 'tm-prev')
          for (const s of side.frames) {
            const t = s.time - side.frames[0].time
            if (lane.some((l) => s[l.k ? 'r' : 'f'].bottom) && t <= span)
              body += `<path d="M${x(t).toFixed(1)} ${top - 6}v4" class="tmEvent"/>`
          }
    top += h + gap + (two ? head : 0)
    return drawn
  })
  const H = top - gap - (two ? head : 0) + 20
  // time axis
  const room = Math.max(2, Math.floor((R - L) / 46))
  const step = [0.2, 0.5, 1, 2, 5, 10].find((v) => span / v <= room) || 20
  for (let t = 0; t <= span + 1e-6; t += step) {
    const at = x(t)
    body += `<text x="${at.toFixed(1)}" y="${H - 4}" text-anchor="${at > R - 14 ? 'end' : 'middle'}" class="tmTick">${t ? num(t, step < 1 ? 1 : 0) : '0 s'}</text>`
  }
  return { svg: body, W, H, R, plots, recordings }
}

function legend(ch, ctx, reference) {
  const item = (cls, name) => `<span class="${cls}">${name}</span>`
  const [first, second] = sides(ctx)
  let out
  if (second)
    out = ctx.compare
      ? item(first.cls, 'Setup A') + item(second.cls, 'Setup B')
      : item(first.cls, reference) + item(second.cls, 'This run')
  else
    out = parts(ch)
      .map(([name, , own], k) => item('tm-c' + k + (own ? ' own' : ''), own ? name + ', right scale' : name))
      .join('')
  if (ch.id === 'travel') out += item('tm-limit', 'Stroke limit') + item('tm-bottom', 'Bottoming')
  if (ch.limit) out += item('tm-limit', 'Grip limit')
  return out
}

function drawChart(el, ch, ctx, width) {
  const g = chartSVG(ch, ctx, width || 460)
  const [plot, cursor] = el.querySelectorAll('svg')
  plot.setAttribute('viewBox', `0 0 ${g.W} ${g.H}`)
  cursor.setAttribute('viewBox', `0 0 ${g.W} ${g.H}`)
  plot.innerHTML = g.svg
  return g
}

// Dots where the cursor meets every line. `t` counts from the start of the run.
function cursorSVG(g, t, span) {
  const x = (L + (Math.min(t, span) / span) * (g.R - L)).toFixed(1)
  let out = `<path d="M${x} 4V${g.H - 18}" class="tmCur"/>`
  for (const side of g.recordings) {
    const s = side.frames[frameAt(side.frames, side.frames[0].time + t - 0.005)]
    for (const lane of g.plots)
      for (const line of lane) {
        const v = line.read(s)
        if (Number.isFinite(v))
          out += `<circle cx="${x}" cy="${line.y(v).toFixed(1)}" r="3.5" class="${side.cls || 'tm-c' + line.k}"/>`
      }
  }
  return out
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
        'The fork reached the end of its stroke. Try more spring rate, or more high-speed compression for a bump, and compare the front travel.',
      )
    if (r.bottom)
      add(
        'rb',
        i,
        'bad',
        'Rear bottoming',
        'The shock used all of its stroke. Try more spring rate, or more high-speed compression for a bump, and compare the rear travel.',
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
        'Acceleration moved weight rearward and the spring pushed the fork to full extension. Try moving the rider forward and compare the lowest front load.',
      )
    else if (f.top)
      add(
        'ft',
        i,
        'warn',
        'Front topping out',
        'The fork hit full extension. Try more front rebound damping and compare how fast it extends.',
      )
    if (r.top && (s.g < -0.1 || lasting('re')))
      add(
        're',
        i,
        'info',
        'Rear fully extended',
        'Braking moved weight forward and the spring pushed the shock to full extension. Try moving the rider back and compare the lowest rear load.',
      )
    else if (r.top) add('rt', i, 'warn', 'Rear topping out', 'The shock fully extended. Try more rear rebound damping and compare how fast it extends.')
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
        'The rear tire unloaded under braking. Try moving the rider back and compare the rear load.',
      )
    if (f.normal < 1 && r.normal < 1) add('air', i, 'info', 'Airborne', 'Both tires left the road.')
    else if ((f.normal < 1 || r.normal < 1) && Math.abs(s.g) <= 0.05)
      add(
        f.normal < 1 ? 'fu' : 'ru',
        i,
        'info',
        (f.normal < 1 ? 'Front' : 'Rear') + ' wheel unloaded',
        'The tire lost contact over the bump. Try less compression damping and compare the time off the road.',
      )
    if (f.use > 1.02 && Math.abs(s.lateral) > 0.15)
      add(
        'wo',
        i,
        'bad',
        'Front washout risk',
        'Front grip demand exceeded the friction circle while cornering. Compare the same corner with less front brake or a warmer tire.',
      )
    else if (f.use > 1.02)
      add(
        'lk',
        i,
        'bad',
        'Front tire saturated',
        'Front braking demand exceeded available grip (lock-up risk). Compare a softer compound or the grip of another road surface.',
      )
    if (r.use > 1.02 && (Math.abs(s.sideSpeed || 0) > 0.3 || Math.abs(s.lateral) > 0.15))
      add(
        'rs',
        i,
        'bad',
        'Rear slide risk',
        'The rear exceeded its grip while cornering. Compare the same corner with less throttle or less rear rebound damping.',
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
      `Front compressed ${num(st.fMax - sagF)} mm under braking. Try a stiffer spring or more low-speed compression and compare the dive.`,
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
  host.innerHTML = `<div class="tm" id="tm">
  <div class="tmHead">
    <div><h3>Outcome</h3><small id="range"></small></div>
    <button id="rerun">Run bump test</button>
  </div>
  <div id="tmResult"></div>
  <div class="tmKpis" id="tmKpis"></div>
  <div class="tmBar">
    <h3>Charts</h3>
    <div class="tmSeg" role="group" aria-label="Chart group">${VIEWS.map(([n], i) => `<button data-view="${i}" class="${i ? '' : 'on'}" aria-pressed="${!i}">${n}</button>`).join('')}</div>
  </div>
  <p id="tmHint">Click or drag a chart to scrub. Arrow keys step frames.</p>
  <section class="tmPanel">
    <h4>Suspension travel <small>mm</small></h4><div class="tmLegend" id="tmLegend"></div>
    <div class="tmChart" data-ch="travel"><svg id="trace"></svg><svg class="tmCursor"></svg></div>
    <p id="previous"></p>
  </section>
  <div id="tmCharts"></div>
  <div class="tmScrub"><button class="tmStep" data-step="-10" aria-label="Back 0.1 s">‹‹</button><button class="tmStep" data-step="-1" aria-label="Back one frame">‹</button>
    <input type="range" id="tmScrub" min="0" max="0" value="0" aria-label="Scrub time"/><button class="tmStep" data-step="1" aria-label="Forward one frame">›</button><button class="tmStep" data-step="10" aria-label="Forward 0.1 s">››</button><output id="tmTime"></output></div>
  <h3>Diagnosis</h3><p class="tmModel">Estimates of this model, for comparing setups. They are not advice for a real motorcycle.</p><div id="tmDiag" class="tmDiag"></div>
  <h3>Readout at cursor</h3><div id="numbers"></div>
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
    next = 'bump',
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
        root.querySelectorAll('[data-view]').forEach((x) => {
          x.classList.toggle('on', x === btn)
          x.setAttribute('aria-pressed', x === btn)
        })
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
        const g = state.geo[chart.dataset.ch]
        const o = state.opts,
          fr = o.frames
        if (!g || !fr?.length) return
        const x = ((ev.clientX - box.left) / box.width) * g.W
        o.seek?.(frameAt(fr, state.t0 + ((x - L) / (g.R - L)) * state.span))
      }
      move(e)
      chart.onpointermove = move
      chart.onpointerup = chart.onpointercancel = () => (chart.onpointermove = null)
    })
    root.tabIndex = -1
    // Redraw at the new width, also while playback is paused.
    new ResizeObserver(() =>
      requestAnimationFrame(() => {
        if (root.isConnected && root.clientWidth && root.clientWidth !== state.width) telemetry(host, state.opts)
      }),
    ).observe(root)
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
      : 'Run ' + scenarios[next][0].toLowerCase()

  // Rebuild geometry only when data or the width changes.
  state.width = root.clientWidth
  const key = [
    state.width,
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
    const ctx = { frames, other: compare ? other : null, previous: compare ? null : previous, t0, span, compare }
    const ids = VIEWS[state.view][1].filter((id) => id !== 'travel')
    host.querySelector('#tmCharts').innerHTML = ids
      .map((id) => {
        const ch = CHANNELS.find((c) => c.id === id)
        return `<section class="tmPanel"><h4 title="${esc(ch.note)}">${ch.title} <small>${ch.unit}</small></h4><div class="tmLegend">${legend(ch, ctx, reference)}</div>
        <div class="tmChart" data-ch="${id}"><svg></svg><svg class="tmCursor"></svg></div><p>${esc(ch.note)}</p></section>`
      })
      .join('')
    host.querySelector('#tmLegend').innerHTML = legend(CHANNELS[0], ctx, reference)
    state.geo = {}
    // Read every width before drawing, so the page is laid out once.
    const charts = [...host.querySelectorAll('.tmChart')]
    const widths = charts.map((el) => el.clientWidth)
    charts.forEach((el, i) => {
      const ch = CHANNELS.find((c) => c.id === el.dataset.ch)
      state.geo[ch.id] = drawChart(el, ch, ctx, widths[i])
    })
    host.querySelector('#previous').textContent = compare
      ? 'Dashed lines show setup B on the same course.'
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
  host.querySelectorAll('.tmChart').forEach((c) => {
    const g = state.geo[c.dataset.ch]
    c.querySelector('.tmCursor').innerHTML = g && cur && frames.length ? cursorSVG(g, ct - t0, span) : ''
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
  const tile = (title, value, sub, level = () => 0, states = []) => {
    const worst = Math.max(...sides.map(level))
    const cls = ['', 'warn', 'bad'][worst]
    const values = sides.map((side) => `<b>${side[0] && `<i>${side[0]}</i>`}${value(side)}</b>`).join('')
    const state = worst ? `<em>${states[worst - 1]}</em>` : ''
    return `<div class="tmKpi ${cls}"><small>${title}</small>${values}<span>${sub}</span>${state}</div>`
  }
  const used = ([, s, ana], e) => Math.round((100 * ana.stats[e + 'Max']) / usable(s.p, e))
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
      ['Near the stroke limit', 'At the stroke limit'],
    ) +
    tile(
      'Peak grip demand',
      ([, , { stats }]) => pct(stats.fUse) + ' / ' + pct(stats.rUse),
      'front / rear',
      ([, , { stats }]) => {
        const most = Math.max(stats.fUse, stats.rUse)
        return most > 1 ? 2 : most > 0.85 ? 1 : 0
      },
      ['Near the grip limit', 'Over the grip limit'],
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
  el.className = compare ? 'compare' : pair ? 'pair' : ''
  el.innerHTML = `<table><thead><tr><th scope="col">Result</th>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows
    .map(({ label, cells, change, better }) => {
      const shown = compare ? cells.toReversed() : cells
      const cls = better === null ? '' : better ? 'better' : 'worse'
      return `<tr><th scope="row">${label}</th>${shown.map((c) => `<td>${c}</td>`).join('')}${pair ? `<td class="${cls}">${change}${cls && ` <small>${cls}</small>`}</td>` : ''}</tr>`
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
      el.append(...['b', 'span', 'p', 'em'].map((tag) => document.createElement(tag)))
      el.onclick = () => seekTo(card.event.start)
    }
    card.event = event
    el.className = 'tmIssue ' + sev
    put(el.children[0], title)
    put(el.children[1], num(start - t0, 2) + ' s' + (end > start ? ' – ' + num(end - t0, 2) + ' s' : ''))
    put(el.children[2], text)
    put(el.children[3], { bad: 'Problem', warn: 'Caution', info: 'Note' }[sev])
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
    '"><span>' +
    label +
    '</span>' +
    cols.map((x) => '<b>' + fn(x.f, x) + '</b><b>' + fn(x.r, x) + '</b>').join('') +
    '</div>'
  const row = (label, fn) =>
    '<div class="single' +
    (b ? ' dual' : '') +
    '"><span>' +
    label +
    '</span>' +
    cols.map((x) => '<b>' + fn(x) + '</b>').join('') +
    '</div>'
  const flag = (w) => (w.bottom ? ' ⟂' : w.top ? ' ⟙' : '')
  host.querySelector('#numbers').innerHTML =
    (b
      ? '<div class="quad head"><b>A front</b><b>A rear</b><b>B front</b><b>B rear</b></div>'
      : '<div class="head"><b>Front</b><b>Rear</b></div>') +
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
