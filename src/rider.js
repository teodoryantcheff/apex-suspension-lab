import * as T from 'three'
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
  const geo = new T.CapsuleGeometry((r0 + r1) / 2, len, 6, 14)
  // Taper the capsule from r0 at the start to r1 at the end.
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      t = T.MathUtils.clamp(y / len + 0.5, 0, 1),
      k = (r0 + (r1 - r0) * t) / ((r0 + r1) / 2)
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
  const slider = physical(0xd8d8d0, { roughness: 0.6 })
  const metal = new T.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.9, roughness: 0.3 })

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
    const stripe = new T.Mesh(new T.BoxGeometry(14, 300, 30), leatherWhite)
    stripe.position.set(108, 230, z * 70)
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
    pad(spine, leatherDark, 110, 110, 83, -18, 383, z * 147)
  }
  // Neck and helmet.
  const neck = new T.Group()
  neck.position.y = 480
  spine.add(neck)
  segment(neck, leatherDark, 55, 50, 70)
  const head = new T.Group()
  head.position.y = 110
  neck.add(head)
  const shellGeo = new T.SphereGeometry(1, 32, 24)
  const helmet = new T.Mesh(shellGeo, helmetPaint)
  helmet.scale.set(150, 140, 128)
  helmet.position.set(10, 50, 0)
  head.add(helmet)
  const chin = new T.Mesh(
    new T.SphereGeometry(1, 24, 16, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.4),
    helmetPaint,
  )
  chin.scale.set(141, 130, 123)
  chin.position.set(45, 28, 0)
  head.add(chin)
  const visorMesh = new T.Mesh(
    new T.SphereGeometry(1, 28, 12, -Math.PI * 0.38, Math.PI * 0.76, Math.PI * 0.32, Math.PI * 0.2),
    visor,
  )
  visorMesh.rotation.y = Math.PI
  visorMesh.scale.set(158, 149, 135)
  visorMesh.position.set(12, 50, 0)
  head.add(visorMesh)
  for (const z of [-1, 1]) {
    const pivot = new T.Mesh(new T.CylinderGeometry(16, 16, 8, 16), metal)
    pivot.rotation.x = Math.PI / 2
    pivot.position.set(20, 55, z * 131)
    head.add(pivot)
  }
  pad(head, leatherDark, 36, 22, 66, 154, 2, 0)
  pad(head, leatherDark, 72, 16, 92, 42, 181, 0)
  for (const z of [-1, 1]) {
    pad(head, leatherWhite, 88, 23, 17, -32, 23, z * 119).rotation.z = -0.42
    pad(head, leatherDark, 74, 15, 12, -37, 29, z * 124).rotation.z = -0.42
  }
  const spoiler = new T.Mesh(new T.BoxGeometry(80, 18, 120), helmetPaint)
  spoiler.position.set(-140, 95, 0)
  spoiler.rotation.z = -0.35
  head.add(spoiler)
  const stripe = new T.Mesh(new T.TorusGeometry(140, 7, 6, 40, Math.PI), leatherWhite)
  stripe.rotation.x = Math.PI / 2
  stripe.rotation.z = Math.PI / 2
  stripe.scale.set(1, 0.95, 1)
  stripe.position.set(5, 52, 0)
  head.add(stripe)

  // Limbs: per side upper/lower segment plus hand/foot.
  const limbs = [-1, 1].map((side) => {
    const upperArm = segment(root, leatherDark, 67, 51, 290),
      forearm = segment(root, leatherDark, 53, 38, 270),
      thigh = segment(root, leatherDark, 94, 65, 430),
      shin = segment(root, leatherDark, 65, 50, 440)
    band(upperArm, leather, 101, 70, 62, 107)
    band(upperArm, leatherWhite, 163, 63, 61, 15)
    band(upperArm, leather, 187, 59, 58, 14)
    band(forearm, leatherWhite, 102, 53, 49, 59)
    band(forearm, leather, 148, 49, 46, 30)
    band(forearm, leatherDark, 227, 54, 46, 74)
    band(thigh, leather, 231, 87, 76, 108)
    band(thigh, leatherWhite, 295, 79, 77, 18)
    band(shin, leatherDark, 285, 70, 59, 265)
    band(shin, leatherWhite, 170, 71, 71, 22)
    band(shin, leather, 206, 70, 69, 32)
    for (const y of [265, 335, 390]) band(shin, metal, y, 67, 67, 8)
    const glove = new T.Mesh(new T.SphereGeometry(1, 14, 10), leatherDark)
    glove.scale.set(60, 40, 45)
    root.add(glove)
    const boot = new T.Group()
    root.add(boot)
    const bootMesh = new T.Mesh(new RoundedBoxGeometry(231, 100, 103, 3, 35), leatherDark)
    bootMesh.position.set(55, -15, 0)
    boot.add(bootMesh)
    const sole = new T.Mesh(new RoundedBoxGeometry(236, 19, 108, 2, 9), leatherWhite)
    sole.position.set(55, -57, 0)
    boot.add(sole)
    pad(boot, leather, 46, 44, 55, -24, 8, 0)
    const toe = new T.Mesh(new T.CylinderGeometry(18, 18, 30, 10), metal)
    toe.position.set(170, -30, 0)
    boot.add(toe)
    // Knee slider and elbow armour.
    const knee = new T.Mesh(new T.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), slider)
    knee.scale.set(73, 36, 79)
    root.add(knee)
    const elbow = new T.Mesh(new T.SphereGeometry(1, 12, 8), leatherWhite)
    elbow.scale.set(51, 52, 55)
    root.add(elbow)
    return { side, upperArm, forearm, thigh, shin, glove, boot, knee, elbow }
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
    const lean = (s.lean + t * (78 - s.lean)) * T.MathUtils.DEG2RAD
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
