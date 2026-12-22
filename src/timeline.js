import './timeline.css'
import { HZ } from './playback.js'
import { usable } from './travel.js'

// One chart of a recording with a playhead. Paths are built when the recordings,
// the signal or the size change. Playback only moves the playhead.

const deg = 180 / Math.PI
const escape = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
// Readings of a bike on its side are not telemetry of a ride.
const riding = (read) => (s) => (s.crash ? null : read(s))

// A channel reads either end of the bike, or the chassis as a whole.
const ends = (name, unit, read, extra) =>
  [
    ['f', 'Front'],
    ['r', 'Rear'],
  ].map(([id, end]) => ({
    id,
    short: end,
    name: `${end} ${name}`,
    unit,
    read: riding((s) => read(s[id])),
    ...extra,
  }))
const whole = (id, name, unit, read, extra) => ({ id, short: name, name, unit, read, ...extra })
export const channels = [
  { id: 'travel', title: 'Travel', signals: ends('travel', 'mm', (w) => w.travel, { zero: true }).map((signal) => ({
      ...signal,
      // Where the suspension runs out of travel.
      limit: (s) => usable(s.p, signal.id),
    })),
  },
  { id: 'load', title: 'Load', signals: ends('tire load', 'N', (w) => w.normal, { zero: true }) },
  {
    id: 'grip',
    title: 'Grip',
    // A tire in the air has no grip to measure, so the line breaks there.
    signals: ends('grip left', '%', (w) => (w.normal ? 100 * Math.max(0, 1 - w.use) : null), {
      zero: true,
      most: 100,
    }),
  },
  {
    id: 'chassis',
    title: 'Chassis',
    single: true,
    signals: [
      whole(
        'pitch',
        'Pitch',
        '°',
        riding((s) => s.pitch * deg),
        { digits: 1 },
      ),
      whole('lean', 'Lean angle', '°', (s) => s.lean),
      whole(
        'steer',
        'Steering angle',
        '°',
        riding((s) => s.steer * deg),
        { digits: 2 },
      ),
      whole(
        'trail',
        'Trail',
        'mm',
        riding((s) => s.trail),
      ),
      whole('speed', 'Speed', 'km/h', (s) => s.speed * 3.6, { zero: true }),
    ],
  },
  { id: 'dampers', title: 'Dampers', signals: ends('damping force', 'N', (w) => w.damping) },
]
const channelOf = (id) => channels.find((c) => c.id === id)
// What to look at first in each test, until the rider picks something else.
const start = {
  trail: { chassis: 'trail' },
  counter: { channel: 'chassis', chassis: 'steer' },
  wobble: { channel: 'chassis', chassis: 'steer' },
  corner: { channel: 'grip', chassis: 'lean' },
  tuck: { channel: 'grip', chassis: 'lean' },
  slide: { channel: 'grip', end: 'r', chassis: 'lean' },
  exit: { channel: 'grip', end: 'r', chassis: 'speed' },
  launch: { channel: 'chassis' },
  endo: { channel: 'chassis', end: 'r' },
}

function niceStep(span, most) {
  const rough = span / most
  const unit = 10 ** Math.floor(Math.log10(rough))
  return unit * [1, 2, 2.5, 5, 10].find((n) => n * unit >= rough * 0.999)
}
function extent(series, { zero, most = Infinity }) {
  let lo = Infinity,
    hi = -Infinity
  for (const { frames, signal } of series)
    for (const s of frames) {
      const value = signal.read(s)
      if (value === null || !Number.isFinite(value)) continue
      if (value < lo) lo = value
      if (value > hi) hi = value
    }
  if (lo > hi) return [0, 1]
  if (zero) lo = Math.min(0, lo)
  // Keep a flat line in the middle and small changes in proportion.
  const least = Math.max(0.5, 0.04 * Math.max(Math.abs(lo), Math.abs(hi)))
  if (hi - lo < least) {
    const middle = (hi + lo) / 2
    lo = zero ? 0 : middle - least / 2
    hi = middle + least / 2
  }
  const pad = 0.1 * (hi - lo)
  return [zero && lo === 0 ? 0 : lo - pad, Math.min(most, hi + pad)]
}
// Rough width of a label, to avoid measuring text on every frame.
const wide = (text, size = 7.4) => text.length * size

