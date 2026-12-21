import test from 'node:test'
import assert from 'node:assert/strict'
import { Dynamics, airDrag, bikes, calibrate, damping, preset, sag, spring, stroke, topSpeed } from '../src/physics.js'
import { HZ, Player, affectsRun, plan, record } from '../src/playback.js'

const setup = (changes = {}) => ({ ...preset('Supersport'), ...changes })
function ride(changes) {
  const bike = new Dynamics(setup(changes))
  for (let i = 0; i < 500; i++) bike.step(0.002)
  return bike
}

test('preload calibration achieves rider sag to within one preload increment', () => {
  const p = setup({ rider: 95, fprog: 20, rising: 25 })
  for (const end of ['f', 'r']) {
    const target = 35
    p[end + 'p'] = calibrate(p, end, target)
    assert.ok(Math.abs(sag(p, end) - target) < 1)
    assert.ok(sag(p, end, 0) < sag(p, end))
    assert.equal(calibrate(p, end, p[end + 't']), 0)
  }
  const bike = new Dynamics(p)
  for (const wheel of [bike.f, bike.r]) assert.ok(Math.abs(wheel.travel - 35) < 1)
})

test('high-speed adjusters control only the fast part of their stroke', () => {
  const p = setup()
  for (const end of ['f', 'r']) {
    const compression = setup({ [end + 'hi']: 90 })
    const rebound = setup({ [end + 'hb']: 90 })
    for (const speed of [-50, 50]) {
      assert.equal(damping(compression, end, speed), damping(p, end, speed))
      assert.equal(damping(rebound, end, speed), damping(p, end, speed))
    }
    assert.ok(damping(compression, end, 600) > damping(p, end, 600))
    assert.equal(damping(compression, end, -600), damping(p, end, -600))
    assert.ok(damping(rebound, end, -600) < damping(p, end, -600))
    assert.equal(damping(rebound, end, 600), damping(p, end, 600))
  }
})

test('progression, fork air gap and linkage change end-stroke forces and shock travel', () => {
  const p = setup()
  for (const end of ['f', 'r']) {
    const progressive = setup({ [end + 'prog']: 35 })
    assert.equal(spring(progressive, end, 0), spring(p, end, 0))
    assert.ok(spring(progressive, end, 100) > spring(p, end, 100))
  }
  assert.ok(spring(setup({ oil: 85 }), 'f', 100) > spring(p, 'f', 100))
  assert.ok(stroke(setup({ ratio: 3 }), 'r', 100) < stroke(p, 'r', 100))
  assert.ok(stroke(setup({ rising: 25 }), 'r', 100) > stroke(p, 'r', 100))
  const short = record(setup({ stroke: 30, bump: 75 }), 'bump')
  assert.ok(short.some((s) => s.r.bottom && Math.abs(s.r.stroke - 30) < 1e-6))
  assert.ok(short.every((s) => s.r.stroke <= 30 + 1e-6))
})

test('gear, engine braking and independent brake controls affect speed and wheel slip', () => {
  const coast = ride()
  const drive = ride({ gas: 40 })
  const low = ride({ gas: 40, gear: 1 })
  const engine = ride({ engine: 80 })
  const front = ride({ front: 40 })
  const rear = ride({ rear: 30 })
  assert.ok(low.speed > drive.speed && drive.speed > coast.speed)
  assert.ok(low.chain > drive.chain && drive.chain > 0 && drive.r.slip > 0)
  assert.ok(engine.speed < coast.speed && engine.chain < 0 && engine.r.slip < 0)
  assert.ok(front.speed < coast.speed && front.f.slip < 0)
  assert.ok(rear.speed < coast.speed && rear.r.slip < 0)
  assert.equal(ride({ gas: 40, hold: true }).speed, 80 / 3.6)
  assert.ok(coast.speed < 80 / 3.6)
})

test('drag slows a coasting bike with speed squared and shifts load rearward', () => {
  const p = preset('Supersport')
  assert.ok(Math.abs(airDrag(p, 60) / airDrag(p, 30) - 4) < 1e-9)
  assert.ok(airDrag({ ...p, tuck: 100 }, 50) < airDrag(p, 50))
  const loss = (changes) => (changes.speed ?? 80) / 3.6 - ride(changes).speed
  const upright = loss({ speed: 200 })
  assert.ok(upright > 3 * loss({ speed: 100 }))
  assert.ok(loss({ speed: 200, tuck: 100 }) < upright)
  // A larger drag area lightens the front at the same speed.
  const front = (cda) => {
    const bike = new Dynamics(setup({ speed: 200, cda }))
    for (let i = 0; i < 100; i++) bike.step(0.002)
    return bike.f.normal
  }
  assert.ok(front(0.8) < front(0.3))
  const stopped = ride({ speed: 0 })
  assert.equal(stopped.speed, 0)
  assert.equal(stopped.drag, 0)
})

test('a parked bike has no grip demand with the brake held', () => {
  for (const s of record(setup(), 'panic').filter((s) => s.speed === 0)) assert.ok(s.f.use === 0 && s.r.use === 0)
})

