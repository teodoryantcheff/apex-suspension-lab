import test from 'node:test'
import assert from 'node:assert/strict'
import { preset } from '../src/physics.js'
import { record as simulate, HZ } from '../src/playback.js'
import { lift } from '../src/motion.js'
import { results } from '../src/results.js'
import { scenarios } from '../src/runs.js'
import { edits, verdict } from '../src/verdict.js'

// Several checks share a run.
const runs = new Map()
function record(p, id) {
  const key = id + JSON.stringify(p)
  if (!runs.has(key)) runs.set(key, simulate(p, id))
  return runs.get(key)
}
const max = (frames, read) => Math.max(...frames.map(read))
const min = (frames, read) => Math.min(...frames.map(read))
const count = (frames, test) => frames.filter(test).length
const dive = (frames) => max(frames, (s) => s.f.travel) - frames[0].f.travel
const settle = (end) => (frames) =>
  frames.findLastIndex((s) => Math.abs(s[end].travel - frames.at(-1)[end].travel) > 2)
const stopping = (frames) =>
  (frames.find((s) => s.speed === 0) ?? frames.at(-1)).distance - frames[0].distance

// Headline -> [direction, reading], measured here directly from the frames.
const claims = {
  'The fork dives less': [-1, dive],
  'The fork dives more': [1, dive],
  'The fork uses less of its travel': [-1, (f) => max(f, (s) => s.f.travel / s.p.ft)],
  'The fork uses more of its travel': [1, (f) => max(f, (s) => s.f.travel / s.p.ft)],
  'The shock uses less of its travel': [-1, (f) => max(f, (s) => s.r.travel / s.p.rt)],
  'The shock uses more of its travel': [1, (f) => max(f, (s) => s.r.travel / s.p.rt)],
  'The front settles sooner': [-1, settle('f')],
  'The front takes longer to settle': [1, settle('f')],
  'The rear settles sooner': [-1, settle('r')],
  'The rear takes longer to settle': [1, settle('r')],
  'The hits are softer': [-1, (f) => max(f, (s) => s.verticalG)],
  'The hits are harder': [1, (f) => max(f, (s) => s.verticalG)],
  'It stops in less distance': [-1, stopping],
  'It needs more distance to stop': [1, stopping],
  'It sheds more speed': [-1, (f) => f.at(-1).speed],
  'It sheds less speed': [1, (f) => f.at(-1).speed],
  'The rear gets lighter': [-1, (f) => min(f, (s) => s.r.normal)],
  'The rear keeps more weight': [1, (f) => min(f, (s) => s.r.normal)],
  'Trail gets shorter': [-1, (f) => min(f, (s) => s.trail)],
  'Trail stays longer': [1, (f) => min(f, (s) => s.trail)],
  'It ends the test slower': [-1, (f) => f.at(-1).speed],
  'It ends the test faster': [1, (f) => f.at(-1).speed],
  'The rear tire slips less': [-1, (f) => max(f, (s) => s.r.slip)],
  'The rear tire slips more': [1, (f) => max(f, (s) => s.r.slip)],
  'The rear steps out less': [-1, (f) => max(f, (s) => Math.abs(s.skid))],
  'The rear steps out more': [1, (f) => max(f, (s) => Math.abs(s.skid))],
  'It spends less time in the air': [-1, (f) => count(f, (s) => !s.f.normal && !s.r.normal)],
  'It spends more time in the air': [1, (f) => count(f, (s) => !s.f.normal && !s.r.normal)],
  'It needs less opposite steering': [1, (f) => min(f, (s) => s.steer)],
  'It needs more opposite steering': [-1, (f) => min(f, (s) => s.steer)],
  'The bars swing less': [-1, (f) => max(f, (s) => Math.abs(s.steer))],
  'The bars swing further': [1, (f) => max(f, (s) => Math.abs(s.steer))],
}
for (const [name, end] of [
  ['front', 'f'],
  ['rear', 'r'],
]) {
  const off = (f) => count(f, (s) => !s[end].normal)
  const grip = (f) => -max(f, (s) => s[end].use)
  const height = (f) => max(f, (s) => lift(s, end))
  Object.assign(claims, {
    [`The ${name} tire stays on the road longer`]: [-1, off],
    [`The ${name} tire is off the road longer`]: [1, off],
    [`The ${name} tire stays on the road`]: [-1, off],
    [`The ${name} tire leaves the road`]: [1, off],
    [`The ${name} wheel stays down`]: [-1, off],
    [`The ${name} wheel lifts`]: [1, off],
    [`The ${name} wheel lifts for less time`]: [-1, off],
    [`The ${name} wheel lifts for longer`]: [1, off],
    [`The ${name} wheel comes down sooner`]: [-1, off],
    [`The ${name} wheel stays up longer`]: [1, off],
    [`The ${name} wheel lifts less`]: [-1, height],
    [`The ${name} wheel barely lifts`]: [-1, height],
    [`The ${name} wheel lifts higher`]: [1, height],
    [`Less ${name} grip in reserve`]: [-1, grip],
    [`More ${name} grip in reserve`]: [1, grip],
    [`The ${name} has no grip to spare`]: [-1, grip],
    [`The ${name} keeps some grip in reserve`]: [1, grip],
  })
}
const neutral =
  /^(No difference|Steering (still swings|calms within)|Almost no difference|A mixed result|The bars (calm|take)|It leans in|It takes longer|It stops)/
