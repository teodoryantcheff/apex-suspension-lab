import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Environment presets for the 3D view. Everything is procedural so the
// standalone build stays offline. The bike stays near the origin while the
// world scrolls by sim.distance, so scenery is tiled and shifted along x.
//   studio      white cyclorama, softbox reflections (default)
//   engineering pale blueprint grid, transparent sectional bike
//   world       sky, sun, fog, verges and a setting chosen by the surface
const TILE = 18000

let seed = 1
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647

function canvasTexture(size, paint) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  paint(c.getContext('2d'), size)
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function noiseTexture(base, spread, flecks) {
  return canvasTexture(256, (ctx, n) => {
    const img = ctx.createImageData(n, n)
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (rand() - 0.5) * spread
      img.data.set([base[0] + v, base[1] + v * 1.1, base[2] + v * 0.7, 255], i)
    }
    ctx.putImageData(img, 0, 0)
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = flecks[i % flecks.length]
      ctx.beginPath()
      ctx.ellipse(rand() * n, rand() * n, 1 + rand() * 4, 0.6 + rand() * 2, rand() * 6, 0, 7)
      ctx.fill()
    }
  })
}

function studioEnvironment(pmrem) {
  const room = new RoomEnvironment()
  // Long overhead softboxes give continuous highlights across the fairing.
  for (const z of [-8, 8]) {
    const strip = new T.Mesh(
      new T.BoxGeometry(15, 0.4, 1.3),
      new T.MeshBasicMaterial({ color: new T.Color(7, 7.2, 7.6) }),
    )
    strip.position.set(-1, 15, z)
    room.add(strip)
  }
  // A tall side softbox adds a vertical rim along tanks and fork tubes.
  const side = new T.Mesh(
    new T.BoxGeometry(0.4, 9, 3),
    new T.MeshBasicMaterial({ color: new T.Color(4, 4, 4.2) }),
  )
  side.position.set(-14, 6, 0)
  room.add(side)
  const env = pmrem.fromScene(room, 0.03).texture
  room.dispose()
  return env
}

const skyShader = {
  uniforms: {
    top: { value: new T.Color(0x3d7bd0) },
    horizon: { value: new T.Color(0xdfe9f2) },
    ground: { value: new T.Color(0x6f7766) },
    sun: { value: new T.Vector3(-0.35, 0.62, 0.45).normalize() },
    sunColor: { value: new T.Color(1, 0.93, 0.78) },
    haze: { value: 0 },
  },
  vertexShader: `varying vec3 dir;
    void main(){dir=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader: `varying vec3 dir;
    uniform vec3 top,horizon,ground,sun,sunColor;uniform float haze;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 d=normalize(dir);float h=d.y;
      vec3 c=mix(horizon,top,pow(clamp(h,0.,1.),.55));
      c=mix(c,ground,smoothstep(0.,-.08,h));
      float s=max(dot(d,sun),0.);
      c+=sunColor*(pow(s,900.)*14.+pow(s,24.)*.35+pow(s,4.)*.08)*(1.-haze*.7);
      // Soft fair-weather clouds above the horizon.
      vec2 uv=d.xz/(h+.12)*1.6;
      float cl=noise(uv)*.55+noise(uv*2.3)*.3+noise(uv*5.1)*.15;
      cl=smoothstep(.52-haze*.3,.8,cl)*smoothstep(.02,.2,h);
      c=mix(c,mix(vec3(1.),horizon*.9,haze),cl*(.75+haze*.25));
      c=mix(c,horizon*.92,haze*.55*(1.-smoothstep(0.,.5,h)));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
}

function tree(kind) {
  const parts = []
  if (kind === 'pine') {
    const trunk = new T.CylinderGeometry(45, 80, 1400, 7)
    trunk.translate(0, 700, 0)
    parts.push([trunk, 0])
    for (let i = 0; i < 4; i++) {
      const cone = new T.ConeGeometry(900 - i * 180, 1700 - i * 200, 9)
      cone.translate(0, 1500 + i * 900, 0)
      parts.push([cone, 1])
    }
  } else {
    const trunk = new T.CylinderGeometry(60, 110, 1900, 7)
    trunk.translate(0, 950, 0)
    parts.push([trunk, 0])
    for (const [x, y, z, r] of [
      [0, 2700, 0, 1150],
      [520, 2300, 260, 800],
      [-480, 2400, -200, 850],
      [100, 3300, -120, 760],
    ]) {
      const blob = new T.IcosahedronGeometry(r, 1)
      blob.translate(x, y, z)
      parts.push([blob, 1])
    }
  }
  return parts
}

