import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Articulated, helmeted rider in racing leathers. All lengths in mm, built in
// the bike frame's local axes: +x forward, +y up, +z to the bike's side.
// Every material is created per rider so bikes never share mutable state.
const Y = new T.Vector3(0, 1, 0)
const STYLE = {
  Supersport: { lean: 44, hip: [-250, 52], peg: [-300, 395, 150], grip: [-10, 610, 330], color: 0xf44b0c },
  'Naked sport': { lean: 22, hip: [-235, 52], peg: [-280, 375, 155], grip: [-60, 745, 370], color: 0x1c1d22 },
  Enduro: { lean: 14, hip: [-200, 48], peg: [-205, 365, 165], grip: [-55, 800, 400], color: 0x0b62c4 },
  Motocross: { lean: 16, hip: [-180, 48], peg: [-200, 375, 165], grip: [-50, 810, 405], color: 0xf05a12 },
  Adventure: { lean: 9, hip: [-230, 55], peg: [-245, 380, 165], grip: [-110, 800, 400], color: 0x585f48 },
  Cruiser: { lean: -6, hip: [-300, 60], peg: [140, 330, 205], grip: [-230, 820, 400], color: 0x24201d },
  'Sport touring': {
    lean: 18,
    hip: [-265, 55],
    peg: [-275, 380, 160],
    grip: [-90, 700, 355],
    color: 0x1b3f80,
  },
}

function physical(color, o = {}) {
  return new T.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0, ...o })
}

// Capsule segment whose origin is at its start joint and that extends along +y.
function segment(parent, m, r0, r1, len, sx = 1) {
  const g = new T.Group()
  parent.add(g)
  const geo = new T.CapsuleGeometry((r0 + r1) / 2, len, 6, 24, 28)
  // Taper the capsule from r0 at the start to r1 at the end.
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      t = T.MathUtils.clamp(y / len + 0.5, 0, 1),
      // Compression creases on the leather next to the flexible joints.
      theta = Math.atan2(pos.getZ(i), pos.getX(i)),
      crease = Math.sin(t * 46 + 2 * Math.sin(theta)) * Math.sin(t * Math.PI) ** 0.5,
      taper = r0 + (r1 - r0) * t,
      waist = sx < 1 ? 14 * Math.sin(Math.PI * t) : 0,
      k = (taper - waist + 4 * crease) / ((r0 + r1) / 2)
    pos.setX(i, pos.getX(i) * k * sx)
    pos.setZ(i, pos.getZ(i) * k)
  }
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, m)
  mesh.position.y = len / 2
  g.add(mesh)
  g.userData.len = len
  return g
}
function place(seg, a, b) {
  seg.position.copy(a)
  seg.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize())
}
// Analytic two-bone IK. Returns the middle joint, bent toward `pole`.
const _d = new T.Vector3(),
  _p = new T.Vector3()
function solve(a, target, l1, l2, pole, out) {
  _d.subVectors(target, a)
  const dist = T.MathUtils.clamp(_d.length(), Math.abs(l1 - l2) + 1, l1 + l2 - 1)
  _d.normalize()
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist),
    h = Math.sqrt(Math.max(0, l1 * l1 - along * along))
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize()
  out.copy(a).addScaledVector(_d, along).addScaledVector(_p, h)
  // Reached target clamped to limb length.
  return a.clone().addScaledVector(_d, dist)
}

// Batch within each rigid limb, retaining UVs for the leather grain.
function batch(parent) {
  const groups = new Map()
  for (const o of [...parent.children]) {
    if (!o.isMesh) continue
    if (!groups.has(o.material)) groups.set(o.material, [])
    const list = groups.get(o.material)
    o.updateMatrix()
    list.push(o.geometry.applyMatrix4(o.matrix))
    parent.remove(o)
  }
  for (const [m, list] of groups) {
    if (list.some((o) => !o.index)) {
      for (const o of list) if (o.index) list[list.indexOf(o)] = o.toNonIndexed()
    }
    parent.add(new T.Mesh(mergeGeometries(list), m))
  }
}

// Every riding style uses the same articulated suit. Build the pattern once,
// then give each rider independent transforms, buffers and finishes.
let pattern
function suit(materials) {
  if (!pattern) {
    pattern = makePattern(materials)
    const names = new Map(Object.entries(materials).map(([name, m]) => [m, name]))
    pattern.root.traverse((o) => {
      if (!o.isMesh) return
      o.userData.finish = names.get(o.material)
      o.material = null
    })
  }
  const copies = new Map()
  function copy(o) {
    const node = o.clone(false)
    copies.set(o, node)
    if (node.isMesh) {
      node.geometry = new T.BufferGeometry().copy(o.geometry)
      node.material = materials[o.userData.finish]
    }
    for (const child of o.children) node.add(copy(child))
    return node
  }
  const root = copy(pattern.root)
  const limbs = pattern.limbs.map((l) =>
    Object.fromEntries(Object.entries(l).map(([k, v]) => [k, copies.get(v) ?? v])),
  )
  return {
    root,
    limbs,
    pelvis: copies.get(pattern.pelvis),
    spine: copies.get(pattern.spine),
    neck: copies.get(pattern.neck),
  }
}