const readable = ({ title, text, notes }, where) => {
  const all = [title, text, ...notes.flatMap((n) => [n.title, n.text])]
  for (const part of all) {
    assert.match(part, /^[A-Z\d]/, where)
    assert.ok(!/NaN|Infinity|undefined|null|\bbetter\b|\bworse\b|  |\.\.|,\./.test(part), `${where}: ${part}`)
  }
  for (const part of [text, ...notes.map((n) => n.text)]) assert.match(part, /\.$/, where)
  assert.ok(!title.endsWith('.') && title.length < 48, where)
  assert.ok(notes.length <= 1, where)
}
// Each figure quoted in a comparison also stands in the results or in the setups.
function quoted(text, rows, where) {
  for (const [, now, before] of text.matchAll(/([\d.]+)[^\d.]*? instead of ([\d.]+)/g)) {
    const pairs = rows.map((row) => row.cells.map(parseFloat))
    assert.ok(
      pairs.some(([a, b]) => a === parseFloat(now) && b === parseFloat(before)),
      `${where}: ${now} instead of ${before}`,
    )
  }
}

const base = preset('Naked sport')
const variants = [
  ['firm fork', base, { fk: base.fk * 1.24, fc: 60 }],
  ['wet Cruiser', preset('Cruiser'), { road: 1 }],
  ['tall Enduro', preset('Enduro'), { cg: 850, base: 1300 }],
  ['extreme', base, { fk: 4, rk: 4, fp: 0, rp: 0, crashes: true }],
]
for (const [name, from, change] of variants)
  test(`headlines and figures match the recordings: ${name}`, () => {
    const to = { ...from, ...change }
    for (const id in scenarios) {
      const [now, before] = [record(to, id), record(from, id)]
      const where = `${id} ${name}`
      for (const [a, b, sides] of [
        [now, before, { from, to }],
        [before, now, { from: to, to: from }],
        [now, before, { from, to, versus: true }],
      ]) {
        const result = verdict(id, a, b, sides)
        readable(result, where)
        const [fall, old] = [a, b].map((frames) => frames.find((s) => s.crash))
        if (fall) assert.match(result.title, /low-side|high-side|rollover/, where)
        else if (old) assert.equal(result.title, 'The bike stays upright', where)
        else {
          const claim = claims[result.title]
          assert.ok(claim || neutral.test(result.title), `${where}: ${result.title}`)
          if (claim) {
            const [direction, read] = claim
            assert.equal(Math.sign(read(a) - read(b)), direction, `${where}: ${result.title}`)
          }
          const rows = results(id, [a, b])
          const speeds = [a, b].map((f) => Math.round(f.at(-1).speed * 3.6) + ' km/h')
          const times = ['f', 'r'].map((e) => ({
            cells: [a, b].map((f) => (count(f, (s) => !s[e].normal) / HZ).toFixed(2)),
          }))
          // Skip the opening words, which quote settings rather than results.
          const body = result.text.replace(/^(With|On) .*?, /, '')
          quoted(body, [...rows, { cells: speeds }, ...times], where)
          if (/every result stays the same/.test(result.text))
            for (const row of rows) assert.equal(row.cells[0], row.cells[1], where)
        }
      }
      readable(verdict(id, now), where)
      readable(verdict(id, before), where)
    }
  })

test('a firmer fork dives less without a claim about stopping', () => {
  const to = { ...base, fk: 21, fc: 60 }
  const [now, before] = [record(to, 'panic'), record(base, 'panic')]
  const { title, text, notes, row } = verdict('panic', now, before, { from: base, to })
  assert.equal(title, 'The fork dives less')
  assert.equal(row, 'Peak front travel used')
  assert.match(text, /^With front spring rate and low-speed compression up, /)
  assert.match(text, /Stopping distance and stopping time stay the same\./)
  assert.deepEqual(
    notes.map((n) => n.title),
    ['Check front rider sag'],
  )
  assert.match(notes[0].text, /^It drops from 30 mm to 16 mm, 11% of travel\. Less preload/)
  const versus = verdict('panic', now, before, { from: base, to, versus: true })
  assert.match(versus.text, /^On B, the fork uses/)
  assert.equal(versus.notes[0].title, 'Check front rider sag on B')
})