test('top speed is where full throttle balances drag', () => {
  // Rated sixth-gear speeds stay within reach in a full tuck.
  const rated = { Supersport: 310, 'Naked sport': 250, Cruiser: 185 }
  for (const name in rated) {
    const p = { ...preset(name), tuck: 100, gear: 6 }
    const top = topSpeed(p, 0.56) * 3.6
    assert.ok(Math.abs(top - rated[name]) < 0.04 * rated[name], name)
    assert.ok(topSpeed({ ...p, cda: 0.9 }, 0.56) * 3.6 < top)
  }
  for (const name in bikes) {
    const p = { ...preset(name), gas: 100, gear: 6, tuck: 100 }
    const top = topSpeed(p, 0.56)
    // Approaching from either side closes in on the same speed.
    for (const offset of [-3, 3]) {
      const bike = new Dynamics({ ...p, speed: (top + offset) * 3.6 })
      for (let i = 0; i < 2500; i++) bike.step(0.002)
      assert.ok(Math.abs(bike.speed - top) < Math.abs(offset), name)
    }
  }
})

test('corner runs begin at the advertised speed', () => {
  for (const [course, speed] of [
    ['corner', 95],
    ['curbs', 110],
  ])
    assert.ok(Math.abs(record(setup(), course)[0].speed * 3.6 - speed) < 0.01, course)
})

test('steering inputs produce mirrored paths and rider position affects load transfer', () => {
  const left = ride({ steer: -1 })
  const right = ride({ steer: 1 })
  assert.ok(right.yaw > 0 && right.north > 0 && right.lateral > 0)
  for (const key of ['yaw', 'north', 'lateral']) {
    assert.ok(Math.abs(left[key] + right[key]) < 1e-6, key)
  }
  assert.ok(ride({ lean: 20, hang: 100 }).lateral > ride({ lean: 20 }).lateral)
  assert.ok(ride({ front: 40, tuck: 100 }).f.normal < ride({ front: 40 }).f.normal)
  assert.ok(ride({ gas: 40, pivot: 350 }).r.travel > ride({ gas: 40 }).r.travel)
})

test('cold tires lose braking grip and slip heats and pressurizes the tire', () => {
  const cold = ride({ front: 100, ftemp: 10 })
  const warm = ride({ front: 100, ftemp: 65 })
  assert.ok(cold.speed > warm.speed)
  assert.ok(cold.f.temperature > ride({ ftemp: 10 }).f.temperature)
  assert.ok(cold.f.pressure > cold.p.fbar)
  const nominal = ride()
  for (const end of ['f', 'r']) {
    const soft = ride({ [end + 'bar']: 1.6 })[end]
    const firm = ride({ [end + 'bar']: 3 })[end]
    assert.ok(soft.patch > firm.patch && soft.width > firm.width)
    assert.ok(soft.limit < nominal[end].limit)
  }
})

test('emergency run overrides live controls, tapers rear pressure and stops without reversing', () => {
  const p = setup({ gas: 60, steer: 2, hold: true })
  const frames = record(p, 'panic')
  const early = frames[Math.round(0.4 * HZ)]
  const late = frames[HZ]
  assert.equal(early.p.gas, 0)
  assert.equal(early.p.steer, 0)
  assert.ok(early.p.rear > 0 && late.p.rear === 0)
  assert.ok(late.p.front > early.p.front && late.f.travel > early.f.travel)
  assert.ok(frames.every((s) => s.speed >= 0))
  assert.equal(frames.at(-1).speed, 0)
  // Once stopped, the fork extends to its resting height even with the brake on.
  assert.ok(Math.abs(frames.at(-1).f.travel - sag(p, 'f')) < 1)
  assert.deepEqual(p, setup({ gas: 60, steer: 2, hold: true }))
})

test('trail braking releases the front into lean and corner exit accelerates upright', () => {
  const trail = record(setup(), 'trail')
  const turn = trail[2 * HZ]
  assert.ok(trail[HZ].p.front > turn.p.front && turn.p.front > 0)
  assert.ok(turn.lean > 0 && turn.lean < trail.at(-1).lean)
  assert.equal(trail.at(-1).p.front, 0)
  assert.ok(trail.at(-1).lateral > 0.8)
  const exit = record(setup(), 'exit')
  assert.ok(exit[0].lean > 40 && Math.abs(exit.at(-1).lean) < 1)
  assert.ok(exit[0].p.gas < exit[HZ].p.gas && exit[HZ].p.gas < exit.at(-1).p.gas)
  assert.ok(exit.at(-1).speed > exit[0].speed && exit.at(-1).r.slip > 0)
})

test('the mid-corner bump unloads a tire at lean, rough courses repeatedly break contact', () => {
  const corner = record(setup(), 'corner')
  assert.ok(corner.some((s) => s.lean > 35 && s.f.normal === 0))
  for (const id of ['curbs', 'rocks', 'wash']) {
    const frames = record(preset(id === 'curbs' ? 'Supersport' : 'Motocross'), id)
    const landings = frames.filter((s, i) => i && frames[i - 1].f.normal === 0 && s.f.normal > 0)
    assert.ok(landings.length > 3, id)
    assert.ok(
      frames.some((s) => s.f.road > 20 && s.r.road !== s.f.road),
      id,
    )
  }
})

