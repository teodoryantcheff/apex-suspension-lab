import { sag } from './physics.js'
import { affectsRun, HZ } from './playback.js'
import { results } from './results.js'
import { scenarios } from './runs.js'
import { changedKeys, describe, label, spec } from './setup.js'

// Plain-language summary of a run. Every number and direction comes from
// results() or the recorded frames, so the text cannot disagree with the table.

const capital = (text) => text[0].toUpperCase() + text.slice(1)
export function list(items) {
  return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1)
}

// Name an end once: "front spring rate and preload", "front and rear grip reserve".
function paired(names) {
  if (names.length !== 2) return names
  const [[a, ...one], [b, ...two]] = names.map((name) => name.split(' '))
  const ends = ['front', 'rear']
  if (!ends.includes(a) || !ends.includes(b)) return names
  if (a === b) return [names[0], two.join(' ')]
  return one.join(' ') === two.join(' ') ? [a, names[1]] : names
}

// The settings that differ and that this test uses. Rake, trail and offset are
// three views of two dimensions, so a derived one is left out.
export function edits(from, to, course = '') {
  if (!from || !to) return []
  const keys = changedKeys(from, to).filter(
    (key) => label(key) !== key && (!course || affectsRun(course, key)),
  )
  const has = (key) => keys.includes(key)
  return keys.filter((key) => {
    if (key === 'offset') return !has('trail')
    if (key === 'trail') return has('offset') || !(has('rake') || has('fr'))
    return true
  })
}
// "17 → 21 N/mm" for one setting, using the same rounding as the edit history.
export function step(key, from, to) {
  const text = describe({ [key]: from[key] }, { [key]: to[key] })
  return text.slice(label(key).length + 1)
}

