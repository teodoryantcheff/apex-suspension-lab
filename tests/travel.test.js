import test from 'node:test'
import assert from 'node:assert/strict'
import { preset, sag } from '../src/physics.js'
import { record } from '../src/playback.js'
import { results } from '../src/results.js'
import { travelState, travelPast, usable, shiftText, stopText } from '../src/travel.js'

test('braking dives the fork, lifts the rear and shows the direction of travel', () => {
  const p = preset('Naked sport')
  const frames = record(p, 'panic')
  const rest = travelState(frames[0], 'f')
  assert.equal(rest.mode, 'Steady')
  assert.equal(shiftText('f', rest.shift), 'At sag')
  const deepest = frames.reduce((a, b) => (b.f.travel > a.f.travel ? b : a))
  const now = travelState(deepest, 'f')
  assert.match(shiftText('f', now.shift), /^Dive \d+ mm$/)
  assert.ok(Math.abs(now.shift - (deepest.f.travel - sag(p, 'f'))) < 1e-9)
  assert.ok(Math.abs(now.travel + now.left - p.ft) < 1e-9)
  // The card and the result table state the same share of the travel.
  const row = results('panic', [frames]).find((r) => r.label === 'Peak front travel used')
  assert.equal(row.cells[0], Math.round(now.used * 100) + '%')
  assert.ok(frames.some((s) => travelState(s, 'f').mode === 'Compression'))
  assert.ok(frames.some((s) => travelState(s, 'f').mode === 'Rebound'))
  // The rear hangs at full extension, where it has nowhere left to move.
  const light = frames.find((s) => s.r.top)
  const rear = travelState(light, 'r')
  assert.equal(rear.mode, 'Steady')
  assert.equal(stopText(rear), 'Topped out')
  assert.match(shiftText('r', rear.shift), /^Rise \d+ mm$/)
})

test('acceleration squats the rear', () => {
  const frames = record(preset('Naked sport'), 'launch')
  const most = Math.max(...frames.map((s) => travelState(s, 'r').shift))
  assert.match(shiftText('r', most), /^Squat \d+ mm$/)
})

test('bottoming is shown while it lasts and remembered afterwards', () => {
  const frames = record(preset('Naked sport'), 'jump')
  const hit = frames.findIndex((s) => s.f.bottom)
  assert.ok(hit > 0)
  assert.equal(travelPast(frames, hit - 1, 'f').hit, -1)
  assert.equal(stopText(travelState(frames[hit], 'f')), 'Bottomed out')
  assert.equal(Math.round(100 * travelState(frames[hit], 'f').used), 100)
  assert.equal(travelPast(frames, frames.length - 1, 'f').hit, hit)
  assert.equal(travelPast(frames, frames.length - 1, 'f').peak, Math.max(...frames.map((s) => s.f.travel)))
  // A live ride forgets it after three seconds.
  const later = [...frames, ...Array(301).fill(frames.at(-1))]
  assert.equal(travelPast(later, later.length - 1, 'f', true).hit, -1)
})

test('a short shock stroke limits the usable travel', () => {
  const p = preset('Naked sport')
  assert.equal(usable(p, 'r'), p.rt)
  const short = { ...p, stroke: 40 }
  assert.ok(usable(short, 'r') < 0.8 * p.rt)
  const frames = record(short, 'jump')
  const bottomed = frames.find((s) => s.r.bottom)
  // Out of stroke means all of the travel is used, whatever the nominal figure.
  assert.equal(Math.round(100 * travelState(bottomed, 'r').used), 100)
  assert.equal(results('jump', [frames]).find((r) => r.label === 'Peak rear travel used').cells[0], '100%')
})
