import { clamp } from './physics.js'
import { demos, lift } from './motion.js'
import { travelState } from './travel.js'

const COLOR = {
  ink: '#f4f1ec',
  soft: '#d0cdc7',
  muted: '#b0ada8',
  accent: '#ff6a33',
  accentText: '#ff9a73',
  info: '#6fa8ff',
  bad: '#ff6b5e',
}

// Labels and vectors over the 3D view, as SVG markup for one bike. `scene` is
// what view.render() returned. `place` finds a free spot for each label, see
// labels.js. `rulers` names the ends that get a travel scale beside the wheel.
export function diagram(
  { points, patches, project, W, H, inspect },
  sim,
  { layers, side = '', inspecting, frames, focus, place, grip, quiet, rulers = [], badge },
) {
  const p = sim.p
  // Drawings go below the readings, so no line can cross a number.
  let svg = '',
    top = ''
  const line = (a, b, color = COLOR.soft, dash = '') =>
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
      '" r="9" fill="#ff6a33" opacity=".35"/><circle cx="' +
      a[0] +
      '" cy="' +
      a[1] +
      '" r="5" fill="#ff6a33" stroke="white" stroke-width="2"/>')
  // A label on a dark plate, centered on a point if there is room. One that had
  // to move away points back to where it belongs.
  const mini = (x, y, text, tone = COLOR.ink, loose = false) => {
    const w = 14 + text.length * 6.9
    const spot = place(text.replace(/[-\d.]+/g, ''), x - w / 2, y - 12, w, 24)
    // A label that would cover something helps nobody.
    if (spot.full) return
    const cx = spot.x + w / 2,
      cy = spot.y + 12
    if (spot.moved > 30 && !loose) line([x, y], [cx, cy], '#ffffff66')
    top += `<g><rect x="${spot.x}" y="${spot.y}" rx="6" width="${w}" height="24" fill="#141518" fill-opacity=".9" stroke="#fff" stroke-opacity=".16"/><text x="${cx}" y="${cy + 4}" fill="${tone}" font-size="12.5" font-weight="600" text-anchor="middle">${text}</text></g>`
  }
  // Bicycle geometry, drawn through the recorded pose.
  function dimensions() {
    const text = (x, y, value, anchor = 'middle', color = COLOR.ink) => {
      const w = value.length * 7.6 + 6
      const before = anchor === 'start' ? 0 : anchor === 'end' ? w : w / 2
      const spot = place(value.replace(/[-\d.]+/g, ''), x - before, y - 14, w, 19)
      top += `<text x="${spot.x + w / 2}" y="${spot.y + 14}" fill="${color}" font-size="13.5" font-weight="600" text-anchor="middle" paint-order="stroke" stroke="#101114" stroke-opacity=".75" stroke-width="4">${value}</text>`
    }
    const [f, r] = patches
    const lean = (sim.lean * Math.PI) / 180
    const up = (v, h) => {
      const q = v.clone()
      q.y += h * Math.cos(lean)
      q.z += h * Math.sin(lean)
      return q
    }
    const pf = project(f),
      pr = project(r)
    const flip = pf[0] > pr[0] ? 1 : -1
    const drop = 34
    for (const [x, y] of [pf, pr]) line([x, y + 6], [x, y + drop + 8], '#ffffff70')
    const mid = [(pf[0] + pr[0]) / 2, (pf[1] + pr[1]) / 2 + drop]
    line([pr[0], pr[1] + drop], [pf[0], pf[1] + drop], COLOR.ink)
    if (Math.abs(pf[0] - pr[0]) > 220) text(mid[0], mid[1] + 20, `Wheelbase ${Math.round(sim.wheelbase ?? p.base)} mm`)
    const axis = f.clone()
    axis.x += sim.trail
    const pa = project(axis),
      tip = up(axis, 1130)
    tip.x -= 1130 * Math.tan((sim.rake * Math.PI) / 180)
    line(pa, project(tip), COLOR.accent)
    line(pa, project(up(axis, 780)), COLOR.accent, '5 4')
    line([pf[0], pf[1] + drop], [pa[0], pa[1] + drop], COLOR.accent)
    line([pa[0], pa[1] + 6], [pa[0], pa[1] + drop + 8], COLOR.accent)
    text(pa[0] + flip * 10, pa[1] + drop + 5, `Trail ${Math.round(sim.trail)} mm`, flip > 0 ? 'start' : 'end', COLOR.accentText)
    const [ax, ay] = project(up(axis, 700))
    text(ax + flip * 10, ay, `Rake ${sim.rake.toFixed(1)}°`, flip > 0 ? 'start' : 'end', COLOR.accentText)
    // Seat height, measured beside the rear tire.
    const foot = r.clone()
    foot.x -= p.rr + 150
    const head = up(foot, 0)
    head.y = seat.y
    const ph = project(head),
      pg = project(foot)
    line(pg, ph, COLOR.ink)
    line([pg[0] - 8, pg[1]], [pg[0] + 8, pg[1]], COLOR.ink)
    line(ph, project(seat), '#ffffff70')
    text(ph[0] + flip * 2, ph[1] - 10, `Seat ${Math.round(sim.height)} mm`)
  }
  const { shock, fork, cg, seat } = points
  const forward = project(fork)[0] > project(shock)[0] ? 1 : -1
  // A scale of the whole wheel travel beside each wheel, drawn in the frame of the
  // bike. The marker is level with the axle: it climbs as the wheel moves up.
  const across = Math.abs(project(points.front)[0] - project(points.rear)[0])
  if (layers.Suspension && !inspect && !sim.crash && across > Math.min(W * 0.25, 120))
    for (const end of rulers) {
      const front = end === 'f'
      const now = travelState(sim, end)
      const tilt = front ? (sim.rake * Math.PI) / 180 : sim.pitch || 0,
        lean = (sim.lean * Math.PI) / 180
      const axle = points[front ? 'front' : 'rear'].clone()
      axle.x += front ? p.fr + 70 : -p.rr - 70
      const along = front ? 1 / Math.cos((p.rake * Math.PI) / 180) : 1
      const at = (travel) => {
        const h = (travel - now.travel) * along,
          v = axle.clone()
        v.x -= h * Math.sin(tilt)
        v.y += h * Math.cos(tilt) * Math.cos(lean)
        v.z += h * Math.cos(tilt) * Math.sin(lean)
        return project(v)
      }
      const [low, high, here, rest] = [0, now.limit, now.travel, now.rest * now.limit].map(at)
      const color = now.stop === 'bottom' ? COLOR.bad : COLOR.accent
      const tick = ([x, y], r, tone) => line([x - r, y], [x + r, y], tone)
      svg += `<path d="M${low} L${high}" stroke="#101114" stroke-opacity=".7" stroke-width="7" stroke-linecap="round"/>`
      line(low, high, '#ffffffb0')
      tick(low, 7, '#ffffff8c')
      tick(high, 7, now.stop === 'bottom' ? COLOR.bad : '#ffffff8c')
      tick(rest, 5, COLOR.ink)
      svg += `<path d="M${low} L${here}" stroke="${color}" stroke-width="5" stroke-linecap="round"/><circle cx="${here[0]}" cy="${here[1]}" r="5" fill="${color}" stroke="#fff" stroke-width="2"/>`
      place.keep({
        left: Math.min(low[0], high[0]) - 10,
        right: Math.max(low[0], high[0]) + 10,
        top: high[1] - 6,
        bottom: low[1] + 6,
      })
    }
  // Beside its wheel, on the outer side: clear of the tire and the engine.
  const outside = (i, w) => {
    const [x] = project(patches[i])
    const reach = across > 60 ? Math.abs(project(patches[i].clone().setX(patches[i].x + p.fr * 1.1))[0] - x) : 40
    const dir = i ? -forward : forward
    return dir > 0 ? x + reach + 14 : x - reach - 14 - w
  }
  if (layers['Path & heading']) {
    const path = frames.filter((_, i) => i % 4 === 0)
    const xs = path.map((s) => s.north),
      ys = path.map((s) => s.east)
    const midX = (Math.max(...xs) + Math.min(...xs)) / 2,
      midY = (Math.max(...ys) + Math.min(...ys)) / 2
    const k = 81 / Math.max(3, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    const pt = (s) => [54 + (s.north - midX) * k, 51 - (s.east - midY) * k]
    const spot = place('path', W - 124, H, 108, 122)
    top += `<g transform="translate(${spot.x} ${spot.y})"><rect width="108" height="122" rx="10" fill="#141518" fill-opacity=".9" stroke="#fff" stroke-opacity=".14"/><polyline fill="none" stroke="#d0cdc7" stroke-width="2" points="${path.map(pt).join(' ')}"/><path d="M0 -8L6 6 0 3 -6 6Z" fill="#ff6a33" transform="translate(${pt(sim)}) rotate(${(sim.yaw * 180) / Math.PI})"/><text x="54" y="112" text-anchor="middle" font-size="12" fill="#d0cdc7">${(sim.distance / 1000).toFixed(1)} m</text></g>`
  }
  if (layers['Friction circles'])
    patches.forEach((v, i) => {
      const w = i ? sim.r : sim.f
      const r = W < 600 ? 31 : 44
      const [, py] = project(v)
      const wide = r < 40 ? 86 : 106
      const spot = place('circle' + i, outside(i, wide), py - r * 2, wide, r * 2 + 26, 6)
      const x = spot.x + wide / 2,
        y = spot.y + r
      const scale = w.limit ? r / w.limit : 0
      const color = w.use > 1 ? COLOR.bad : COLOR.accent
      const below = svg
      svg = `<g><rect x="${x - wide / 2}" y="${y + r + 4}" width="${wide}" height="22" rx="6" fill="#141518" fill-opacity=".9"/><circle cx="${x}" cy="${y}" r="${r}" fill="#141518" fill-opacity=".85" stroke="${color}" stroke-width="2"/><text x="${x}" y="${y + r + 19}" text-anchor="middle" fill="${COLOR.ink}" font-size="${r < 40 ? 11 : 12.5}" font-weight="600">${i ? 'Rear' : 'Front'} ${w.normal < 1 ? 'lift' : Math.round(w.use * 100) + '% used'}</text></g>`
      line([x - r, y], [x + r, y], '#ffffff40', '3 3')
      line([x, y - r], [x, y + r], '#ffffff40', '3 3')
      const tip = [x + w.fy * scale, y - w.fx * scale]
      line([x, y], tip, color)
      dot(tip)
      top += svg
      svg = below
    })
  else if (grip && !inspect)
    patches.forEach((v, i) => {
      const w = i ? sim.r : sim.f
      const left = w.normal < 1 ? 0 : clamp(1 - w.use, 0, 1)
      const [, py] = project(v)
      if (W < 700) {
        // A phone has room for one line below each wheel.
        const [x] = project(v)
        const text = `${i ? 'Rear' : 'Front'} ${w.normal < 1 ? 'off the road' : `grip ${W < 350 ? '' : 'left '}${Math.round(left * 100)}%`}`
        return mini(clamp(x, 70, W - 70), H - 18, text, left < 0.1 ? COLOR.bad : COLOR.ink, true)
      }
      const { x, y } = place('grip' + i, outside(i, 150), py - 62, 150, 56, 6)
      const c = 2 * Math.PI * 20
      top += `<g transform="translate(${x + 28} ${y + 28})"><rect x="-28" y="-28" width="150" height="56" rx="28" fill="#141518" fill-opacity=".9"/>
        <circle r="20" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="4"/>
        <circle r="20" fill="none" stroke="${left < 0.1 ? COLOR.bad : COLOR.ink}" stroke-width="4" stroke-dasharray="${c * left} ${c}" transform="rotate(-90)"/>
        <text y="5" text-anchor="middle" fill="${COLOR.ink}" font-size="15" font-weight="650">${w.normal < 1 ? '–' : Math.round(left * 100)}</text>
        <text x="31" y="-3" fill="${COLOR.ink}" font-size="13.5" font-weight="600">${i ? 'Rear' : 'Front'}</text>
        <text x="31" y="14" fill="${COLOR.muted}" font-size="12.5">${w.normal < 1 ? 'off the road' : 'grip left, %'}</text></g>`
    })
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
      const color = w.use > 1 ? COLOR.bad : COLOR.accent
      if (w.normal > 0)
        svg +=
          '<polygon points="' +
          outline.join(' ') +
          '" fill="' +
          color +
          '" fill-opacity=".6" stroke="' +
          color +
          '" stroke-width="3"/>'
      // A close-up shows one tire. The other one is out of the picture.
      if (!inspect || (inspecting === 'Rear tire') === !!i) mini(x, y + 21, `${i ? 'Rear' : 'Front'} ${Math.round(w.normal)} N`)
    })
  }
  if (layers['Weight & balance']) {
    const a = project(cg),
      b = project(cg.clone().setY(0))
    line(a, b, COLOR.accent, '6 4')
    dot(a)
    mini(a[0], a[1] - 24, 'Center of mass')
    const share = (100 * sim.f.normal) / Math.max(1, sim.f.normal + sim.r.normal)
    mini(b[0], b[1] + 18, `${Math.round(share)}% front / ${Math.round(100 - share)}% rear`)
  }
  if (layers['Rake & trail']) {
    const v = patches[0].clone()
    v.x += sim.trail
    const a = project(v),
      end = v.clone()
    end.x -= 1000 * Math.tan((sim.rake * Math.PI) / 180)
    end.y += 1000 * Math.cos((sim.lean * Math.PI) / 180)
    end.z += 1000 * Math.sin((sim.lean * Math.PI) / 180)
    line(a, project(end), COLOR.accent, '7 3')
    line(a, project(v.clone().setY(950)), COLOR.soft, '4 4')
    line(a, project(patches[0]), COLOR.accent)
    mini(a[0] + forward * 50, a[1] + 20, 'Trail ' + Math.round(sim.trail) + ' mm')
    mini(project(end)[0], project(end)[1] - 16, 'Rake ' + sim.rake.toFixed(1) + '°')
  }
  if (layers.Dimensions && !inspect) dimensions()
  if (layers['Lean angle']) {
    const a = patches[0].clone().lerp(patches[1], 0.5),
      b = a.clone().setY(1100),
      c = b.clone()
    c.y *= Math.cos((sim.lean * Math.PI) / 180)
    c.z += 1100 * Math.sin((sim.lean * Math.PI) / 180)
    line(project(a), project(b), COLOR.soft, '5 4')
    line(project(a), project(c), COLOR.accent)
    const [x, y] = project(c)
    mini(x, y, 'Lean ' + Math.round(sim.lean) + '°')
  }
  if (layers['Chain & swingarm'] && !inspect && across > Math.min(W * 0.25, 120)) {
    // The swingarm from its pivot to the axle, and the direction the chain pulls.
    const [pivot, sprocket, axle] = [points.pivot, points.sprocket, points.rear].map((v) => project(v))
    line(pivot, axle, COLOR.ink)
    line(sprocket, axle, COLOR.accent, '6 4')
    dot(pivot)
    mini(pivot[0], pivot[1] - 26, `Pivot ${Math.round(p.pivot)} mm`)
    const angle = sim.r.hydraulics?.geometry?.chainAngle
    if (Number.isFinite(angle)) mini((sprocket[0] + axle[0]) / 2, (sprocket[1] + axle[1]) / 2 + 34, `Chain ${angle.toFixed(1)}°`)
  }
  if (layers['Force vectors']) {
    patches.forEach((v, i) => {
      const w = i ? sim.r : sim.f
      for (const [key, axis, color, sign] of [
        ['load', 'y', '#2fc4b2', 1],
        ['fx', 'x', COLOR.accent, 1],
        ['fy', 'z', COLOR.info, 1],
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
  // The tire on screen in a contact close-up.
  if (inspect && !quiet) {
    const w = inspecting === 'Front tire' ? sim.f : sim.r
    mini(W / 2, 20, `${side ? side + ' · ' : ''}${inspecting} · ${w.pressure.toFixed(2)} bar · ${Math.round(w.temperature)} °C`)
  }
  if (focus && !inspect) {
    const [x, y] = project(points[focus])
    svg += `<circle cx="${x}" cy="${y}" r="18" stroke="#fff" stroke-width="4" fill="none"/><circle cx="${x}" cy="${y}" r="18" stroke="#ff6a33" stroke-width="2.5" fill="#ff6a3321"/>`
  }
  const lifting = demos[sim.course]?.end
  if (lifting && !inspect && !sim.crash && lift(sim, lifting) > 10) {
    const patch = patches[lifting === 'f' ? 0 : 1]
    const ground = project(patch),
      wheel = project(patch.clone().setY(patch.y + lift(sim, lifting)))
    line(ground, wheel, COLOR.accent, '4 2')
    for (const [x, y] of [ground, wheel]) line([x - 9, y], [x + 9, y], COLOR.accent)
  }
  // What the bike or its rider aids are doing, below the wheels.
  const [mx, my] = project(patches[0].clone().lerp(patches[1], 0.5))
  const say = (text, tone) => mini(inspect ? W / 2 : mx, inspect ? H : my + 46, text, tone)
  const eased = (cut) => Math.round(100 * cut) + '%'
  if (sim.crash) say(`Simulated ${sim.crash.toLowerCase()} · ${sim.crashAge.toFixed(2)} s`, COLOR.bad)
  else if (sim.driveCut > 0.03 && p.gas > 0) say(`Wheelie control eases the throttle ${eased(sim.driveCut)}`)
  else if (sim.brakeCut > 0.03 && p.front > 0) say(`Stoppie control eases the front brake ${eased(sim.brakeCut)}`)
  else if (!sim.f.normal && !sim.r.normal) say('Airborne')
  else if (sim.f.use > 1 || sim.r.use > 1) {
    const over = [sim.f.use > 1 && 'front', sim.r.use > 1 && 'rear'].filter(Boolean).join(' and ')
    say(`Grip limit exceeded, ${over}`, COLOR.bad)
  }
  if (badge) mini(24, H - 20, badge, badge === 'B' ? COLOR.accentText : COLOR.ink, true)
  return svg + top
}
