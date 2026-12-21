// Inputs are deterministic functions of elapsed seconds. Terrain is shared by
// the contact solver and the rendered ribbon, in millimeters along the road.
export const scenarios = {
  bump: [
    'Bump test',
    0,
    1.5,
    'One rounded bump. Compare the first peak and the time it takes both ends to settle.',
  ],
  panic: [
    'Emergency braking',
    200,
    8,
    'Progressive front brake with rear pressure tapering away as the rear unloads.',
  ],
  trail: [
    'Trail braking',
    140,
    5,
    'Release the brakes as lean builds. Compare front grip reserve at turn-in.',
  ],
  exit: ['Corner exit', 75, 4, 'Stand the bike up and roll on the throttle. Watch rear slip and chain pull.'],
  corner: ['Mid-corner bump', 95, 3, 'A 42° turn over a single bump. Watch for a momentary loss of grip.'],
  curbs: [
    'Track curbs',
    110,
    3,
    'Cross repeated curb edges at lean. Watch high-speed compression and rebound.',
  ],
  rocks: ['Rock garden', 32, 5, 'Uneven steps and rocks. Compare how often the tires leave the ground.'],
  jump: ['Motocross jump', 65, 3, 'Takeoff, free flight and landing. Check pitch and travel at touchdown.'],
  wash: ['Washboard', 48, 4, 'A sequence of ridges. Slow rebound can consume the available stroke.'],
  launch: ['Wheelie', 36, 3, 'Rearward weight shift and a burst of drive unload the front.'],
  counter: ['Countersteering', 85, 2.2, 'A right lean request starts with a short opposite steering input.'],
  wobble: [
    'Steering impulse',
    115,
    1.8,
    'A short handlebar torque pulse excites the steering head. Watch the oscillation decay.',
  ],
  slide: [
    'Rear grip recovery',
    75,
    4,
    'Apply drive at lean, then close the throttle. Includes simulated loss of control.',
  ],
  tuck: ['Front grip loss', 88, 3, 'A rapid brake application at lean with loss of control enabled.'],
  endo: ['Stoppie', 98, 2.4, 'Forward weight shift and a hard front brake unload the rear.'],
}
const ramp = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)))
export function command(id, t, p) {
  const up = (a, b) => ramp(t, a, b),
    pulse = (a, b, c, d) => up(a, b) * (1 - up(c, d))
  switch (id) {
    case 'counter':
      return {
        lean: (p.turnTarget ?? 30) * up(0.25, 0.42),
        barTorque: -1.5 * (p.turnTarget ?? 30) * pulse(0.24, 0.27, 0.325, 0.365),
      }
    case 'wobble':
      return { manual: true, barTorque: 39 * pulse(0.2, 0.21, 0.25, 0.26) }
    case 'slide':
      return { lean: 42, gas: 100 * pulse(1.7, 1.9, 2.4, 2.4 + (p.release ?? 0.05)), crashes: true }
    case 'tuck':
      return { lean: 42, front: 98 * up(0.65, 0.85), crashes: true }
    case 'panic':
      return { front: 90 * up(0.18, 0.65), rear: 12 * pulse(0.15, 0.32, 0.4, 0.85) }
    case 'trail':
      return {
        lean: 47 * up(0.65, 3.55),
        front: 54 * pulse(0.1, 0.55, 0.72, 3.45),
        rear: 8 * pulse(0.1, 0.4, 0.6, 1.2),
      }
    case 'exit':
      return { lean: 48 * (1 - up(0.42, 3.15)), gas: 94 * up(0.23, 2.8) }
    case 'corner':
      return { lean: p.cornerLean ?? 42 }
    case 'curbs':
      return { lean: 26 }
    case 'launch':
      return { gas: 100 * pulse(0.22, 0.47, 1.12, 1.47), shift: -310, gear: 1 }
    case 'endo':
      return { front: 100 * pulse(0.25, 0.55, 1.15, 1.43), shift: 310, powerBrake: 1.13 }
    case 'bump':
      return { gas: p.gas, front: p.front, rear: p.rear, lean: p.lean }
    default:
      return {}
  }
}
export function terrain(x, p, obstacle = Infinity, id = '') {
  const a = [0, 0.65, 7, 10, 19][p.road]
  let y = a * (0.5 + 0.28 * Math.sin(x / 135) + 0.15 * Math.sin(x / 59) + 0.07 * Math.cos(x / 27))
  const u = (x - obstacle) / Math.max(800, p.bump * 22)
  if (u > 0 && u < 1) y += p.bump * Math.sin(Math.PI * u) ** 2
  if (id === 'jump') {
    // Smooth lip, flat gap and downward landing slope.
    const t = ramp(x, 7000, 12500)
    y += 515 * t * t * (1 - ramp(x, 12500, 15000))
    const l = ramp(x, 18100, 25100)
    y += 560 * ramp(x, 15400, 18100) * (1 - l) ** 2
  }
  if (id === 'curbs' && x > 18500 && x < 65800) y += 35 * Math.sin((Math.PI * (x - 18500)) / 1100) ** 4
  if (id === 'rocks' && x > 4100 && x < 35400)
    y +=
      Math.min(1, (x - 4100) / 950, (35400 - x) / 950) *
      (50 + 25 * Math.sin(x / 314) + 26 * Math.cos(x / 155) + 20 * Math.sin(x / 99))
  if (id === 'wash' && x > 5900 && x < 43000) y += 51 * Math.sin((Math.PI * (x - 5900)) / 890) ** 2
  return y
}
