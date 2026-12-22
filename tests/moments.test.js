import test from 'node:test'
import assert from 'node:assert/strict'
import { preset } from '../src/physics.js'
import { record } from '../src/playback.js'
import { lift } from '../src/motion.js'
import { moments } from '../src/moments.js'
import { scenarios } from '../src/runs.js'

const setups = {
  Supersport: preset('Supersport'),
  Enduro: preset('Enduro'),
  Cruiser: preset('Cruiser'),
  'wet Adventure': { ...preset('Adventure'), road: 1 },
  'soft Enduro': { ...preset('Enduro'), fk: 4, rk: 4, fp: 0, rp: 0, crashes: true, road: 3 },
}
const at = (list, id) => list.find((m) => m.id === id)?.index

test('every scenario offers two to four distinct moments in time order', () => {
  for (const id in scenarios)
    for (const [name, p] of Object.entries(setups)) {
      const frames = record(p, id)
      const list = moments(id, frames)
      const where = `${id} ${name}: ${list.map((m) => m.title + ' ' + m.index)}`
      assert.ok(list.length >= 2 && list.length <= 4, where)
      assert.equal(new Set(list.map((m) => m.title)).size, list.length, where)
      list.forEach((m, i) => {
        assert.ok(Number.isInteger(m.index) && frames[m.index], where)
        assert.ok(m.id && m.title, where)
        if (i) assert.ok(m.index > list[i - 1].index, where)
      })
      // A fall is always marked, and nothing is read from the frames after it.
      const fall = frames.findIndex((s) => s.crash)
      if (fall < 0) assert.equal(at(list, 'fall'), undefined, where)
      else {
        assert.equal(at(list, 'fall'), fall, where)
        assert.equal(list.at(-1).title, frames[fall].crash, where)
      }
    }
})

test('moments point at the frames they name', () => {
  const p = setups.Supersport
  const trail = record(p, 'trail')
  const braking = moments('trail', trail)
  assert.equal(trail[at(braking, 'dive')].f.travel, Math.max(...trail.map((s) => s.f.travel)))
  assert.ok(trail[at(braking, 'turn')].p.lean > 0 && !trail[at(braking, 'turn') - 1].p.lean)
  assert.ok(!trail[at(braking, 'release')].p.front && trail[at(braking, 'release') - 1].p.front > 0)

  const panic = record(p, 'panic')
  assert.equal(panic[at(moments('panic', panic), 'stop')].speed, 0)
  assert.ok(panic[at(moments('panic', panic), 'stop') - 1].speed > 0)

  const jump = record(p, 'jump')
  const flight = moments('jump', jump)
  for (const s of jump.slice(at(flight, 'takeoff'), at(flight, 'top'))) assert.ok(!s.f.normal && !s.r.normal)
  assert.ok(at(flight, 'landing') > at(flight, 'top'))

  for (const [id, end] of [
    ['launch', 'f'],
    ['endo', 'r'],
  ]) {
    const frames = record(p, id)
    const list = moments(id, frames)
    for (const s of frames.slice(at(list, 'up'), at(list, 'down'))) assert.equal(s[end].normal, 0)
    assert.ok(frames[at(list, 'up') - 1][end].normal > 0)
    assert.ok(frames[at(list, 'down')][end].normal > 0)
    assert.equal(lift(frames[at(list, 'lift')], end), Math.max(...frames.map((s) => lift(s, end))))
  }
})

test('events that do not occur are left out', () => {
  // The cruiser neither lifts its front wheel nor stops within the run.
  const wheelie = moments('launch', record(setups.Cruiser, 'launch'))
  assert.equal(at(wheelie, 'lift'), undefined)
  assert.equal(at(wheelie, 'up'), undefined)
  assert.ok(at(wheelie, 'light') > 0)
  assert.equal(at(moments('panic', record(setups.Cruiser, 'panic')), 'stop'), undefined)
  assert.deepEqual(moments('', []), [])
  assert.deepEqual(moments('bump', []), [])
})
