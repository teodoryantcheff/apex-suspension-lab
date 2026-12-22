// Named camera shots. `dir` points from the subject to the camera. Shots with
// `at` follow that anchor from the bike model, at `size` mm of visible height.
// `offset` moves the subject, in mm. `tire` marks contact patch inspection.
export const shots = {
  '3D': { dir: [0.265, 0.135, 1] },
  Side: { dir: [0, 0.012, 1] },
  // The other side of the bike, where the chain runs.
  'Chain side': { dir: [0, 0.012, -1] },
  Front: { dir: [1, 0.11, 0], fit: true },
  Rear: { dir: [-1, 0.11, 0], fit: true },
  'Front fork': { dir: [0.62, 0.1, 1], at: 'fork', offset: [40, 20, 0], size: 760 },
  'Rear shock': { dir: [-0.42, 0.16, 1], at: 'shock', offset: [0, 0, 0], size: 700 },
  'Front tire': { dir: [0.65, 0.32, 1], at: 'front', offset: [0, -120, 0], size: 490, tire: true },
  'Rear tire': { dir: [-0.65, 0.32, 1], at: 'rear', offset: [0, -120, 0], size: 490, tire: true },
  Steering: { dir: [0.75, 0.42, 1], at: 'bars', offset: [30, 0, 0], size: 720 },
  // The chain is on the far side.
  Drivetrain: { dir: [-0.2, 0.1, -1], at: 'engine', offset: [-330, -30, -300], size: 860 },
}
const EASE_MS = 750
const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Moves the camera offset and target from where they are to a shot.
export function flight(offset, target) {
  const from = { offset: offset.clone(), target: target.clone(), start: performance.now() }
  const time = calm() ? 0 : EASE_MS
  // Returns eased progress. The camera has arrived at 1.
  return function step(goal, aim, outOffset, outTarget) {
    const t = time ? Math.min(1, (performance.now() - from.start) / time) : 1
    const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
    // Interpolate direction and distance apart, so the path arcs around the bike.
    const distance = from.offset.length() * (goal.length() / from.offset.length()) ** e
    outOffset.copy(from.offset).normalize().lerp(goal.clone().normalize(), e)
    if (outOffset.lengthSq() < 1e-6) outOffset.copy(goal)
    outOffset.setLength(distance)
    outTarget.copy(from.target).lerp(aim, e)
    return e
  }
}