// How each outcome reads. `less` and `more` are headlines. `is` completes
// "... instead of ...". `small` is the least difference worth a headline, and
// `none` and `some` are headlines for a result that drops to or rises from zero.
const wheelTime = (name) => ({
  small: 0.03,
  less: `The ${name} tire stays on the road longer`,
  more: `The ${name} tire is off the road longer`,
  none: `The ${name} tire stays on the road`,
  some: `The ${name} tire leaves the road`,
  is: (v) => `the ${name} tire is off the road for ${v}`,
  noun: `${name} time off the road`,
})
const settles = (name) => ({
  small: 0.03,
  less: `The ${name} settles sooner`,
  more: `The ${name} takes longer to settle`,
  is: (v) => `the ${name} settles after ${v}`,
  noun: `${name} settling time`,
})
const reserve = (name) => ({
  small: 2,
  less: `Less ${name} grip in reserve`,
  more: `More ${name} grip in reserve`,
  none: `The ${name} has no grip to spare`,
  some: `The ${name} keeps some grip in reserve`,
  is: (v) => `the lowest ${name} grip reserve is ${v}`,
  noun: `${name} grip reserve`,
})
const travel = (part, name) => ({
  small: 2,
  less: `The ${part} uses less of its travel`,
  more: `The ${part} uses more of its travel`,
  is: (v) => `the ${part} uses ${v} of its travel`,
  noun: `peak ${name} travel`,
})
const wheelUp = (name) => ({
  small: 0.03,
  less: `The ${name} wheel comes down sooner`,
  more: `The ${name} wheel stays up longer`,
  is: (v) => `the ${name} wheel is up for ${v}`,
  noun: `time with the ${name} wheel up`,
})
const wheelLift = (name) => ({
  small: 5,
  less: `The ${name} wheel lifts less`,
  more: `The ${name} wheel lifts higher`,
  none: `The ${name} wheel barely lifts`,
  is: (v) => `the ${name} wheel lifts ${v}`,
  noun: `${name} wheel lift`,
})
const phrases = {
  'Front settling time': settles('front'),
  'Rear settling time': settles('rear'),
  'Front tire off the road': wheelTime('front'),
  'Rear tire off the road': wheelTime('rear'),
  'Peak upward body acceleration': {
    small: 0.05,
    less: 'The hits are softer',
    more: 'The hits are harder',
    is: (v) => `upward body acceleration peaks at ${v}`,
    noun: 'peak upward acceleration',
  },
  'Stopping distance': {
    small: 0.5,
    less: 'It stops in less distance',
    more: 'It needs more distance to stop',
    is: (v) => `it stops in ${v}`,
    noun: 'stopping distance',
  },
  'Stopping time': {
    small: 0.05,
    less: 'It stops sooner',
    more: 'It takes longer to stop',
    is: (v) => `it takes ${v} to stop`,
    noun: 'stopping time',
  },
  'Lowest rear tire load': {
    small: 20,
    less: 'The rear gets lighter',
    more: 'The rear keeps more weight',
    is: (v) => `the lowest rear tire load is ${v}`,
    noun: 'lowest rear tire load',
  },
  'Lowest front grip reserve': reserve('front'),
  'Lowest rear grip reserve': reserve('rear'),
  'Peak front travel used': travel('fork', 'front'),
  'Peak rear travel used': travel('shock', 'rear'),
  'Shortest trail': {
    small: 2,
    less: 'Trail gets shorter',
    more: 'Trail stays longer',
    is: (v) => `trail shortens to ${v}`,
    noun: 'shortest trail',
  },
  'Speed at the end': {
    small: 0.5,
    less: 'It ends the test slower',
    more: 'It ends the test faster',
    is: (v) => `it ends at ${v}`,
    noun: 'speed at the end',
  },
  'Peak rear slip': {
    small: 0.5,
    less: 'The rear tire slips less',
    more: 'The rear tire slips more',
    is: (v) => `rear slip peaks at ${v}`,
    noun: 'peak rear slip',
  },
  'Peak rear slip angle': {
    small: 0.3,
    less: 'The rear steps out less',
    more: 'The rear steps out more',
    is: (v) => `the rear slip angle peaks at ${v}`,
    noun: 'peak rear slip angle',
  },
  'Time airborne': {
    small: 0.03,
    less: 'It spends less time in the air',
    more: 'It spends more time in the air',
    is: (v) => `it is airborne for ${v}`,
    noun: 'time in the air',
  },
  'Peak front wheel lift': wheelLift('front'),
  'Peak rear wheel lift': wheelLift('rear'),
  'Front wheel up': wheelUp('front'),
  'Rear wheel up': wheelUp('rear'),
  'Time to reach 90% of lean': {
    small: 0.02,
    less: 'It leans in sooner',
    more: 'It takes longer to lean in',
    is: (v) => `it reaches 90% of its lean after ${v}`,
    noun: 'time to lean in',
  },
  'Peak opposite steering': {
    small: 0.05,
    less: 'It needs less opposite steering',
    more: 'It needs more opposite steering',
    is: (v) => `opposite steering peaks at ${v}`,
    noun: 'peak opposite steering',
  },
  'Peak steering angle': {
    small: 0.05,
    less: 'The bars swing less',
    more: 'The bars swing further',
    is: (v) => `the bars swing up to ${v}`,
    noun: 'peak steering angle',
  },
  'Time until steering calms': {
    small: 0.03,
    less: 'The bars calm down sooner',
    more: 'The bars take longer to calm down',
    is: (v) => `steering calms after ${v}`,
    noun: 'time until steering calms',
  },
}
// Neither run stops, so the remaining speed tells them apart.
const slowing = {
  small: 2,
  less: 'It sheds more speed',
  more: 'It sheds less speed',
  is: (v) => `it still does ${v} at the end`,
  noun: 'speed at the end',
}
const number = (cell) => (/^-?[\d.]+/.test(cell) ? parseFloat(cell) : null)

