// Finds room for the labels drawn over the picture. A label stays where it is
// wanted when that spot is free. Otherwise it moves to the nearest free one, so
// it never sits under a panel or on top of another label.
const STEP = 8,
  REACH = 320
const offsets = []
for (let x = -REACH; x <= REACH; x += STEP)
  for (let y = -REACH; y <= REACH; y += STEP) if (Math.hypot(x, y) <= REACH) offsets.push([x, y])
// Sideways moves read a little better than vertical ones.
offsets.sort((a, b) => Math.hypot(a[0], a[1] * 1.1) - Math.hypot(b[0], b[1] * 1.1))

const covered = (a, b) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

// `bounds` and `covers` are { left, top, right, bottom } in the coordinates of the
// picture. `memory` keeps a moved label in place while the bike moves under it.
export function labelRoom(bounds, covers = [], memory = new Map()) {
  const taken = [...covers]
  // Something drawn at a fixed place that labels should leave alone.
  place.keep = (box) => taken.push(box)
  // Takes the top left corner of a label and its size. Returns where to put it, with
  // `full` when no place is free.
  function place(id, x, y, width, height, gap = 4) {
    const at = ([dx, dy]) => {
      // A label larger than the picture keeps its left edge visible.
      const left = Math.max(bounds.left, Math.min(bounds.right - width, x + dx))
      const top = Math.max(bounds.top, Math.min(bounds.bottom - height, y + dy))
      return { left, top, right: left + width, bottom: top + height }
    }
    const hidden = (box) => {
      const roomy = { left: box.left - gap, top: box.top - gap, right: box.right + gap, bottom: box.bottom + gap }
      return taken.reduce((sum, other) => sum + covered(roomy, other), 0)
    }
    let best = null
    for (const offset of offsets) {
      const box = at(offset)
      const area = hidden(box)
      if (!best || area < best.area) best = { box, area, offset }
      if (!area) break
    }
    // Large items may have to go anywhere there is room.
    for (let top = bounds.top; best.area && top <= bounds.bottom - height; top += 2 * STEP)
      for (let left = bounds.left; best.area && left <= bounds.right - width; left += 2 * STEP) {
        const offset = [left - x, top - y]
        const area = hidden(at(offset))
        if (area < best.area) best = { box: at(offset), area, offset }
      }
    const before = memory.get(id)
    if (before && !best.area) {
      const box = at(before)
      const far = Math.hypot(...before) - Math.hypot(...best.offset)
      if (far < 40 && !hidden(box)) best = { box, area: 0, offset: before }
    }
    memory.set(id, best.offset)
    taken.push(best.box)
    return { x: best.box.left, y: best.box.top, full: best.area > 0, moved: Math.hypot(best.box.left - x, best.box.top - y) }
  }
  return place
}
