import { demos, lift, peakIndex } from './motion.js'

// Points of interest in a finished recording, for "Jump to" buttons and chart
// markers. Everything is found in the recorded frames, never from the clock.
const first = (frames, test) => frames.findIndex(test)
const last = (frames, test) => frames.findLastIndex(test)
// The frame where a value peaks from `start` on, or -1 if it never exceeds `floor`.
// A value still rising at the end of the recording has no peak.
function peak(frames, score, floor = -Infinity, start = 0) {
  let best = -1,
    top = floor
  for (let i = Math.max(0, start); i < frames.length; i++) {
    const value = score(frames[i])
    if (value > top) {
      top = value
      best = i
    }
  }
  return best === frames.length - 1 ? -1 : best
}
// The longest unbroken stretch of frames that pass a test, as [start, end).
function longest(frames, test) {
  let best = [-1, -1],
    start = -1
  for (let i = 0; i <= frames.length; i++) {
    const on = i < frames.length && test(frames[i])
    if (on && start < 0) start = i
    if (!on && start >= 0) {
      if (i - start > best[1] - best[0]) best = [start, i]
      start = -1
    }
  }
  return best
}
const after = (frames, from, test) => (from < 0 ? -1 : frames.findIndex((s, i) => i > from && test(s)))
const demo = (id) => (frames) => peakIndex(frames, demos[id])
// The flight around the peak lift, as [start, end). A wheel may skip earlier.
function flight(frames, end, id) {
  const i = demo(id)(frames)
  if (!lift(frames[i], end)) return [-1, -1]
  const down = frames.findIndex((s, k) => k > i && s[end].normal)
  return [frames.findLastIndex((s, k) => k < i && s[end].normal) + 1, down]
}
const airborne = (s) => !s.f.normal && !s.r.normal
const top = (frames, key) => Math.max(...frames.map((s) => s.p[key] || 0))
// The frame where a rider input starts, reaches its peak or has been released.
const pressed = (key) => (frames) => first(frames, (s) => s.p[key] > 0)
const full = (key) => (frames) => (top(frames, key) ? first(frames, (s) => s.p[key] >= top(frames, key)) : -1)
const released = (key) => (frames) => {
  const i = last(frames, (s) => s.p[key] > 0)
  return i < 0 || i === frames.length - 1 ? -1 : i + 1
}
// Both ends stay within 2 mm of where they finish.
function settled(frames) {
  const rest = frames.at(-1)
  const i = last(frames, (s) => ['f', 'r'].some((e) => Math.abs(s[e].travel - rest[e].travel) > 2))
  return i < 0 || i >= frames.length - 5 ? -1 : i + 1
}
// Curbs, ridges and rocks stand well above the texture of any road surface.
const obstacle = (frames, end) => {
  const height = Math.max(...frames.map((s) => s[end].road))
  return (s) => s[end].road > 0.4 * height
}
const course = (thing) => [
  ['first', `First ${thing}`, (f) => first(f, obstacle(f, 'f'))],
  ['hit', 'Hardest hit', (f) => peak(f, (s) => s.verticalG)],
  // Halfway through the longest time that neither tire touches the road.
  [
    'hop',
    'Longest hop',
    (f) => {
      const [start, end] = longest(f, airborne)
      return start < 0 ? -1 : (start + end) >> 1
    },
  ],
  ['last', `Last ${thing}`, (f) => last(f, obstacle(f, 'r'))],
]
const leastGrip = (end) => (f) => peak(f, (s) => s[end].use, 0.05)
const wheel = (end, id, name) => {
  const lifts = (f) => flight(f, end, id)[0] >= 0
  return [
    // A bike that stays planted gets its lightest moment instead.
    ['lift', 'Peak lift', (f) => (lifts(f) ? demo(id)(f) : -1)],
    ['light', `Lightest ${name}`, (f) => (lifts(f) ? -1 : demo(id)(f))],
    ['up', 'Wheel up', (f) => flight(f, end, id)[0]],
    ['down', 'Wheel down', (f) => flight(f, end, id)[1]],
  ]
}
// Deepest travel once a wheel has reached the bump.
const struck = (end) => (frames) => {
  const side = end === 'f' ? 0.5 : -0.5
  const i = first(frames, (s) => s.distance + side * s.p.base >= s.obstacle)
  return i < 0 ? -1 : peak(frames, (s) => s[end].travel, 0, i)
}