export function timeline(host, { onSeek = () => {}, onChannel = () => {} } = {}) {
  host.innerHTML = `<div class="tl">
  <div class="tl-head"><div class="tl-pick">
    <select aria-label="Signal"></select><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></div>
    <div class="tl-tabs" role="group" aria-label="Chart">${channels
      .map((c) => `<button type="button" data-channel="${c.id}" aria-pressed="false">${c.title}</button>`)
      .join('')}</div>
  </div>
  <div class="tl-chart" role="slider" tabindex="0" aria-label="Time in the recording" aria-valuemin="0">
    <svg class="tl-plot" aria-hidden="true"></svg>
    <svg class="tl-cursor" aria-hidden="true"><path class="tl-line"/>${'<g><circle r="5"/><text/></g>'.repeat(2)}</svg>
    <p class="tl-empty">Run a test to see its chart.</p>
  </div>
</div>`
  const root = host.firstElementChild
  const chart = root.querySelector('.tl-chart'),
    plot = root.querySelector('.tl-plot'),
    cursor = root.querySelector('.tl-cursor'),
    line = cursor.querySelector('.tl-line'),
    dots = [...cursor.querySelectorAll('g')],
    pick = root.querySelector('.tl-pick'),
    select = pick.querySelector('select'),
    tabs = [...root.querySelectorAll('[data-channel]')]

  let state = { tracks: [], labels: [], position: 0, moments: [], stale: false, grid: false }
  let channel = 'travel',
    chosen = {}, // signal by channel, once the rider or the caller picks one
    touched = false,
    course = null,
    passed = {},
    box = null, // scales of the drawn chart
    drawn = [],
    size = [0, 0]

  const defaults = () => start[course] || {}
  function signalOf(id) {
    const list = channelOf(id).signals
    const wanted = channelOf(id).single ? chosen.chassis || defaults().chassis : chosen.end || defaults().end
    return list.find((signal) => signal.id === wanted) || list[0]
  }
  // One track shows both ends. Two tracks show the same signal of each.
  function plotted() {
    const { tracks, labels } = state
    const [now, before] = tracks
    if (!now?.length) return []
    const { signals, single } = channelOf(channel)
    if (!before?.length && !single)
      return signals.map((signal, i) => ({
        frames: now,
        signal,
        tag: signal.short.toLowerCase(),
        name: signal.name,
        second: !!i,
      }))
    const signal = signalOf(channel)
    return [now, before]
      .filter((frames) => frames?.length)
      .map((frames, i) => {
        const tag = before?.length ? (labels[i] ?? ['now', 'before'][i]) : ''
        const name =
          tag.length === 1 ? `${tag} ${signal.name[0].toLowerCase()}${signal.name.slice(1)}` : signal.name
        return { frames, signal, tag, name, second: !!i }
      })
  }

  function trace({ frames, signal }, x, y) {
    let d = '',
      open = false
    const pieces = []
    frames.forEach((s, i) => {
      const value = signal.read(s)
      if (value === null || !Number.isFinite(value)) {
        open = false
        return
      }
      const point = `${x(i).toFixed(1)} ${y(value).toFixed(1)}`
      if (open) pieces.at(-1).end = x(i)
      else pieces.push({ start: x(i), end: x(i), d: '' })
      pieces.at(-1).d += (open ? 'L' : 'M') + point
      open = true
    })
    for (const piece of pieces) d += piece.d
    return { d, pieces }
  }
  // Put a series name where it is furthest from every line.
  function nameSpot(k, series, x, y, names) {
    const width = wide(series[k].name + ', ' + series[k].signal.unit)
    const count = series[k].frames.length
    let best = null
    for (let at = 0.06; at < 0.9; at += 0.04) {
      const left = box.left + at * box.width
      if (left + width > box.left + box.width) break
      const from = Math.round(at * (box.count - 1)),
        to = Math.min(count - 1, Math.round(((left + width - box.left) / box.width) * (box.count - 1)))
      const spans = series.map(({ frames, signal }) => {
        const values = frames
          .slice(from, to + 1)
          .map(signal.read)
          .filter((v) => v !== null)
          .map(y)
        return values.length ? [Math.min(...values), Math.max(...values)] : null
      })
      if (!spans[k] || from >= count) continue
      for (const middle of [spans[k][0] - 14, spans[k][1] + 15]) {
        let room = Math.min(middle - box.top, box.bottom - middle)
        spans.forEach((span, i) => {
          if (span && i !== k)
            room = Math.min(
              room,
              middle < span[0] ? span[0] - middle : middle > span[1] ? middle - span[1] : 0,
            )
        })
        const clash = names.some(
          (name) =>
            left < name.left + name.width + 12 &&
            name.left < left + width + 12 &&
            Math.abs(name.middle - middle) < 18,
        )
        if (clash || middle < box.top + 6 || middle > box.bottom - 6) continue
        const score = Math.min(room, 13) - 6 * Math.abs(at - 0.3)
        if (!best || score > best.score) best = { score, left, middle, width }
      }
    }
    return best
  }
  // Moment names sit beside their line, on whichever side has room.
  function marks(x, y) {
    const list = state.moments.filter((m) => m.index < box.count)
    const taken = list.map((m) => [x(m.index) - 1, x(m.index) + 1])
    return list
      .map((m, i) => {
        const at = x(m.index),
          width = wide(m.title, 6.9)
        const spots = [
          [at + 8, at + 8 + width, 'start'],
          [at - 8 - width, at - 8, 'end'],
        ]
        // The first of a close pair reads best on the left.
        const next = list[i + 1]
        if (next && x(next.index) - at < width + 16) spots.reverse()
        const free = spots.find(
          ([from, to]) =>
            from >= box.left &&
            to <= box.left + box.width &&
            !taken.some(([a, b]) => from < b + 4 && a - 4 < to),
        )
        if (free) taken.push(free)
        // Names stand on the time axis, or hang from the top where a line is in the
        // way. Between the lines is the last resort.
        const spans =
          free &&
          drawn.flatMap(({ frames, signal }) =>
            frames.flatMap((s, k) => {
              if (x(k) < free[0] - 3 || x(k) > free[1] + 3) return []
              const values = [signal.read(s), signal.read(frames[k + 1] || s)].filter((v) => v !== null).map(y)
              return values.length ? [[Math.min(...values), Math.max(...values)]] : []
            }),
          )
        const clear = (base) => spans.every(([top, low]) => low < base - 13 || top > base + 5)
        const rows = [box.bottom - 9, box.high]
        for (let base = box.bottom - 24; base > box.top + 12; base -= 6)
          if (Math.abs(base - box.high) > 14 || base > box.high) rows.push(base)
        const base = free && (rows.find(clear) ?? rows[0])
        const text = free
          ? `<text x="${at + (free[2] === 'start' ? 8 : -8)}" y="${base.toFixed(1)}" text-anchor="${free[2]}">${escape(m.title)}</text>`
          : ''
        return `<g class="tl-mark"><title>${escape(m.title)}</title><path d="M${at.toFixed(1)} ${box.top}V${box.bottom}"/>${text}</g>`
      })
      .join('')
  }

  function draw() {
    const [width, height] = size
    drawn = plotted()
    root.classList.toggle('tl-grid', state.grid)
    root.classList.toggle('tl-none', !drawn.length)
    const { signals, single } = channelOf(channel)
    pick.hidden = !drawn.length || (!single && !state.tracks[1]?.length)
    const options = signals.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')
    if (select.dataset.channel !== channel) {
      select.innerHTML = options
      select.dataset.channel = channel
    }
    select.value = signalOf(channel).id
    for (const tab of tabs) tab.setAttribute('aria-pressed', tab.dataset.channel === channel)
    if (!drawn.length || width < 40 || height < 40) {
      plot.innerHTML = ''
      box = null
      place()
      return
    }
    const left = state.grid ? 40 : 0,
      right = state.grid ? 12 : 0
    const count = Math.max(2, ...drawn.map(({ frames }) => frames.length))
    box = { left, top: 6, width: width - left - right, bottom: height - 26, count }
    const signal = drawn[0].signal
    let [lo, hi] = extent(drawn, signal)
    // Show the whole travel, so the room left before the stop can be seen.
    const limits = drawn.map(({ frames, signal }) => signal.limit?.(frames.at(-1)))
    if (limits[0]) hi = Math.max(hi, 1.16 * Math.max(...limits))
    let grid = ''
    const ticks = []
    if (state.grid) {
      const step = niceStep(hi - lo, box.bottom > 180 ? 4 : 2)
      lo = Math.floor(lo / step + 1e-6) * step
      hi = Math.ceil(hi / step - 1e-6) * step
      for (let v = lo; v <= hi + step * 1e-6; v += step) ticks.push([v, step])
    }
    const x = (i) => box.left + (i / (count - 1)) * box.width
    const y = (v) => box.bottom - ((v - lo) / (hi - lo)) * (box.bottom - box.top)
    // Event names hang from the top, or from the travel limit.
    Object.assign(box, { x, y, high: limits[0] ? y(Math.min(...limits.filter(Boolean))) + 15 : box.top + 12 })
    for (const [v, step] of ticks) {
      const digits = step < 0.1 ? 2 : step < 1 || step === 2.5 ? 1 : 0
      grid += `<path d="M${left} ${y(v).toFixed(1)}H${left + box.width}"/><text x="${left - 9}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${(Math.abs(v) < step / 1e3 ? 0 : v).toFixed(digits)}</text>`
    }
    if (!state.grid && lo < 0 && hi > 0) grid += `<path d="M${left} ${y(0).toFixed(1)}H${left + box.width}"/>`
    const stops = limits.filter((v, k) => v && limits.findIndex((w) => Math.abs(w - v) < 0.06 * hi) === k)
    let stopLabel = null
    stops.forEach((v, k) => {
      const at = y(v).toFixed(1)
      grid += `<path class="tl-stop" d="M${left} ${at}H${left + box.width}"/>`
      if (k) return
      stopLabel = { left: left + box.width - wide('Full travel', 6.9), width: wide('Full travel', 6.9), middle: y(v) - 8 }
      grid += `<text class="tl-stop" x="${left + box.width}" y="${(y(v) - 4).toFixed(1)}" text-anchor="end">Full travel</text>`
    })
    // Time scale
    const seconds = (count - 1) / HZ
    const every =
      [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find(
        (n) => (n / seconds) * box.width >= Math.max(58, box.width / 9),
      ) || 60
    for (let t = 0; t <= seconds + 1e-6; t += every) {
      const at = x(t * HZ)
      const final = t + every > seconds + 1e-6
      const anchor = state.grid
        ? 'middle'
        : t === 0
          ? 'start'
          : at > box.left + box.width - 14
            ? 'end'
            : 'middle'
      const unit = !state.grid || final ? ' s' : ''
      grid += `<text x="${at.toFixed(1)}" y="${height - 6}" text-anchor="${anchor}">${+t.toFixed(1)}${unit}</text>`
    }
    const traces = drawn.map((one) => trace(one, x, y))
    const base = clamp(y(0), box.top, box.bottom).toFixed(1)
    const area = state.grid
      ? ''
      : traces[0].pieces
          .map((p) => `${p.d}L${p.end.toFixed(1)} ${base}L${p.start.toFixed(1)} ${base}Z`)
          .join('')
    const kind = (one) =>
      one.second ? (state.tracks[1]?.length && !state.grid ? 'tl-before' : 'tl-second') : 'tl-now'
    const names = []
    if (state.grid)
      drawn.forEach((one, k) => {
        const spot = nameSpot(k, drawn, x, y, names)
        if (spot) names.push({ ...spot, one })
      })
    plot.innerHTML =
      `<g class="tl-axis">${grid}</g>${marks(x, y)}<path class="tl-area" d="${area}"/>` +
      drawn
        .map((one, k) => `<path class="tl-trace ${kind(one)}" d="${traces[k].d}"/>`)
        .reverse()
        .join('') +
      names
        .map(
          ({ left: at, middle, one }) =>
            `<text class="tl-name ${kind(one)}" x="${at.toFixed(1)}" y="${(middle + 4).toFixed(1)}">${escape(one.name)}, ${one.signal.unit}</text>`,
        )
        .join('')
    box.names = names.map((name, i) => ({ ...name, el: plot.querySelectorAll('.tl-name')[i] }))
    if (stopLabel) box.names.push({ ...stopLabel, el: plot.querySelector('text.tl-stop') })
    for (const el of plot.querySelectorAll('.tl-mark text')) {
      const at = +el.getAttribute('x'),
        span = wide(el.textContent, 6.9)
      const left = el.getAttribute('text-anchor') === 'end' ? at - span : at
      box.names.push({ el, left, width: span, middle: el.getAttribute('y') - 4 })
    }
    dots.forEach((dot, k) => drawn[k] && dot.setAttribute('class', kind(drawn[k])))
    chart.setAttribute('aria-valuemax', count - 1)
    place()
  }

  function readout({ frames, signal, tag }, i) {
    const s = frames[i]
    if (!s) return null
    const value = signal.read(s)
    if (value === null)
      return s.crash
        ? null
        : { text: `${(tag || signal.short).replace(/^./, (c) => c.toUpperCase())} off the road`, value }
    const number = value.toFixed(signal.digits || 0).replace(/^-(?=[0.]+$)/, '')
    const figure = number + (/[%°]/.test(signal.unit) ? '' : ' ') + signal.unit
    return { value, text: tag.length === 1 ? `${tag} ${figure}` : `${figure} ${tag}`.trim() }
  }
  // Move the playhead. This runs on every frame of a replay.
  let placed = ''
  function place() {
    cursor.style.display = box ? '' : 'none'
    if (!box) return
    const i = clamp(Math.round(state.position) || 0, 0, box.count - 1)
    const at = box.x(i)
    line.setAttribute('d', `M${at.toFixed(1)} ${box.top - 4}V${box.bottom + 4}`)
    const values = drawn.map((one) => readout(one, i))
    const spots = values.map((v) => v && { ...v, y: v.value === null ? box.bottom : box.y(v.value) })
    // The higher value is written above its dot and the lower one below.
    const [a, b] = spots
    const over = a && b ? (a.y <= b.y ? [-12, 21] : [21, -12]) : [-12, -12]
    const rows = spots.map(
      (spot, k) =>
        spot && clamp(spot.y + over[k], box.top + 12, box.bottom - (state.moments.length ? 28 : 8)),
    )
    if (a && b && Math.abs(rows[0] - rows[1]) < 18) {
      const [low, high] = rows[0] < rows[1] || (rows[0] === rows[1] && a.y <= b.y) ? [0, 1] : [1, 0]
      const middle = clamp((rows[0] + rows[1]) / 2, box.top + 21, box.bottom - 37)
      rows[low] = middle - 9
      rows[high] = middle + 9
    }
    const width = Math.max(...spots.map((spot) => (spot ? wide(spot.text, 7.8) : 0)))
    const flip = at + 12 + width > box.left + box.width
    dots.forEach((dot, k) => {
      const spot = spots[k]
      dot.style.display = spot ? '' : 'none'
      if (!spot) return
      const [circle, text] = dot.children
      circle.style.display = spot.value === null ? 'none' : ''
      circle.setAttribute('cx', at.toFixed(1))
      circle.setAttribute('cy', spot.y.toFixed(1))
      text.setAttribute('x', (at + (flip ? -12 : 12)).toFixed(1))
      text.setAttribute('y', rows[k].toFixed(1))
      text.setAttribute('text-anchor', flip ? 'end' : 'start')
      if (text.textContent !== spot.text) text.textContent = spot.text
    })
    // Series and event names give way to the values passing over them.
    const [from, to] = flip ? [at - 20 - width, at] : [at, at + 20 + width]
    for (const name of box.names) {
      const hit =
        from < name.left + name.width &&
        name.left < to &&
        rows.some((row, k) => spots[k] && Math.abs(row - name.middle - 4) < 17)
      name.el.style.opacity = hit ? 0 : ''
    }
    const spoken = [(i / HZ).toFixed(2) + ' s', ...values.map((v) => v?.text)].filter(Boolean).join(', ')
    if (spoken !== placed) {
      placed = spoken
      chart.setAttribute('aria-valuenow', i)
      chart.setAttribute('aria-valuetext', spoken)
    }
  }

  function setChannel(id, signal) {
    if (!channelOf(id)) return
    channel = id
    touched = true
    if (signal) chosen[channelOf(id).single ? 'chassis' : 'end'] = signal
    draw()
  }
  for (const tab of tabs)
    tab.onclick = () => {
      setChannel(tab.dataset.channel)
      onChannel(channel)
    }
  select.onchange = () => setChannel(channel, select.value)

  const seek = (i) => box && onSeek(clamp(Math.round(i), 0, state.tracks[0].length - 1))
  function drag(e) {
    const { left } = chart.getBoundingClientRect()
    seek(((e.clientX - left - box.left) / box.width) * (box.count - 1))
  }
  chart.addEventListener('pointerdown', (e) => {
    if (!box || e.button) return
    chart.setPointerCapture(e.pointerId)
    drag(e)
  })
  chart.addEventListener('pointermove', (e) => {
    if (box && chart.hasPointerCapture(e.pointerId)) drag(e)
  })
  chart.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const big = e.shiftKey ? 10 : 1
    const i = state.position
    const target = {
      ArrowLeft: i - big,
      ArrowDown: i - big,
      ArrowRight: i + big,
      ArrowUp: i + big,
      PageDown: i - 25,
      PageUp: i + 25,
      Home: 0,
      End: Infinity,
    }[e.key]
    if (target === undefined || !box) return
    e.preventDefault()
    seek(Math.min(target, box.count))
  })
  const observer = new ResizeObserver(() => {
    const next = [chart.clientWidth, chart.clientHeight]
    if (next[0] === size[0] && next[1] === size[1]) return
    size = next
    draw()
  })
  observer.observe(chart)

  // tracks[0] is "now" or setup B and is drawn in the accent color. tracks[1] is
  // the run before or setup A. `end` chooses 'f' or 'r' where two runs share a
  // chart. `grid` adds the value scale used in Bench.
  function update(next) {
    const old = state
    state = { ...state, ...next }
    state.tracks = (state.tracks || []).filter((track, i) => !i || track)
    state.moments ||= []
    state.labels ||= []
    const now = state.tracks[0]
    let dirty = false
    if (now?.[0] && now[0].course !== course) {
      course = now[0].course
      chosen = {}
      if (!touched) channel = defaults().channel || 'travel'
      dirty = true
    }
    // Repeating the same value leaves the rider's own choice alone.
    for (const key of ['channel', 'end'])
      if (next[key] && next[key] !== passed[key]) {
        passed[key] = next[key]
        if (key === 'end') chosen.end = next.end
        else if (channelOf(next.channel)) {
          channel = next.channel
          touched = true
        }
        dirty = true
      }
    const sizes = state.tracks.map((track) => track?.length).join()
    if (
      dirty ||
      sizes !== state.sizes ||
      state.grid !== old.grid ||
      state.moments !== old.moments ||
      state.labels.join() !== old.labels.join() ||
      state.tracks.some((track, i) => track !== old.tracks[i] || track?.at(-1) !== state.ends?.[i])
    ) {
      state.sizes = sizes
      state.ends = state.tracks.map((track) => track?.at(-1))
      root.classList.toggle('tl-stale', !!state.stale)
      draw()
      return
    }
    if (state.stale !== old.stale) root.classList.toggle('tl-stale', !!state.stale)
    if (state.position !== old.position) place()
  }
  draw()
  return {
    update,
    setChannel,
    // The row above the chart. Put playback controls before the tabs here.
    head: root.querySelector('.tl-head'),
    get channel() {
      return channel
    },
    dispose() {
      observer.disconnect()
      host.replaceChildren()
    },
  }
}
