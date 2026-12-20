// Planar rigid body coupled to the steer assembly, torsional frame mode and
// articulated torso. Rotations use radians except the UI lean channels.
// Positive steer and lean point right. Torques use N m and lengths use m.
const rad = Math.PI / 180
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const G = 9.81
export const steeringDefaults = {
  manual: false,
  barTorque: 0,
  damper: 4,
  rigidity: 100,
  crashes: false,
}
export function readyChassis(s) {
  s.steerRate = s.barTorque = s.gyroTorque = s.alignTorque = 0
  s.flex = s.flexRate = s.riderLean = s.riderRate = s.skid = 0
  s.rearGrip = s.rearSlide = s.crashAge = s.lostFront = s.lostRear = 0
  s.crash = ''
}

export function steerAssembly(s, input, dt, mass, height, base, moving) {
  const { p, f, r, speed } = s
  const lean = s.lean * rad
  const manual = input.manual ?? p.manual
  const target = (input.lean || 0) * rad * moving
  const error = target - lean
  const riderShare = p.rider / mass
  // Torso pivots at the hips and follows the bike through compliant arms
  // and legs. Its weight moves the overall mass centre relative to the tires.
  const hang = Math.atan2(p.hang, 540)
  const torso = s.riderLean * rad
  const bodyAccel = 155 * (lean + hang - torso) + 7 * s.rollRate - 20 * s.riderRate
  s.riderRate += bodyAccel * dt
  s.riderLean += (s.riderRate * dt) / rad
  const offset = (riderShare * 0.54 * Math.tan(clamp(torso - lean, -0.65, 0.65))) / height
  const turn = Math.tan(lean) + offset
  const yawTarget = (G * turn) / Math.max(4, speed)
  // Wheel angular momentum H = I * omega. A bar turn applies the opposite
  // roll couple to the frame. Unloaded spinning wheels retain this effect.
  const hf = (0.46 * f.speed * 1000) / p.fr,
    hr = (0.63 * r.speed * 1000) / p.rr
  const cast = Math.cos((s.rake ?? p.rake) * rad)
  s.gyroTorque = hf * cast * s.rollRate
  const trail = clamp((s.trail ?? p.trail) * 0.001, -0.08, 0.24)
  const priorSide = (f.fy || 0) * mass * G
  s.alignTorque = trail * cast * (f.normal * Math.sin(lean) - priorSide * Math.cos(lean))
  // The balance aid initiates a lean with a short opposite steer, then
  // steers back onto the circle. Feedback drops out for manual torque.
  const slip = (turn - 0.36 * Math.sin(lean)) / 20
  const steady = slip + Math.atan((base * yawTarget) / Math.max(4, speed) - Math.tan(slip))
  const counter = clamp(-0.115 * error + 0.012 * s.rollRate, -0.065, 0.065)
  const demand = clamp(steady + 0.12 * (yawTarget - s.yawRate) + counter + p.steer * rad, -0.6, 0.6)
  const hold = manual ? 0 : clamp(1250 * (demand - s.steer) - 26 * s.steerRate - 0.8 * s.gyroTorque, -62, 62)
  s.barTorque = (input.barTorque ?? p.barTorque) + hold
  const bearing = (p.damper + 2.6) * s.steerRate + 2 * s.steer
  const steerAccel = (s.barTorque + s.gyroTorque + s.alignTorque - bearing) / 0.55
  s.steerRate = clamp(s.steerRate + steerAccel * dt, -10, 10)
  s.steer = clamp(s.steer + dt * s.steerRate, -0.62, 0.62)
  if (Math.abs(s.steer) >= 0.62 && s.steerRate * s.steer > 0) s.steerRate = 0
  // Loaded headstock twists relative to the rear frame. The contact patch
  // sees the deflected angle, including vibration after an abrupt unloading.
  const k = (42000 * p.rigidity) / 100
  const twist = clamp(s.alignTorque - 0.026 * priorSide, -160, 160)
  s.flexRate += (dt * (twist - k * s.flex - 76 * s.flexRate)) / 2.8
  s.flex += dt * s.flexRate
  return { turn, yawTarget, manual, error, bodyAccel, hf, hr, cast }
}