// Compare one table row. `size` is 1 at the smallest difference worth naming.
function compare({ label: name, cells, change, better }, words = phrases[name]) {
  const [now, before] = cells.map(number)
  if (!words || now === null || before === null) return null
  const difference = now - before
  const small = Math.max(words.small, 0.01 * Math.abs(before))
  const size = Math.abs(difference) / small
  return { name, words, cells, better, difference, size, same: !difference && change === 'Same' }
}

const fallOf = (frames) => frames.findIndex((s) => s.crash)
const at = (i) => (i / HZ).toFixed(2) + ' s'
const kind = (frames) => frames[fallOf(frames)].crash.toLowerCase()
const span = (frames) => +((frames.length - 1) / HZ).toFixed(1) + ' s'
const kmh = (frames) => Math.round(frames.at(-1).speed * 3.6)
const never = (cell) => cell.startsWith('Still at')

// Open the sentence with what was changed.
function cause(course, from, to, versus) {
  if (from && to && from.name && to.name && from.name !== to.name)
    return versus ? `On B, the ${to.name}, ` : `On the ${to.name} instead of the ${from.name}, `
  const keys = edits(from, to, course)
  if (!keys.length) return versus ? 'On B, ' : ''
  if (versus) return 'On B, '
  const names = keys.map((key) => {
    const [first, ...rest] = label(key)
    return first.toLowerCase() + rest.join('')
  })
  if (keys.length === 1) {
    const [key] = keys
    if (key === 'crashes') return `With loss of control ${to[key] ? '' : 'not '}simulated, `
    const [old, next] = step(key, from, to).split(' → ')
    if (key === 'road') return `On ${next.toLowerCase()} instead of ${old.toLowerCase()}, `
    if (typeof to[key] === 'boolean') return `With ${names[0]} ${next}, `
    const values = spec(key) ? [next, old] : [next.toLowerCase(), old.toLowerCase()]
    return `With ${names[0]} at ${values.join(' instead of ')}, `
  }
  if (keys.length > 2 || !keys.every((key) => spec(key))) return `With ${keys.length} settings changed, `
  const [up, down] = [1, -1].map((side) =>
    paired(names.filter((_, i) => Math.sign(to[keys[i]] - from[keys[i]]) === side)),
  )
  return (
    'With ' +
    [up.length && list(up) + ' up', down.length && list(down) + ' down'].filter(Boolean).join(' and ') +
    ', '
  )
}

const contact = { f: ['front', 'fork'], r: ['rear', 'shock'] }
// Time a wheel spends off the road where the table does not report it.
const lifts = (frames, end) => {
  const fall = fallOf(frames)
  return (fall < 0 ? frames : frames.slice(0, fall)).filter((s) => !s[end].normal).length
}
const reported = { launch: 'f', endo: 'r' }
const watched = ['panic', 'trail', 'exit', 'counter', 'wobble', 'slide', 'tuck', 'launch', 'endo']
// A wheel that lifts in one run only, or for a clearly different time.
function wheelFacts(course, now, before) {
  if (!watched.includes(course)) return []
  return ['f', 'r'].flatMap((end) => {
    const counts = [lifts(now, end), lifts(before, end)]
    const [a, b] = counts
    if (Math.abs(a - b) < 5 || (reported[course] === end && a && b)) return []
    const [name] = contact[end]
    const words = {
      less: a ? `The ${name} wheel lifts for less time` : `The ${name} wheel stays down`,
      more: b ? `The ${name} wheel lifts for longer` : `The ${name} wheel lifts`,
      is: (v) => `the ${name} wheel is off the road for ${v}`,
    }
    return [
      {
        name: `${name} wheel`,
        end,
        words,
        cells: counts.map(at),
        better: null,
        difference: a - b,
        size: Math.abs(a - b) / 5,
      },
    ]
  })
}
// Dive is movement from the ride height at the start, so a fork that merely sits
// deeper has not dived more.
const dive = (frames) => Math.max(...frames.map((s) => s.f.travel)) - frames[0].f.travel
function fork(course, now, before) {
  const name = 'Peak front travel used'
  if (!['panic', 'trail'].includes(course)) return phrases[name]
  return { ...phrases[name], agrees: Math.sign(Math.round(dive(now) - dive(before))) }
}
function headline({ words, cells, difference }) {
  const [now, before] = cells.map(number)
  if (words.agrees === Math.sign(difference)) return `The fork dives ${difference < 0 ? 'less' : 'more'}`
  if (words.none && now === 0) return words.none
  if (words.some && before === 0) return words.some
  return difference < 0 ? words.less : words.more
}
const zero = (cell) => number(cell) === 0
function instead({ words, cells }) {
  const [now, before] = cells
  // "0.00 s off the road" reads better as the wheel staying down.
  if (/off the road/.test(words.is('')) && zero(now))
    return words.is('').replace('is off the road for ', `stays on the road instead of lifting for ${before}`)
  if (/off the road/.test(words.is('')) && zero(before)) return words.is(now) + ' instead of staying down'
  // The unit is clear from the first figure. A percent sign is part of the number.
  return `${words.is(now)} instead of ${before.replace(/ \D+$/, '')}`
}