test('the jump includes free flight, landing compression and recovery', () => {
  const frames = record(preset('Motocross'), 'jump')
  const flight = frames.filter((s) => s.f.normal === 0 && s.r.normal === 0)
  assert.ok(flight.length > HZ / 5)
  assert.ok(flight.every((s) => s.f.fx === 0 && s.r.fx === 0 && s.f.fy === 0 && s.r.fy === 0))
  assert.ok(
    frames.some((s) => s.time > flight[0].time && s.f.normal > 0 && s.f.travel > 2 * frames[0].f.travel),
  )
  assert.ok(frames.at(-1).f.normal > 0 && frames.at(-1).r.normal > 0)
})

test('wheelie and stoppie lift opposite wheels and regain contact', () => {
  const launch = record(setup(), 'launch')
  const endo = record(setup(), 'endo')
  assert.ok(launch.some((s) => s.shift < 0 && s.pitch > 0 && s.f.normal === 0 && s.r.normal > 0))
  assert.ok(endo.some((s) => s.shift > 0 && s.pitch < 0 && s.r.normal === 0 && s.f.normal > 0))
  assert.ok(launch.at(-1).f.normal > 0 && endo.at(-1).r.normal > 0)
})

test('A/B bump playback keeps different wheelbases synchronized through the longer run', () => {
  const a = { ...preset('Cruiser'), speed: 8 }
  const b = setup({ speed: 8 })
  const player = new Player(a, b)
  const longer = record(a, 'bump').length
  for (const [first, second] of [
    [a, b],
    [b, a],
  ]) {
    player.run(first, second, 'bump')
    assert.ok(player.last >= longer - 1)
    player.seek(player.last)
    assert.ok(player.b)
    assert.equal(player.a.time, player.b.time)
    for (const track of player.tracks) {
      const firstContact = (end) => track.findIndex((s) => s[end].road > 0)
      assert.ok(firstContact('f') > 0 && firstContact('r') > firstContact('f'))
    }
  }
})

test('seeking pauses both setups, replay starts on a clean clock, rerunning preserves history', () => {
  const a = setup()
  const b = setup({ fhi: 90 })
  const player = new Player(a, b)
  player.run(a, b, 'bump')
  const original = player.tracks[0]
  const peak = (track) => Math.max(...track.map((s) => s.f.travel))
  assert.ok(peak(original) > peak(player.tracks[1]))
  player.rate = 0.5
  player.tick(0.2)
  assert.equal(player.position, HZ / 10)
  assert.equal(player.a.time, player.b.time)
  player.seek(3.8)
  player.tick(1)
  assert.equal(player.position, 4)
  assert.equal(player.a, original[4])
  assert.equal(player.b, player.tracks[1][4])
  player.seek(-2)
  assert.equal(player.position, 0)
  player.rate = 1
  player.play()
  player.tick((player.last + 0.75) / HZ)
  assert.ok(player.finished && player.paused)
  player.play()
  player.tick(0.5 / HZ)
  assert.equal(player.position, 0)
  player.tick(0.5 / HZ)
  assert.equal(player.a, original[1])
  player.run(a, null, 'bump')
  assert.deepEqual(player.previous, original)
  assert.deepEqual(player.tracks[0], original)
  assert.equal(player.b, null)
  player.run(a, null, 'corner')
  assert.equal(player.previous, null)
})

test('live review reuses saved states before resuming the two independent motors', () => {
  const a = setup()
  const player = new Player(a, setup({ gas: 30 }))
  player.tick(0.5)
  const tip = player.a
  const length = player.last
  assert.ok(player.b.speed > tip.speed)
  a.front = 40
  player.seek(0)
  player.play()
  player.tick(0.5)
  assert.equal(player.a, tip)
  assert.equal(tip.p.front, 0)
  assert.equal(player.last, length)
  player.tick(0.5)
  assert.equal(player.a.p.front, 40)
  assert.ok(player.a.speed < tip.speed)
  assert.equal(player.a.time, player.b.time)
})

test('recordings made elsewhere load like a direct run and keep their settings', () => {
  const a = setup()
  const direct = new Player(a, null)
  direct.run(a, null, 'counter')
  const player = new Player(a, null)
  const jobs = plan(a, null, 'counter')
  a.fk = 30 // later edits must not reach the planned run
  // Workers return structured clones.
  player.load(jobs, structuredClone(jobs.map((job) => record(job.settings, job.course, job.duration))))
  assert.deepEqual(player.tracks, direct.tracks)
  assert.equal(player.settings[0].fk, preset('Supersport').fk)
  assert.ok(affectsRun('panic', 'fk') && affectsRun('panic', 'road') && affectsRun('bump', 'speed'))
  assert.ok(!affectsRun('panic', 'front') && !affectsRun('bump', 'hold'))
})