export function planar(s, input, dt, mass, height, base, bias, moving, steer) {
  const { p, f, r } = s
  const { turn, yawTarget, manual, error, bodyAccel, hf, hr, cast } = steer
  const lean = s.lean * rad,
    weight = mass * G
  // Tire side forces generate yaw about the mass centre. The rear wheel
  // can drift away from the frame heading without a prescribed yaw rate.
  const yawMoment = weight * base * ((1 - bias) * f.fy - bias * r.fy)
  s.yawRate =
    clamp(s.yawRate + (dt * yawMoment) / (mass * (base * 0.45) ** 2), -2, 2) *
    Math.exp(-dt * (1 - moving) * 10)
  s.sideSpeed =
    clamp(s.sideSpeed + dt * (G * s.lateral - s.speed * s.yawRate), -12, 12) *
    Math.exp(-dt * (1 - moving) * 9)
  s.yaw += s.yawRate * dt
  s.east += dt * (s.speed * Math.cos(s.yaw) - s.sideSpeed * Math.sin(s.yaw))
  s.north += dt * (s.speed * Math.sin(s.yaw) + s.sideSpeed * Math.cos(s.yaw))
  s.skid = r.angle / rad
  const inertia = mass * (height ** 2 + 0.23 ** 2)
  const gravity = weight * height * Math.cos(lean) * (turn - s.lateral)
  const gyro = -hf * cast * s.steerRate - (hf + hr) * s.yawRate
  const body = -p.rider * 0.23 ** 2 * bodyAccel
  // Assisted roll uses an ideal external balancing moment. It compensates
  // steady gyroscopic precession and supports the bike below walking speed.
  // Manual mode removes both assists above walking speed.
  const assist = manual ? 1 - moving : 1
  const balance = assist * (inertia * clamp(95 * error - 17 * s.rollRate, -12, 12) + (hf + hr) * yawTarget)
  s.rollRate += (dt * (gravity + gyro + body + balance)) / inertia
  s.lean = clamp(s.lean + (dt * s.rollRate) / rad, -67, 67)
  if (Math.abs(s.lean) >= 67 && s.rollRate * s.lean > 0) s.rollRate = 0
  s.radius = Math.abs(s.lateral) > 0.0001 ? s.speed ** 2 / (G * Math.abs(s.lateral)) : Infinity
  if (input.crashes ?? p.crashes) detectImpact(s, dt, height, base, bias)
}

function detectImpact(s, dt, height, base, bias) {
  const { f, r } = s
  if (s.speed < 2 || (!f.normal && !r.normal)) return
  const tipped = Math.abs(s.lean) > 18
  s.lostFront = f.use > 1.08 && tipped ? s.lostFront + dt : Math.max(0, s.lostFront - 2 * dt)
  s.lostRear = r.use > 1.08 && tipped ? s.lostRear + dt : Math.max(0, s.lostRear - 2 * dt)
  // Store rear breakaway while the tire is saturated. A sudden return of
  // lateral support generates a restoring roll impulse (high-side risk).
  const rearSupport = r.limit > 0 ? Math.abs(r.fy) / r.limit : 0
  s.rearGrip += (rearSupport - s.rearGrip) * (1 - Math.exp(-dt / 0.08))
  s.rearSlide = Math.max(
    s.rearSlide * Math.exp(-dt * 5),
    Math.abs(r.slip) > 0.08 && tipped ? Math.abs(s.skid) : 0,
  )
  const pivotArm = base * (s.pitch > 0 ? bias : 1 - bias)
  if (Math.abs(s.pitch) > Math.atan2(pivotArm, height) && (!f.normal || !r.normal)) s.crash = 'Rollover'
  else if (s.rearSlide > 5 && rearSupport - s.rearGrip > 0.3 && Math.abs(r.slip) < 0.08) s.crash = 'High-side'
  else if (s.lostFront > 0.26 || s.lostRear > 0.92 || Math.abs(s.lean) > 66) s.crash = 'Low-side'
  if (s.crash) {
    // Capture the impulse once. A high-side reverses roll as the rear
    // contact recovers. Leave the constrained wheel model at first strike.
    s.fallSide = Math.sign(s.lean || 1) * (s.crash === 'High-side' ? -1 : 1)
    if (s.crash === 'High-side') {
      const sideways = s.speed * Math.sin(s.rearSlide * rad)
      s.rollRate = s.fallSide * clamp((sideways * 0.55) / height, 2.4, 8)
    } else {
      s.rollRate = s.fallSide * Math.max(0.65, Math.abs(s.rollRate))
    }
  }
}