function makePattern({ leather, leatherDark, leatherWhite, helmetPaint, visor, slider, metal }) {
  const root = new T.Group()
  root.name = 'rider'
  const pelvis = new T.Group()
  root.add(pelvis)
  // Pelvis and seat contact.
  const hips = new T.Mesh(new T.SphereGeometry(1, 20, 14), leatherDark)
  hips.scale.set(120, 95, 175)
  pelvis.add(hips)
  // Torso chain: spine pivots at pelvis.
  const spine = new T.Group()
  pelvis.add(spine)
  const torso = segment(spine, leatherDark, 152, 187, 333, 0.81)
  torso.position.y = 40
  const chest = new T.Mesh(new T.SphereGeometry(1, 22, 16), leather)
  chest.scale.set(125, 150, 195)
  chest.position.y = 360
  spine.add(chest)
  const hump = new T.Mesh(new T.SphereGeometry(1, 18, 12), leatherDark)
  hump.scale.set(70, 160, 110)
  hump.position.set(-95, 330, 0)
  spine.add(hump)
  for (const z of [-1, 1]) {
    const stripe = new T.Mesh(new RoundedBoxGeometry(14, 270, 10, 1, 4), leatherWhite)
    stripe.position.set(123, 253, z * 37)
    stripe.rotation.z = -0.12
    spine.add(stripe)
  }
  function pad(parent, material, rx, ry, rz, x, y, z) {
    const part = new T.Mesh(new T.SphereGeometry(1, 18, 14), material)
    part.position.set(x, y, z)
    part.scale.set(rx, ry, rz)
    parent.add(part)
    return part
  }
  function band(parent, material, y, r1, r2, length) {
    const part = new T.Mesh(new T.CylinderGeometry(r2, r1, length, 20), material)
    part.position.y = y
    parent.add(part)
    return part
  }
  for (const z of [-1, 1]) {
    pad(spine, leather, 78, 130, 38, -27, 266, z * 147)
    pad(spine, leatherWhite, 56, 94, 15, -42, 262, z * 174)
    pad(spine, leatherDark, 46, 89, 13, -34, 246, z * 181)
    pad(spine, leatherDark, 94, 89, 84, -18, 384, z * 147)
    pad(spine, leatherWhite, 70, 56, 16, -18, 408, z * 212)
    pad(spine, leather, 66, 53, 14, -18, 400, z * 219)
  }
  band(spine, leatherDark, 121, 155, 151, 35).scale.x = 0.82
  band(spine, leather, 137, 154, 153, 6).scale.x = 0.82
  batch(spine)
  // Neck and helmet.
  const neck = new T.Group()
  neck.position.y = 480
  spine.add(neck)
  segment(neck, leatherDark, 55, 50, 70)
  const head = new T.Group()
  head.position.y = 110
  neck.add(head)
  // A continuous full-face shell with a projecting chin and a rolled neck seal.
  const contour = [
    [69, -69, 50],
    [106, -60, 36],
    [129, -21, 23],
    [131, 32, 14],
    [126, 88, 2],
    [109, 135, 0],
    [79, 165, -5],
    [39, 182, -7],
    [0, 186, -7],
  ]
  const section = new T.CatmullRomCurve3(contour.map((p) => new T.Vector3(...p))).getPoints(32)
  const shell = new T.LatheGeometry(section, 48)
  const pos = shell.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const { z } = section[i % section.length]
    pos.setX(i, pos.getX(i) * 1.18 + z)
  }
  shell.computeVertexNormals()
  head.add(new T.Mesh(shell, helmetPaint))
  pad(head, leatherDark, 119, 24, 95, 46, -53, 0)
  for (const [m, factor, arc] of [
    [leatherDark, 1, 0.46],
    [visor, 1.016, 0.44],
  ]) {
    const shield = new T.Mesh(
      new T.SphereGeometry(1, 44, 16, -Math.PI * arc, Math.PI * arc, Math.PI * 0.35, Math.PI * 0.245),
      m,
    )
    shield.rotation.y = Math.PI
    shield.scale.set(169 * factor, 123 * factor, 135 * factor)
    shield.position.set(12, 65, 0)
    head.add(shield)
  }
  for (const z of [-1, 1]) {
    for (const [m, r, d] of [
      [leatherDark, 20, 131],
      [metal, 11, 136],
      [leatherDark, 6, 140],
    ]) {
      const pivot = new T.Mesh(new T.CylinderGeometry(r, r, 6, 24), m)
      pivot.rotation.x = Math.PI / 2
      pivot.position.set(39, 66, z * d)
      head.add(pivot)
    }
    pad(head, leatherDark, 46, 8, 15, 34, 170, z * 41).rotation.z = -0.23
    pad(head, leatherWhite, 61, 11, 9, -40, 29, z * 124).rotation.z = -0.42
    pad(head, leatherDark, 51, 10, 9, -40, 39, z * 128).rotation.z = -0.42
  }
  pad(head, leatherDark, 17, 19, 51, 164, -6, 0)
  for (const y of [-12, -4, 4]) pad(head, slider, 4, 2, 36, 179, y, 0)
  const spoiler = new T.Mesh(new RoundedBoxGeometry(73, 16, 136, 2, 8), helmetPaint)
  spoiler.position.set(-125, 94, 0)
  spoiler.rotation.z = 0.31
  head.add(spoiler)
  batch(head)

  // Limbs: per side upper/lower segment plus hand/foot.
  const limbs = [-1, 1].map((side) => {
    const upperArm = segment(root, leatherDark, 67, 51, 290),
      forearm = segment(root, leatherDark, 53, 38, 270),
      thigh = segment(root, leatherDark, 94, 65, 430),
      shin = segment(root, leatherDark, 65, 50, 440)
    band(upperArm, leather, 101, 70, 62, 107)
    band(upperArm, leatherWhite, 163, 63, 61, 15)
    band(upperArm, leather, 187, 59, 58, 14)
    band(forearm, leatherWhite, 102, 53, 49, 18)
    band(forearm, leather, 148, 49, 46, 30)
    band(forearm, leatherDark, 227, 54, 46, 74)
    band(thigh, leather, 231, 87, 76, 108)
    band(thigh, leatherWhite, 295, 79, 77, 18)
    band(shin, leatherDark, 285, 70, 59, 265)
    band(shin, leatherWhite, 170, 71, 71, 22)
    band(shin, leather, 206, 70, 69, 32)
    for (const y of [265, 335, 390]) {
      const r = 72 - (y - 150) * 0.04
      band(shin, slider, y, r, r, 12)
    }
    const glove = new T.Group()
    root.add(glove)
    pad(glove, leatherDark, 48, 37, 48, -10, 6, 0)
    for (let j = 0; j < 4; j++) {
      const z = (j - 1.5) * 21
      pad(glove, leatherDark, 16, 30, 11, 28, -1, z).rotation.z = -0.24
      pad(glove, slider, 16, 10, 10, 19, 30, z)
    }
    pad(glove, leather, 30, 14, 16, -2, -18, -side * 39)
    pad(glove, leather, 23, 9, 37, -12, 35, 0)
    const boot = new T.Group()
    root.add(boot)
    function bootPart(m, x, y, z, w, h, d, r) {
      const part = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), m)
      part.position.set(x, y, z)
      boot.add(part)
      return part
    }
    bootPart(leatherDark, 55, -22, 0, 231, 78, 105, 34)
    bootPart(slider, 55, -56, 0, 236, 20, 108, 9)
    bootPart(leatherDark, -21, -68, 0, 81, 12, 101, 5)
    bootPart(metal, 140, -36, side * 46, 56, 17, 14, 6)
    pad(boot, leather, 54, 55, 55, -16, 10, 0)
    pad(boot, leatherDark, 81, 37, 51, 37, 16, 0).rotation.z = -0.41
    for (const x of [51, 69, 87])
      bootPart(slider, x, 42 - (x - 51) * 0.48, 0, 11, 14, 85, 5).rotation.z = -0.38
    pad(boot, slider, 29, 31, 11, -10, 10, side * 51)
    pad(boot, leatherWhite, 17, 18, 6, -10, 10, side * 60)
    for (const part of [glove, boot, upperArm, forearm, thigh, shin]) batch(part)
    // Knee slider and elbow armour.
    const knee = new T.Mesh(new T.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), slider)
    knee.scale.set(66, 27, 62)
    root.add(knee)
    const elbow = new T.Mesh(new T.SphereGeometry(1, 18, 12), slider)
    elbow.scale.set(47, 43, 40)
    root.add(elbow)
    return { side, upperArm, forearm, thigh, shin, glove, boot, knee, elbow }
  })
  return { root, pelvis, spine, neck, limbs }
}

