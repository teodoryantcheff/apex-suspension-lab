import { Dynamics, clamp } from './physics.js'
import { scenarios, command } from './runs.js'

export const HZ = 100
export const rideKeys = [
  'speed',
  'lean',
  'front',
  'rear',
  'gas',
  'steer',
  'hold',
  'road',
  'bump',
  'manual',
  'barTorque',
  'crashes',
]
export function snapshot(s) {
  const input = s.input || s.p
  return {
    ...s,
    f: { ...s.f },
    r: { ...s.r },
    p: { ...s.p, ...(s.input ? { front: 0, rear: 0, gas: 0, lean: 0, ...input } : {}), shift: s.p.shift },
  }
}
export function advance(s) {
  for (let i = 0; i < 5; i++) {
    if (s.course) s.input = command(s.course, s.time, s.p)
    s.step(0.002)
  }
  return snapshot(s)
}
// Preintegrate the runs to keep both timelines repeatable and independent
// of rendering throughput, playback direction and speed.
export function record(settings, course, minDuration = 0) {
  const [, initial, duration] = scenarios[course]
  const p = { ...settings, hold: false, speed: initial || (settings.speed < 5 ? 30 : settings.speed) }
  if (course !== 'bump') Object.assign(p, { steer: 0, manual: false, barTorque: 0 })
  const s = new Dynamics(p)
  s.course = course
  s.input = command(course, 0, p)
  if (['corner', 'exit', 'curbs', 'slide', 'tuck'].includes(course)) {
    // Settle into the requested corner before arming crash detection.
    // A low-grip setup must start its visible run before any incident.
    // Hold speed so that drag does not lower the advertised entry speed.
    s.input = { ...s.input, crashes: false }
    s.p = { ...p, hold: true }
    for (let i = 0; i < 1500; i++) s.step(0.002)
    s.p = p
    s.input = command(course, 0, p)
    s.time = s.distance = s.north = s.east = s.yaw = s.roll = 0
    s.f.spin = s.r.spin = 0
  }
  if (course === 'bump') s.bump()
  if (course === 'corner') s.obstacle = 26000
  const frames = [snapshot(s)]
  const seconds =
    course === 'bump' ? Math.max(duration, 1 + (3.6 * (p.base + 1800)) / 1000 / p.speed) : duration
  for (let i = 0; i < Math.ceil(Math.max(seconds, minDuration) * HZ); i++) frames.push(advance(s))
  return frames
}
// Settings that a scripted course replaces with its own inputs.
const scripted = ['speed', 'lean', 'front', 'rear', 'gas', 'steer', 'manual', 'barTorque']
export const affectsRun = (course, key) => key !== 'hold' && (course === 'bump' || !scripted.includes(key))

// List the recordings needed for a run. Both sides share one duration.
export function plan(a, b, course) {
  const setups = [a, b].filter(Boolean)
  const duration =
    course === 'bump'
      ? Math.max(...setups.map((p) => 1 + (3.6 * (p.base + 1800)) / 1000 / (p.speed < 5 ? 30 : p.speed)))
      : 0
  return setups.map((p) => ({ settings: { ...p }, course, duration }))
}
export class Player {
  constructor(a, b) {
    this.previous = null
    this.settings = []
    this.rate = 1
    this.paused = false
    this.live(a, b)
  }
  live(a, b) {
    this.course = ''
    this.motors = [a, b].filter(Boolean).map((p) => new Dynamics(p))
    this.tracks = this.motors.map((s) => [snapshot(s)])
    this.position = 0
    this.fraction = 0
    this.review = false
  }
  run(a, b, id) {
    const jobs = plan(a, b, id)
    this.load(
      jobs,
      jobs.map((job) => record(job.settings, job.course, job.duration)),
    )
  }
  // Show finished recordings. Keep the last run of the same course for reference.
  load(jobs, tracks) {
    const { course } = jobs[0]
    this.previous = this.course === course ? this.tracks[0] : null
    this.settings = jobs.map((job) => job.settings)
    this.tracks = tracks
    this.course = course
    this.position = 0
    this.review = true
    this.paused = false
    this.fraction = 0
  }
  get last() {
    return this.tracks[0].length - 1
  }
  get finished() {
    return !!this.course && this.position === this.last
  }
  get a() {
    return this.tracks[0][this.position]
  }
  get b() {
    return this.tracks[1]?.[this.position] ?? null
  }
  seek(n) {
    this.paused = this.review = true
    this.position = clamp(Math.round(n), 0, this.last)
    this.fraction = 0
  }
  play() {
    if (this.finished) {
      this.position = 0
      this.fraction = 0
    }
    this.paused = false
  }
  tick(dt) {
    if (this.paused) return
    this.fraction += dt * this.rate * HZ
    let count = Math.floor(this.fraction)
    this.fraction -= count
    if (this.review) {
      this.position = Math.min(this.last, this.position + count)
      if (this.position === this.last) {
        if (this.course) this.paused = true
        else this.review = false
      }
      return
    }
    while (count-- > 0) {
      this.tracks.forEach((track, i) => {
        track.push(advance(this.motors[i]))
        if (track.length > 1201) track.shift()
      })
    }
    this.position = this.last
  }
}