// Reduced post-loss dynamics: roll until the chassis touches the road, then
// skid. Stop resolving contact at the tires once the chassis bears the load.
// Rollover is held at the tipping point, before secondary collision.
export function fall(s, dt) {
  s.crashAge += dt
  s.time += dt
  const side = s.fallSide
  const rollOver = s.crash === 'Rollover'
  const impact = rollOver || s.lean * side >= 67
  s.g = s.speed > 0 ? -(impact ? 0.52 : 0.16) : 0
  s.speed = Math.max(0, s.speed + s.g * G * dt)
  if (!impact) {
    s.rollRate += dt * side * 8
    s.lean = clamp(s.lean + (s.rollRate * dt) / rad, -67, 67)
    s.riderLean += (s.lean - s.riderLean) * (1 - Math.exp(-dt * 10))
  } else s.rollRate = 0
  s.yawRate *= Math.exp(-dt * 2)
  s.lateral *= Math.exp(-dt * 12)
  s.sideSpeed *= Math.exp(-dt * 4)
  s.yaw += s.yawRate * dt
  s.distance += dt * s.speed * 1000
  s.east += dt * (s.speed * Math.cos(s.yaw) - s.sideSpeed * Math.sin(s.yaw))
  s.north += dt * (s.speed * Math.sin(s.yaw) + s.sideSpeed * Math.cos(s.yaw))
  s.barTorque = s.gyroTorque = s.alignTorque = s.steerRate = s.pitchRate = s.verticalG = s.verticalSpeed = 0
  s.height = s.p.height * Math.cos(s.lean * rad) + s.heave
  for (const w of [s.f, s.r]) {
    const decay = impact ? 0 : Math.exp(-dt * 12)
    w.normal *= decay
    w.load *= decay
    w.fx *= decay
    w.fy *= decay
    w.limit *= decay
    w.use *= decay
    w.patch *= decay
    w.velocity = w.vy = w.damping = 0
    discHeat(s, w, dt, 0)
    w.speed *= Math.exp(-dt * 1.5)
    w.spin += (dt * w.speed * 1000) / (w === s.f ? s.p.fr : s.p.rr)
  }
}

// Rotor heat balance independent of the tire and hydraulic oil. Power at
// the brake equals the equivalent tire force times wheel peripheral speed.
// Effective steel heat capacity (J/K) and airflow loss (W/K) are estimates.
export function discHeat(s, w, dt, power) {
  const single = s.p.name === 'Motocross' || s.p.name === 'Enduro'
  const capacity = w === s.r ? 475 : single ? 585 : 1350
  const area = w === s.r ? 0.065 : single ? 0.08 : 0.2
  const convection = (14 + 1.6 * s.speed) * (w.discTemp - 24)
  const radiation = 0.72 * 5.67e-8 * ((w.discTemp + 273.15) ** 4 - 297.15 ** 4)
  // Separate thermal mass for pads and caliper, with conduction from
  // the rotor and slower cooling after the rider releases the brake.
  const coupling = (w.discTemp - w.caliperTemp) * (power > 0 ? 6 : 1)
  const padCapacity = w === s.r || single ? 410 : 820
  w.caliperTemp +=
    (dt * (0.13 * power + coupling - (3 + 0.14 * s.speed) * (w.caliperTemp - 24))) / padCapacity
  w.discTemp += (dt * (0.87 * power - coupling - area * (convection + radiation))) / capacity
}
