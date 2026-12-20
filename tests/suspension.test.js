import test from 'node:test'
import assert from 'node:assert/strict'
import { bikes, preset, damping, stroke, spring } from '../src/physics.js'
import { mechanical, rearGeometry, rearLimit, rearRatio, rearStroke } from '../src/suspension.js'
import { record } from '../src/playback.js'

function damper(p, e, x, v, seconds = 0.002, previous) {
  const w = { damping: damping(p, e, v, x), hydraulics: previous }
  return mechanical(p, e, x, v, seconds, w)
}
test('swingarm radius and eye distances stay constrained through the whole stroke', () => {
  for (const name in bikes) {
    const p = preset(name),
      start = rearGeometry(p, 0)
    const eye = (g) => Math.hypot(g.topX - g.bottomX, g.topY - g.bottomY)
    const arm = (g, x) => Math.hypot(g.pivotX + p.base / 2 - g.axleX, g.pivotY - p.rr + 0.26 * p.rt - x)
    assert.equal(start.shock, 0)
    assert.ok(Math.abs(start.ratio - p.ratio) < 1e-8)
    for (let i = 1; i <= 30; i++) {
      const x = (i / 30) * rearLimit(p),
        g = rearGeometry(p, x)
      assert.ok(Math.abs(arm(g, x) - arm(start, 0)) < 1e-7, name)
      assert.ok(Math.abs(eye(start) - eye(g) - stroke(p, 'r', x)) < 1e-7, name)
      const rate = (rearStroke(p, x + 0.001) - rearStroke(p, x - 0.001)) / 0.002
      assert.ok(Math.abs(1 / rate - rearRatio(p, x)) < 1e-7, name)
      assert.ok(g.shock <= p.stroke + 0.0001, name)
    }
  }
})

test('mount, rising rate and chain tangent change the mechanical advantage', () => {
  const p = preset('Enduro')
  const baseline = rearGeometry(p, 215)
  p.mount += 40
  assert.notEqual(rearGeometry(p, 215).ratio, baseline.ratio)
  p.rising = 25
  assert.ok(rearGeometry(p, 215).ratio < baseline.ratio)
  p.sprocket += 40
  assert.ok(rearGeometry(p, 215).antiSquat < baseline.antiSquat)
  p.stroke = 68
  assert.ok(Math.abs(rearStroke(p, rearLimit(p)) - 68) < 1e-6)
})

test('oil flow, stiction and shim forces oppose motion in either direction', () => {
  for (const e of ['f', 'r']) {
    const p = preset('Naked sport')
    for (const v of [-350, 350]) {
      const normal = damper(p, e, 50, v)
      const stiff = damper({ ...p, [e + 'shim']: 150 }, e, 50, v)
      const cold = damper({ ...p, [e + 'startOil']: 15 }, e, 50, v)
      const hot = damper({ ...p, [e + 'startOil']: 115 }, e, 50, v)
      assert.ok(v * normal.friction > 0 && v * normal.flow > 0)
      assert.ok((stiff.force - normal.force) * v > 0)
      assert.ok((cold.force - hot.force) * v > 0)
      assert.ok(cold.viscosity > hot.viscosity)
    }
    const staticState = damper(p, e, 50, 0)
    assert.equal(staticState.force, 0)
    assert.equal(staticState.flow, 0)
  }
})

test('shaft displacement pressurizes the reservoir and the bump stops act only near full compression', () => {
  const p = preset('Supersport')
  for (const e of ['f', 'r']) {
    const extension = damper(p, e, 0, 500)
    const deep = damper(p, e, p[e + 't'], 500)
    assert.ok(deep.fill > extension.fill && deep.gas > extension.gas)
    assert.equal(extension.buffer, 0)
    assert.ok(deep.buffer > 0)
    const returning = damper(p, e, p[e + 't'], -500)
    if (e === 'f') assert.equal(returning.buffer, 0)
    else assert.equal(returning.buffer, deep.buffer)
  }
  assert.ok(spring({ ...p, rcharge: 15 }, 'r', 50) > spring(p, 'r', 50))
})

test('aeration reduces damping, dissipated energy heats the oil and bubbles recover at rest', () => {
  const p = { ...preset('Adventure'), rcharge: 0 }
  const first = damper(p, 'r', 50, -1500)
  let h = first
  for (let i = 0; i < 200; i++) h = damper(p, 'r', 50, -1500, 0.002, h)
  assert.ok(h.cavitation > first.cavitation)
  assert.ok(h.heat > first.heat)
  assert.ok(h.dampingCorrection > first.dampingCorrection)
  const idle = damper(p, 'r', 50, 0, 1, h)
  assert.ok(idle.cavitation < h.cavitation * 0.01)
  assert.ok(idle.heat < h.heat)
})

test('recorded hydraulic snapshots retain their own pressure and geometry', () => {
  const frames = record(preset('Enduro'), 'rocks')
  const a = frames[0].r.hydraulics,
    b = frames[1].r.hydraulics
  assert.notEqual(a, b)
  assert.notEqual(a.geometry, b.geometry)
  assert.ok(frames.some((s) => s.r.hydraulics.pressure > a.pressure + 1))
  assert.ok(frames.some((s) => s.f.hydraulics.flow < 0))
})