// Name what did not change. `rest` tells that no other result is left unmentioned.
function unchanged(facts, rest) {
  const same = facts.filter((fact) => fact.same)
  const still = same.length ? same : facts
  if (!still.length) return ''
  // Four or more names read like a table.
  const others = still.length > 3 && rest && still.length === facts.length
  const nouns = still.slice(0, 3).map((fact) => fact.words.noun)
  const names = others ? ['the other results'] : paired(nouns)
  const plural = others || nouns.length > 1
  const verb = same.length ? 'stay the same' : 'barely change'
  return ` ${capital(list(names))} ${plural ? verb : verb.replace(/^(stay|barely change)/, '$1s')}.`
}

function versusFall(course, now, before, lead, other) {
  const [i, k] = [fallOf(now), fallOf(before)]
  const care = ' The other results only cover the ride before a fall.'
  if (i >= 0 && k < 0)
    return {
      title: `It ends in a ${kind(now)}`,
      text: capital(`${lead}the bike goes down at ${at(i)}. ${other} stays upright.`) + care,
    }
  if (i < 0)
    return {
      title: 'The bike stays upright',
      text: capital(`${lead}it finishes the test. ${other} ends in a ${kind(before)} at ${at(k)}.`) + care,
    }
  const alike = kind(now) === kind(before)
  const gap = i - k
  const when =
    Math.abs(gap) < 3
      ? `the fall comes at almost the same time, ${at(i)}`
      : `the fall comes ${gap > 0 ? 'later' : 'earlier'}, at ${at(i)} instead of ${at(k)}`
  return {
    title: alike
      ? `Both ${other === 'A' ? 'setups' : 'runs'} end in a ${kind(now)}`
      : `A ${kind(now)} instead of a ${kind(before)}`,
    text: capital(lead + when) + '.' + care,
  }
}

