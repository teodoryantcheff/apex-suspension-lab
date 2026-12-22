import test from 'node:test'
import assert from 'node:assert/strict'
import { labelRoom } from '../src/labels.js'
import { focus, overlays } from '../src/focus.js'
import { parts, sections } from '../src/parts.js'
import { scenarios } from '../src/runs.js'
import { lessons } from '../src/lessons.js'

const bounds = { left: 0, top: 0, right: 800, bottom: 500 }
const box = (p, w, h) => ({ left: p.x, top: p.y, right: p.x + w, bottom: p.y + h })
const touch = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

test('a label stays where it is wanted when there is room', () => {
  const { x, y, moved } = labelRoom(bounds)('a', 300, 200, 80, 24)
  assert.deepEqual([x, y, moved], [300, 200, 0])
})
test('labels keep clear of panels, of each other and of the edges', () => {
  const panel = { left: 280, top: 150, right: 480, bottom: 300 }
  const place = labelRoom(bounds, [panel])
  const placed = []
  for (let i = 0; i < 12; i++) {
    const next = box(place('l' + i, 340, 210, 90, 24), 90, 24)
    assert.ok(!touch(next, panel))
    for (const other of placed) assert.ok(!touch(next, other))
    placed.push(next)
  }
  const corner = box(place('edge', 790, -30, 90, 24), 90, 24)
  assert.ok(corner.right <= 800 && corner.top >= 0)
})
test('a moved label does not flip between two equal spots', () => {
  const memory = new Map()
  const spots = [0, 2, -2, 1, -1].map((shift) => {
    const panel = { left: 300, top: 190 + shift, right: 400, bottom: 230 + shift }
    return labelRoom(bounds, [panel], memory)('a', 310, 198, 80, 24).y
  })
  assert.ok(Math.max(...spots) - Math.min(...spots) < 24)
})

test('every screen, part, section, test and lesson names real overlays', () => {
  const views = [
    { screen: 'ride' },
    ...Object.entries(parts).flatMap(([part, { tabs }]) => tabs.map((_, group) => ({ screen: 'part', part, group }))),
    ...Object.keys(sections).map((section) => ({ screen: 'bench', section })),
    ...Object.keys(scenarios).flatMap((course) => ['result', 'compare'].map((screen) => ({ screen, course }))),
  ]
  for (const view of views)
    for (const name of focus(view).layers) assert.ok(overlays.includes(name), `${name} in ${JSON.stringify(view)}`)
  for (const { title, layers } of lessons) for (const name of layers) assert.ok(overlays.includes(name), `${name} in ${title}`)
  // Both ends of the suspension are on screen wherever it is the subject.
  for (const course of ['bump', 'panic', 'trail', 'jump', 'wash'])
    assert.ok(focus({ screen: 'result', course }).layers.includes('Suspension'))
})
