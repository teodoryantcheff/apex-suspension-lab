import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Dynamics, preset, bikes } from '../src/physics.js'
import { record } from '../src/playback.js'

const run = (id, changes = {}) => record({ ...preset('Supersport'), ...changes }, id)

test('a right lean starts with opposite steering, then turns in and settles', () => {
  const frames = run('counter')
  const counter = frames.find((s) => s.steer < -0.002)
  assert.ok(counter && counter.barTorque < 0)
  assert.ok(frames.some((s) => s.lean > 10 && s.riderLean < s.lean - 2))
  const end = frames.at(-1)
  assert.ok(end.steer > 0 && end.lateral > 0 && end.yaw > 0)
  assert.ok(Math.abs(end.riderLean - end.lean) < 0.1)
})

test('torque-only control couples the steering assembly to both roll and tire forces', () => {
  for (const name in bikes) {
    const s = new Dynamics({ ...preset(name), manual: true, lean: 35 })
    for (let i = 0; i < 100; i++) s.step(0.002)
    assert.equal(s.steer, 0)
    assert.equal(s.lean, 0)
    s.p.barTorque = 16
    for (let i = 0; i < 12; i++) s.step(0.002)
    assert.ok(s.steer > 0 && s.lean < 0, name)
    assert.ok(s.alignTorque < 0 && s.gyroTorque < 0, name)
  }
})

test('steering damper reduces ring-down and headstock compliance changes deflection', () => {
  const energy = (damper) =>
    run('wobble', { damper })
      .filter((s) => s.time > 0.35)
      .reduce((sum, s) => sum + s.steerRate ** 2, 0)
  assert.ok(energy(0) > energy(13))
  const twist = (rigidity) => Math.max(...run('counter', { rigidity }).map((s) => Math.abs(s.flex)))
  assert.ok(twist(40) > twist(180))
})

test('pitch assist trims front brake or drive and can be disabled for rollover', () => {
  for (const id of ['endo', 'launch']) {
    const normal = run(id)
    assert.ok(normal.some((s) => s[id === 'endo' ? 'brakeCut' : 'driveCut'] > 0))
    assert.ok(normal.every((s) => !s.crash))
    const unassisted = run(id, { crashes: true })
    assert.ok(unassisted.every((s) => s.brakeCut === 0 && s.driveCut === 0))
    assert.equal(unassisted.at(-1).crash, 'Rollover')
  }
})

test('front grip loss and rapid rear grip recovery produce opposite falls', () => {
  for (const [id, label, side] of [
    ['slide', 'High-side', -1],
    ['tuck', 'Low-side', 1],
  ]) {
    const frames = run(id)
    const hit = frames.find((s) => s.crash)
    assert.equal(hit.crash, label)
    const final = frames.at(-1)
    assert.ok(final.lean * side > 60 && final.speed < hit.speed)
    assert.ok(final.crashAge > hit.crashAge)
    assert.equal(final.f.normal + final.r.normal, 0)
    assert.equal(frames[0].crash, '')
  }
})

test('rotor temperature tracks brake work and cools after release', () => {
  const s = new Dynamics({ ...preset('Supersport'), speed: 120, hold: true, engine: 70 })
  const advance = () => {
    for (let i = 0; i < 500; i++) s.step(0.002)
  }
  advance()
  assert.equal(s.f.discTemp, 24)
  assert.equal(s.r.discTemp, 24)
  s.p.front = 40
  advance()
  const hot = s.f.discTemp
  assert.ok(hot > 24)
  assert.ok(s.f.caliperTemp > 24 && s.f.caliperTemp < hot)
  assert.equal(s.r.caliperTemp,24)
  assert.equal(s.r.discTemp, 24)
  s.p.front = 0
  s.p.rear = 25
  advance()
  assert.ok(s.f.discTemp < hot && s.f.discTemp > 24)
  assert.ok(s.r.discTemp > 24)
})
