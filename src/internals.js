import './internals.css'

// Replay draws only from the selected sample. Oil markers are indexed by
// piston displacement so pausing, frame stepping and reverse seeks agree.
const sections = new WeakMap()
// Canvas colors come from the theme tokens, read once. Shades of one token give the
// parts their volume. The accent marks the oil under pressure.
let paint = null
function palette() {
  if (paint) return paint
  const css = getComputedStyle(document.documentElement)
  const names = ['surface', 'ink', 'soft', 'muted', 'accent', 'accent-text', 'info', 'warn', 'bad']
  const [surface, ink, soft, muted, accent, accentText, info, warn, bad] = names.map((name) =>
    css.getPropertyValue('--' + name).trim(),
  )
  // `amount` of the color, the rest of the panel surface.
  const shade = (color, amount) =>
    '#' +
    [1, 3, 5]
      .map((i) => {
        const [a, b] = [color, surface].map((c) => parseInt(c.slice(i, i + 2), 16))
        return Math.round(b + (a - b) * amount)
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  return (paint = {
    surface,
    ink,
    soft,
    muted,
    accent,
    accentText,
    info,
    warn,
    bad,
    metal: [0.34, 0.82, 0.52, 0.95, 0.38].map((n) => shade(ink, n)),
    body: [0.22, 0.4, 0.16].map((n) => shade(soft, n)),
    low: [0.45, 0.9, 0.6].map((n) => shade(info, n)),
    high: [0.55, 1, 0.72].map((n) => shade(accent, n)),
    buffer: [0.55, 1, 0.65].map((n) => shade(warn, n)),
    gas: shade(info, 0.16),
    dark: shade(soft, 0.08),
    shim: shade(ink, 0.3),
    tick: shade(muted, 0.6),
  })
}
const format = (n, k = 0) => (Number.isFinite(n) ? n.toFixed(k) : '–')

function chart(ctx, sim, end) {
  const c = ctx
  const t = palette()
  const { metal, body } = t
  c.clearRect(0, 0, 228, 198)
  const front = end === 'f',
    wheel = sim[end],
    h = wheel.hydraulics
  if (!h) return
  const p = sim.p,
    ratio = front ? wheel.travel / p.ft : wheel.stroke / p.stroke
  const y = 93 - 59 * ratio,
    compress = h.flow >= 0,
    moving = Math.abs(h.flow) > 0.1
  const rect = (x, y, w, d, colors, r = 0) => {
    c.beginPath()
    c.roundRect(x, y, w, d, r)
    if (typeof colors === 'string') c.fillStyle = colors
    else {
      const gradient = c.createLinearGradient(x, y, x + w, y)
      colors.forEach((v, i) => gradient.addColorStop(i / (colors.length - 1), v))
      c.fillStyle = gradient
    }
    c.fill()
  }
  const line = (x, y, X, Y, col, w = 1) => {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.strokeStyle = col
    c.lineWidth = w
    c.stroke()
  }
  const text = (x, y, v, color = t.muted, bold = false) => {
    c.font = (bold ? '600 14px' : '500 12px') + ' "Instrument Sans Variable", sans-serif'
    c.fillStyle = color
    c.fillText(v, x, y)
  }
  const dot = (x, y, r, col) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = col
    c.fill()
  }

  // Cartridge tube, gas reservoir and sliding separator.
  const hot = moving ? t.high : t.low
  rect(8, 9, 65, 115, body, 8)
  rect(13, 15, 55, 101, metal, 4)
  rect(17, 19, 47, y - 19, compress ? hot : t.low, 1)
  rect(17, y, 47, 112 - y, compress ? t.low : hot, 1)
  rect(22, 4, 36, 13, metal, 3)
  rect(18, 12, 44, 5, body, 1)
  rect(35, y + 4, 11, 94, metal, 1)
  rect(11, 112, 59, 12, body, 3)
  rect(22, 116, 36, 5, metal, 1)
  rect(31, 111, 19, 5, t.dark, 1)
  const eye = y + 94
  if (!front && p.rbuffer > 0) {
    // Urethane stack shortens against the body and bulges as the shock closes.
    const height = 4 + (59 * p.rbuffer) / 100,
      d = Math.min(eye - 124, height)
    const radius = 12 + 4 * (1 - d / height)
    for (let i = 0; i < 3; i++)
      rect(40 - radius, eye - d + (i * d) / 3, radius * 2, d / 3, t.buffer, 1)
  }
  rect(26, eye, 29, 8, metal, 3)
  const level = 65 + 64 * h.fill
  rect(66, 22, 25, 10, body)
  rect(64, 25, 25, 4, compress ? hot : t.low)
  rect(81, 11, 32, 115, body, 8)
  rect(85, 16, 24, level - 16, compress ? hot : t.low, 3)
  rect(85, level, 24, 120 - level, t.gas, 3)
  rect(85, level, 24, 7, metal, 2)
  for (const yy of [level + 1, level + 5]) line(85, yy, 109, yy, t.dark)
  text(89, 114, 'N₂', t.ink, true)
  rect(87, 124, 20, 5, metal, 2)

  // Valve lands, two separate ports, and opposed flexible shim stacks.
  rect(17, y - 5, 47, 10, metal, 2)
  rect(17, y - 2, 47, 4, body)
  for (const sign of [-1, 1]) {
    const x = 40 + sign * 12
    rect(x - 3, y - 5, 6, 10, t.dark)
    const open = sign === (compress ? 1 : -1)
    const gap = open ? Math.min(7, h.open * 9) : 0
    for (let i = 0; i < 3; i++) {
      const side = y + sign * (6 + i * 1.6)
      line(40, side, 40 + sign * (20 - i * 2), side + sign * gap, i === 1 ? t.shim : t.ink, 1.45)
    }
    if (!open || !moving) continue
    for (let i = 0; i < 5; i++) {
      const along = ((((wheel.stroke * 1.4 + i * 6) % 30) + 30) % 30) - 15
      dot(x + (Math.sign(along) * sign > 0 ? (sign * 6 * Math.abs(along)) / 20 : 0), y + along, 1.35, t.ink)
    }
  }
  if (h.cavitation > 0.015) {
    for (let i = 0; i < Math.floor(h.cavitation * 20); i++)
      dot(22 + ((i * 13) % 37), y + (compress ? 1 : -1) * (10 + ((i * 3) % 6)), 1 + (i % 3) * 0.45, t.ink)
  }
  text(69, 155, 'Valve')
  text(69, 171, format(h.open * 100) + '%', t.ink, true)
  rect(69, 178, 38, 3, t.shim, 1)
  if (h.open > 0) rect(69, 178, 38 * h.open, 3, t.ink, 1)
  // External stroke scale. Nitrogen and pressure are gauge values.
  for (let i = 0; i <= 10; i++) line(73, 93 - 5.9 * i, 73 + (i % 5 === 0 ? 6 : 3), 93 - 5.9 * i, t.tick)
  line(65, y, 80, y, t.accent, 2)
  const value = (i, label, v, col) => {
    text(122, 18 + 35 * i, label)
    text(122, 33 + 35 * i, v, col || t.ink, true)
  }
  value(0, 'Shaft stroke', format(wheel.stroke, 1) + ' mm')
  value(1, 'Oil flow', format(Math.abs(h.flow), 1) + ' L/min')
  value(2, 'Oil pressure', format(h.pressure, 1) + ' bar', t.accentText)
  value(3, 'Nitrogen', format(h.gas, 1) + ' bar')
  value(4, 'Oil temperature', format(h.heat, 1) + ' °C')
  const tag =
    h.cavitation > 0.035
      ? 'Cavitation'
      : h.buffer > 1
        ? 'End stop'
        : !moving
          ? 'At rest'
          : compress
            ? 'Compression'
            : 'Rebound'
  const tone = { Cavitation: t.bad, 'End stop': t.warn, 'At rest': t.muted, Compression: t.accentText, Rebound: t.info }
  text(122, 189, tag, tone[tag], true)
}

export function internals(host, sim) {
  let view = sections.get(host)
  if (!view) {
    host.classList.add('cut')
    host.innerHTML = `<div class="section-nav" role="group" aria-label="Damper cutaway">
      <button data-section="f">Fork</button><button data-section="r">Shock</button>
      <button data-section="fold" aria-label="Collapse damper cutaway"></button>
    </div><canvas width="456" height="396" role="img"></canvas>`
    const canvas = host.querySelector('canvas'),
      ctx = canvas.getContext('2d')
    ctx.scale(2, 2)
    const buttons = host.querySelectorAll('button')
    view = {
      end: 'f',
      folded: matchMedia('(max-width:620px)').matches,
      draw() {
        const w = view.sim[view.end]
        if (view.lastEnd !== view.end || view.lastFold !== view.folded) {
          view.lastEnd = view.end
          view.lastFold = view.folded
          for (const b of buttons) {
            if (b.dataset.section === 'fold') {
              const label = view.folded ? '+' : '−'
              if (b.textContent !== label) b.textContent = label
              b.setAttribute('aria-expanded', !view.folded)
              b.setAttribute('aria-label', (view.folded ? 'Expand' : 'Collapse') + ' damper cutaway')
            } else b.setAttribute('aria-pressed', b.dataset.section === view.end)
          }
          canvas.hidden = view.folded
        }
        if (view.folded) return
        canvas.setAttribute(
          'aria-label',
          (view.end === 'f' ? 'Fork' : 'Shock') +
            ' internals, ' +
            format(w.stroke, 1) +
            ' mm shaft stroke, ' +
            format(w.hydraulics?.pressure, 1) +
            ' bar oil pressure',
        )
        chart(ctx, view.sim, view.end)
      },
    }
    host.addEventListener('click', (ev) => {
      const action = ev.target.closest('button')?.dataset.section
      if (!action) return
      if (action === 'fold') view.folded = !view.folded
      else {
        view.end = action
        view.folded = false
      }
      view.draw()
    })
    sections.set(host, view)
  }
  view.sim = sim
  view.draw()
}
