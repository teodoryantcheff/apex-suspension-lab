// Display magnification is applied to a disposable pose, never to recorded
// samples. Steering torques, traces and contact forces stay in solver units.
export const demos = {
  counter: { camera: 'Front', rate: 0.1, title: 'Opposite lock', score: (s) => -s.steer, steering: true },
  wobble: {
    camera: 'Front',
    rate: 0.1,
    title: 'Peak wobble',
    score: (s) => Math.abs(s.steer),
    steering: true,
  },
  launch: { camera: 'Side', rate: 0.5, title: 'Peak lift', score: (s) => liftScore(s, 'f'), end: 'f' },
  endo: { camera: 'Side', rate: 0.5, title: 'Peak lift', score: (s) => liftScore(s, 'r'), end: 'r' },
  panic: { camera: 'Side', rate: 1, title: 'Peak dive', score: (s) => s.f.travel },
  slide: { camera: 'Rear', rate: 1, title: 'Biggest slip', score: (s) => s.r.slip },
  jump: { camera: 'Side', rate: 0.5, title: 'Landing', score: (s) => (s.time > 0.95 ? s.f.travel : -1) },
}
export function lift(s, end) {
  const w = s[end]
  return w.normal > 0 ? 0 : Math.max(0, -w.deflection)
}
// A bike that stays planted still has an instructive minimum-load frame.
function liftScore(s, end) {
  return lift(s, end) || -s[end].normal
}
export function peakIndex(track, demo) {
  let peak = 0
  for (let i = 1; i < track.length; i++) if (demo.score(track[i]) > demo.score(track[peak])) peak = i
  return peak
}
export function visualPose(s, magnify) {
  if (!s || !magnify || !demos[s.course]?.steering || s.crash) return s
  const max = (25 * Math.PI) / 180
  return { ...s, steer: Math.max(-max, Math.min(max, s.steer * 10)) }
}
