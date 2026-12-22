import { parts } from './parts.js'

// What each screen shows on its own. The rider's choices in the Overlays menu
// come on top, see main.js.
export const overlays = [
  'Suspension',
  'Tire contact patches',
  'Friction circles',
  'Dimensions',
  'Weight & balance',
  'Rake & trail',
  'Lean angle',
  'Force vectors',
  'Chain & swingarm',
  'Path & heading',
]
// `grip` adds the ring beside each tire. Tests of the steering leave the
// suspension cards out, because there the bars and the lean tell the story.
const tests = {
  bump: { layers: ['Suspension'] },
  panic: { layers: ['Suspension'], grip: true },
  trail: { layers: ['Suspension', 'Rake & trail'], grip: true },
  exit: { layers: ['Suspension'], grip: true },
  corner: { layers: ['Suspension'], grip: true },
  curbs: { layers: ['Suspension'], grip: true },
  rocks: { layers: ['Suspension'] },
  jump: { layers: ['Suspension'] },
  wash: { layers: ['Suspension'] },
  launch: { layers: ['Suspension', 'Weight & balance'] },
  counter: { layers: ['Lean angle'] },
  wobble: { layers: [] },
  slide: { layers: ['Suspension'], grip: true },
  tuck: { layers: ['Suspension'], grip: true },
  endo: { layers: ['Suspension', 'Weight & balance'] },
}
const benches = {
  inputs: ['Friction circles'],
  stability: ['Rake & trail'],
  frontTire: ['Tire contact patches'],
  rearTire: ['Tire contact patches'],
  compound: ['Friction circles'],
  drivetrain: ['Chain & swingarm'],
  linkage: ['Chain & swingarm'],
  chassis: ['Dimensions'],
  mass: ['Weight & balance'],
  rider: ['Weight & balance'],
}
export function focus({ screen, part, group, section, course }) {
  if (screen === 'ride') return { layers: ['Suspension'] }
  if (screen === 'part') {
    const { layer, gauge, tabs } = parts[part]
    const [, , view = {}] = tabs[group] || tabs[0]
    const own = view.layer || layer
    return { layers: [gauge && 'Suspension', own].filter(Boolean), ends: gauge && [gauge], inside: view.inside }
  }
  if (screen === 'result') return tests[course] || tests.bump
  if (screen === 'compare') return { layers: ['Suspension', ...(course === 'trail' ? ['Rake & trail'] : [])] }
  // The bars and the lean are the subject here, whatever setting is open.
  if (screen === 'bench' && ['counter', 'wobble'].includes(course)) return tests[course]
  if (screen === 'bench') return { layers: ['Suspension', ...(benches[section] || [])] }
  return { layers: [] }
}
