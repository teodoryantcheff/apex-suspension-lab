import { mechanical, rearRatio, rearLimit, rearStroke, suspensionDefaults, gasSpring } from './suspension.js'
import { discHeat, steeringDefaults, readyChassis, steerAssembly, planar, fall } from './chassis.js'
import { terrain } from './runs.js'
// Nominal laden geometry in mm. Rates and damping are effective wheel values.
export const bikes = {
  Supersport: [1420, 24, 98, 820, 190, 53, 570, 120, 130, 19, 21, 305, 320, 1.3, 1.02],
  'Naked sport': [1450, 25, 103, 805, 202, 51, 620, 140, 145, 17, 19, 307, 318, 1.2, 0.88],
  Enduro: [1480, 27, 115, 945, 120, 48, 705, 300, 305, 7.8, 8.2, 349, 337, 0.98, 0.79],
  Motocross: [1495, 26, 118, 960, 106, 49, 730, 310, 315, 7, 8, 355, 342, 0.98, 0.84],
  Adventure: [1550, 27, 112, 880, 228, 49, 695, 210, 220, 15, 16, 346, 326, 1.08, 0.72],
  Cruiser: [1640, 32, 142, 705, 300, 45, 535, 135, 105, 22, 32, 330, 322, 1.06, 0.56],
  'Sport touring': [1520, 26, 106, 810, 253, 51, 635, 155, 150, 20, 23, 310, 320, 1.16, 0.78],
}
// Illustrative drag areas in m² (drag coefficient × frontal area) with the
// rider sitting normally. A full tuck removes up to 22 percent.
const dragArea = {
  Supersport: 0.36,
  'Naked sport': 0.48,
  Enduro: 0.52,
  Motocross: 0.5,
  Adventure: 0.56,
  Cruiser: 0.6,
  'Sport touring': 0.46,
}
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
export const rad = Math.PI / 180
export function preset(name) {
  const [base, rake, trail, height, kg, bias, cg, ft, rt, fk, rk, fr, rr, mu, power] = bikes[name]
  return {
    ...steeringDefaults,
    ...suspensionDefaults,
    name,
    base,
    rake,
    trail,
    height,
    kg,
    bias,
    cg,
    ft,
    rt,
    fk,
    rk,
    fr,
    rr,
    mu,
    power,
    cda: dragArea[name],
    fp: Math.round(((kg + 75) * 9.81 * bias) / 100 / fk - ft * 0.27),
    // Reserve approximately 60 N at the wheel for shock gas preload.
    rp: Math.round(((kg + 75) * 9.81 * (1 - bias / 100) - 60) / rk - rt * 0.26),
    fc: 40,
    rc: 40,
    fb: 65,
    rb: 65,
    rider: 75,
    road: 0,
    speed: 80,
    gas: 0,
    front: 0,
    rear: 0,
    lean: 0,
    bump: 55,
    fhi: 28,
    rhi: 28,
    fhb: 47,
    rhb: 47,
    fprog: 0,
    rprog: 0,
    oil: 120,
    ratio: 2.55,
    rising: 12,
    stroke: Math.round(rt / 2.55) + 4,
    offset: fr * Math.sin(rake * rad) - trail * Math.cos(rake * rad),
    pivot: 430,
    armAngle: 11,
    fu: 13,
    ru: 16,
    fbar: 2.3,
    rbar: 2.5,
    ftemp: 65,
    rtemp: 65,
    compound: 1,
    engine: 0,
    gear: 3,
    shift: 0,
    tuck: 0,
    hang: 0,
    steer: 0,
    hold: false,
  }
}
export const surfaces = [
  ['Dry asphalt', 1, 0],
  ['Wet asphalt', 0.59, 1],
  ['Gravel', 0.49, 10],
  ['Dirt', 0.62, 17],
  ['Washboards', 0.78, 24],
]