export function makeRider(p) {
  const s = STYLE[p.name] || STYLE.Supersport
  const leather = physical(s.color, {
    roughness: 0.42,
    clearcoat: 0.35,
    clearcoatRoughness: 0.5,
    sheen: 0.04,
    sheenColor: 0xc97454,
  })
  const leatherDark = physical(0x121316, { roughness: 0.48, clearcoat: 0.25, sheen: 0.4 })
  const leatherWhite = physical(0xeeeeea, { roughness: 0.4, clearcoat: 0.3 })
  // Fine-grain embossed leather, visible in the close camera.
  const grain = new Uint8Array(128 * 128)
  let seed = 127
  for (let i = 0; i < grain.length; i++) {
    seed = (seed * 16807) % 2147483647
    grain[i] = seed & 255
  }
  const texture = new T.DataTexture(grain, 128, 128, T.RedFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(8, 5)
  texture.magFilter = T.LinearFilter
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.needsUpdate = true
  for (const material of [leather, leatherDark, leatherWhite]) {
    material.bumpMap = texture
    material.bumpScale = 0.035
  }
  const helmetPaint = physical(s.color, {
    roughness: 0.2,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  })
  const visor = physical(0x182137, {
    roughness: 0.04,
    metalness: 0.6,
    transparent: false,
    opacity: 1,
    iridescence: 0.6,
    iridescenceIOR: 1.4,
  })
  const slider = physical(0x48494c, { roughness: 0.6 })
  const metal = new T.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.9, roughness: 0.3 })

  const { root, pelvis, spine, neck, limbs } = suit({
    leather,
    leatherDark,
    leatherWhite,
    helmetPaint,
    visor,
    slider,
    metal,
  })
  // Reuse scratch vectors to keep per-frame updates allocation-light.
  const v = () => new T.Vector3()
  const hip = v(),
    shoulder = v(),
    joint = v(),
    tmp = v(),
    up = v(),
    fwd = v()
  /**
   * @param {object} o
   *  seatY: seat height in frame coordinates, shift: fore/aft mm (+forward),
   *  hang: lateral mm, tuck: 0-100, grips: [left,right] in frame local, pegs optional.
   */
  function pose({ seatY, shift = 0, hang = 0, tuck = 0, grips }) {
    const t = T.MathUtils.clamp(tuck, 0, 100) / 100
    const hz = T.MathUtils.clamp(hang, -260, 260)
    pelvis.position.set(s.hip[0] + shift, seatY + s.hip[1] - t * 15 - Math.abs(hz) * 0.12, hz)
    // Hanging off rolls the hips and lowers the inside shoulder toward the apex.
    pelvis.rotation.set(hz * 0.0012, 0, 0)
    const reach = Math.max(...grips.map((g) => g.x)) - pelvis.position.x
    const inclination = Math.asin(T.MathUtils.clamp((reach - 505) / 400, 0, 0.92))
    const lean = Math.max(inclination, (s.lean + t * (78 - s.lean)) * T.MathUtils.DEG2RAD)
    spine.rotation.set(hz * 0.0009, 0, -lean)
    neck.rotation.z = lean * 0.78 - 0.025
    neck.rotation.x = hz * 0.0011
    root.updateMatrixWorld(true)
    const inv = root.matrixWorld.clone().invert()
    for (const l of limbs) {
      const z = l.side
      shoulder
        .set(0, 400, z * 175)
        .applyMatrix4(spine.matrixWorld)
        .applyMatrix4(inv)
      hip
        .set(0, -20, z * 115)
        .applyMatrix4(pelvis.matrixWorld)
        .applyMatrix4(inv)
      // Arms: elbows bend outward and down.
      const grip = grips[z < 0 ? 0 : 1]
      fwd.set(0, -0.6, z * 0.9)
      const hand = solve(shoulder, grip, 290, 270, fwd, joint)
      place(l.upperArm, shoulder, joint)
      place(l.forearm, joint, hand)
      l.elbow.position.copy(joint)
      l.elbow.position.z += z * 22
      l.glove.position.copy(hand)
      l.glove.rotation.y = Math.atan2(grips[1].x - grips[0].x, grips[1].z - grips[0].z) - 0.4 * z
      // Legs: knees forward and out (more out when hanging to that side).
      const peg = tmp.set(s.peg[0] + shift * 0.2, s.peg[1], z * Math.max(221, s.peg[2]))
      up.set(1, 0.25, z * (0.5 + Math.max(0, hz * z) / 120))
      const foot = solve(hip, peg, 430, 440, up, joint)
      place(l.thigh, hip, joint)
      place(l.shin, joint, foot)
      l.knee.position.copy(joint)
      l.knee.position.z += z * 52
      l.knee.quaternion.setFromUnitVectors(Y, up.set(0.4, 0, z).normalize())
      l.boot.position.copy(foot)
      l.boot.rotation.set(0, 0, p.name === 'Cruiser' ? 0.1 : -0.15)
    }
  }
  return { root, pose }
}