function versusRun(course, now, before, from, to, versus) {
  const lead = cause(course, from, to, versus)
  const other = versus ? 'A' : 'The run before'
  const rows = results(course, [now, before])
  if (fallOf(now) >= 0 || fallOf(before) >= 0) return versusFall(course, now, before, lead, other)

  const stop = rows.find((row) => row.label === 'Stopping distance')
  const [nowStill, oldStill] = stop ? stop.cells.map(never) : []
  if (nowStill !== oldStill) {
    const cell = stop.cells[nowStill ? 0 : 1].toLowerCase()
    const title = nowStill ? `It no longer stops within ${span(now)}` : `It stops within ${span(now)}`
    const text = nowStill
      ? `the bike is ${cell} when the test ends. ${other} stops in ${stop.cells[1]}.`
      : `the bike stops in ${stop.cells[0]}. ${other} is ${cell} when the test ends.`
    return { title, text: capital(lead + text), row: stop.label }
  }

  const calm = rows.find((row) => row.label === 'Time until steering calms')
  const [nowSwings, oldSwings] = calm ? calm.cells.map((cell) => number(cell) === null) : []
  if (nowSwings !== oldSwings)
    return {
      title: nowSwings ? 'Steering still swings at the end' : 'Steering calms within the test',
      text: capital(
        lead +
          (nowSwings
            ? `the bars still swing when the test ends. ${other} calms after ${calm.cells[1]}.`
            : `steering calms after ${calm.cells[0]}. ${other} still swings when the test ends.`),
      ),
      row: calm.label,
    }

  const facts = rows
    .map((row) =>
      compare(row, row.label === 'Peak front travel used' ? fork(course, now, before) : undefined),
    )
    .filter(Boolean)
  if (nowStill) {
    const speeds = [now, before].map(kmh)
    const cells = speeds.map((v) => v + ' km/h')
    const difference = speeds[0] - speeds[1]
    const row = { label: stop.label, cells, change: difference ? '' : 'Same', better: difference < 0 }
    facts.unshift(compare(row, slowing))
  }
  const wheels = wheelFacts(course, now, before)
  // The lift rows say the same as a wheel that stays down in one of the runs.
  const told = wheels.some((fact) => fact.end === reported[course]) ? /wheel/ : /^$/
  const others = facts.filter((fact) => !told.test(fact.name))
  let large = [...others, ...wheels].filter((fact) => fact.size >= 1).sort((a, b) => b.size - a.size)
  // Distance and time to stop move together. One of them is enough.
  if (large.some((fact) => fact.name === 'Stopping distance'))
    large = large.filter((fact) => fact.name !== 'Stopping time')
  const small = others.filter((fact) => fact.size < 1)
  const tail = unchanged(small, large.length < 3)
  if (!large.length) {
    if (facts.every((fact) => fact.same)) {
      return { title: 'No difference', text: capital(lead + 'every result stays the same.') }
    }
    const [top] = small.sort((a, b) => b.size - a.size)
    const largest = top.difference ? ` The largest difference: ${instead(top)}.` : ''
    const text = versus && largest ? largest.trim() : capital(lead + 'the results barely change.') + largest
    return { title: 'Almost no difference', text, row: top.name }
  }
  const [top] = large
  const [good, bad] = [true, false].map((side) => large.filter((fact) => fact.better === side))
  const rival = large.find((fact) => fact.better === !top.better)
  // Two results of similar size that pull in opposite directions share the headline.
  const mixed = top.better !== null && rival && rival.size > top.size / 3
  const shown = mixed ? [good[0], bad[0]] : large.slice(0, 2)
  const joined = shown.map((fact) => instead(fact)).join(mixed ? ', but ' : ' and ')
  const title = mixed ? 'A mixed result' : headline(top)
  return { title, text: capital(lead + joined) + '.' + tail, row: top.name }
}

