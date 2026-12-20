// Lengths in mm, time in seconds, pressures in bar. These are illustrative
// cartridge and linkage dimensions rather than OEM shim or shock data.
export const suspensionDefaults = {
  fseal: 18,
  rseal: 12,
  fviscosity: 16,
  rviscosity: 16,
  fshim: 100,
  rshim: 100,
  fcharge: 3,
  rcharge: 10,
  fbuffer: 12,
  rbuffer: 14,
  fstartOil: 40,
  rstartOil: 40,
  mount: 0,
  sprocket: 500,
}
const rad = Math.PI / 180
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// A rigid swingarm drives a concentric cam and rocker with an adjustable pickup.
// Leverage at full extension and the nominal rising rate set the pickup
// radius and cam profile. All subsequent motion follows the actual eye distance.
// Cache the rigid dimensions and travel limit, invalidating on live edits.
const dimensions = new WeakMap()
function linkage(p) {
  const cached = dimensions.get(p)
  if (
    cached &&
    cached.base === p.base &&
    cached.pivot === p.pivot &&
    cached.rr === p.rr &&
    cached.rt === p.rt &&
    cached.armAngle === p.armAngle &&
    cached.ratio === p.ratio &&
    cached.rising === p.rising &&
    cached.mount === p.mount &&
    cached.stroke === p.stroke
  )
    return cached
  const { base, pivot, rr, rt, armAngle, ratio, rising, mount, stroke } = p
  const run = base / 2 - 178
  const drop = run * Math.tan(Math.atan2(pivot - rr, run) + (armAngle - 11) * rad)
  const length = Math.hypot(run, drop)
  const y0 = drop + rt * 0.26
  const x0 = Math.sqrt(length * length - y0 * y0)
  const shoulder = x0 / ratio
  const depth = y0 / ratio
  const free = 332 + (mount ?? 0) + 0.35 * (rt - 130)
  // Rotate the mechanism to place the upper eye near the frame centerline.
  const tilt = Math.min(0.95, Math.atan2(shoulder, free - depth))
  const l = {
    base,
    pivot,
    rr,
    rt,
    armAngle,
    ratio,
    rising,
    mount,
    stroke,
    run,
    drop,
    length,
    y0,
    x0,
    shoulder,
    depth,
    free,
    sin: Math.sin(tilt),
    cos: Math.cos(tilt),
    cam: (0.005 * rising) / (rt * x0),
  }
  dimensions.set(p, l)
  let lo = 0,
    hi = rt
  if (linkPose(l, rt).shock > stroke) {
    for (let i = 0; i < 34; i++) {
      const m = (lo + hi) / 2
      if (linkPose(l, m).shock > stroke) hi = m
      else lo = m
    }
  }
  l.limit = hi
  return l
}

function linkPose(l, x) {
  const y = l.y0 - x,
    run = Math.sqrt(Math.max(1, l.length * l.length - y * y))
  // Cam adds a quadratic angular displacement as the arm rises.
  const phi = l.cam * x * x,
    c = Math.cos(phi),
    s = Math.sin(phi)
  const u = (run * c + y * s) / l.ratio,
    v = (y * c - run * s) / l.ratio
  const dx = u - l.shoulder,
    dy = v + l.free - l.depth
  const distance = Math.sqrt(dx * dx + dy * dy)
  // d(stroke)/d(wheel travel) comes from differentiating eye distance.
  const ratio = (run * distance) / Math.max(1, (u * dy - v * dx) * (1 + 2 * l.cam * x * run))
  return { u, v, run, y, shock: x === 0 ? 0 : l.free - distance, ratio }
}
export const rearStroke = (p, x) => linkPose(linkage(p), x).shock
export const rearRatio = (p, x) => linkPose(linkage(p), x).ratio
export const rearLimit = (p) => linkage(p).limit
export function rearGeometry(p, x) {
  const l = linkage(p)
  const { u, v, run, y, shock, ratio } = linkPose(l, x)
  const pivotX = -178,
    pivotY = p.rr + l.drop
  const dx = run + 73,
    dy = (p.sprocket ?? 500) - pivotY + y
  // Upper tangent to pitch circles (rear 105 mm, front 42 mm).
  const chainAngle = Math.atan2(dy, dx) - Math.asin(63 / Math.hypot(dx, dy))
  const slope = y / run
  // Resolve chain tension and axle thrust along the wheel's instantaneous path.
  const antiSquat = slope + (p.rr / 105) * (slope * Math.cos(chainAngle) - Math.sin(chainAngle))
  return {
    axleX: l.run - run,
    armAngle: Math.atan2(y, run) / rad,
    shock,
    ratio,
    antiSquat,
    chainAngle: chainAngle / rad,
    pivotX,
    pivotY,
    bottomX: pivotX - u * l.cos - v * l.sin,
    bottomY: pivotY + u * l.sin - v * l.cos,
    topX: pivotX - l.shoulder * l.cos + (l.free - l.depth) * l.sin,
    topY: pivotY + l.shoulder * l.sin + (l.free - l.depth) * l.cos,
  }
}