// Illustrative sixth-gear rev limits in km/h and normalized torque multipliers.
const gearedSpeed = {
  Supersport: 310,
  'Naked sport': 250,
  Enduro: 155,
  Motocross: 135,
  Adventure: 220,
  Cruiser: 185,
  'Sport touring': 265,
}
export const gearRatios = [0, 1.38, 1.18, 1, 0.85, 0.7, 0.56]
export const gearLimit = (name, ratio) => (gearedSpeed[name] * gearRatios[6]) / ratio / 3.6
const G = 9.81
export function massProperties(p, shift = p.shift) {
  const mass = p.kg + p.rider
  const bias = clamp(p.bias / 100 + (shift * p.rider) / (p.base * mass), 0.27, 0.73)
  const sprung = mass - p.fu - p.ru
  const balance = clamp((mass * bias - p.fu) / sprung, 0.06, 0.94)
  const cg = p.cg - (1.6 * p.tuck * p.rider) / mass
  return { mass, bias, sprung, balance, cg }
}
// Aerodynamic drag in newtons for a road speed in m/s in still air.
export function airDrag(p, speed) {
  return 0.5 * 1.2 * p.cda * (1 - 0.0022 * p.tuck) * speed * speed
}
// Full-throttle thrust in units of bike and rider weight. It stays level in each
// gear and fades out around the rev limit. Drag is a separate force.
export function driveForce(p, ratio, speed) {
  return p.power * ratio * clamp((1.04 - speed / gearLimit(p.name, ratio)) / 0.06, 0, 1)
}
// Speed in m/s at which full throttle balances drag on level ground.
export function topSpeed(p, ratio) {
  const weight = massProperties(p).mass * G
  let a = 0,
    b = 1.04 * gearLimit(p.name, ratio)
  for (let i = 0; i < 30; i++) {
    const m = (a + b) / 2
    if (driveForce(p, ratio, m) * weight > airDrag(p, m)) a = m
    else b = m
  }
  return a
}
export function stroke(p, e, x) {
  if (e === 'f') return x / Math.cos(p.rake * rad)
  return rearStroke(p, x)
}
function linkage(p, e, x) {
  return e === 'f' ? 1 : 2.55 / rearRatio(p, x)
}
export function damping(p, e, v, x = 0) {
  const { sprung, balance } = massProperties(p)
  const critical = 2 * Math.sqrt(p[e + 'k'] * 1000 * sprung * (e === 'f' ? balance : 1 - balance))
  const low = p[e + (v >= 0 ? 'c' : 'b')],
    high = p[e + (v >= 0 ? 'hi' : 'hb')]
  const ratio = linkage(p, e, x),
    speed = Math.abs(v) * ratio
  const knee = 135
  return (
    (Math.sign(v) * critical * ratio * (Math.min(knee, speed) * low + Math.max(0, speed - knee) * high)) / 1e5
  )
}
export function spring(p, e, x) {
  const t = p[e + 't'],
    u = clamp(x / t, 0, 1.1)
  const link = linkage(p, e, Math.max(0, x))
  const k = p[e + 'k']
  const air = e === 'f' ? ((120 / p.oil) ** 1.8 * 195 * u ** 3) / (1.14 - u) : gasSpring(p, x)
  const preload = p[e + 'p']
  return (
    k * (preload + (e === 'f' ? x : stroke(p, e, x) * 2.55) * (1 + p[e + 'prog'] * 0.01 * u * u)) * link + air
  )
}
export function sag(p, e, rider = p.rider) {
  const { sprung, balance } = massProperties({ ...p, rider })
  const target = sprung * G * (e === 'f' ? balance : 1 - balance)
  let a = 0,
    b = p[e + 't']
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2
    if (spring(p, e, m) < target) a = m
    else b = m
  }
  return (a + b) / 2
}
export function calibrate(p, e, target) {
  const { sprung, balance } = massProperties(p)
  const desired = sprung * G * (e === 'f' ? balance : 1 - balance)
  return clamp(
    Math.round(p[e + 'p'] + (desired - spring(p, e, target)) / (p[e + 'k'] * linkage(p, e, target))),
    0,
    65,
  )
}
function newWheel(p, e) {
  return {
    spin: 0,
    discTemp: 24,
    caliperTemp: 24,
    y: p[e + 'r'],
    vy: 0,
    temperature: p[e + 'temp'],
    startTemp: p[e + 'temp'],
    slip: 0,
    speed: p.speed / 3.6,
    travel: sag(p, e),
    velocity: 0,
    normal: 0,
    road: 0,
    packing: 0,
    peak: 0,
    trough: Infinity,
    lastHit: -Infinity,
    compressing: false,
    initialSag: sag(p, e),
  }
}
export class Dynamics {
  constructor(p) {
    this.p = p
    this.speed = p.speed / 3.6
    this.setpoint = p.speed
    this.f = newWheel(p, 'f')
    this.r = newWheel(p, 'r')
    this.distance = this.roll = this.lean = this.pitch = this.pitchRate = this.rollRate = 0
    this.yaw = this.yawRate = this.steer = this.sideSpeed = this.east = this.north = 0
    this.time = this.heave = this.verticalSpeed = this.g = this.lateral = this.drag = 0
    readyChassis(this)
    this.obstacle = Infinity
    this.course = ''
    // Initialize vertical equilibrium without applying the test inputs.
    const params = this.p
    this.p = {
      ...p,
      road: 0,
      front: 0,
      rear: 0,
      lean: 0,
      gas: 0,
      engine: 0,
      steer: 0,
      hang: 0,
      manual: false,
      barTorque: 0,
      hold: true,
    }
    for (let i = 0; i < 1050; i++) this.step(0.002)
    this.p = params
    this.time = this.distance = this.roll = this.east = this.north = this.yaw = 0
    this.f.spin = this.r.spin = 0
  }
  bump() {
    this.obstacle = this.distance + this.p.base / 2 + 200
  }
  step(dt) {
    // Split steps for combinations of light unsprung masses and high reflected
    // damping. Keep the public clock identical for both comparison tracks.
    const p = this.p
    const { sprung, balance } = massProperties(p)
    const freq = (e, fraction, ratio) => {
      const c =
        2 *
        Math.sqrt(p[e + 'k'] * 1000 * sprung * fraction) *
        Math.max(p[e + 'c'], p[e + 'hi'], p[e + 'b'], p[e + 'hb']) *
        0.01 *
        ratio ** 2
      return (c + 2200) * (1 / p[e + 'u'] + (1 + ((1 - fraction) / 0.43) ** 2) / sprung)
    }
    const maxRate = Math.max(
      freq('f', balance, 1),
      freq('r', 1 - balance, (2.55 * (1 + p.rising * 0.01)) / p.ratio),
    )
    const n = Math.max(1, Math.ceil((dt * maxRate) / (1.52 * Math.cos(this.lean * rad))))
    const end = this.time + dt
    for (let i = 0; i < n; i++) this.integrate(dt / n)
    this.time = end
  }
  integrate(dt) {
    if (this.crash) return fall(this, dt)
    const { p, f, r } = this
    if (p.speed !== this.setpoint) {
      this.setpoint = p.speed
      this.speed = f.speed = r.speed = p.speed / 3.6
    }
    const { mass, bias, sprung, balance, cg } = massProperties(p, p.shift + (this.input?.shift ?? 0))
    this.shift = p.shift + (this.input?.shift ?? 0)
    const weight = mass * G,
      base = (this.wheelbase ?? p.base) / 1000,
      speed = this.speed
    const control = this.input || p
    const lean = this.lean * rad,
      cos = Math.cos(lean)
    const moving = clamp(speed / 4, 0, 1)
    const assembly = steerAssembly(this, control, dt, mass, cg * 0.001, base, moving)
    const turn = assembly.turn
    this.time += dt
    this.distance += speed * 1000 * dt
    const display = this.course || Math.abs(this.obstacle - this.distance) < 4000 ? 1 : 0.05
    this.roll += speed * 1000 * dt * display
    const gear = gearRatios[control.gear || p.gear]
    // With assisted lift enabled, taper drive or front brake as pitch
    // approaches the demo limit. The unassisted mode can roll over.
    const freeLift = control.crashes ?? p.crashes
    const predictedPitch = this.pitch + 0.11 * this.pitchRate
    this.driveCut =
      freeLift || f.normal > 0
        ? 0
        : clamp((predictedPitch - (this.course === 'launch' ? 0.34 : 0.17)) / 0.15, 0, 1)
    this.brakeCut =
      freeLift || r.normal > 0
        ? 0
        : clamp((-predictedPitch - (this.course === 'endo' ? 0.24 : 0.065)) / 0.13, 0, 1)
    const gas = ((control.gas || 0) * (1 - this.driveCut)) / 100
    const drive = gas * driveForce(p, gear, speed)
    this.engineBrake = p.engine * 0.0018 * (1 - gas) * gear * moving
    this.chain = ((drive - this.engineBrake) * weight * p.rr) / 105
    const brakes = [
      (control.front || 0) * 0.011 * (control.powerBrake || 1) * (1 - this.brakeCut),
      (control.rear || 0) * 0.008,
    ]
    const torque = [-brakes[0], drive - brakes[1] - this.engineBrake]
    const factor = [1.055, 1, 0.93][p.compound]
    const ends = [f, r]
    for (let i = 0; i < 2; i++) {
      const w = ends[i],
        e = i ? 'r' : 'f',
        R = p[e + 'r']
      const bar = p[e + 'bar'],
        ref = i ? 2.5 : 2.3
      if (p[e + 'temp'] !== w.startTemp) w.temperature = w.startTemp = p[e + 'temp']
      w.pressure = (bar * (w.temperature + 273)) / (w.startTemp + 273)
      const tireK = 190 * (w.pressure / ref) ** 0.8
      const axleShift = i ? (this.rearX ?? 0) : -(f.delta ?? 0) * Math.tan(p.rake * rad)
      const x = this.distance + ((i ? -1 : 1) * p.base) / 2 + axleShift
      const road = terrain(x, p, this.obstacle, this.course)
      const roadV = clamp((road - w.road) / dt, -4000, 4000)
      w.road = road
      w.deflection = road + R - w.y + (weight * (i ? 1 - bias : bias)) / 190
      w.normal = w.deflection > 0 ? Math.max(0, tireK * w.deflection + 0.85 * (roadV - w.vy)) : 0
      w.load = w.normal / weight
      w.patch = Math.sqrt(2 * R * Math.max(0, w.deflection))
      w.width = clamp(w.normal / (Math.PI * Math.max(1, w.patch) * w.pressure * 0.1), 0, i ? 85 : 55)
      w.migration = Math.sin(lean) * (i ? 91 : 58)
      const optimum = [78, 65, 46][p.compound]
      const mu =
        p.mu *
        surfaces[p.road][1] *
        factor *
        clamp(1 - 0.00011 * (w.temperature - optimum) ** 2 - 0.075 * (w.pressure - ref) ** 2, 0.48, 1)
      w.limit = w.load * mu
      // Integrate rim speed under drive or brake torque and a saturating
      // contact force. An implicit linear step avoids low-speed chatter.
      const inertia = i ? 12 : 9,
        scale = Math.max(speed, 2),
        slope = (12 * w.normal) / scale
      const demand = torque[i] * weight
      const predicted = (w.speed - speed + (dt * demand) / inertia) / (1 + (dt * slope) / inertia)
      const raw = slope * predicted
      w.fx = clamp(raw / weight, -w.limit, w.limit)
      const oldSpeed = w.speed
      w.speed = clamp(w.speed + (dt * (demand - w.fx * weight)) / inertia, 0, 128)
      discHeat(this, w, dt, brakes[i] * weight * (oldSpeed + w.speed) * 0.5)
      w.slip = (w.speed - speed) / scale
      w.spin += (dt * display * w.speed * 1000) / R
      const axle = base * (i ? -bias : 1 - bias)
      w.angle =
        (i ? 0 : this.steer + this.flex) -
        Math.atan2(this.sideSpeed + axle * this.yawRate, Math.max(3, speed))
      w.camber = w.load * 0.36 * Math.sin(lean) * moving
      const side = w.load * 20 * w.angle * moving + w.camber
      const available = Math.sqrt(Math.max(0, w.limit ** 2 - w.fx ** 2))
      w.fy = clamp(side, -available, available)
      w.use = w.limit
        ? Math.hypot(
            Math.max(Math.abs(w.fx), Math.abs(torque[i])),
            Math.max(Math.abs(turn * w.load), Math.abs(side)),
          ) / w.limit
        : 0
      const loss = Math.abs(w.fx * (w.speed - speed)) + Math.abs(w.fy * speed * w.angle)
      w.temperature = clamp(
        w.temperature + dt * ((loss * weight) / 5800 + (speed * 0.015 + 24 - w.temperature) / 220),
        0,
        160,
      )
    }
    // Holding the entry speed keeps the ride steady, so it leaves drag out too.
    this.drag = p.hold ? 0 : airDrag(p, speed)
    let thrust = f.fx + r.fx
    this.g = thrust - this.drag / weight
    if (speed === 0 && this.g < 0) {
      this.g = thrust = 0
      f.fx = r.fx = 0
      // A parked bike asks nothing of its tires, even with the brake held on.
      f.use = r.use = 0
    }
    if (!p.hold) this.speed = clamp(speed + this.g * G * dt, 0, 100)
    this.lateral = f.fy + r.fy
    planar(this, control, dt, mass, cg * 0.001, base, bias, moving, assembly)

    // Sprung rigid body and two independent unsprung masses. Positive pitch
    // raises the nose. Spring reactions appear with opposite signs at each hub.
    let vertical = -sprung * G,
      // Tire forces act at the road. Drag acts near the fairing, slightly above
      // the mass centre until the rider tucks in behind it.
      moment = (thrust * weight * cg + this.drag * (90 - 0.9 * p.tuck)) * 0.001 * cos
    const resultant = Math.max(1, cos + this.lateral * Math.sin(lean))
    for (let i = 0; i < 2; i++) {
      const w = ends[i],
        e = i ? 'r' : 'f',
        R = p[e + 'r']
      const lever = p.base * 0.001 * (i ? -balance : 1 - balance)
      const t = p[e + 't'],
        ref = t * (i ? 0.26 : 0.27)
      const compression = ref + (w.y - R - this.heave - lever * 1000 * this.pitch) / cos
      const v = (w.vy - this.verticalSpeed - 1000 * lever * this.pitchRate) / cos
      w.velocity = v
      const max = i ? rearLimit(p) : t
      const excess = compression - clamp(compression, 0, max)
      const stop = 170 * excess + (excess * v > 0 ? 2.2 * v : 0)
      w.travel = clamp(compression, 0, max)
      w.delta = w.travel - ref
      w.stroke = stroke(p, e, w.travel)
      const elastic = spring(p, e, w.travel)
      w.damping = damping(p, e, v, w.travel)
      w.hydraulics = mechanical(p, e, w.travel, v, dt, w)
      if (i) {
        const { armAngle, antiSquat, axleX } = w.hydraulics.geometry
        this.armAngle = armAngle
        this.antiSquat = antiSquat
        this.rearX = axleX
      }
      const reaction =
        (elastic + w.damping + w.hydraulics.force + stop) / resultant +
        (i ? this.antiSquat * r.fx * weight : 0)
      w.damping += w.hydraulics.dampingCorrection
      vertical += reaction
      // While either wheel is aloft the support lever rotates about the
      // remaining contact. The horizontal projection vanishes at balance.
      const lifting = (!f.normal || !r.normal) && freeLift
      const support = lifting ? lever * Math.cos(this.pitch) + cg * 0.001 * Math.sin(this.pitch) : lever
      moment += reaction * support
      w.vy += dt * 1000 * ((w.normal - reaction) / p[e + 'u'] - G)
      w.y += dt * w.vy
      w.bottom = excess > 0
      w.top = excess < 0
      // Measure stroke still consumed at the start of the next hit.
      // Require a genuine compression and recovery to exclude steady brake dive.
      if (w.compressing) {
        w.peak = Math.max(w.peak, w.travel)
        if (w.peak - w.travel > 0.025 * t) {
          w.compressing = false
          w.trough = w.travel
          w.lastHit = this.time
        }
      } else {
        w.trough = Math.min(w.trough, w.travel)
        if (w.travel - w.trough > 0.05 * t) {
          w.compressing = true
          w.peak = w.travel
          w.packing = this.time - w.lastHit < 0.52 ? Math.max(0, (w.trough - w.initialSag) / t) : 0
        }
      }
      if (this.time - w.lastHit > 0.52) w.packing = 0
    }
    this.verticalG = vertical / (sprung * G)
    this.verticalSpeed += (dt * 1000 * vertical) / sprung
    this.heave += dt * this.verticalSpeed
    // Bound the educational lift demonstration before a rollover.
    const over = freeLift ? 0 : this.pitch - clamp(this.pitch, -0.28, 0.32)
    this.pitchRate +=
      dt * (moment / (sprung * (base * 0.43) ** 2) - over * 550 - (over ? 22 : 0) * this.pitchRate)
    this.pitch += dt * this.pitchRate
    this.rake = p.rake + this.pitch / rad
    this.trail = (p.fr * Math.sin(this.rake * rad) - p.offset) / Math.cos(this.rake * rad)
    this.height = p.height * cos + this.heave - (260 + (balance - 0.5) * p.base) * this.pitch + (1 - cos) * 76
    this.wheelbase = p.base - f.delta * Math.tan(p.rake * rad) - this.rearX
    this.bias = bias
  }
}
