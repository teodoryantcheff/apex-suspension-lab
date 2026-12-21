import test from 'node:test'
import assert from 'node:assert/strict'
import { preset } from '../src/physics.js'
import { record } from '../src/playback.js'
import { results } from '../src/results.js'
import { scenarios } from '../src/runs.js'

const cell = (rows, label, i = 0) => rows.find((row) => row.label === label).cells[i]

test('every scenario reports readable outcomes for one or two setups', () => {
  for (const id in scenarios) {
    const tracks = [preset('Enduro'), { ...preset('Enduro'), fk: 12 }].map((p) => record(p, id))
    for (const list of [tracks.slice(0, 1), tracks]) {
      const rows = results(id, list)
      assert.ok(rows.length > 1, id)
      for (const row of rows) {
        assert.equal(row.cells.length, list.length)
        assert.ok(!/NaN|Infinity|undefined/.test(row.cells.join() + row.change), id + ' ' + row.label)
      }
    }
  }
  assert.deepEqual(results('', []), [])
})

test('stopping distance matches the recording and wet roads lengthen it', () => {
  const p = preset('Supersport')
  const dry = record(p, 'panic'),
    wet = record({ ...p, road: 1 }, 'panic')
  const stop = dry.find((s) => s.speed === 0)
  const rows = results('panic', [dry, dry])
  assert.equal(cell(rows, 'Stopping distance'), (stop.distance / 1000).toFixed(1) + ' m')
  assert.equal(rows[0].change, 'Same')
  assert.equal(rows[0].better, null)
  assert.match(cell(results('panic', [wet]), 'Stopping distance'), /^Still at \d+ km\/h$/)
  // Travel used at the front and grip are read from the same frames.
  const longer = results('panic', [dry, record({ ...p, cda: 0.9 }, 'panic')])
  assert.match(longer[0].change, /^\+[\d.]+ m$/)
  assert.equal(longer[0].better, false)
})

test('falls are reported first and end the measurements', () => {
  const p = preset('Supersport')
  const tracks = [0.05, 0.85].map((release) => record({ ...p, release }, 'slide'))
  const rows = results('slide', tracks)
  assert.equal(rows[0].label, 'Outcome')
  assert.match(rows[0].cells[0], /^High-side at [\d.]+ s$/)
  assert.match(rows[0].cells[1], /^Low-side at [\d.]+ s$/)
})
