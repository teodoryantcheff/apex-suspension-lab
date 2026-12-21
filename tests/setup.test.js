import test from 'node:test'
import assert from 'node:assert/strict'
import { bikes, preset } from '../src/physics.js'
import {
  compact,
  decodeLink,
  describe,
  encodeLink,
  exportFile,
  importFile,
  label,
  readSaves,
  restore,
  spec,
} from '../src/setup.js'

test('every preset setting has a name, fits its limits and survives a round trip', () => {
  for (const name in bikes) {
    const p = preset(name)
    for (const key in p) {
      if (key === 'name') continue
      assert.notEqual(label(key), key)
      if (typeof p[key] !== 'number' || ['compound', 'gear', 'road'].includes(key)) continue
      const [, min, max] = spec(key)
      assert.ok(p[key] >= min && p[key] <= max, name + ' ' + key)
    }
    assert.deepEqual(compact(p), { bike: name, set: {} })
    assert.deepEqual(restore(compact(p)), p)
  }
})

test('links carry both setups and only the changed settings', () => {
  const a = { ...preset('Enduro'), rb: 80, manual: true, road: 3 }
  const b = { ...a, fk: 9.5, gear: 2 }
  const code = encodeLink({ a, b, edit: 1, scenario: 'wash' })
  assert.match(code, /^[\w-]+$/)
  assert.ok(code.length < 400)
  assert.deepEqual(decodeLink(code), { a, b, edit: 1, scenario: 'wash' })
  assert.equal(decodeLink(code.slice(0, 20)), null)
  assert.equal(decodeLink('%%%'), null)
})

test('restored settings are checked and limited', () => {
  assert.equal(restore({ bike: 'constructor', set: {} }), null)
  assert.equal(restore(null), null)
  const p = restore({
    bike: 'Cruiser',
    set: { fk: 1e9, rk: '<b>', gear: 9, compound: 1.5, hold: 1, cg: NaN, name: 'X', evil: 1, road: 2 },
  })
  assert.deepEqual(p, { ...preset('Cruiser'), fk: 45, road: 2 })
  // The trail slider can take the offset below zero. Trail always follows it.
  const steep = restore({ bike: 'Supersport', set: { rake: 20, offset: -40, trail: 5 } })
  assert.equal(steep.offset, -40)
  assert.ok(steep.trail > 140)
})

test('saved lists tolerate older entries and reject unrelated files', () => {
  const setup = { ...preset('Motocross'), fc: 77 }
  const old = { ...setup }
  delete old.cda // saved before drag was modeled
  assert.deepEqual(readSaves([{ name: ' Track ', setup: old }, { name: 'Bad' }, null]), [{ name: 'Track', setup }])
  assert.deepEqual(readSaves({}), [])
  assert.deepEqual(importFile(exportFile([{ name: 'Track', setup }])), [{ name: 'Track', setup }])
  assert.equal(importFile('{"setups":[]}'), null)
  assert.equal(importFile('not json'), null)
})

test('changes read as a short sentence', () => {
  const p = preset('Supersport')
  assert.equal(describe(p, { ...p }), '')
  assert.equal(describe(p, { ...p, rb: 80 }), 'Rear low-speed rebound 65 → 80 %')
  assert.equal(describe(p, { ...p, road: 1 }), 'Road surface Dry asphalt → Wet asphalt')
  assert.equal(describe(p, { ...p, crashes: true }), 'Simulate loss of control off → on')
  assert.match(describe(p, { ...p, rake: 25, trail: 110, offset: 30 }), /^Rake angle 24 → 25° and 1 more$/)
})
