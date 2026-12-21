import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rad } from './physics.js'
import { makeRider } from './rider.js'

const V = (...a) => new T.Vector3(...a),
  pi = Math.PI
const mat = (color, metalness = 0.2, roughness = 0.38, extras = {}) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide, ...extras })
// Clearcoated physical finishes for anodized, machined and molded parts.
const phys = (color, metalness, roughness, extras = {}) =>
  new T.MeshPhysicalMaterial({ color, metalness, roughness, side: T.DoubleSide, ...extras })
const ink = mat(0x16181d, 0.48, 0.28),
  rim = mat(0x1b1d1e, 0.8, 0.24),
  black = mat(0x090b0d, 0.1, 0.54),
  rubber = mat(0x121316, 0.02, 0.72),
  silver = phys(0xd6d6d4, 0.95, 0.14, { clearcoat: 0.6, clearcoatRoughness: 0.05 }),
  steel = mat(0x7c7c7c, 0.85, 0.3),
  graphite = mat(0x37383b, 0.65, 0.36),
  bronze = mat(0x947965, 0.8, 0.34),
  gold = phys(0xf2a02a, 0.85, 0.2, { clearcoat: 0.7, clearcoatRoughness: 0.08 }),
  discF = mat(0x8d8f92, 0.92, 0.27),
  discR = mat(0x8d8f92, 0.92, 0.27),
  chainPlate = mat(0x2b2c30, 0.9, 0.3),
  chainRoller = mat(0xb4b2ad, 0.92, 0.28),
  red = mat(0xe2290e, 0.25, 0.24),
  white = mat(0xfafafa, 0.18, 0.28),
  light = mat(0xffffff, 0.1, 0.12, { emissive: 0xffffff, emissiveIntensity: 2 }),
  glass = mat(0x18202d, 0.44, 0.1, { transparent: true, opacity: 0.78 })
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
function mesh(g, geo, m, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geo, m)
  g.add(obj)
  obj.position.set(x, y, z)
  return obj
}
function box(g, m, x, y, z, w, h, d, r = 0, a = 0) {
  const b = mesh(g, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), m, x, y, z)
  b.rotation.z = a
  return b
}
function rod(g, m, a, b, r, r2 = r, n = 16) {
  const start = V(...a),
    end = V(...b),
    dir = end.clone().sub(start)
  const o = mesh(g, new T.CylinderGeometry(r2, r, dir.length(), n), m)
  o.position.lerpVectors(start, end, 0.5)
  o.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize())
  return o
}
function disk(g, m, x, y, z, r, d, n = 36) {
  return rod(g, m, [x, y, z - d / 2], [x, y, z + d / 2], r, r, n)
}
function ring(g, m, x, y, z, r, t, n = 80) {
  return mesh(g, new T.TorusGeometry(r, t, 8, n), m, x, y, z)
}
function pipe(g, m, arr, r, n = 28) {
  return mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(arr.map((a) => V(...a))), n, r, 9), m)
}
function bolt(g, x, y, z, r = 8) {
  disk(g, steel, x, y, z, r * 1.35, 3, 14)
  disk(g, silver, x, y, z, r, 7, 6)
  disk(g, black, x, y, z, r * 0.48, 8, 6)
}
// A grid of longitudinal splines across molded body panels.
function skin(g, m, rows, steps = 22, smooth = false) {
  const lines = rows.map((row) => new T.CatmullRomCurve3(row.map((p) => V(...p))))
  const pts = [],
    idx = [],
    N = smooth ? 20 : rows.length - 1
  for (let i = 0; i <= steps; i++) {
    let strip = lines.map((line) => line.getPoint(i / steps))
    if (smooth) strip = new T.CatmullRomCurve3(strip).getPoints(N)
    strip.forEach((v, j) => {
      const k = pts.length
      if (i && j) idx.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1)
      pts.push(v)
    })
  }
  const geo = new T.BufferGeometry().setFromPoints(pts)
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return mesh(g, geo, m)
}
// Cross sections: x, upper edge, lower edge, half width, optional lateral offset
function shell(g, m, sections, round = 0.5) {
  const rows = []
  for (let i = 0; i <= 24; i++) {
    const angle = (i * pi) / 12,
      pow = (x) => Math.sign(x) * Math.abs(x) ** round
    rows.push(
      sections.map(([x, top, bottom, w, z = 0]) => [
        x,
        (top + bottom + (top - bottom) * pow(Math.cos(angle))) / 2,
        z + w * pow(Math.sin(angle)),
      ]),
    )
  }
  skin(g, m, rows, 36)
  for (const [x, t, b, w, z = 0] of [sections.at(0), sections.at(-1)])
    box(g, m, x, (t + b) / 2, z, 1, (t - b) * 0.84, w * 1.75)
}
function flatten(g) {
  const batches = new Map()
  for (const o of [...g.children]) {
    if (!o.isMesh) continue
    o.updateMatrix()
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    geo.applyMatrix4(o.matrix)
    geo.deleteAttribute('uv')
    if (!batches.has(o.material)) batches.set(o.material, [])
    batches.get(o.material).push(geo)
    g.remove(o)
  }
  for (const [m, geos] of batches) mesh(g, mergeGeometries(geos), m)
}
function decal(g, text, x, y, z, w, h, a, color = '#ffffff', size = 122) {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 160
  const ctx = c.getContext('2d')
  ctx.fillStyle = color
  ctx.font = '900 ' + size + 'px Orbitron, sans-serif'
  ctx.setTransform(1, 0, -0.24, 1, 30, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 310, 82, 580)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const o = mesh(
    g,
    new T.PlaneGeometry(w, h),
    mat(0xffffff, 0.08, 0.42, { map, transparent: true, depthWrite: false, side: T.FrontSide }),
    x,
    y,
    z,
  )
  o.rotation.order = 'ZXY'
  o.rotation.z = a
  if (z < 0) o.rotation.y = pi
  return o
}
// Limit the bottom of the tire in world space as the wheel spins and leans.
// Use the nominal loaded radius at the axle, then add the unloaded carcass
// thickness below the tread. The resulting footprint grows with tire load.
function tireContact(group, radius, sag) {
  const ground = { value: 0 }
  for (const part of group.children) {
    if (part.material !== rubber && part.material !== black) continue
    part.material = part.material.clone()
    part.material.onBeforeCompile = (shader) => {
      shader.uniforms.contactY = ground
      shader.vertexShader =
        'uniform float contactY;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float tread=smoothstep(${radius - 42}.0, ${radius}.0, length(position.xy));
        transformed.xy*=1.0+tread*${(sag / radius).toFixed(6)};
        float depth=contactY-(modelMatrix*vec4(transformed,1.)).y;
        vec3 up=vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
        // Flatten into the road, then bulge the sidewall near the patch.
        float near=smoothstep(-26.0,6.0,depth)*tread;
        transformed+=up*max(0.,depth);
        transformed.z*=1.0+near*0.07+min(max(depth,0.),30.)*0.004*tread;
      `,
        )
    }
    part.material.customProgramCacheKey = () => 'tire' + radius + '_' + sag
  }
  return ground
}
function wheel(g, r, front, dirt, paint) {
  const discMat = front ? discF : discR
  const w = dirt ? (front ? 44 : 62) : front ? 60 : 96,
    inner = dirt ? r - 78 : 217
  const points = [
    [inner - 4, 0],
    [inner, w * 0.72],
    [inner + 8, w * 0.89],
    [inner + 24, w],
    [r - 42, w],
    [r - 26, w * 0.91],
    [r - 10, w * 0.62],
    [r - 2, w * 0.31],
    [r, 0],
  ]
  const profile = points.concat(
    points
      .slice(0, -1)
      .reverse()
      .map(([x, y]) => [x, -y]),
  )
  const curve = new T.SplineCurve(profile.map((p) => new T.Vector2(...p)))
  mesh(g, new T.LatheGeometry(curve.getPoints(48), 96), rubber).rotation.x = pi / 2
  mesh(g, new T.CylinderGeometry(inner, inner, w * 1.47, 90, 1, true), rim).rotation.x = pi / 2
  disk(g, rim, 0, 0, 0, 45, 144)
  for (const s of [-1, 1]) {
    ring(g, rim, 0, 0, s * w * 0.75, inner - 4, 8)
    ring(g, paint, 0, 0, s * (w * 0.75 + 7), inner - 5, 1.9)
    ring(g, black, 0, 0, s * w * 0.98, inner + 27, 1.5)
    ring(g, rubber, 0, 0, s * w, inner + 32, 1)
    if (dirt) {
      for (let j = 0; j < 20; j++) {
        const a = (j * pi) / 10,
          b = a + (j % 2 ? 0.28 : -0.28)
        rod(
          g,
          silver,
          [36 * Math.cos(a), 36 * Math.sin(a), s * 45],
          [(inner - 4) * Math.cos(b), (inner - 4) * Math.sin(b), s * 12],
          1.8,
          1.8,
          6,
        )
      }
    } else {
      for (let j = 0; j < 5; j++) {
        const a = (j * 2 * pi) / 5 + pi / 2,
          pt = (ang, t, z) => [Math.cos(ang) * t, Math.sin(ang) * t, z * s]
        rod(g, rim, pt(a, 26, 27), pt(a + 0.17, 137, 19), 21, 13, 7)
        for (const k of [-1, 1])
          rod(g, rim, pt(a + 0.12, 105, 22), pt(a + 0.17 + k * 0.235, inner, 13), 13, 10, 7)
      }
    }
    const z = front ? 74 : 85,
      dr = front ? (dirt ? 132 : 158) : 117
    if (front || s === 1) {
      disk(g, ink, 0, 0, s * z, 42, 12)
      for (let i = 0; i < 9; i++) {
        const a = (i * 2 * pi) / 9,
          x = Math.cos(a),
          y = Math.sin(a)
        box(g, graphite, x * dr * 0.48, y * dr * 0.48, s * z, dr * 0.72, 19, 6, 0, a + 0.16)
        disk(g, gold, x * (dr - 32), y * (dr - 32), s * z, 6, 10, 12)
        disk(g, black, x * (dr - 32), y * (dr - 32), s * z, 3, 11, 8)
        disk(g, silver, x * 32, y * 32, s * z, 4, 16, 6)
      }
      mesh(g, new T.RingGeometry(dr - 30, dr, 90), discMat, 0, 0, s * z)
      // Machined friction ring with turned grooves on both faces.
      disk(g, discMat, 0, 0, s * z, dr - 1, 5, 90).geometry = new T.CylinderGeometry(
        dr - 1,
        dr - 1,
        5,
        90,
        1,
        true,
      )
      for (let i = 0; i < 4; i++) ring(g, i % 2 ? discMat : silver, 0, 0, s * z, dr - i * 9, 0.65)
      for (let i = 0; i < 42; i++)
        for (let j = 0; j < 2; j++) {
          const a = (i * pi) / 21 + j * 0.04,
            t = dr - 7 - j * 12
          disk(g, black, t * Math.cos(a), t * Math.sin(a), s * z, 3.4, 1, 7)
        }
    } else {
      disk(g, graphite, 0, 0, -113, 95, 10, 48)
      for (let i = 0; i < 36; i++)
        box(
          g,
          steel,
          95 * Math.cos((i * pi) / 18),
          95 * Math.sin((i * pi) / 18),
          -113,
          14,
          9,
          10,
          0,
          (i * pi) / 18,
        )
      for (let i = 0; i < 8; i++) bolt(g, 61 * Math.cos((i * pi) / 4), 61 * Math.sin((i * pi) / 4), -119)
    }
    for (let i = 0; i < (dirt ? 44 : 18); i++) {
      const a = (i * 2 * pi) / (dirt ? 44 : 18)
      if (dirt) {
        for (let j = 0; j < 2; j++) {
          const b = a + j * 0.07,
            t = r - 6 - j * 13
          box(
            g,
            rubber,
            t * Math.cos(b),
            t * Math.sin(b),
            s * (w * 0.25 + j * w * 0.52),
            18,
            25,
            w * 0.42,
            0,
            b,
          )
        }
      } else {
        const pts = [
          [0.16, 0],
          [0.35, 3],
          [0.58, 9],
          [0.75, 16],
          [0.88, 24],
        ].map(([u, d], j) => [
          (r - d - 0.8) * Math.cos(a + j * 0.046),
          (r - d - 0.8) * Math.sin(a + j * 0.046),
          s * w * u,
        ])
        pipe(g, black, pts, 1.85, 10)
      }
    }
  }
  flatten(g)
  // Place the lettering on a narrow ring following the sidewall radius.
  const label = document.createElement('canvas')
  label.width = 1024
  label.height = 1024
  const ctx = label.getContext('2d')
  ctx.font = 'bold 46px Inter, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#57595b'
  for (const [index, text] of [
    'APEX',
    front ? 'FRONT' : 'REAR',
    dirt ? 'TRAIL' : 'RADIAL',
    'ROTATION  →',
  ].entries()) {
    for (let i = 0; i < text.length; i++) {
      ctx.save()
      ctx.translate(512, 512)
      ctx.rotate((index * pi) / 2 + (i - (text.length - 1) / 2) * 0.069)
      ctx.fillText(text[i], 0, -475)
      ctx.restore()
    }
  }
  const map = new T.CanvasTexture(label)
  map.colorSpace = T.SRGBColorSpace
  const markings = mat(0xffffff, 0.03, 0.68, { map, transparent: true, depthWrite: false, side: T.FrontSide })
  const band = new T.RingGeometry(r - 58, r - 30, 128)
  const { position, uv } = band.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i)
    // Keep the type size consistent across different wheel diameters.
    uv.setXY(i, 0.5 + (x * 475) / (1024 * (r - 44)), 0.5 + (y * 475) / (1024 * (r - 44)))
  }
  for (const side of [-1, 1]) {
    const o = mesh(g, band, markings, 0, 0, side * (w * 1.012 + 1))
    if (side < 0) o.rotation.y = pi
  }
}
function fender(g, r, m, width, from, to) {
  const rows = []
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.26,
      t = r + 14 - Math.pow(i / 5, 2) * 42
    rows.push(
      Array.from({ length: 10 }, (_, j) => {
        const b = from + ((to - from) * j) / 9
        return [t * Math.cos(b), t * Math.sin(b), width * Math.sin(a)]
      }),
    )
  }
  skin(g, m, rows)
}
function engine(g, p, dirt) {
  const cruiser = p.name === 'Cruiser'
  const railHeight = cruiser ? 643 : dirt ? 850 : 813
  box(g, graphite, -22, 400, 0, 307, 300, 284, 54, -0.2)
  box(g, black, 155, 552, 0, 191, 254, 277, 25, 0.38)
  for (let j = 0; j < 13; j++) box(g, steel, 126 + j * 6, 480 + j * 14, 0, 175, 5, 290, 0, -0.4)
  for (const s of [-1, 1]) {
    disk(g, black, -50, 392, s * 140, 130, 48)
    disk(g, bronze, -50, 392, s * 166, 112, 22)
    disk(g, graphite, -50, 392, s * 179, 94, 12)
    ring(g, ink, -50, 392, s * 185, 73, 4)
    for (let i = 0; i < 8; i++) {
      const a = (i * pi) / 4
      box(g, steel, -50 + 59 * Math.cos(a), 392 + 59 * Math.sin(a), s * 188, 29, 3, 7, 0, a)
    }
    ring(g, steel, -50, 392, s * 185, 86, 3)
    disk(g, ink, -50, 392, s * 188, 45, 10)
    ring(g, steel, -50, 392, s * 195, 36, 2)
    bolt(g, -50, 392, s * 195, 16)
    disk(g, steel, 92, 451, s * 156, 56, 30)
    for (let j = 0; j < 12; j++)
      bolt(g, -50 + 106 * Math.cos((j * pi) / 6), 392 + 106 * Math.sin((j * pi) / 6), s * 181, 5)
    const z = s * 137
    for (const [a, b] of [
      [
        [-171, 405],
        [-100, 650],
      ],
      [
        [-100, 650],
        [355, 807],
      ],
      [
        [-170, 425],
        [353, 791],
      ],
      [
        [80, 570],
        [0, 669],
      ],
      [
        [67, 566],
        [147, 717],
      ],
      [
        [-168, 427],
        [-505, railHeight],
      ],
      [
        [-91, 623],
        [-505, railHeight],
      ],
    ])
      rod(g, dirt ? steel : ink, [...a, z], [...b, z], 19)
    for (let i = 0; i < 4; i++)
      pipe(
        g,
        i === 2 ? steel : black,
        [
          [210, 690, z + i * 3 * s],
          [54, 541, z + 12 * s],
          [-60, 568, z + 25 * s],
          [-123, 438, z + 17 * s],
        ],
        4,
      )
    disk(g, graphite, -178, 430, s * 145, 53, 52)
    bolt(g, -178, 430, s * 174, 22)
    rod(g, silver, [-161, 406, s * 174], [-257, 335, s * 193], 20, 13)
    rod(g, steel, [-172, 356, s * 184], [-257, 335, s * 191], 12)
    disk(g, steel, -257, 335, s * 218, 12, 74)
    for (let j = 0; j < 9; j++) disk(g, graphite, -257, 335, s * (190 + j * 7), 13, 3)
    pipe(
      g,
      silver,
      [
        [-248, 329, s * 202],
        [-199, 308, s * 202],
        [-137, 309, s * 202],
      ],
      6,
    )
    disk(g, black, -137, 309, s * 208, 9, 29)
    bolt(g, -253, 335, s * 196)
  }
  box(g, ink, 325, 537, 0, 57, 285, 350, 14, 0.32)
  for (let j = 0; j < 26; j++) box(g, steel, 395 - 3.45 * j, 405 + j * 10, 0, 12, 3, 342, 0, 0.32)
  for (let j = 0; j < 4; j++) {
    const z = (j - 1.5) * 57
    pipe(
      g,
      bronze,
      [
        [210, 514, z],
        [303, 370, z],
        [205, 202, z],
        [10, 189, z * 0.68],
        [-200, 211, z * 0.4 + 65],
      ],
      24,
    )
  }
  pipe(
    g,
    bronze,
    [
      [-115, 194, 81],
      [-222, 191, 145],
      [-289, 220, 180],
      [-377, 260, 192],
    ],
    41,
  )
  const pt = (t) => [-294 - t * (cruiser ? 527 : 271), 219 + t * (cruiser ? 20 : 127), 194 + t * 32]
  rod(g, ink, pt(0), pt(0.99), 51, 70, 10)
  rod(g, cruiser ? silver : steel, pt(0.065), pt(0.86), 54, 71, 10)
  for (const t of [0.09, 0.78, 0.85]) rod(g, silver, pt(t), pt(t + 0.024), 55 + t * 20, 55 + t * 20)
  rod(g, graphite, pt(0.97), pt(1.05), 61, 43, 10)
  rod(g, black, pt(1.05), pt(1.08), 36)
}
function body(g, paint, p, dirt, faired) {
  const cruiser = p.name === 'Cruiser'
  const seat = p.height
  const lift = cruiser ? 20 : dirt ? 65 : 153
  const back = dirt ? -1000 : cruiser ? -890 : -828
  const top = seat + lift
  shell(g, ink, [
    [back, top - 5, top - 21, 35],
    [back + 180, top - 13, top - 96, 110],
    [-403, seat + 5, seat - 101, 129],
    [-113, seat, seat - 168, 149],
    [106, seat, seat - 141, 130],
  ])
  shell(g, paint, [
    [back - 5, top, top - 15, 37],
    [back + 86, top + 9, top - 45, 91],
    [-553, top - 32, seat - 9, 137],
    [-313, seat - 23, seat - 85, 145],
    [-110, seat - 24, seat - 104, 146],
  ])
  shell(g, rubber, [
    [back + 128, top + 9, top - 7, 74],
    [-563, top - 19, top - 48, 119],
    [-390, seat + 12, seat - 35, 123],
    [-222, seat + 1, seat - 38, 153],
    [-84, seat + 30, seat - 61, 123],
  ])
  box(g, red, back, top - 17, 0, 14, 16, 101, 5)
  if (dirt) {
    shell(g, paint, [
      [-140, seat + 5, seat - 120, 130],
      [109, seat + 46, 643, 141],
      [311, seat + 68, 735, 103],
      [372, seat + 32, 864, 71],
    ])
  } else {
    const h = cruiser ? 908 : 1017
    shell(
      g,
      paint,
      [
        [-177, seat + 6, seat - 75, 102],
        [-133, seat + 62, 706, 151],
        [-23, h - 42, 694, 187],
        [110, h, 716, 205],
        [249, h - 18, 757, 167],
        [350, h - 84, 842, 81],
        [354, h - 101, 871, 41],
      ],
      0.76,
    )
    diskCap(g, 120, h)
  }
  for (const s of [-1, 1]) {
    const side = group(g)
    side.scale.z = s
    const panel = (m, ...rows) => skin(side, m, rows, 22)
    const z = 161
    if (dirt) {
      panel(
        white,
        [
          [back + 100, top - 16, 95],
          [-563, seat - 22, 140],
          [-246, seat - 36, 162],
        ],
        [
          [back + 205, top - 72, 100],
          [-502, seat - 180, 151],
          [-367, seat - 211, 168],
        ],
      )
      panel(
        paint,
        [
          [-131, seat - 20, 145],
          [138, seat + 29, 156],
          [375, seat + 34, 137],
        ],
        [
          [-102, seat - 110, 164],
          [130, seat - 127, 209],
          [357, seat - 82, 173],
        ],
        [
          [32, seat - 213, 145],
          [228, 536, 187],
          [314, 681, 167],
        ],
      )
      panel(
        ink,
        [
          [19, seat - 102, 198],
          [218, seat - 84, 211],
          [361, seat - 54, 169],
        ],
        [
          [42, seat - 133, 198],
          [201, seat - 130, 213],
          [316, seat - 114, 177],
        ],
      )
    } else {
      panel(
        ink,
        [
          [-180, seat - 12, 112],
          [-60, 775, 190],
          [113, 797, 204],
          [320, 834, 115],
        ],
        [
          [-156, seat - 116, 158],
          [-60, 658, 165],
          [131, 686, 190],
          [305, 720, 128],
        ],
      )
      if (!cruiser) {
        panel(
          ink,
          [
            [back + 34, top - 17, 70],
            [-590, top - 49, 139],
            [-366, seat - 46, 152],
          ],
          [
            [back + 125, top - 52, 109],
            [-554, top - 95, 145],
            [-366, seat - 47, 154],
          ],
        )
        panel(
          white,
          [
            [back + 36, top - 10, 74],
            [-595, top - 41, 143],
            [-407, seat - 20, 147],
          ],
          [
            [back + 116, top - 31, 106],
            [-580, top - 57, 144],
            [-407, seat - 23, 149],
          ],
        )
      }
    }
    if (faired) {
      // Lower cowl, vent and swept fairing.
      panel(
        ink,
        [
          [-236, 323, 159],
          [25, 374, 207],
          [207, 506, 222],
          [384, 568, 189],
        ],
        [
          [-212, 208, 169],
          [6, 214, 220],
          [220, 223, 213],
          [364, 377, 182],
        ],
        [
          [-207, 173, 127],
          [12, 142, 146],
          [206, 150, 132],
          [324, 220, 117],
        ],
      )
      panel(
        paint,
        [
          [-215, 215, 172],
          [-15, 221, 225],
          [219, 265, 233],
          [358, 409, 207],
        ],
        [
          [-211, 203, 169],
          [10, 174, 217],
          [216, 201, 218],
          [327, 260, 184],
        ],
        [
          [-211, 202, 165],
          [19, 160, 197],
          [209, 184, 197],
          [322, 235, 143],
        ],
      )
      panel(
        black,
        [
          [40, 649, 207],
          [218, 781, 224],
          [402, 774, 211],
        ],
        [
          [43, 477, 210],
          [188, 507, 238],
          [353, 513, 216],
        ],
        [
          [102, 343, 210],
          [202, 351, 231],
          [325, 375, 213],
        ],
      )
      for (let j = 0; j < 3; j++) {
        const a = j * 47
        panel(
          graphite,
          [
            [36 + a, 557 + a * 0.29, 221],
            [118 + a, 500 + a * 0.18, 246],
            [155 + a, 415 + a * 0.14, 240],
          ],
          [
            [66 + a, 532 + a * 0.29, 219],
            [127 + a, 465 + a * 0.18, 251],
            [155 + a, 415 + a * 0.14, 243],
          ],
        )
      }
      panel(
        paint,
        [
          [-89, 673, 184],
          [123, 752, 213],
          [339, 865, 202],
          [567, 911, 138],
          [775, 866, 61],
        ],
        [
          [10, 584, 222],
          [179, 640, 249],
          [385, 739, 253],
          [633, 799, 153],
          [811, 821, 51],
        ],
        [
          [98, 550, 238],
          [241, 561, 256],
          [385, 637, 252],
          [526, 725, 205],
          [796, 803, 52],
        ],
        [
          [97, 548, 222],
          [223, 544, 246],
          [377, 584, 235],
          [510, 708, 197],
          [766, 779, 46],
        ],
      )
      panel(
        paint,
        [
          [142, 578, 244],
          [267, 594, 254],
          [417, 679, 246],
          [535, 746, 196],
        ],
        [
          [256, 463, 251],
          [340, 501, 244],
          [396, 574, 239],
          [456, 665, 217],
        ],
        [
          [59, 272, 228],
          [253, 298, 228],
          [337, 372, 208],
          [383, 491, 193],
        ],
      )
      panel(
        white,
        [
          [-127, 282, 209],
          [83, 351, 246],
          [229, 447, 257],
          [365, 563, 255],
        ],
        [
          [-59, 253, 222],
          [118, 311, 245],
          [249, 411, 254],
          [365, 563, 256],
        ],
      )
      panel(
        graphite,
        [
          [-34, 250, 226],
          [157, 306, 245],
          [313, 453, 246],
        ],
        [
          [47, 248, 230],
          [169, 291, 245],
          [313, 453, 246],
        ],
      )
      panel(
        black,
        [
          [359, 851, 216],
          [548, 894, 167],
          [787, 851, 69],
        ],
        [
          [452, 787, 238],
          [618, 801, 174],
          [815, 803, 54],
        ],
        [
          [512, 765, 231],
          [655, 759, 151],
          [796, 797, 53],
        ],
      )
      panel(
        light,
        [
          [486, 849, 205],
          [642, 841, 168],
          [807, 810, 59],
        ],
        [
          [542, 824, 202],
          [656, 815, 167],
          [806, 806, 59],
        ],
      )
      panel(
        paint,
        [
          [433, 786, 227],
          [655, 779, 160],
          [800, 794, 54],
        ],
        [
          [501, 720, 207],
          [631, 734, 157],
          [779, 775, 52],
        ],
      )
      panel(
        ink,
        [
          [424, 742, 234],
          [557, 704, 246],
          [663, 729, 196],
        ],
        [
          [471, 714, 260],
          [556, 692, 269],
          [658, 723, 196],
        ],
      )
      pipe(
        side,
        ink,
        [
          [-79, 676, 186],
          [122, 759, 213],
          [310, 855, 205],
        ],
        2.5,
      )
      pipe(
        side,
        graphite,
        [
          [89, 548, 241],
          [217, 544, 256],
          [358, 578, 245],
        ],
        2.7,
      )
      for (const [x, y, z] of [
        [61, 690, 223],
        [395, 794, 245],
        [330, 406, 221],
        [3, 198, 219],
      ])
        bolt(side, x, y, z, 5)
    }
    flatten(side)
    if (faired) {
      decal(g, 'APEX', 245, 677, s * 274, 282, 68, 0.355)
      decal(g, 'R A C I N G', 226, 620, s * 266, 156, 23, 0.355)
      decal(g, '01', -573, top - 85, s * 150, 98, 57, -0.25)
    }
  }
  if (faired) {
    shell(g, ink, [
      [457, 852, 677, 150],
      [570, 881, 702, 189],
      [656, 869, 747, 151],
      [799, 818, 787, 51],
    ])
    shell(g, paint, [
      [498, 899, 853, 127],
      [682, 924, 773, 137],
      [783, 879, 773, 87],
      [821, 818, 795, 33],
    ])
    shell(g, ink, [
      [518, 922, 884, 126],
      [645, 938, 884, 140],
      [768, 891, 819, 81],
      [811, 844, 828, 31],
    ])
    const rows = []
    for (let i = -6; i <= 6; i++) {
      const a = i / 6,
        b = Math.cos(a * pi * 0.5)
      rows.push([
        [390 + 120 * Math.abs(a), 896 + b * 188, 153 * a],
        [552, 908 + b * 132, 151 * a],
        [675, 875 + b * 84, 131 * a],
        [774, 853 + b * 32, 71 * a],
      ])
    }
    skin(g, glass, rows)
    pipe(
      g,
      ink,
      rows.map((r) => r[0]),
      3,
    )
  }
}
function diskCap(g, x, y) {
  rod(g, ink, [x, y - 6, 0], [x, y + 3, 0], 54)
  rod(g, steel, [x, y, 0], [x, y + 4, 0], 46)
  rod(g, graphite, [x, y, 0], [x, y + 6, 0], 26)
}
function controls(frame, handlebar, dirt, faired, paint) {
  const g = handlebar
  const high = dirt ? 185 : faired ? 0 : 105
  for (const s of [-1, 1]) {
    const pt = (x, y, z) => [x, y + high, z * s]
    pipe(g, graphite, [[354, 858, s * 40], pt(379, 882, 161), pt(371, 905, 233), pt(316, 901, 351)], 13)
    rod(g, rubber, pt(361, 902, 252), pt(316, 901, 355), 17)
    rod(g, steel, pt(319, 901, 350), pt(312, 901, 368), 16)
    box(g, black, ...pt(365, 900, 238), 50, 50, 45, 10)
    box(g, red, ...pt(366, 925, 239), 21, 9, 16, 2)
    pipe(g, silver, [pt(369, 904, 239), pt(431, 914, 262), pt(391, 914, 376)], 5)
    disk(g, steel, ...pt(391, 914, 371), 8, 12)
    rod(g, black, pt(396, 911, 205), pt(388, 962, 205), 22)
    rod(g, bronze, pt(395, 925, 205), pt(389, 954, 205), 23)
    pipe(g, black, [pt(362, 894, 242), pt(412, 859, 142), [328, 708, 58 * s]], 5)
    if (!dirt) {
      const g = faired ? frame : handlebar
      const x = faired ? 570 : 403
      pipe(
        g,
        ink,
        [
          [x, 909, 143 * s],
          [x - 17, 970, 235 * s],
          [x - 38, 1011, 317 * s],
        ],
        10,
      )
      box(g, ink, x - 42, 1016, 334 * s, 62, 56, 131, 25, 0.1).rotation.x = 0.19 * s
      box(g, steel, x - 72, 1018, 334 * s, 6, 40, 104, 3).rotation.x = 0.19 * s
    }
  }
  box(g, ink, 466, 909 + high * 0.69, 0, 50, 106, 177, 17, 0.5)
  box(g, graphite, 441, 925 + high * 0.69, 0, 9, 75, 142, 4, 0.5)
  if (dirt) {
    box(g, paint, 552, 858, 0, 61, 239, 236, 30, 0.4)
    box(g, white, 581, 866, 0, 8, 198, 181, 4, 0.4)
    shell(g, paint, [
      [330, 723, 715, 51],
      [570, 789, 748, 108],
      [769, 768, 730, 89],
      [1086, 803, 789, 57],
    ])
  } else if (!faired) {
    rod(g, ink, [470, 797, 0], [600, 780, 0], 96, 105)
    rod(g, silver, [600, 780, 0], [613, 778, 0], 105)
    rod(g, light, [614, 778, 0], [620, 777, 0], 90)
  }
}
function shock(g) {
  rod(g, black, [0, 0, 0], [0, 324, 0], 25)
  rod(g, gold, [0, 197, 0], [0, 307, 0], 37)
  const helix = Array.from({ length: 162 }, (_, i) => [
    Math.cos(i * 0.32) * 49,
    22 + i * 1.67,
    Math.sin(i * 0.32) * 49,
  ])
  pipe(g, mat(0xffc312, 0.35, 0.27), helix, 9, 225)
  for (const y of [15, 291, 303]) rod(g, steel, [0, y, 0], [0, y + 10, 0], 55)
  flatten(g)
}
const rearPitchRadius = 105
// Roller chain wrapped around the rear sprocket (on the wheel) and the
// countershaft sprocket (fixed to the frame). Links are instanced and carried
// along the actual tangent path every frame, so they track suspension travel
// and advance with rear wheel rotation.
function makeChain(root) {
  const pitch = 15.875,
    zc = -120,
    max = 160
  const plate = mergeGeometries([
    new RoundedBoxGeometry(pitch + 8.5, 12.5, 1.6, 1, 0.7).translate(0, 0, 7.2),
    new RoundedBoxGeometry(pitch + 8.5, 12.5, 1.6, 1, 0.7).translate(0, 0, -7.2),
  ])
  const roller = mergeGeometries([
    new T.CylinderGeometry(5, 5, 12.6, 10).rotateX(pi / 2).translate(-pitch / 2, 0, 0),
    new T.CylinderGeometry(2.4, 2.4, 19.5, 6).rotateX(pi / 2).translate(-pitch / 2, 0, 0),
  ])
  const plates = new T.InstancedMesh(plate, chainPlate, max),
    rollers = new T.InstancedMesh(roller, chainRoller, max)
  for (const m of [plates, rollers]) {
    m.frustumCulled = false
    m.castShadow = true
    root.add(m)
  }
  // Countershaft sprocket with cut teeth.
  const teeth = []
  for (let i = 0; i < 15; i++) {
    const a = (i * 2 * pi) / 15
    teeth.push(new T.BoxGeometry(9, 12, 7).translate(0, 41, 0).rotateZ(a))
  }
  const sprocket = new T.Mesh(
    mergeGeometries([new T.CylinderGeometry(37, 37, 7, 30).rotateX(pi / 2), ...teeth]),
    steel,
  )
  const nut = new T.Mesh(new T.CylinderGeometry(17, 17, 14, 6).rotateX(pi / 2), silver)
  nut.position.z = -6
  sprocket.add(nut)
  root.add(sprocket)
  const mtx = new T.Matrix4(),
    q = new T.Quaternion(),
    sc = new T.Vector3(),
    pos = new T.Vector3(),
    Zax = new T.Vector3(0, 0, 1)
  let count = 0
  // Arc length parametrisation of the closed loop.
  function update(c1, R1, c2, R2, travel) {
    const dx = c2.x - c1.x,
      dy = c2.y - c1.y,
      D = Math.hypot(dx, dy),
      th = Math.atan2(dy, dx),
      al = Math.acos(T.MathUtils.clamp((R1 - R2) / D, -1, 1))
    const at = (c, R, a) => [c.x + R * Math.cos(a), c.y + R * Math.sin(a)]
    const top = [at(c1, R1, th + al), at(c2, R2, th + al)],
      bottom = [at(c2, R2, th - al), at(c1, R1, th - al)]
    const straight = Math.sqrt(Math.max(1, D * D - (R1 - R2) ** 2))
    const segs = [straight, R2 * 2 * al, straight, R1 * (2 * pi - 2 * al)]
    const L = segs[0] + segs[1] + segs[2] + segs[3]
    if (!count) count = Math.min(max, Math.round(L / pitch))
    const step = L / count
    const point = (u) => {
      u = ((u % L) + L) % L
      if (u < segs[0]) {
        const t = u / segs[0]
        return [top[0][0] + (top[1][0] - top[0][0]) * t, top[0][1] + (top[1][1] - top[0][1]) * t]
      }
      u -= segs[0]
      if (u < segs[1]) return at(c2, R2, th + al - u / R2)
      u -= segs[1]
      if (u < segs[2]) {
        const t = u / segs[2]
        return [
          bottom[0][0] + (bottom[1][0] - bottom[0][0]) * t,
          bottom[0][1] + (bottom[1][1] - bottom[0][1]) * t,
        ]
      }
      u -= segs[2]
      return at(c1, R1, th - al - u / R1)
    }
    const shift = ((travel % step) + step) % step
    for (let i = 0; i < count; i++) {
      const u = i * step + shift
      const a = point(u),
        b = point(u + step)
      pos.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zc)
      q.setFromAxisAngle(Zax, Math.atan2(b[1] - a[1], b[0] - a[0]))
      sc.set(1, 1, i % 2 ? 1.22 : 1)
      mtx.compose(pos, q, sc)
      plates.setMatrixAt(i, mtx)
      rollers.setMatrixAt(i, mtx)
    }
    plates.count = rollers.count = count
    plates.instanceMatrix.needsUpdate = rollers.instanceMatrix.needsUpdate = true
    sprocket.position.set(c2.x, c2.y, zc)
    sprocket.rotation.z = -travel / R2
  }
  return { update, parts: [plates, rollers, sprocket] }
}
export function makeBike(scene, p) {
  const dirt = ['Enduro', 'Motocross', 'Adventure'].includes(p.name)
  const faired = ['Sport touring', 'Supersport'].includes(p.name)
  const paint = new T.MeshPhysicalMaterial({
    color:
      {
        Enduro: 0x0876eb,
        Motocross: 0xf84913,
        Adventure: 0x959c72,
        'Naked sport': 0xe32a16,
        Cruiser: 0x373c45,
        'Sport touring': 0x1451ac,
      }[p.name] || 0xff4b04,
    metalness: 0.22,
    roughness: 0.32,
    clearcoat: 0.65,
    clearcoatRoughness: 0.19,
    side: T.DoubleSide,
  })
  const root = group(scene),
    frame = group(root),
    arm = group(root),
    fork = group(root),
    upper = group(root),
    spring = group(root)
  const front = group(root),
    rear = group(root)
  const neck = rod(root, graphite, [0, 0, 0], [0, 1, 0], 42)
  wheel(front, p.fr, true, dirt, paint)
  wheel(rear, p.rr, false, dirt, paint)
  const frontGround = tireContact(front, p.fr, 7)
  const rearGround = tireContact(rear, p.rr, 7)
  engine(frame, p, dirt)
  const panels = group(frame),
    initialHeight = p.height
  body(panels, paint, p, dirt, faired)
  // The bars, levers and rider grips rotate about the same inclined
  // steering axis as the fork. Frame-mounted mirrors stay on the fairing.
  const steeringHead = group(frame, 338, 802, 0)
  const handlebar = group(steeringHead, -338, -802, 0)
  controls(frame, handlebar, dirt, faired, paint)
  flatten(handlebar)
  shock(spring)
  fender(arm, p.rr, ink, dirt ? 80 : 111, 0.54, 1.98)
  if (!dirt) fender(fork, p.fr, paint, 81, 0.32, 2.1)
  if (p.name === 'Cruiser') {
    fender(arm, p.rr + 8, paint, 117, 0.75, 2.96)
    for (const s of [-1, 1]) {
      const z = 139 * s
      pipe(
        frame,
        steel,
        [
          [-415, 645, z],
          [-510, 603, z],
          [-770, 599, z],
        ],
        15,
      )
      pipe(
        frame,
        ink,
        [
          [357, 815, z],
          [344, 639, z],
          [223, 147, z],
          [-158, 157, z],
          [-172, 424, z],
        ],
        18,
      )
    }
  }
  for (const s of [-1, 1]) {
    const z = s * 103
    rod(upper, p.name === 'Cruiser' ? silver : gold, [0, 290, z], [0, dirt ? 835 : 658, z], 29, 27)
    for (const y of [292, 303, 323, 533, 634, 659])
      rod(upper, y === 303 ? black : ink, [0, y - 6, z], [0, y + 7, z], 31)
    rod(fork, silver, [0, 35, z], [0, 413, z], 22)
    rod(fork, graphite, [0, 0, z], [0, 74, z], 34, 29)
    disk(fork, ink, 0, 0, z, 37, 44)
    bolt(fork, 0, 0, s * 127, 21)
    box(fork, graphite, -95, 55, s * 89, 60, 106, 49, 15, -0.52)
    for (let j = 0; j < 3; j++) disk(fork, bronze, -124 + j * 17, 31 + j * 29, s * 115, 17, 14)
    pipe(
      fork,
      black,
      [
        [-125, 73, z],
        [-59, 197, z],
        [-46, 325, z],
        [-51, 499, z],
      ],
      5,
    )
    // Banjo fitting, hose guide and opposed pad carriers at the caliper.
    bolt(fork, -119, 79, s * 122, 7)
    for (const offset of [-1, 1]) box(fork, bronze, -116, 62, s * 74 + offset * 7, 22, 82, 5, 2, -0.48)
    rod(fork, steel, [-59, 191, z], [-57, 205, z], 7)
    pipe(
      upper,
      black,
      [
        [-51, 388, z],
        [-54, 520, z],
        [-84, 601, s * 145],
        [-68, 645, s * 208],
      ],
      4,
    )
    rod(upper, steel, [-52, 507, z], [-53, 520, z], 6)
    if (!dirt) box(fork, ink, 0, 181, s * 90, 62, 206, 25, 11)
    else box(fork, paint, 16, 168, s * 115, 64, 245, 39, 11)
    const a = 142 * s
    shell(arm, graphite, [
      [-40, 26, -21, 17, a],
      [35, 43, -32, 23, a],
      [318, 100, -18, 27, a],
      [512, 63, -52, 32, a],
      [553, 34, -47, 19, a],
    ])
    box(arm, ink, 260, 32, s * 168, 358, 37, 10, 5, 0.099)
    box(arm, steel, 31, 3, s * 166, 126, 37, 7, 3)
    bolt(arm, 0, 0, s * 179, 20)
    bolt(arm, 427, 21, s * 174, 12)
  }
  for (const y of [537, 635]) box(upper, graphite, 0, y, 0, 72, 37, 257, 17)
  box(arm, ink, 67, 84, 108, 97, 51, 43, 13, -0.28)
  pipe(
    arm,
    black,
    [
      [68, 95, 118],
      [105, 100, 148],
      [322, 106, 154],
      [480, 76, 151],
      [531, 91, 117],
    ],
    4,
  )
  for (const x of [140, 330]) bolt(arm, x, 104, 161, 5)
  // Cutaway internals (hidden unless display({cutaway:true})).
  const forkSprings = [],
    damperRods = []
  const coil = new T.TubeGeometry(
    new T.CatmullRomCurve3(
      Array.from({ length: 140 }, (_, i) =>
        V(Math.cos(i * 0.6) * 14, (460 * i) / 139, Math.sin(i * 0.6) * 14),
      ),
    ),
    420,
    2.6,
    6,
  )
  const springMat = mat(0x2f8cff, 0.5, 0.3),
    oilMat = mat(0xffb030, 0.1, 0.2, { transparent: true, opacity: 0.45 }),
    pistonMat = mat(0xe0e0e0, 0.9, 0.2)
  for (const s of [-1, 1]) {
    const z = s * 103
    const lowerCut = group(fork)
    rod(lowerCut, oilMat, [0, 80, z], [0, 300, z], 17)
    damperRods.push(lowerCut)
    const sp = mesh(group(fork), coil, springMat, 0, 110, z)
    forkSprings.push(sp)
    const dr = group(upper)
    rod(dr, pistonMat, [0, 300, z], [0, 640, z], 6)
    disk(dr, pistonMat, 0, 300, z, 17, 10)
    damperRods.push(dr)
  }
  const shockPiston = group(spring)
  rod(shockPiston, pistonMat, [0, 197, 0], [0, 320, 0], 8)
  rod(shockPiston, oilMat, [0, 10, 0], [0, 200, 0], 22)
  const cutParts = [...forkSprings.map((o) => o.parent), ...damperRods, shockPiston]
  cutParts.forEach((o) => (o.visible = false))
  for (const obj of [fork, arm, upper]) flatten(obj)
  const drive = makeChain(root)
  // Linkage rocker joining the swingarm pivot to the shock's lower mount,
  // a pair of forged plates with bolt bosses at both ends.
  const unitRod = new T.CylinderGeometry(1, 1, 1, 14)
  const rocker = [-1, 1].map((s) => {
    const m = new T.Mesh(unitRod, graphite)
    m.userData.z = s * 30
    root.add(m)
    return m
  })
  const rockerBolts = [0, 1].map(() => {
    const m = new T.Mesh(new T.CylinderGeometry(14, 14, 84, 6).rotateX(pi / 2), silver)
    root.add(m)
    return m
  })
  const span = (m, a, b, r) => {
    const d = b.clone().sub(a)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.position.z = m.userData.z
    m.scale.set(r, d.length(), r)
    m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize())
  }
  // A sectional plane through the centreline, oriented away from the camera.
  const section = new T.Plane(V(0, 0, -1), 0),
    cameraAt = V(0, 0, 4000)
  // Keep the decals' UVs separate when batching the other meshes.
  const labels = panels.children.filter((o) => o.material?.map)
  labels.forEach((o) => panels.remove(o))
  flatten(panels)
  flatten(frame)
  labels.forEach((o) => panels.add(o))
  // Category specific detail, kept unbatched (few meshes).
  const half = p.base / 2
  if (p.name === 'Adventure' || p.name === 'Sport touring') {
    for (const s of [-1, 1]) {
      box(panels, p.name === 'Adventure' ? graphite : paint, -half + 180, 560, s * 245, 400, 330, 150, 26)
      box(panels, black, -half + 180, 720, s * 245, 410, 18, 156, 6)
      if (p.name === 'Adventure')
        pipe(
          frame,
          steel,
          [
            [330, 640, s * 150],
            [380, 420, s * 235],
            [180, 250, s * 245],
            [-60, 300, s * 210],
          ],
          11,
        )
    }
    box(panels, p.name === 'Adventure' ? graphite : paint, -half + 60, 860, 0, 330, 250, 380, 40)
  }
  if (p.name === 'Supersport')
    for (const s of [-1, 1]) {
      const w = box(panels, ink, half - 230, 760, s * 205, 150, 10, 85, 4, 0.12)
      w.rotation.x = s * 0.4
    }
  if (dirt && p.name !== 'Adventure') {
    const plate = box(upper, white, 75, 760, 0, 14, 210, 230, 6)
    plate.rotation.z = -0.25
  }
  // Rider
  const rider = makeRider(p)
  frame.add(rider.root)
  const grips = [V(), V()]
  // Raise the seat and tail, tapering the adjustment away before the tank.
  const seatParts = []
  panels.traverse((o) => {
    if (!o.isMesh || o.material.map) return
    const a = o.geometry.attributes.position
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    if (o.geometry.boundingBox.min.x < -70) seatParts.push([a, a.array.slice()])
  })
  function setSeat(height) {
    const shift = height - initialHeight
    for (const [a, rest] of seatParts) {
      for (let i = 0; i < a.count; i++) {
        const x = rest[i * 3],
          y = rest[i * 3 + 1]
        a.setY(i, y + shift * T.MathUtils.smoothstep(-x, 70, 200) * T.MathUtils.smoothstep(y, 400, 600))
      }
      a.needsUpdate = true
    }
    for (const label of labels) if (label.position.x < 0) label.position.y = height + 68
  }
  // Give this bike private copies of the module level materials so display
  // changes (ghost, cutaway) never leak into another bike in the same scene.
  const moduleMats = new Set([
    ink,
    rim,
    black,
    rubber,
    silver,
    steel,
    graphite,
    bronze,
    gold,
    red,
    white,
    light,
    glass,
    discF,
    discR,
    chainPlate,
    chainRoller,
  ])
  const bodyCopies = new Map(),
    panelCopies = new Map()
  const own = (m, copies) => {
    if (!copies.has(m)) copies.set(m, moduleMats.has(m) || copies === panelCopies ? m.clone() : m)
    return copies.get(m)
  }
  panels.traverse((o) => {
    if (o.isMesh && !o.material.map) o.material = own(o.material, panelCopies)
  })
  root.traverse((o) => {
    if (o.isMesh && ![...panelCopies.values()].includes(o.material)) o.material = own(o.material, bodyCopies)
  })
  // Isolate tube casings from the wheel hardware that shares the same finish.
  const casings = new Set()
  for (const assembly of [fork, upper, spring]) {
    for (const obj of assembly.children) {
      if (!obj.isMesh || ![silver, ink, black, gold, rim].some((m) => bodyCopies.get(m) === obj.material))
        continue
      obj.material = obj.material.clone()
      casings.add(obj.material)
    }
  }
  const materials = new Set()
  root.traverse((o) => o.isMesh && materials.add(o.material))
  const panelMats = new Set(panelCopies.values())
  // Woven carbon on the dark fairing inserts. Fade the weave below pixel
  // resolution to keep it from shimmering as the camera moves.
  const carbon = panelCopies.get(ink)
  if (carbon)
    carbon.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 weavePos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nweavePos = position;',
        )
      shader.fragmentShader =
        'varying vec3 weavePos;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec2 uvCarbon = vec2(weavePos.x+weavePos.z*.54,weavePos.y-weavePos.z*.84)/4.0;
      float detail = 1.0-smoothstep(.35,1.0,length(fwidth(uvCarbon)));
      float warp = step(2.0,mod(floor(uvCarbon.x)+floor(uvCarbon.y),4.0));
      float sheen = sin(3.141593*fract(mix(uvCarbon.x,uvCarbon.y,warp)));
      diffuseColor.rgb *= 1.0 + detail*(.32*(warp-.5)+.28*(sheen-.64));`,
        )
    }
  const riderMats = new Set()
  rider.root.traverse((o) => o.isMesh && riderMats.add(o.material))
  const saved = new Map(
    [...materials].map((m) => [
      m,
      {
        color: m.color?.clone(),
        emissive: m.emissive?.clone(),
        transparent: m.transparent,
        opacity: m.opacity,
        depthWrite: m.depthWrite,
      },
    ]),
  )
  const shadows = []
  const state = { rider: true, cutaway: false, ghost: false, engineering: false }
  const discs = [bodyCopies.get(discF), bodyCopies.get(discR)]
  const blueprintTint = new T.Color(0x5b9cff),
    paper = new T.Color(0xdde5ee)
  let applied = ''
  function display(opts = {}) {
    for (const k of ['rider', 'cutaway', 'ghost', 'engineering']) if (k in opts) state[k] = !!opts[k]
    const key = `${state.rider}${state.cutaway}${state.ghost}${state.engineering}`
    if (key === applied) return state
    applied = key
    rider.root.visible = state.rider
    const internals = (state.cutaway || state.engineering) && !state.ghost
    cutParts.forEach((o) => (o.visible = internals))
    for (const [m, o] of saved) {
      const wasTransparent = m.transparent
      if (o.color) m.color.copy(o.color)
      if (o.emissive) m.emissive.copy(o.emissive)
      m.transparent = o.transparent
      m.opacity = o.opacity
      m.depthWrite = o.depthWrite
      const hadClip = !!m.clippingPlanes?.length
      m.clippingPlanes = null
      if (state.ghost) {
        m.color?.setHex(0x3d8bff)
        m.emissive?.setHex(0x0b2a6e)
        m.transparent = true
        m.opacity = 0.26
        m.depthWrite = false
      } else if (state.engineering) {
        // Sectional engineering view: bodywork and tube casings become tinted
        // glass cut at the centreline; hardware turns to light CAD tones.
        if (panelMats.has(m) || casings.has(m) || m === paint) {
          m.color?.lerp(blueprintTint, 0.75)
          m.emissive?.set(0x0c2a5c)
          m.transparent = true
          m.opacity = Math.min(o.opacity, panelMats.has(m) ? 0.16 : 0.24)
          m.depthWrite = false
          if (panelMats.has(m)) m.clippingPlanes = [section]
        } else if (!riderMats.has(m) && m.color) m.color.lerp(paper, 0.32)
      } else if (state.cutaway && (panelMats.has(m) || casings.has(m))) {
        m.transparent = true
        m.opacity = Math.min(o.opacity, 0.2)
        m.depthWrite = false
      }
      if (wasTransparent !== m.transparent || hadClip !== !!m.clippingPlanes) m.needsUpdate = true
    }
    // Labels follow the fairing.
    for (const l of labels) l.visible = !state.cutaway && !state.ghost && !state.engineering
    if (state.ghost && !shadows.length) root.traverse((o) => o.isMesh && shadows.push([o, o.castShadow]))
    if (state.ghost) shadows.forEach(([o]) => (o.castShadow = false))
    else shadows.splice(0).forEach(([o, c]) => (o.castShadow = c))
    return state
  }
  const qRake = new T.Quaternion(),
    qSteer = new T.Quaternion(),
    qSpin = new T.Quaternion(),
    Z = V(0, 0, 1),
    Yax = V(0, 1, 0)
  const restLen = 460
  const nominalFront = p.fr,
    nominalRear = p.rr
  const qFlex = new T.Quaternion(),
    X = V(1, 0, 0)
  const heat = [0, 0],
    glowCold = new T.Color(0x5a0800),
    glowHot = new T.Color(0xff7a1a)
  let lastTime = null
  const finite = (...a) => a.every(Number.isFinite)
  // Disc glow from the solver's disc temperature (w.discTemp, °C). Older
  // recordings without it fall back to an energy balance from braking force.
  function brakeGlow(w, i, dt, speed) {
    if (Number.isFinite(w.discTemp)) return T.MathUtils.smoothstep(w.discTemp, 330, 760)
    const braking = Math.max(0, -(w.fx || 0)) * (i ? 0.35 : 1)
    heat[i] = Math.max(0, heat[i] + dt * (braking * speed * 0.016 - heat[i] * 0.12))
    return T.MathUtils.smoothstep(heat[i], 0.8, 2.6)
  }
  const restRider = { y: 0 }
  function move(sim) {
    const p = sim.p
    front.scale.set(p.fr / nominalFront, p.fr / nominalFront, 1)
    rear.scale.set(p.rr / nominalRear, p.rr / nominalRear, 1)
    const { f, r, pitch } = sim,
      lean = sim.lean * rad,
      c = Math.cos(lean)
    root.rotation.x = lean
    root.position.y = (1 - c) * (dirt ? 55 : 76)
    const ry = p.rr + (r.y - p.rr) / c,
      fy = p.fr + (f.y - p.fr) / c
    const geom = r.hydraulics?.geometry
    const axleX = [geom?.axleX, r.axleX].find(Number.isFinite)
    rear.position.set(
      Number.isFinite(axleX) ? -p.base / 2 + axleX : -p.base / 2 - r.delta * Math.tan(sim.armAngle * rad),
      ry,
      0,
    )
    front.position.set(
      Number.isFinite(sim.wheelbase) && sim.wheelbase > 0
        ? rear.position.x + sim.wheelbase
        : p.base / 2 - f.delta * Math.tan(p.rake * rad),
      fy,
      0,
    )
    rear.rotation.z = -r.spin
    frontGround.value = f.road
    rearGround.value = r.road
    // Sprung body: heave (mm) at the CG and pitch about it when the solver
    // provides them; otherwise derive from wheel positions.
    const cgX = (sim.bias - 0.5) * p.base
    frame.position.set(
      0,
      Number.isFinite(sim.heave)
        ? sim.heave / c - cgX * Math.sin(pitch)
        : (ry - p.rr + fy - p.fr - r.delta - f.delta) / 2,
      0,
    )
    frame.rotation.z = pitch
    const rake = sim.rake * rad,
      steer = Number.isFinite(sim.steer) ? sim.steer : 0
    qRake.setFromAxisAngle(Z, rake)
    qSteer.setFromAxisAngle(Yax, -steer)
    steeringHead.quaternion.setFromAxisAngle(V(-Math.sin(p.rake * rad), Math.cos(p.rake * rad), 0), -steer)
    fork.position.copy(front.position)
    fork.quaternion.copy(qRake).multiply(qSteer)
    if (Number.isFinite(sim.flex) && sim.flex) fork.quaternion.multiply(qFlex.setFromAxisAngle(X, sim.flex))
    front.quaternion.copy(fork.quaternion).multiply(qSpin.setFromAxisAngle(Z, -rake - f.spin))
    upper.position
      .copy(fork.position)
      .add(V(0, -f.delta / Math.cos(rake), 0).applyQuaternion(fork.quaternion))
    upper.quaternion.copy(fork.quaternion)
    const toFrame = (x, y, z = 0) => V(x, y, z).applyAxisAngle(Z, pitch).add(frame.position)
    const head = toFrame(338, 802)
    const clampPoint = V(0, 552, 0).applyQuaternion(upper.quaternion).add(upper.position)
    neck.position.lerpVectors(head, clampPoint, 0.5)
    neck.scale.y = head.distanceTo(clampPoint)
    neck.quaternion.setFromUnitVectors(Yax, clampPoint.sub(head).normalize())
    const hasGeom = geom && finite(geom.pivotX, geom.pivotY)
    const pivotLocal = hasGeom ? [geom.pivotX, geom.pivotY] : [-178, p.pivot ?? 430]
    const pivot = toFrame(...pivotLocal),
      link = pivot.clone().sub(rear.position)
    arm.position.copy(rear.position)
    arm.rotation.z = Math.atan2(link.y, link.x)
    arm.scale.x = link.length() / 534
    const start =
      geom && finite(geom.bottomX, geom.bottomY)
        ? toFrame(geom.bottomX, geom.bottomY)
        : rear.position.clone().lerp(pivot, 0.56)
    spring.position.copy(start)
    for (const plate of rocker) span(plate, pivot, start, 15)
    rockerBolts[0].position.set(pivot.x, pivot.y, 0)
    rockerBolts[1].position.set(start.x, start.y, 0)
    const v = (
      geom && finite(geom.topX, geom.topY)
        ? toFrame(geom.topX, geom.topY)
        : toFrame(-176, p.name === 'Cruiser' ? 629 : 706)
    ).sub(start)
    spring.rotation.z = Math.atan2(-v.x, v.y)
    spring.scale.y = v.length() / 324
    if (state.cutaway && !state.ghost) {
      // Fork spring spans lower leg to the cartridge cap in the upper tube.
      const len = Math.max(120, restLen - f.delta / Math.cos(rake))
      for (const sp of forkSprings) sp.scale.y = len / restLen
    }
    // Drive chain from the rear sprocket to the countershaft ahead of the pivot.
    const rs = rearPitchRadius
    drive.update(rear.position, rs, toFrame(pivotLocal[0] + 73, p.sprocket), 42, r.spin * rs)
    // Brake disc heat glow.
    const dt =
      lastTime === null || !Number.isFinite(sim.time) ? 0 : T.MathUtils.clamp(sim.time - lastTime, 0, 0.1)
    lastTime = Number.isFinite(sim.time) ? sim.time : null
    ;[f, r].forEach((w, i) => {
      const m = discs[i]
      if (!m || state.ghost) return
      const g = brakeGlow(w, i, dt, Math.abs(sim.speed || 0))
      m.emissive.copy(glowCold).lerp(glowHot, g).multiplyScalar(g)
      m.emissiveIntensity = 2.4 * g
    })
    root.updateMatrixWorld()
    // Section plane faces away from the camera through the bike centreline.
    const zAxis = V(0, 0, 1).applyQuaternion(root.quaternion)
    const side = Math.sign(cameraAt.clone().sub(root.position).dot(zAxis)) || 1
    section.setFromNormalAndCoplanarPoint(
      zAxis.clone().multiplyScalar(-side),
      root.position.clone().addScaledVector(zAxis, side * 12),
    )
    if (state.rider) {
      for (let i = 0; i < 2; i++)
        grips[i]
          .set(335, 905 + (dirt ? 185 : faired ? 0 : 105), (i ? 1 : -1) * 306)
          .sub(steeringHead.position)
          .applyQuaternion(steeringHead.quaternion)
          .add(steeringHead.position)
      const sp = sim.p || p
      // Absolute rider lean beyond the bike's lean reads as hanging off.
      const torsoOffset = Number.isFinite(sim.riderLean)
        ? 540 * Math.tan((sim.riderLean - sim.lean) * rad)
        : sp.hang
      rider.pose({
        seatY: sp.height ?? p.height,
        shift: Number.isFinite(sim.shift) ? sim.shift : sp.shift || 0,
        hang: torsoOffset,
        tuck: sp.tuck || 0,
        grips,
      })
      crashRider(sim)
    }
    return {
      fork: fork.localToWorld(V(0, 302, 103)),
      shock: spring.localToWorld(V(0, 176, 26)),
      cg: root.localToWorld(
        toFrame(
          cgX,
          p.cg - (1.6 * p.tuck * p.rider) / (p.kg + p.rider),
          (p.hang * p.rider) / (p.kg + p.rider),
        ),
      ),
      rear: rear.getWorldPosition(V()),
      front: front.getWorldPosition(V()),
      seat: root.localToWorld(toFrame(-260, p.height)),
      head: state.rider ? rider.root.children[0].localToWorld(V(0, 600, 0)) : null,
    }
  }
  // Rider separation in a crash: a high-side launches the rider over the bars,
  // a low-side slides them off the low side. Reset once the crash clears.
  function crashRider(sim) {
    const o = rider.root
    const t = sim.crash && Number.isFinite(sim.crashAge) ? Math.max(0, sim.crashAge) : -1
    if (t < 0) {
      o.position.set(0, restRider.y, 0)
      o.rotation.set(0, 0, 0)
      return
    }
    const side = Math.sign(sim.lean || 1)
    if (sim.crash === 'High-side') {
      const lift = Math.max(-200, 3200 * t - 4905 * t * t)
      o.position.set(Math.min(t, 1.2) * 900, lift, -side * Math.min(t, 1.2) * 700)
      o.rotation.set(-side * Math.min(t * 2.2, 2), 0, -Math.min(t * 1.8, 1.6))
    } else if (sim.crash === 'Low-side') {
      const k = Math.min(1, t * 1.6)
      o.position.set(-k * 250, -k * 220, side * k * 380)
      o.rotation.set(side * k * 0.5, 0, -k * 0.3)
    } else {
      const k = Math.min(1, t)
      o.position.set(-k * 300, k * 200, 0)
      o.rotation.set(0, 0, k * 0.8)
    }
  }
  display({})
  return {
    move,
    root,
    setSeat,
    display,
    setSection(cam) {
      cameraAt.copy(cam)
    },
    dispose() {
      scene.remove(root)
      const geos = new Set()
      root.traverse((o) => {
        if (o.isMesh) {
          geos.add(o.geometry)
          materials.add(o.material)
        }
      })
      geos.forEach((g) => g.dispose())
      for (const m of materials) {
        if (moduleMats.has(m)) continue
        m.map?.dispose()
        m.bumpMap?.dispose()
        m.dispose()
      }
    },
  }
}
