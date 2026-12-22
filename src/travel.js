import { sag } from './physics.js'
import { rearLimit } from './suspension.js'

// What one end of the suspension is doing in a frame. Travel is measured at the
// wheel from full extension, the way the results and charts measure it.
export const ends = {
  f: { name: 'Front fork', part: 'fork', down: 'Dive' },
  r: { name: 'Rear shock', part: 'shock', down: 'Squat' },
}
// The shock can run out of stroke before the wheel reaches its nominal travel.
export const usable = (p, end) => (end === 'f' ? p.ft : Math.min(p.rt, rearLimit(p)))
// Slower than this the wheel is as good as still.
const STILL = 10 // mm/s
const NEAR = 0.9 // share of the travel that counts as close to the stop

export function travelState(s, end) {
  const wheel = s[end]
  const limit = usable(s.p, end)
  const travel = Math.min(wheel.travel, limit)
  const speed = wheel.velocity || 0
  const rest = sag(s.p, end)
  const used = travel / limit
  const stop = wheel.bottom ? 'bottom' : wheel.top ? 'top' : used >= NEAR || wheel.hydraulics?.buffer > 1 ? 'near' : ''
  return {
    travel,
    limit,
    used,
    left: limit - travel,
    speed,
    // A wheel hanging at full extension has no stroke left to move in.
    mode: Math.abs(speed) < STILL || stop === 'top' ? 'Steady' : speed > 0 ? 'Compression' : 'Rebound',
    // Dive or squat: how far this end sits below its height at rest.
    rest: Math.min(1, rest / limit),
    shift: travel - rest,
    stop,
  }
}
// The deepest travel and the first contact with the end stop up to a frame. A
// live ride looks back three seconds. A recording starts at its first frame.
export function travelPast(frames, index, end, live = false) {
  let peak = 0,
    hit = -1
  for (let i = live ? Math.max(0, index - 300) : 0; i <= index && i < frames.length; i++) {
    const s = frames[i]
    if (s.crash) break
    peak = Math.max(peak, s[end].travel)
    if (hit < 0 && s[end].bottom) hit = i
  }
  return { peak, hit }
}
export function shiftText(end, shift) {
  if (Math.abs(shift) < 1.5) return 'At sag'
  return `${shift > 0 ? ends[end].down : 'Rise'} ${Math.round(Math.abs(shift))} mm`
}
export function stopText({ stop, left }) {
  if (stop === 'bottom') return 'Bottomed out'
  if (stop === 'top') return 'Topped out'
  return `${Math.round(left)} mm left`
}
