import { clamp } from './physics.js'
import { demos, lift } from './motion.js'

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
// what view.render() returned. `top`, `bottom` and `right` are covered by panels.
export function diagram(
  { points, patches, project, W, H, inspect },
  sim,
  { layers, side = '', cutaway, inspecting, frames, focus, headingY = 87, top = 90, bottom = 40, right = 0, grip, quiet, ghost },
) {
  const p = sim.p
  let svg = ''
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
  const mini = (x, y, text) => {
    const w = 14 + text.length * 6.8
    svg +=
      '<rect x="' +
      (x - w / 2) +
      '" y="' +
      (y - 12) +
      '" rx="6" width="' +
      w +
      '" height="24" fill="#141518" fill-opacity=".9" stroke="#fff" stroke-opacity=".16"/><text x="' +
      x +
      '" y="' +
      (y + 4) +
      '" fill="#f4f1ec" font-size="12.5" font-weight="600" text-anchor="middle">' +
      text +
      '</text>'
  }
  // Bicycle geometry, drawn through the recorded pose.
  function dimensions() {
    // Labels stay inside the view, which is narrow on phones and in a split.
    const text = (x, y, value, anchor = 'middle', color = COLOR.ink) => {
      const w = value.length * 7.6 + 6
      const before = anchor === 'start' ? 0 : anchor === 'end' ? w : w / 2
      x = Math.max(before + 6, Math.min(W - 6 - w + before, x))
      svg += `<text x="${x}" y="${y}" fill="${color}" font-size="13.5" font-weight="600" text-anchor="${anchor}" paint-order="stroke" stroke="#101114" stroke-opacity=".75" stroke-width="4">${value}</text>`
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
  if (layers['Suspension travel'] && !inspect && (!side || W > 540)) {
    for (const [pt, dir, name, w] of [
      [shock, -forward, 'Rear shock', sim.r],
      [fork, forward, 'Front fork', sim.f],
    ]) {
      const [x, y] = project(pt)
      const compact = W < 690,
        width = compact ? 85 : 106,
        h = compact ? 45 : 58
      const cx = clamp(x + dir * W * 0.247, width / 2 + W * 0.04, W * 0.96 - width / 2)
      const belowDemo =
        demos[sim.course] && !cutaway && side !== 'B' && cx - width / 2 < (compact ? 320 : 395)
      const cy = clamp(y - H * (compact ? 0.24 : 0.144), top + h / 2 + (belowDemo ? 40 : 0), H - bottom - h)
      const edge = cx - dir * width * 0.5,
        elbow = x + dir * Math.min(Math.abs(edge - x) * 0.78, Math.abs(y - cy) * 1.25)
      svg += `<path d="M${x},${y} L${elbow},${cy} H${edge}" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" fill="none"/>`
      dot([x, y])
      svg += `<g transform="translate(${cx - width / 2} ${cy - h / 2})">
        <rect width="${width}" height="${h}" rx="10" fill="#141518" fill-opacity=".9" stroke="#fff" stroke-opacity=".14"/>
        <text x="${compact ? 10 : 14}" y="${compact ? 17 : 21}" fill="#d0cdc7" font-size="${compact ? 11 : 12}" font-weight="530">${name}</text>
        <text x="${compact ? 10 : 14}" y="${compact ? 36 : 45}" fill="#f4f1ec" font-size="${compact ? 16 : 21}" font-weight="650">${Math.round(w.travel)}<tspan font-size="12" font-weight="500" fill="#b0ada8"> mm</tspan></text></g>`
    }
  }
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
      mini(x, y + 21, (i ? 'R  ' : 'F  ') + Math.round(w.normal) + ' N')
    })
  }
  if (layers['Weight & balance']) {
    const a = project(cg),
      b = project(cg.clone().setY(0))
    line(a, b, COLOR.accent, '6 4')
    dot(a)
    mini(a[0], a[1] - 22, 'CoM')
    const pt = project(seat),
      bt = project(seat.clone().setY(0))
    line(pt, bt, COLOR.accent, '5 4')
    mini(bt[0], bt[1] - 10, Math.round(sim.height) + ' mm')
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
    mini(a[0], a[1] - 28, Math.round(sim.trail) + ' mm')
    mini(a[0] - forward * 35, a[1] - 115, sim.rake.toFixed(1) + '°')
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
  if (layers['Friction circles']) {
    for (const [w, side, name] of [
      [sim.f, forward, 'Front'],
      [sim.r, -forward, 'Rear'],
    ]) {
      const r = W < 600 ? 31 : 48,
        x = W / 2 + side * (r + 15),
        y = H - bottom - 30 - r
      const scale = w.limit ? r / w.limit : 0
      const color = w.use > 1 ? COLOR.bad : COLOR.accent
      svg += `<circle cx="${x}" cy="${y}" r="${r}" fill="#141518" fill-opacity=".85" stroke="${color}" stroke-width="2"/>`
      line([x - r, y], [x + r, y], '#ffffff40', '3 3')
      line([x, y - r], [x, y + r], '#ffffff40', '3 3')
      const tip = [x + w.fy * scale, y - w.fx * scale]
      line([x, y], tip, color)
      dot(tip)
      mini(x, y + r + 16, name + ' ' + (w.normal < 1 ? 'Lift' : Math.round(w.use * 100) + '%'))
    }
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
  if (side && !inspect && !quiet)
    mini(W / 2, headingY, side + ' · F ' + Math.round(sim.f.travel) + ' / R ' + Math.round(sim.r.travel) + ' mm')
  if (ghost && !inspect && !quiet)
    mini(W / 2, headingY, `B · Front ${Math.round(ghost.f.travel)} mm / Rear ${Math.round(ghost.r.travel)} mm`)
  if (inspect && !quiet) {
    const w = inspecting === 'Front tire' ? sim.f : sim.r
    mini(
      W / 2,
      headingY,
      (side ? side + ' · ' : '') +
        inspecting +
        ' · ' +
        w.pressure.toFixed(2) +
        ' bar · ' +
        Math.round(w.temperature) +
        ' °C',
    )
  }
  if (layers['Path & heading']) {
    const path = frames.filter((_, i) => i % 4 === 0)
    const xs = path.map((s) => s.north),
      ys = path.map((s) => s.east)
    const midX = (Math.max(...xs) + Math.min(...xs)) / 2,
      midY = (Math.max(...ys) + Math.min(...ys)) / 2
    const k = 81 / Math.max(3, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    const pt = (s) => [54 + (s.north - midX) * k, 51 - (s.east - midY) * k]
    svg +=
      '<g transform="translate(' +
      Math.max(W - right - 124, 10) +
      ' ' +
      (H - bottom - 134) +
      ')"><rect width="108" height="122" rx="10" fill="#141518" fill-opacity=".9" stroke="#fff" stroke-opacity=".14"/><polyline fill="none" stroke="#d0cdc7" stroke-width="2" points="' +
      path.map(pt).join(' ') +
      '"/><path d="M0 -8L6 6 0 3 -6 6Z" fill="#ff6a33" transform="translate(' +
      pt(sim) +
      ') rotate(' +
      (sim.yaw * 180) / Math.PI +
      ')"/><text x="54" y="112" text-anchor="middle" font-size="12" fill="#d0cdc7">' +
      (sim.distance / 1000).toFixed(1) +
      ' m</text></g>'
  }
  if (focus && !inspect) {
    const [x, y] = project(points[focus])
    svg += `<circle cx="${x}" cy="${y}" r="18" stroke="#fff" stroke-width="4" fill="none"/><circle cx="${x}" cy="${y}" r="18" stroke="#ff6a33" stroke-width="2.5" fill="#ff6a3321"/>`
  }
  if (grip && !inspect && W > 700)
    patches.forEach((v, i) => {
      const w = i ? sim.r : sim.f
      const left = w.normal < 1 ? 0 : clamp(1 - w.use, 0, 1)
      const [px, py] = project(v)
      const behind = i ? -forward : forward
      const x = clamp(px + behind * W * 0.13, 60, W - right - 160),
        y = clamp(py - 24, top + 40, H - bottom - 40)
      const c = 2 * Math.PI * 22
      svg += `<g transform="translate(${x} ${y})"><rect x="-31" y="-31" width="156" height="62" rx="31" fill="#141518" fill-opacity=".9"/>
        <circle r="22" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="4"/>
        <circle r="22" fill="none" stroke="${left < 0.1 ? COLOR.bad : COLOR.ink}" stroke-width="4" stroke-dasharray="${c * left} ${c}" transform="rotate(-90)"/>
        <text y="5" text-anchor="middle" fill="${COLOR.ink}" font-size="15" font-weight="650">${w.normal < 1 ? '–' : Math.round(left * 100)}</text>
        <text x="36" y="-3" fill="${COLOR.ink}" font-size="13.5" font-weight="600">${i ? 'Rear' : 'Front'}</text>
        <text x="36" y="14" fill="${COLOR.muted}" font-size="12.5">${w.normal < 1 ? 'off the road' : 'grip left, %'}</text></g>`
    })
  const lifting = demos[sim.course]?.end
  if (lifting && !inspect && !sim.crash && lift(sim, lifting) > 10) {
    const patch = patches[lifting === 'f' ? 0 : 1]
    const ground = project(patch),
      wheel = project(patch.clone().setY(patch.y + lift(sim, lifting)))
    line(ground, wheel, COLOR.accent, '4 2')
    for (const [x, y] of [ground, wheel]) line([x - 9, y], [x + 9, y], COLOR.accent)
  }
  // Between the wheels, clear of the grip rings.
  const middle = grip ? (project(patches[0])[0] + project(patches[1])[0]) / 2 : W / 2
  if (sim.crash)
    mini(middle, H - bottom - 20, 'Simulated ' + sim.crash.toLowerCase() + ' · ' + sim.crashAge.toFixed(2) + ' s')
  else if (sim.driveCut > 0.03 || sim.brakeCut > 0.03)
    mini(
      middle,
      H - bottom - 20,
      (sim.driveCut ? 'Drive' : 'Brake') +
        ' cut · ' +
        Math.round(100 * Math.max(sim.driveCut, sim.brakeCut)) +
        '%',
    )
  else if (!sim.f.normal && !sim.r.normal) mini(middle, H - bottom - 20, 'Airborne')
  else if (sim.f.use > 1 || sim.r.use > 1) mini(middle, H - bottom - 20, 'Grip limit exceeded')
  return svg
}