const rodArea = 154 // 14 mm shaft
function reservoir(p, stroke) {
  // A floating separator displaces nitrogen by the entering shaft volume.
  const fill = (rodArea * Math.max(0, stroke)) / 67000
  const pressure = (1 + (p.rcharge ?? 10)) / Math.max(0.4, 1 - fill) ** 1.28 - 1
  return { fill, pressure }
}
export function gasSpring(p, x) {
  const { shock, ratio } = linkPose(linkage(p), x)
  return (0.1 * reservoir(p, shock).pressure * rodArea) / ratio
}

export function mechanical(p, e, travel, v, dt, w) {
  const front = e === 'f'
  const geometry = front ? null : rearGeometry(p, travel)
  const ratio = front ? Math.cos(p.rake * rad) : geometry.ratio
  const shaft = v / ratio,
    speed = Math.abs(shaft)
  const old = w.hydraulics
  const start = p[e + 'startOil'] ?? 40
  const heat = old?.start === start ? old.heat : start
  // Fork cartridge compensator displacement scales with full shaft stroke.
  const fill = (0.2 * travel) / p.ft
  const charge = front
    ? { pressure: (1 + (p.fcharge ?? 3)) / (1 - fill) ** 1.28 - 1, fill }
    : reservoir(p, geometry.shock)
  const area = front ? 700 : 1390 // combined cartridges or one rear piston, mm²
  const flow = shaft * area * 0.00006 // L/min
  const viscosity = (p[e + 'viscosity'] ?? 16) * Math.exp(-0.022 * (heat - 40))
  const shim = (p[e + 'shim'] ?? 100) / 100
  // Parallel bleed and flexing disk paths. The bleed is viscosity-sensitive
  // and the shim path takes a growing share of flow above its opening speed.
  const open = speed / (speed + (front ? 148 : 53) * shim)
  const adjustment = clamp((1 - open) * (viscosity / 16) ** 0.52 + open * shim ** 0.55, 0.44, 1.45)
  const demand = w.damping * adjustment
  const delta = Math.abs(demand * ratio) / (0.1 * area)
  const suction = delta * (v < 0 ? 0.16 : 0.09)
  const deficit = clamp(1 - (charge.pressure + 0.95) / Math.max(suction, 0.001), 0, 1)
  const oldVoid = old?.cavitation ?? 0
  const cavitation = oldVoid + (deficit - oldVoid) * (1 - Math.exp(-dt / (deficit > oldVoid ? 0.012 : 0.15)))
  const damper = demand * (1 - 0.55 * cavitation)
  // Regularized breakaway friction falls to sliding friction at speed.
  const friction =
    ((p[e + 'seal'] ?? (front ? 18 : 12)) * (0.7 + 0.3 * Math.exp(-speed / 45)) * Math.tanh(shaft / 22)) /
    ratio
  const usable = front ? p.ft : rearLimit(p)
  const zone = (p[e + 'buffer'] ?? (front ? 12 : 14)) * 0.01
  const penetration = zone > 0 ? clamp((travel / usable - 1 + zone) / zone, 0, 1) : 0
  const buffer = penetration ** 2 * (front ? Math.min(2300, Math.max(v, 0) * 1.5) : 1750 * penetration)
  const dampingCorrection = damper - w.damping
  const force = dampingCorrection + friction + buffer
  const watts = (damper + friction + (front ? buffer : 0)) * v * 0.001
  return {
    force,
    dampingCorrection,
    friction,
    buffer,
    flow,
    cavitation,
    shaft,
    viscosity,
    open,
    start,
    geometry,
    pressure: charge.pressure + Math.abs(damper * ratio) / (0.1 * area),
    gas: charge.pressure,
    fill: charge.fill,
    heat: clamp(heat + (dt * (watts - (heat - 25) * (front ? 6 : 4))) / (front ? 1450 : 750), 0, 180),
  }
}
