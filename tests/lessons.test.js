import test from 'node:test'
import assert from 'node:assert/strict'
import { lessons, checkpoints } from '../src/lessons.js'
import { preset } from '../src/physics.js'
import { record } from '../src/playback.js'

for (const l of lessons) {
  test(l.title + ' compares distinct responses on a shared lesson timeline', () => {
    const [a, b] = l.choices.map(([, p]) => record({ ...preset(l.bike || 'Supersport'), ...p }, l.course))
    assert.equal(a.length, b.length)
    for (const frames of [a, b]) {
      const steps = checkpoints(l, frames)
      assert.ok(
        steps[0].index < steps[1].index && steps[1].index < steps[2].index && steps[2].index < frames.length,
      )
      for (const [, , read] of l.metrics) assert.ok(frames.every((s) => Number.isFinite(read(s))))
    }
    assert.ok(l.metrics.some(([, , read]) => a.some((s, i) => Math.abs(read(s) - read(b[i])) > 0.01)))
    if (l.course === 'slide') {
      assert.equal(a.at(-1).crash, 'Low-side')
      assert.equal(b.at(-1).crash, 'High-side')
    }
    if (l.course === 'jump') {
      assert.ok(a.some((s) => s.f.bottom))
      assert.ok(!b.some((s) => s.f.bottom))
    }
  })
}
