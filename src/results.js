import { lift } from './motion.js'
import { HZ } from './playback.js'
import { usable } from './travel.js'

// Outcomes of a finished recording. Every value comes from the recorded frames.
const deg = 180 / Math.PI
const peak = (frames, fn) => frames.reduce((best, s) => Math.max(best, fn(s)), -Infinity)
const seconds = (frames, test) => frames.filter(test).length / HZ
const reserve = (end) => (frames) => 100 * Math.max(0, 1 - peak(frames, (s) => s[end].use))
const used = (end) => (frames) => (100 * peak(frames, (s) => s[end].travel)) / usable(frames[0].p, end)
const airborne = (s) => !s.f.normal && !s.r.normal
const exitSpeed = (frames) => frames.at(-1).speed * 3.6
// Time until the travel stays within 2 mm of its final value.
function settling(end) {
  return (frames) => {
    const rest = frames.at(-1)[end].travel
    return (frames.findLastIndex((s) => Math.abs(s[end].travel - rest) > 2) + 1) / HZ
  }
}
const stopped = (frames) => frames.findIndex((s) => s.speed === 0)
function stopping(read) {
  return (frames) => {
    const i = stopped(frames)
    return i < 0 ? `Still at ${Math.round(exitSpeed(frames))} km/h` : read(frames, i)
  }
}

// [label, unit, decimals, which direction is an improvement, reading]
const low = -1,
  high = 1,
  either = 0
const offRoad = (name, end) => [`${name} tire off the road`, 's', 2, low, (f) => seconds(f, (s) => !s[end].normal)]
const gripLeft = (name, end) => [`Lowest ${name} grip reserve`, '%', 0, high, reserve(end)]
const strokeUsed = (name, end) => [`Peak ${name} travel used`, '%', 0, either, used(end)]
const bodyForce = ['Peak upward body acceleration', 'g', 2, low, (f) => peak(f, (s) => s.verticalG)]
const leaving = ['Speed at the end', 'km/h', 1, high, exitSpeed]
const rough = [offRoad('Front', 'f'), offRoad('Rear', 'r'), strokeUsed('front', 'f'), strokeUsed('rear', 'r'), bodyForce]
const metrics = {
  bump: [
    ['Front settling time', 's', 2, low, settling('f')],
    ['Rear settling time', 's', 2, low, settling('r')],
    offRoad('Front', 'f'),
    offRoad('Rear', 'r'),
    bodyForce,
  ],
  panic: [
    ['Stopping distance', 'm', 1, low, stopping((f, i) => (f[i].distance - f[0].distance) / 1000)],
    ['Stopping time', 's', 2, low, stopping((f, i) => i / HZ)],
    ['Lowest rear tire load', 'N', 0, high, (f) => -peak(f, (s) => -s.r.normal)],
    strokeUsed('front', 'f'),
    gripLeft('front', 'f'),
  ],
  trail: [
    gripLeft('front', 'f'),
    gripLeft('rear', 'r'),
    ['Shortest trail', 'mm', 0, either, (f) => -peak(f, (s) => -s.trail)],
    strokeUsed('front', 'f'),
  ],
  exit: [
    leaving,
    ['Peak rear slip', '%', 1, low, (f) => peak(f, (s) => 100 * s.r.slip)],
    gripLeft('rear', 'r'),
    strokeUsed('rear', 'r'),
  ],
  corner: [gripLeft('front', 'f'), gripLeft('rear', 'r'), offRoad('Front', 'f'), offRoad('Rear', 'r')],
  curbs: rough,
  rocks: rough,
  wash: rough,
  jump: [
    ['Time airborne', 's', 2, either, (f) => seconds(f, airborne)],
    strokeUsed('front', 'f'),
    strokeUsed('rear', 'r'),
    bodyForce,
  ],
  launch: [
    ['Peak front wheel lift', 'mm', 0, either, (f) => peak(f, (s) => lift(s, 'f'))],
    ['Front wheel up', 's', 2, either, (f) => seconds(f, (s) => !s.f.normal)],
    leaving,
  ],
  endo: [
    ['Peak rear wheel lift', 'mm', 0, either, (f) => peak(f, (s) => lift(s, 'r'))],
    ['Rear wheel up', 's', 2, either, (f) => seconds(f, (s) => !s.r.normal)],
    ['Speed at the end', 'km/h', 1, either, exitSpeed],
  ],
  counter: [
    [
      'Time to reach 90% of lean',
      's',
      2,
      low,
      // The request begins at 0.25 s.
      (f) => f.findIndex((s) => s.lean >= 0.9 * f.at(-1).lean) / HZ - 0.25,
    ],
    ['Peak opposite steering', '°', 2, either, (f) => peak(f, (s) => -s.steer * deg)],
  ],
  wobble: [
    ['Peak steering angle', '°', 2, low, (f) => peak(f, (s) => Math.abs(s.steer * deg))],
    [
      'Time until steering calms',
      's',
      2,
      low,
      (f) => {
        const limit = 0.1 * peak(f, (s) => Math.abs(s.steer))
        const last = f.findLastIndex((s) => Math.abs(s.steer) > limit)
        // A swing in the final samples may well continue.
        return last >= f.length - 5 ? 'Not by the end' : (last + 1) / HZ
      },
    ],
  ],
  slide: [
    ['Peak rear slip angle', '°', 1, low, (f) => peak(f, (s) => Math.abs(s.skid))],
    ['Peak rear slip', '%', 1, low, (f) => peak(f, (s) => 100 * s.r.slip)],
  ],
  tuck: [
    gripLeft('front', 'f'),
    ['Speed at the end', 'km/h', 1, either, exitSpeed],
  ],
}
const show = (value, unit, digits) => value.toFixed(digits) + (['%', '°'].includes(unit) ? unit : ' ' + unit)

// One row per outcome, with a cell for each track. `change` describes the first
// track relative to the second and `better` is true, false or null.
export function results(course, tracks) {
  if (!metrics[course] || !tracks.length) return []
  const falls = tracks.map((frames) => frames.findIndex((s) => s.crash))
  const rows = []
  if (['slide', 'tuck'].includes(course) || falls.some((i) => i >= 0)) {
    const cells = falls.map((i, k) => (i < 0 ? 'Stayed upright' : `${tracks[k][i].crash} at ${(i / HZ).toFixed(2)} s`))
    rows.push({ label: 'Outcome', cells, change: '', better: null })
  }
  // Tire and suspension readings stop being meaningful once the bike has fallen.
  const riding = tracks.map((frames, k) => (falls[k] < 0 ? frames : frames.slice(0, Math.max(1, falls[k]))))
  for (const [label, unit, digits, direction, read] of metrics[course]) {
    const values = riding.map(read)
    const cells = values.map((value) => (typeof value === 'string' ? value : show(value, unit, digits)))
    let change = '',
      better = null
    if (values.length > 1 && values.every(Number.isFinite)) {
      const difference = +(values[0] - values[1]).toFixed(digits)
      change = difference ? (difference > 0 ? '+' : '−') + show(Math.abs(difference), unit, digits) : 'Same'
      if (difference && direction) better = difference * direction > 0
    }
    rows.push({ label, cells, change, better })
  }
  return rows
}
