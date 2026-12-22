import './tuning.css'

// Replay draws only from the selected sample. Oil markers are indexed by
// piston displacement so pausing, frame stepping and reverse seeks agree.
const sections = new WeakMap()
const metal = ['#556070', '#e8eef5', '#9baac0', '#fafbfc', '#677580']
const body = ['#344052', '#637183', '#28384d']
const teal = ['#205c80', '#5ab9d1', '#287a9f']
const format = (n, k = 0) => (Number.isFinite(n) ? n.toFixed(k) : '–')

function chart(ctx, sim, end) {
  const c = ctx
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
  const text = (x, y, v, color = '#a3afbf', bold = false) => {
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
  const hot = moving ? ['#a02d0a', '#fd8823', '#da6108'] : teal
  rect(8, 9, 65, 115, body, 8)
  rect(13, 15, 55, 101, metal, 4)
  rect(17, 19, 47, y - 19, compress ? hot : teal, 1)
  rect(17, y, 47, 112 - y, compress ? teal : hot, 1)
  rect(22, 4, 36, 13, metal, 3)
  rect(18, 12, 44, 5, body, 1)
  rect(35, y + 4, 11, 94, metal, 1)
  rect(11, 112, 59, 12, body, 3)
  rect(22, 116, 36, 5, metal, 1)
  rect(31, 111, 19, 5, '#1c2432', 1)
  const eye = y + 94
  if (!front && p.rbuffer > 0) {
    // Urethane stack shortens against the body and bulges as the shock closes.
    const height = 4 + (59 * p.rbuffer) / 100,
      d = Math.min(eye - 124, height)
    const radius = 12 + 4 * (1 - d / height)
    for (let i = 0; i < 3; i++)
      rect(40 - radius, eye - d + (i * d) / 3, radius * 2, d / 3, ['#af4b03', '#ffd884', '#cc6608'], 1)
  }
  rect(26, eye, 29, 8, metal, 3)
  const level = 65 + 64 * h.fill
  rect(66, 22, 25, 10, body)
  rect(64, 25, 25, 4, compress ? hot : teal)
  rect(81, 11, 32, 115, body, 8)
  rect(85, 16, 24, level - 16, compress ? hot : teal, 3)
  rect(85, level, 24, 120 - level, '#213248', 3)
  rect(85, level, 24, 7, metal, 2)
  for (const yy of [level + 1, level + 5]) line(85, yy, 109, yy, '#111b29')
  text(89, 114, 'N₂', '#bfd4e6', true)
  rect(87, 124, 20, 5, metal, 2)

  // Valve lands, two separate ports, and opposed flexible shim stacks.
  rect(17, y - 5, 47, 10, metal, 2)
  rect(17, y - 2, 47, 4, body)
  for (const sign of [-1, 1]) {
    const x = 40 + sign * 12
    rect(x - 3, y - 5, 6, 10, '#12324d')
    const open = sign === (compress ? 1 : -1)
    const gap = open ? Math.min(7, h.open * 9) : 0
    for (let i = 0; i < 3; i++) {
      const side = y + sign * (6 + i * 1.6)
      line(40, side, 40 + sign * (20 - i * 2), side + sign * gap, i === 1 ? '#354051' : '#f0eef2', 1.45)
    }
    if (!open || !moving) continue
    for (let i = 0; i < 5; i++) {
      const t = ((((wheel.stroke * 1.4 + i * 6) % 30) + 30) % 30) - 15
      dot(x + (Math.sign(t) * sign > 0 ? (sign * 6 * Math.abs(t)) / 20 : 0), y + t, 1.35, '#fdf5ae')
    }
  }
  if (h.cavitation > 0.015) {
    for (let i = 0; i < Math.floor(h.cavitation * 20); i++)
      dot(22 + ((i * 13) % 37), y + (compress ? 1 : -1) * (10 + ((i * 3) % 6)), 1 + (i % 3) * 0.45, '#ddeeff')
  }
  text(69, 155, 'Valve')
  text(69, 171, format(h.open * 100) + '%', '#f4f6fb', true)
  rect(69, 178, 38, 3, '#48566a', 1)
  if (h.open > 0) rect(69, 178, 38 * h.open, 3, '#8bd9f2', 1)
  // External stroke scale. Nitrogen and pressure are gauge values.
  for (let i = 0; i <= 10; i++) line(73, 93 - 5.9 * i, 73 + (i % 5 === 0 ? 6 : 3), 93 - 5.9 * i, '#8291a5')
  line(65, y, 80, y, '#fcbe5d', 2)
  const value = (i, label, v, col) => {
    text(122, 18 + 35 * i, label)
    text(122, 33 + 35 * i, v, col || '#f1f5f9', true)
  }
  value(0, 'Shaft stroke', format(wheel.stroke, 1) + ' mm')
  value(1, 'Oil flow', format(Math.abs(h.flow), 1) + ' L/min')
  value(2, 'Oil pressure', format(h.pressure, 1) + ' bar', '#ffac64')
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
  text(122, 189, tag, h.cavitation > 0.035 ? '#ff8b79' : moving && compress ? '#ffac64' : '#8bd9f2', true)
}

export function internals(host, sim) {
  let view = sections.get(host)
  if (!view) {
    host.classList.add('apex-section')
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
