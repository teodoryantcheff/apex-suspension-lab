import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preset, bikes } from '../src/physics.js'
import { record } from '../src/playback.js'
import { demos, lift, peakIndex, visualPose } from '../src/motion.js'

test('steering magnification follows the recorded sign without changing telemetry', () => {
  for (const id of ['counter', 'wobble']) {
    const frames = record(preset('Supersport'), id)
    const frame = frames[peakIndex(frames, demos[id])]
    const actual = frame.steer
    assert.ok((Math.abs(actual) * 180) / Math.PI > 0.9)
    assert.equal(visualPose(frame, true).steer, actual * 10)
    assert.equal(visualPose(frame, false), frame)
    assert.equal(frame.steer, actual)
    assert.equal(visualPose({ ...frame, course: '' }, true).steer, actual)
    assert.ok(frames.some((s) => s.steer > 0) && frames.some((s) => s.steer < 0))
  }
})
test('demonstrations visibly lift the light end, leave support and return to contact', () => {
  for (const id of ['launch', 'endo']) {
    const frames = record(preset('Supersport'), id)
    const { end } = demos[id]
    const peak = frames[peakIndex(frames, demos[id])]
    assert.ok(lift(peak, end) > 250)
    assert.ok(peak[end === 'f' ? 'r' : 'f'].normal > 0)
    assert.ok(peak[end].normal === 0)
    assert.equal(lift(frames.at(-1), end), 0)
  }
})
test('event shortcuts stay in range for every preset and preserve finite poses', () => {
  for (const name in bikes)
    for (const [id, demo] of Object.entries(demos)) {
      const frames = record(preset(name), id)
      const index = peakIndex(frames, demo)
      assert.ok(index >= 0 && index < frames.length)
      assert.ok(frames.every((s) => Number.isFinite(s.pitch) && Number.isFinite(visualPose(s, true).steer)))
    }
})

test('a grounded cruiser highlights the lowest wheel load instead of frame zero', () => {
  for (const id of ['launch', 'endo']) {
    const frames = record(preset('Cruiser'), id)
    const { end } = demos[id]
    const peak = frames[peakIndex(frames, demos[id])]
    assert.equal(lift(peak, end), 0)
    assert.ok(peak[end].normal < frames[0][end].normal)
    assert.equal(peak[end].normal, Math.min(...frames.map((s) => s[end].normal)))
  }
})