test('unchanged, unused and tiny edits are reported as such', () => {
  const frames = record(base, 'trail')
  assert.equal(verdict('trail', frames, frames, { from: base, to: { ...base } }).title, 'No difference')
  // The scenario supplies its own rider inputs.
  const unused = verdict('trail', frames, record({ ...base, gas: 80 }, 'trail'), {
    from: { ...base, gas: 80 },
    to: base,
  })
  assert.equal(unused.title, 'No difference')
  assert.match(unused.text, /not used here/)
  const warm = { ...base, fstartOil: 45 }
  const tiny = verdict('panic', record(warm, 'panic'), record(base, 'panic'), { from: base, to: warm })
  assert.equal(tiny.title, 'Almost no difference')
  assert.match(tiny.text, /barely change/)
})

test('falls and failures to stop are stated plainly', () => {
  const p = preset('Supersport')
  const [high, low] = [0.05, 0.85].map((release) => record({ ...p, release }, 'slide'))
  const upright = record(preset('Cruiser'), 'slide')
  assert.equal(verdict('slide', high).title, 'It ends in a high-side')
  assert.equal(verdict('slide', low, high).title, 'A low-side instead of a high-side')
  assert.match(
    verdict('slide', low, upright).text,
    /^The bike goes down at [\d.]+ s\. The run before stays upright\./,
  )
  assert.match(verdict('slide', upright, low).text, /The run before ends in a low-side at/)
  assert.equal(verdict('tuck', record(p, 'tuck'), record(p, 'tuck')).title, 'Both runs end in a low-side')

  const wet = { ...base, road: 1 }
  const [dry, slow] = [record(base, 'panic'), record(wet, 'panic')]
  const failed = verdict('panic', slow, dry, { from: base, to: wet })
  assert.equal(failed.title, 'It no longer stops within 8 s')
  assert.match(failed.text, /^On wet asphalt instead of dry asphalt, the bike is still at \d+ km\/h/)
  assert.equal(verdict('panic', dry, slow, { from: wet, to: base }).title, 'It stops within 8 s')
})

test('bump runs of unequal length can be compared', () => {
  const slow = { ...base, speed: 15 }
  const [now, before] = [record(slow, 'bump'), record(base, 'bump')]
  assert.notEqual(now.length, before.length)
  const result = verdict('bump', now, before, { from: base, to: slow })
  readable(result, 'bump')
  assert.match(result.text, /^With entry speed at 15 km\/h instead of 80, /)
})

test('dependent geometry settings are listed once', () => {
  assert.deepEqual(edits(base, { ...base, trail: 110, offset: 28 }), ['trail'])
  assert.deepEqual(edits(base, { ...base, rake: 27, trail: 115 }), ['rake'])
  assert.deepEqual(edits(base, { ...base, gas: 40, fk: 20 }, 'trail'), ['fk'])
  assert.deepEqual(edits(null, base), [])
})

test('steering that still swings at the end is not reported as calm', () => {
  const setup = { ...preset('Supersport'), rake: 20, offset: 70 }
  setup.trail = (setup.fr * Math.sin((20 * Math.PI) / 180) - 70) / Math.cos((20 * Math.PI) / 180)
  const [before, now] = [record(setup, 'wobble'), record(preset('Supersport'), 'wobble')]
  assert.equal(verdict('wobble', before).title, 'Steering still swings at the end')
  assert.equal(verdict('wobble', before, now).title, 'Steering still swings at the end')
  assert.equal(verdict('wobble', now, before).title, 'Steering calms within the test')
})

test('a lift that rounds to zero still counts as a lift', () => {
  const track = record({ ...preset('Naked sport'), cg: 430 }, 'endo')
  assert.ok(track.some((s) => !s.r.normal))
  assert.equal(verdict('endo', track).title, 'The rear wheel barely lifts')
})

test('a landing that bottoms both ends names both', () => {
  const { notes } = verdict('jump', record(preset('Naked sport'), 'jump'), null)
  assert.match(notes[0].title, /^Both ends bottom out$/)
  assert.match(notes[0].text, /fork .* at \d\.\d\d s and the shock at \d\.\d\d s/)
})