// Describe a run on its own.
function alone(course, frames) {
  const rows = results(course, [frames])
  const cell = (name) => rows.find((row) => row.label === name)?.cells[0]
  const is = (name) => phrases[name].is(cell(name))
  const say = (...names) => names.map((name) => capital(is(name)) + '.').join(' ')
  const pair = (one, two) => capital(`${is(one)} and ${is(two)}.`)
  const fall = fallOf(frames)
  if (fall >= 0)
    return {
      title: `It ends in a ${kind(frames)}`,
      text: `The bike goes down at ${at(fall)}. The other results only cover the ride before the fall.`,
    }
  const strokes = () => pair('Peak front travel used', 'Peak rear travel used')
  const spent = number(cell('Lowest front grip reserve') ?? '') === 0
  switch (course) {
    case 'bump': {
      const last = Math.max(...['Front', 'Rear'].map((end) => number(cell(end + ' settling time'))))
      const text = pair('Front settling time', 'Rear settling time')
      if (last >= (frames.length - 6) / HZ)
        return {
          title: 'Still moving at the end',
          text: 'The suspension has not settled when the test ends.',
        }
      return { title: `It settles in ${last.toFixed(2)} s`, text }
    }
    case 'panic': {
      const lifted = lifts(frames, 'r')
      const rear =
        lifted > 2 ? `the rear wheel is off the road for ${at(lifted)}` : is('Lowest rear tire load')
      const text = capital(`${is('Peak front travel used')} and ${rear}.`)
      const stop = cell('Stopping distance')
      return never(stop)
        ? {
            title: `It does not stop within ${span(frames)}`,
            text: `The bike is ${stop.toLowerCase()} when the test ends. ${text}`,
          }
        : { title: `It stops in ${stop}`, text: `${say('Stopping time')} ${text}` }
    }
    case 'trail':
      return {
        title: spent
          ? 'The front has no grip to spare'
          : `${cell('Lowest front grip reserve')} front grip left at the limit`,
        text: `${pair('Peak front travel used', 'Shortest trail')} ${say('Lowest rear grip reserve')}`,
      }
    case 'exit':
      return {
        title: `It ends at ${cell('Speed at the end')}`,
        text: pair('Peak rear slip', 'Lowest rear grip reserve'),
      }
    case 'corner':
    case 'curbs':
    case 'rocks':
    case 'wash': {
      const [f, r] = ['Front', 'Rear'].map((end) => number(cell(`${end} tire off the road`)))
      // Rough ground lifts the wheels in every run. Each of these tests is about more.
      const most = Math.round((100 * Math.max(f, r) * HZ) / frames.length)
      const title =
        course === 'rocks'
          ? `The hardest hit is ${cell('Peak upward body acceleration')}`
          : course === 'wash' && most
            ? `The ${f > r ? 'front' : 'rear'} tire is in the air ${most}% of the time`
        : f && r
          ? 'Both tires leave the road'
          : f || r
            ? `The ${f ? 'front' : 'rear'} tire leaves the road`
            : 'Both tires stay on the road'
      const off =
        f && r
          ? pair('Front tire off the road', 'Rear tire off the road')
          : f || r
            ? say(`${f ? 'Front' : 'Rear'} tire off the road`)
            : ''
      const rest =
        course === 'corner' ? pair('Lowest front grip reserve', 'Lowest rear grip reserve') : strokes()
      return { title, text: [off, rest].filter(Boolean).join(' ') }
    }
    case 'jump': {
      const time = number(cell('Time airborne'))
      return {
        title: time ? `${cell('Time airborne')} in the air` : 'It never leaves the ground',
        text: `${strokes()} ${say('Peak upward body acceleration')}`,
      }
    }
    case 'launch':
    case 'endo': {
      const name = course === 'launch' ? 'front' : 'rear'
      const lift = cell(`Peak ${name} wheel lift`)
      // A very short lift can round to 0 mm.
      const up = lifts(frames, reported[course]) > 0
      return {
        title: !up
          ? `The ${name} wheel stays down`
          : number(lift)
            ? `The ${name} wheel lifts ${lift}`
            : `The ${name} wheel barely lifts`,
        text:
          (up ? `It is up for ${cell(`${capital(name)} wheel up`)}. ` : '') +
          `The bike ends the test at ${cell('Speed at the end')}.`,
      }
    }
    case 'counter':
      return {
        title: `It leans in after ${cell('Time to reach 90% of lean')}`,
        text: `The bars first turn ${cell('Peak opposite steering')} the other way. The time is counted to 90% of the final lean.`,
      }
    case 'wobble':
      return {
        title:
          number(cell('Time until steering calms')) === null
            ? 'Steering still swings at the end'
            : `Steering calms after ${cell('Time until steering calms')}`,
        text: `The bars swing up to ${cell('Peak steering angle')} after the knock.`,
      }
    case 'slide':
      return { title: 'The bike stays upright', text: pair('Peak rear slip angle', 'Peak rear slip') }
    case 'tuck':
      return {
        title: spent ? 'The front has no grip to spare' : 'The front holds',
        text: say('Lowest front grip reserve', 'Speed at the end'),
      }
  }
}