// [id, title, find], with the most useful first. Later entries give way when they
// land on the same spot as an earlier one.
const finders = {
  bump: [
    ['front', 'Front peak', (f) => peak(f, (s) => s.f.travel)],
    ['rear', 'Rear peak', (f) => peak(f, (s) => s.r.travel)],
    ['settled', 'Settled', settled],
    ['bumpOver', 'Bump passed', (f) => last(f, obstacle(f, 'r'))],
  ],
  panic: [
    ['dive', demos.panic.title, demo('panic')],
    ['stop', 'Stopped', (f) => first(f, (s) => s.speed === 0)],
    ['light', 'Lightest rear', (f) => peak(f, (s) => -s.r.normal, -Infinity, pressed('front')(f))],
    ['brake', 'Full brake', full('front')],
    ['on', 'Brakes on', pressed('front')],
  ],
  trail: [
    ['dive', 'Peak dive', demo('panic')],
    ['turn', 'Turn-in', pressed('lean')],
    ['release', 'Brake release', released('front')],
    ['grip', 'Least front grip', leastGrip('f')],
  ],
  exit: [
    ['throttle', 'Throttle on', pressed('gas')],
    ['slip', 'Biggest slip', (f) => peak(f, (s) => s.r.slip, 0.02)],
    ['grip', 'Least rear grip', leastGrip('r')],
    ['upright', 'Upright', (f) => after(f, 0, (s) => Math.abs(s.lean) < 1)],
  ],
  corner: [
    ['front', 'Front peak', struck('f')],
    ['rear', 'Rear peak', struck('r')],
    ['grip', 'Least front grip', leastGrip('f')],
    ['settled', 'Settled', settled],
  ],
  curbs: course('curb'),
  rocks: course('rock'),
  wash: course('ridge'),
  jump: [
    // The front leaves the lip first. The flight starts when both are clear.
    ['takeoff', 'Takeoff', (f) => longest(f, airborne)[0]],
    ['landing', demos.jump.title, demo('jump')],
    ['top', 'Highest point', (f) => peak(f, (s) => (airborne(s) ? s.heave : -Infinity))],
  ],
  launch: [
    ...wheel('f', 'launch', 'front'),
    ['throttle', 'Full throttle', full('gas')],
    ['shut', 'Throttle shut', released('gas')],
  ],
  endo: [
    ...wheel('r', 'endo', 'rear'),
    ['brake', 'Full brake', full('front')],
    ['release', 'Brake release', released('front')],
  ],
  counter: [
    ['opposite', 'Opposite steer', (f) => peak(f, (s) => -s.steer, 0)],
    ['leaned', '90% of lean', (f) => first(f, (s) => s.lean >= 0.9 * f.at(-1).lean)],
    [
      'follow',
      'Bars turn in',
      (f) =>
        after(
          f,
          peak(f, (s) => -s.steer, 0),
          (s) => s.steer > 0,
        ),
    ],
  ],
  wobble: [
    ['peak', demos.wobble.title, demo('wobble')],
    [
      'back',
      'Swing back',
      (f) => {
        const i = demo('wobble')(f)
        const side = Math.sign(f[i].steer)
        const next = peak(f.slice(i), (s) => -side * s.steer, 0)
        return next < 0 ? -1 : i + next
      },
    ],
    [
      'calm',
      'Bars calm',
      (f) => {
        const limit = 0.1 * Math.abs(f[demo('wobble')(f)].steer)
        const i = last(f, (s) => Math.abs(s.steer) > limit)
        return i === f.length - 1 ? -1 : i + 1
      },
    ],
  ],
  slide: [
    ['slip', 'Biggest slip', (f) => peak(f, (s) => s.r.slip, 0.02)],
    ['throttle', 'Throttle on', pressed('gas')],
    ['shut', 'Throttle shut', released('gas')],
  ],
  tuck: [
    ['brake', 'Brake on', pressed('front')],
    ['push', 'Front slides', (f) => first(f, (s) => s.f.use > 1)],
    ['grip', 'Least front grip', (f) => (f.some((s) => s.f.use > 1) ? -1 : leastGrip('f')(f))],
    ['full', 'Full brake', full('front')],
  ],
}
const MOST = 4

// Returns 2 to 4 { id, title, index } in time order.
export function moments(id, frames) {
  if (!finders[id] || !frames?.length) return []
  const fall = first(frames, (s) => s.crash)
  // The readings no longer describe riding after a fall.
  const riding = fall > 0 ? frames.slice(0, fall) : frames
  const near = Math.max(3, 0.006 * frames.length)
  const found = fall < 0 ? [] : [{ id: 'fall', title: frames[fall].crash, index: fall }]
  const add = (list, gap, count) => {
    for (const [key, title, find] of list) {
      if (found.length >= count) return
      const index = find(riding)
      if (index < 0 || found.some((m) => m.id === key || Math.abs(m.index - index) < gap)) continue
      found.push({ id: key, title, index })
    }
  }
  add(finders[id], near, MOST)
  // A very short ride before a fall can leave a single event.
  add(
    [
      ['start', 'Start', () => 0],
      ['end', 'End', (f) => f.length - 1],
    ],
    1,
    2,
  )
  return found.sort((a, b) => a.index - b.index)
}
