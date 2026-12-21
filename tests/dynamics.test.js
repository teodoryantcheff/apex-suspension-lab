import test from 'node:test'
import assert from 'node:assert/strict'
import { bikes, preset, Dynamics } from '../src/physics.js'

const run = (sim, seconds = 2) => {
  for (let i = 0; i < seconds * 500; i++) sim.step(0.002)
  return sim
}
function ride(changes = {}) {
  const sim = new Dynamics(preset('Supersport'))
  Object.assign(sim.p, changes)
  return run(sim)
}

test('loaded presets balance both wheels and stay within their stroke', () => {
  for (const name in bikes) {
    const p = preset(name),
      s = new Dynamics(p)
    const total = (p.kg + p.rider) * 9.81
    assert.ok(Math.abs(s.f.normal + s.r.normal - total) < 1, name)
    assert.ok(Math.abs(s.f.normal / total - p.bias / 100) < 0.001, name)
    assert.ok(s.f.travel > 0 && s.f.travel < p.ft && s.r.travel > 0 && s.r.travel < p.rt, name)
    Object.assign(p, { lean: 60, road: 4, gas: 100, speed: 180 })
    s.bump()
    for (let i = 0; i < 2000; i++) {
      s.step(0.002)
      assert.ok(s.f.travel >= 0 && s.f.travel <= p.ft && s.r.travel >= 0 && s.r.travel <= p.rt, name)
      assert.ok(Number.isFinite(s.trail) && Number.isFinite(s.height) && Math.abs(s.height) < 1700, name)
    }
  }
})
test('braking steepens rake and shifts load forward, drive does the reverse', () => {
  const base = ride(),
    brake = ride({ front: 40 }),
    drive = ride({ gas: 40 })
  for (const k of ['rake', 'trail', 'wheelbase']) {
    assert.ok(brake[k] < base[k] && drive[k] > base[k], k)
  }
  for (const k of ['travel', 'normal']) {
    assert.ok(brake.f[k] > base.f[k] && drive.f[k] < base.f[k])
    assert.ok(brake.r[k] < base.r[k] && drive.r[k] > base.r[k])
  }
})
test('wheel extension stays bounded at full brake and returns to equilibrium', () => {
  const s = ride({ front: 100 })
  assert.ok(Math.abs(s.r.y - s.p.rr) < 15)
  s.p.front = 0
  run(s, 3)
  assert.ok(Math.abs(s.r.travel - ride({ hold: true }).r.travel) < 0.01)
})
test('lean raises suspension load and speed determines turn radius', () => {
  const straight = ride(),
    a = ride({ lean: 45, hold: true }),
    b = ride({ lean: -45, speed: 160, hold: true })
  assert.ok(Math.abs(a.lateral - 1) < 0.01 && Math.abs(b.lateral + 1) < 0.01)
  assert.ok(Math.abs(b.radius / a.radius - 4) < 0.01)
  assert.ok(a.f.travel > straight.f.travel && a.r.travel > straight.r.travel)
  const wet = ride({ lean: 45, front: 50, road: 1 })
  assert.ok(wet.f.use > 1 && wet.lateral < a.lateral)
  for (const w of [wet.f, wet.r]) assert.ok(Math.hypot(w.fx, w.fy) <= w.limit + 1e-8)
})
test('spring rate, preload and rider mass alter sag', () => {
  const base = ride()
  assert.ok(ride({ fk: 22 }).f.travel < base.f.travel)
  assert.ok(ride({ rp: 30 }).r.travel < base.r.travel)
  assert.ok(ride({ rider: 100 }).r.travel > base.r.travel)
})
for (const e of ['f', 'r'])
  test(e + ' compression and rebound act on the corresponding stroke', () => {
    function trace(setting, amount) {
      const sim = ride({ [e + setting]: amount })
      sim.bump()
      return Array.from({ length: 600 }, () => {
        sim.step(0.002)
        return sim[e].travel
      })
    }
    assert.ok(Math.max(...trace('c', 10)) > Math.max(...trace('c', 110)))
    assert.ok(Math.min(...trace('b', 10)) < Math.min(...trace('b', 110)))
  })

test('light hubs with high damping stay stable on corrugations at lean', () => {
  for (const name in bikes) {
    const p = preset(name),
      s = new Dynamics(p)
    Object.assign(p, {
      kg: 350,
      rider: 140,
      fu: 6,
      ru: 6,
      fc: 120,
      rb: 120,
      fhb: 120,
      fhi: 120,
      rhb: 120,
      rhi: 120,
      fk: 45,
      rk: 45,
      fprog: 60,
      rprog: 60,
      rising: 30,
      ratio: 1.8,
      bias: 65,
      road: 4,
      lean: 60,
      gas: 15,
    })
    s.bump()
    for (let i = 0; i < 800; i++) {
      s.step(0.002)
      assert.ok(Math.abs(s.height) < 3000, name)
      assert.ok(s.f.normal >= 0 && s.r.normal >= 0, name)
    }
  }
})

test('steady brake dive alone does not count as packing', () => {
  const s = ride({ front: 55, hold: true })
  assert.ok(s.f.travel > s.f.initialSag + 15)
  assert.equal(s.f.packing, 0)
})