// Rider sag as a share of travel. The presets start between 19 and 23%.
const LOW = 15,
  HIGH = 35
function sagNote(from, to, versus) {
  const checks = ['f', 'r'].map((end) => {
    const [a, b] = [from, to].map((p) => sag(p, end))
    const [x, y] = [from, to].map((p, i) => (100 * [a, b][i]) / p[end + 't'])
    const off = (share) => Math.max(LOW - Math.round(share), Math.round(share) - HIGH, 0)
    return { end, a, b, y, worse: off(y) - off(x), off: off(y) }
  })
  const [top] = checks.sort((x, y) => y.off - x.off)
  if (!top.off || top.worse <= 0 || Math.abs(top.a - top.b) < 2) return []
  const [name] = contact[top.end]
  const low = top.y < LOW
  const [a, b] = [top.a, top.b].map(Math.round)
  return [
    {
      title: `Check ${name} rider sag${versus ? ' on B' : ''}`,
      text: `It ${b < a ? 'drops' : 'grows'} from ${a} mm to ${b} mm, ${Math.round(top.y)}% of travel. ${
        low
          ? 'Less preload or a softer spring brings it back up.'
          : 'More preload or a stiffer spring brings it back down.'
      }`,
    },
  ]
}
const bottoms = (frames, end) => frames.findIndex((s) => !s.crash && s[end].bottom)
function bottomNote(now, before, versus) {
  const hits = ['f', 'r']
    .map((end) => ({ part: contact[end][1], i: bottoms(now, end), new: !before || bottoms(before, end) < 0 }))
    .filter((hit) => hit.i >= 0 && hit.new)
  if (!hits.length) return []
  const side = versus ? ' on B' : ''
  const contrast = before ? ` ${versus ? 'A' : 'The run before'} does not.` : ''
  if (hits.length > 1)
    return [
      {
        title: `Both ends bottom out${side}`,
        text: `The fork first hits its end stop at ${at(hits[0].i)} and the shock at ${at(hits[1].i)}.${contrast}`,
      },
    ]
  const [{ part, i }] = hits
  return [
    {
      title: `The ${part} bottoms out${side}`,
      text: `${i < 2 ? 'It sits on the end stop from the start.' : `It first hits the end stop at ${at(i)}.`}${contrast}`,
    },
  ]
}

// `now` and `before` are recordings and `from` and `to` their setups. With
// `versus`, `before` is setup A and `now` is setup B. `row` names the result
// behind the headline.
export function verdict(course, now, before, { from, to, versus = false } = {}) {
  if (!scenarios[course] || !now?.length) return { title: '', text: '', notes: [] }
  const other = before?.length ? before : null
  const notes = bottomNote(now, other, versus)
  if (!other) return { ...alone(course, now), notes }
  // Setups can match while hidden scenario options do not.
  const inert =
    from &&
    to &&
    from.name === to.name &&
    !edits(from, to, course).length &&
    results(course, [now, other]).every((row) => row.cells[0] === row.cells[1])
  if (inert && edits(from, to).length)
    return {
      title: 'No difference',
      text: 'This test sets its own speed, lean, throttle and brakes, so the edited settings are not used here.',
      notes: [],
    }
  if (inert)
    return {
      title: 'No difference',
      text: versus ? 'A and B use the same setup.' : 'Both runs use the same setup.',
      notes: [],
    }
  const summary = versusRun(course, now, other, from, to, versus)
  if (!notes.length && from && to && from.name === to.name) notes.push(...sagNote(from, to, versus))
  return { ...summary, notes }
}