// Instance a merged prop across three repeating tiles.
function scatter(group, geometry, material, items, castShadow = false) {
  const m = new T.InstancedMesh(geometry, material, items.length * 3)
  const mat4 = new T.Matrix4(),
    q = new T.Quaternion(),
    s = new T.Vector3(),
    p = new T.Vector3()
  let k = 0
  for (let tile = -1; tile <= 1; tile++)
    for (const it of items) {
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), it.rot || 0)
      s.setScalar(it.scale || 1)
      if (it.sy) s.y *= it.sy
      p.set(it.x + tile * TILE, it.y || 0, it.z)
      m.setMatrixAt(k++, mat4.compose(p, q, s))
      if (it.color) m.setColorAt(k - 1, it.color)
    }
  m.castShadow = castShadow
  m.receiveShadow = true
  m.frustumCulled = false
  group.add(m)
  return m
}

export function makeScenery(scene, renderer) {
  const pmrem = new T.PMREMGenerator(renderer)
  const studioEnv = studioEnvironment(pmrem)

  // Sky dome (world mode) and its environment map.
  const skyMat = new T.ShaderMaterial({
    ...skyShader,
    uniforms: T.UniformsUtils.clone(skyShader.uniforms),
    side: T.BackSide,
    depthWrite: false,
    fog: false,
  })
  const sky = new T.Mesh(new T.SphereGeometry(30000, 48, 24), skyMat)
  sky.renderOrder = -10
  sky.frustumCulled = false
  scene.add(sky)
  const envCache = new Map()
  function skyEnvironment(key) {
    if (envCache.has(key)) return envCache.get(key)
    const s = new T.Scene()
    const dome = new T.Mesh(new T.SphereGeometry(100, 32, 16), skyMat.clone())
    dome.material.uniforms = skyMat.uniforms
    s.add(dome)
    const env = pmrem.fromScene(s, 0.02, 1, 2000).texture
    dome.geometry.dispose()
    envCache.set(key, env)
    return env
  }

  const hemi = new T.HemisphereLight(0xcfe3ff, 0x5a5540, 0)
  scene.add(hemi)

  // World props live in a group that scrolls with the ride distance.
  const world = new T.Group()
  scene.add(world)
  const props = new T.Group()
  world.add(props)
  const grassTex = noiseTexture([92, 118, 62], 40, ['#5d7a3a70', '#a3a86580', '#3e5a2a60'])
  const dirtTex = noiseTexture([128, 104, 78], 46, ['#5a463370', '#c9b39270', '#3a302460'])
  const sandTex = noiseTexture([176, 156, 124], 34, ['#8c7a5c70', '#e0d2b070', '#6a5a4460'])
  const groundMat = new T.MeshStandardMaterial({ map: grassTex, roughness: 0.96, metalness: 0 })
  const ground = new T.Mesh(new T.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), groundMat)
  ground.position.y = -32
  ground.receiveShadow = true
  world.add(ground)
  for (const t of [grassTex, dirtTex, sandTex]) t.repeat.set(90000 / 2600, 90000 / 2600)

  const bark = new T.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.95 })
  const leaves = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, flatShading: true })
  function forest(kind, density, near) {
    const g = new T.Group()
    const parts = tree(kind)
    const trunk = mergeGeometries(parts.filter((p) => !p[1]).map((p) => p[0]))
    const crown = mergeGeometries(parts.filter((p) => p[1]).map((p) => p[0]))
    const items = []
    for (let i = 0; i < density; i++) {
      const side = rand() > 0.5 ? 1 : -1
      const z = side * (near + rand() ** 1.6 * 16000)
      const hue = kind === 'pine' ? 0.3 + rand() * 0.06 : 0.22 + rand() * 0.1
      items.push({
        x: rand() * TILE - TILE / 2,
        z,
        y: -30,
        rot: rand() * 6,
        scale: 0.7 + rand() * 0.7,
        sy: 0.85 + rand() * 0.4,
        color: new T.Color().setHSL(hue, 0.42 + rand() * 0.2, 0.2 + rand() * 0.1),
      })
    }
    scatter(g, trunk, bark, items)
    scatter(g, crown, leaves, items)
    return g
  }

  // Track furniture: kerb-side armco, tyre walls, marshal boards and a pit wall.
  function track() {
    const g = new T.Group()
    const rail = new T.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.85, roughness: 0.32 })
    const post = new T.MeshStandardMaterial({ color: 0x777b80, metalness: 0.7, roughness: 0.5 })
    for (const side of [-1, 1]) {
      const beam = new T.Mesh(new T.BoxGeometry(TILE * 3, 300, 40), rail)
      beam.position.set(0, 520, side * 7400)
      beam.castShadow = false
      g.add(beam)
    }
    const posts = []
    for (let x = -TILE / 2; x < TILE / 2; x += 2000)
      for (const side of [-1, 1]) posts.push({ x, z: side * 7430, y: 0 })
    scatter(g, new T.BoxGeometry(90, 900, 90).translate(0, 420, 0), post, posts)
    // Tyre stacks in alternating colours along the outside of the run-off.
    const tyre = new T.TorusGeometry(260, 110, 8, 18).rotateX(Math.PI / 2)
    const stacks = []
    for (let x = -TILE / 2; x < TILE / 2; x += 560)
      for (let h = 0; h < 3; h++)
        stacks.push({
          x,
          z: -7050,
          y: 80 + h * 210,
          color: new T.Color(Math.floor(x / 560) % 4 ? 0x1b1c1f : 0xe9e9e6),
        })
    scatter(g, tyre, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), stacks)
    // Distance boards and a long sponsor-free hoarding.
    const boards = []
    for (let i = 0; i < 3; i++)
      boards.push({
        x: -TILE / 2 + 2600 + i * 1400,
        z: 3500,
        y: 0,
        color: new T.Color(i % 2 ? 0xffffff : 0x2156c9),
      })
    scatter(
      g,
      new T.BoxGeometry(60, 1400, 900).translate(0, 1100, 0),
      new T.MeshStandardMaterial({ roughness: 0.6 }),
      boards,
    )
    const wall = new T.Mesh(
      new T.BoxGeometry(TILE * 3, 1000, 260),
      new T.MeshStandardMaterial({ color: 0xe7e9ec, roughness: 0.75 }),
    )
    wall.position.set(0, 470, 9200)
    g.add(wall)
    const stripe = new T.Mesh(
      new T.BoxGeometry(TILE * 3, 140, 270),
      new T.MeshStandardMaterial({ color: 0xd8321e, roughness: 0.6 }),
    )
    stripe.position.set(0, 900, 9200)
    g.add(stripe)
    // Gravel trap beside the asphalt run-off.
    const trap = new T.Mesh(
      new T.PlaneGeometry(TILE * 3, 3400).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ map: sandTex, roughness: 1 }),
    )
    trap.position.set(0, -28, -4900)
    trap.receiveShadow = true
    g.add(trap)
    g.add(forest('broad', 70, 12000))
    return g
  }

  function rocks(count, spread, near) {
    const g = new T.Group()
    const geo = new T.DodecahedronGeometry(1, 0)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * 1.3, pos.getY(i) * 0.7, pos.getZ(i))
    geo.computeVertexNormals()
    const items = []
    for (let i = 0; i < count; i++) {
      const side = rand() > 0.5 ? 1 : -1
      items.push({
        x: rand() * TILE - TILE / 2,
        z: side * (near + rand() ** 1.4 * spread),
        y: -40,
        rot: rand() * 6,
        scale: 40 + rand() ** 3 * 520,
        color: new T.Color().setHSL(0.08, 0.12, 0.3 + rand() * 0.25),
      })
    }
    scatter(g, geo, new T.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), items)
    return g
  }

  seed = 77
  const settings = {
    track: track(),
    forest: (() => {
      const g = forest('pine', 260, 3000)
      g.add(rocks(60, 4000, 2300))
      return g
    })(),
    rough: (() => {
      const g = rocks(180, 9000, 2200)
      g.add(forest('broad', 45, 7000))
      return g
    })(),
  }
  for (const g of Object.values(settings)) props.add(g)

  // Scenery can pass between the orbit camera and the bike, especially
  // with the wider camera distance for a rider or split layout. Slice away
  // near-side track furniture and vegetation, leaving the road intact.
  const sightLine = new T.Plane(new T.Vector3(0, 0, -1), 1400)
  props.traverse((mesh) => {
    if (mesh.isMesh && mesh.geometry.type !== 'PlaneGeometry') mesh.material.clippingPlanes = [sightLine]
  })

  // Crash sparks and dust share one particle cloud.
  const sparkCount = 160
  const sparkGeo = new T.BufferGeometry()
  sparkGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(sparkCount * 3), 3))
  const sparkMat = new T.PointsMaterial({
    color: 0xffb347,
    size: 22,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const sparks = new T.Points(sparkGeo, sparkMat)
  sparks.frustumCulled = false
  sparks.visible = false
  scene.add(sparks)
  const sparkSeeds = Array.from({ length: sparkCount }, () => [rand(), rand(), rand(), rand()])

  let current = '',
    currentSetting = ''
  const look = {
    studio: { env: 0.46, key: 2.1, back: 1.8, hemi: 0, exposure: 1, tone: T.NoToneMapping },
    engineering: { env: 0.62, key: 1.5, back: 1.4, hemi: 0.35, exposure: 1, tone: T.NoToneMapping },
    world: { env: 0.85, key: 3.1, back: 0.55, hemi: 0.55, exposure: 1.05, tone: T.ACESFilmicToneMapping },
  }
  const fog = new T.Fog(0xdfe9f2, 11000, 32000)

  function apply(mode, { key, back }) {
    if (!look[mode]) mode = 'studio'
    if (mode === current) return false
    current = mode
    const l = look[mode]
    renderer.toneMapping = l.tone
    renderer.toneMappingExposure = l.exposure
    scene.environmentIntensity = l.env
    key.intensity = l.key
    back.intensity = l.back
    hemi.intensity = l.hemi
    key.color.set(mode === 'world' ? 0xfff0d8 : 0xfffefa)
    back.color.set(mode === 'world' ? 0xbcd4ff : 0xe5f1ff)
    key.shadow.radius = mode === 'world' ? 2 : 3
    sky.visible = world.visible = mode === 'world'
    scene.fog = mode === 'world' ? fog : null
    if (mode === 'engineering') {
      scene.background = new T.Color(0xe9eff6)
      scene.environment = studioEnv
      hemi.color.set(0xeaf2ff)
      hemi.groundColor.set(0x8a95a5)
    } else if (mode === 'studio') {
      scene.background = null
      scene.environment = studioEnv
    } else {
      currentSetting = ''
      hemi.color.set(0xcfe3ff)
      hemi.groundColor.set(0x5a5540)
    }
    return true
  }

  // Per frame in world mode: choose the setting and scroll the props.
  function update(sim, roadCode, course, cameraZ) {
    const crashing = sim.crash && sim.crash !== '' && Number.isFinite(sim.crashAge) && sim.crashAge < 2.6
    updateSparks(sim, crashing)
    if (current !== 'world') return
    sightLine.normal.z = cameraZ >= 0 ? -1 : 1
    sightLine.constant = Math.max(1400, 6000 - Math.abs(cameraZ))
    const setting =
      course === 'curbs' || roadCode <= 1
        ? 'track'
        : roadCode === 4 || course === 'rocks'
          ? 'rough'
          : 'forest'
    const wet = roadCode === 1
    const key = setting + wet
    if (key !== currentSetting) {
      currentSetting = key
      for (const [name, g] of Object.entries(settings)) g.visible = name === setting
      groundMat.map = setting === 'rough' ? sandTex : setting === 'forest' ? dirtTex : grassTex
      groundMat.color.set(setting === 'forest' ? 0x9aa07a : 0xffffff)
      groundMat.needsUpdate = true
      const u = skyMat.uniforms
      u.haze.value = wet ? 1 : setting === 'rough' ? 0.25 : 0
      u.top.value.set(wet ? 0x7a8593 : setting === 'rough' ? 0x5f8fc9 : 0x3d7bd0)
      u.horizon.value.set(wet ? 0xb9c0c8 : setting === 'rough' ? 0xeadfcf : 0xdfe9f2)
      u.ground.value.set(setting === 'rough' ? 0x9a8468 : 0x5f6a52)
      fog.color.copy(u.horizon.value)
      fog.near = wet ? 6000 : setting === 'forest' ? 8000 : 11000
      fog.far = wet ? 22000 : 32000
      scene.environment = skyEnvironment(key)
      hemi.groundColor.set(setting === 'rough' ? 0x8a7458 : 0x4f5a3a)
    }
    const shift = ((sim.distance % TILE) + TILE) % TILE
    props.position.x = -shift
    const ofs = sim.distance / 2600
    for (const t of [grassTex, dirtTex, sandTex]) t.offset.x = ofs % 1
  }

  function updateSparks(sim, on) {
    sparks.visible = on
    if (!on) return
    const t = sim.crashAge
    const pos = sparkGeo.attributes.position
    const slide = sim.crash === 'Low-side'
    sparkMat.color.set(slide ? 0xffb347 : 0xcdb89a)
    sparkMat.size = slide ? 20 : 60
    sparkMat.opacity = Math.max(0, 1 - t / 2.6)
    const side = Math.sign(sim.lean || 1)
    for (let i = 0; i < sparkCount; i++) {
      const [a, b, c, d] = sparkSeeds[i]
      const age = (t * (1.5 + a) + d) % 0.8
      const vx = -(1500 + b * 3500) * age,
        vy = (600 + c * 1600) * age - 4900 * age * age
      pos.setXYZ(i, -120 + vx + (a - 0.5) * 300, Math.max(5, vy), side * (180 + (c - 0.5) * 300))
    }
    pos.needsUpdate = true
  }

  return {
    apply,
    update,
    studioEnv,
    get mode() {
      return current
    },
  }
}
