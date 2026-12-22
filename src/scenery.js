import * as T from 'three'
import { studioEnvironment } from './studio.js'
import { surroundings } from './materials.js'

// Environment presets for the 3D view. Everything is procedural so the
// standalone build stays offline. The bike stays near the origin while the
// world scrolls by sim.distance, so scenery is tiled and shifted along x.
//   studio      dark room with softbox reflections (default), see studio.js
//   engineering dark blueprint grid, transparent sectional bike
//   world       low sun, haze, verges and a setting chosen by the surface
const TILE = 18000
// Low evening sun beyond the far side of the road, in the default view.
const SUN = [-1700, 1250, -2900]

// Filmic response for every mode: AgX with the contrast and color of a
// photographic print. Highlights roll off to white instead of clipping.
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = pow( AgXToneMapping( color ), vec3( 1. / 2.2 ) );
    c = max( mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, 1.34 ), 0. );
    c = mix( c, c * c * ( 3. - 2. * c ), .8 );
    return pow( c, vec3( 2.2 ) );
  }`,
)

let seed = 1
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647

// Distant scenery is painted on long strips. A small canvas, enlarged, gives
// the soft focus of a background behind a sharp subject. The sun is behind it,
// so the masses are dark with warm upper edges.
const STRIP = [1536, 192]
function strip(paint) {
  const [w, h] = STRIP
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  paint(ctx, w, h, (x, r, draw) => {
    for (const i of [-w, 0, w]) if (x + i > -r && x + i < w + r) draw(x + i)
  })
  // Shrinking averages the brush strokes away. Canvas filters are not portable.
  const small = document.createElement('canvas')
  small.width = w / 4
  small.height = h / 4
  const out = small.getContext('2d')
  out.imageSmoothingQuality = 'high'
  out.drawImage(c, 0, 0, w / 4, h / 4)
  const t = new T.CanvasTexture(small)
  t.wrapS = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const tone = (r, g, b, k, a = 1) => `rgba(${(r * k) | 0},${(g * k) | 0},${(b * k) | 0},${a})`
const paintings = {
  // Rounded crowns in overlapping clumps.
  trees: (ctx, w, h, wrapped) => {
    for (let i = 0; i < 90; i++) {
      const size = 26 + rand() * 34,
        top = h * (0.12 + rand() * 0.42),
        shade = 0.7 + rand() * 0.5
      const puffs = Array.from({ length: 34 }, () => [rand() - 0.5, rand(), rand()])
      wrapped(rand() * w, size * 2, (x) => {
        ctx.fillStyle = tone(44, 42, 30, shade * 0.6)
        ctx.fillRect(x - 2, top + size, 4, h)
        for (const [a, b, d] of puffs) {
          const y = top + size * (0.3 + b * 1.7)
          ctx.fillStyle = tone(86, 84, 50, shade * (1.25 - b * 0.85), 0.75)
          ctx.beginPath()
          ctx.ellipse(x + a * size * (1.1 + b), y, 5 + d * 9, 4 + d * 6, 0, 0, 7)
          ctx.fill()
        }
      })
    }
    ctx.fillStyle = tone(60, 60, 36, 0.7)
    ctx.fillRect(0, h * 0.86, w, h)
  },
  pines: (ctx, w, h, wrapped) => {
    for (let i = 0; i < 120; i++) {
      const top = h * (rand() ** 1.4 * 0.55),
        spread = 13 + rand() * 13,
        shade = 0.45 + (i / 120) * 0.6
      const jag = Array.from({ length: 16 }, rand)
      wrapped(rand() * w, 40, (x) => {
        ctx.fillStyle = tone(48, 38, 28, shade)
        ctx.fillRect(x - 1.5, top, 3, h)
        for (let k = 0; k < 15; k++) {
          const y = top + (k / 15) * (h * 0.94 - top) * 0.86,
            half = spread * (0.12 + (k / 15) * 0.95) * (0.7 + jag[k] * 0.6)
          ctx.fillStyle = tone(58, 70, 48, shade * (1.2 - (k / 15) * 0.55), 0.85)
          ctx.beginPath()
          ctx.moveTo(x, y - 9)
          ctx.lineTo(x + half, y + 8 + jag[k + 1] * 5)
          ctx.lineTo(x, y + 4)
          ctx.lineTo(x - half, y + 8 + jag[k] * 5)
          ctx.fill()
        }
      })
    }
  },
  scrub: (ctx, w, h, wrapped) => {
    for (let i = 0; i < 420; i++) {
      const y = h * (0.55 + rand() * 0.45),
        r = 6 + rand() * 24,
        shade = 0.6 + rand() * 0.6,
        green = rand()
      wrapped(rand() * w, 30, (x) => {
        ctx.fillStyle = tone(112 - green * 34, 94, 58, shade, 0.7)
        ctx.beginPath()
        ctx.ellipse(x, y, r, r * 0.5, 0, 0, 7)
        ctx.fill()
      })
    }
    ctx.fillStyle = tone(100, 82, 56, 0.8)
    ctx.fillRect(0, h * 0.92, w, h)
  },
  // Wire mesh is far below one pixel here, so it is a thin veil with posts.
  fence: (ctx, w, h) => {
    ctx.fillStyle = 'rgba(70,68,66,.16)'
    ctx.fillRect(0, h * 0.1, w, h)
    ctx.fillStyle = 'rgba(54,52,50,.85)'
    for (let x = 0; x < w; x += w / 16) ctx.fillRect(x, h * 0.06, 5, h)
    for (const y of [0.1, 0.4, 0.7]) ctx.fillRect(0, h * y, w, 2)
  },
}

const skyShader = {
  uniforms: {
    top: { value: new T.Color() },
    horizon: { value: new T.Color() },
    ground: { value: new T.Color() },
    hills: { value: new T.Color() },
    sun: { value: new T.Vector3(...SUN).normalize() },
    sunColor: { value: new T.Color(1, 0.66, 0.42) },
    haze: { value: 0 },
    ridge: { value: 1 },
    // Extra light behind the camera, only in the reflections.
    fill: { value: 0 },
  },
  vertexShader: `varying vec3 dir;
    void main(){dir=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader: `varying vec3 dir;
    uniform vec3 top,horizon,ground,hills,sun,sunColor;uniform float haze,ridge,fill;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 d=normalize(dir);float h=d.y;
      vec3 c=mix(horizon,top,pow(clamp(h*1.15,0.,1.),.62));
      float s=max(dot(d,sun),0.),clear=1.-haze;
      c+=sunColor*(pow(s,700.)*10.+pow(s,30.)*.5+pow(s,5.)*.3)*(.12+.88*clear);
      // Long, thin evening clouds.
      vec2 uv=d.xz/(max(h,0.)+.16)*vec2(.55,1.7);
      float cl=noise(uv)*.55+noise(uv*2.3)*.3+noise(uv*5.1)*.15;
      cl=smoothstep(.46-haze*.2,.8,cl)*smoothstep(.02,.24,h);
      c=mix(c,mix(horizon*1.12+sunColor*.12*pow(s,3.)*clear,horizon*.74,haze),cl*(.42+haze*.3));
      // Two hazy ridges close off the horizon.
      vec2 a=normalize(d.xz+1e-5);
      float soft=max(fwidth(h),.0025);
      for(int i=0;i<2;i++){
        float f=float(i),k=5.+f*4.;
        float line=ridge*(.075-f*.03)*(.35+noise(a*k+f*7.)*.8+noise(a*k*3.7)*.22);
        c=mix(c,mix(hills,horizon,.62-f*.24+haze*.2),smoothstep(line+soft,line-soft,h));
      }
      c=mix(c,ground,smoothstep(.0,-.05,h));
      if(fill>0.){
        // A bright band of open sky over the near side draws clean highlights.
        float side=smoothstep(-.35,.9,d.z);
        c+=fill*vec3(.86,.93,1.)*side*(smoothstep(.02,.16,h)*.55+exp(-pow((h-.42)/.11,2.))*2.8);
      }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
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
    skyMat.uniforms.fill.value = 1.25
    const env = pmrem.fromScene(s, 0.02, 1, 2000).texture
    skyMat.uniforms.fill.value = 0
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
  // Verge texture from the shared noise: blades or gravel up close, uneven
  // growth further out, smeared along the road by travel.
  const verge = {
    grain: surroundings.grain,
    shift: { value: 0 },
    streak: { value: 0 },
    dry: { value: new T.Color() },
  }
  const verged = (color, material = {}) => {
    const m = new T.MeshLambertMaterial({ color, ...material })
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, verge)
      shader.vertexShader =
        'varying vec2 spot;uniform float shift;\n' +
        shader.vertexShader.replace(
          '#include <fog_vertex>',
          '#include <fog_vertex>\nspot=(modelMatrix*vec4(position,1.)).xz+vec2(shift,0.);',
        )
      shader.fragmentShader =
        `varying vec2 spot;uniform sampler2D grain;uniform float streak;uniform vec3 dry;
        vec4 blades(vec2 p,float size){vec2 dx=dFdx(p),dy=dFdy(p);dx.x+=streak;return textureGrad(grain,p/size,dx/size,dy/size);}\n` +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float near=blades(spot,900.).b,wide=blades(spot.yx,9000.).a,far=blades(spot,41000.).a;
          diffuseColor.rgb=mix(diffuseColor.rgb,dry,smoothstep(.35,.65,wide*.6+far*.4))*(.35+near*.9+wide*.4);`,
        )
    }
    m.customProgramCacheKey = () => 'verge'
    return m
  }
  const groundMat = verged(0xffffff)
  const ground = new T.Mesh(new T.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), groundMat)
  ground.position.y = -32
  ground.renderOrder = 5
  world.add(ground)
  const place = (g, geometry, material, x, y, z) => {
    const m = new T.Mesh(geometry, material)
    m.position.set(x, y, z)
    g.add(m)
    return m
  }

  // Painted strips on both sides, each with its own repeat length.
  const strips = []
  function backdrop(g, name, z, height, period, color) {
    const map = strip(paintings[name])
    map.repeat.x = 88000 / period
    strips.push([map, period])
    const material = new T.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, side: T.DoubleSide })
    for (const side of [-1, 1]) {
      const m = place(g, new T.PlaneGeometry(88000, height), material, 0, height / 2 - 60, side * z)
      m.userData.still = true
      m.renderOrder = -z / 1000
    }
  }

  // Circuit: gravel trap, concrete wall, catch fence and a distant tree line.
  function track() {
    const g = new T.Group()
    const wall = new T.MeshLambertMaterial({ color: 0x5f5c58 }),
      band = new T.MeshLambertMaterial({ color: 0x5f2016 }),
      joint = new T.MeshLambertMaterial({ color: 0x35332f })
    const joints = []
    for (const side of [-1, 1]) {
      place(g, new T.BoxGeometry(TILE * 3, 780, 260), wall, 0, 360, side * 9200)
      place(g, new T.BoxGeometry(TILE * 3, 120, 270), band, 0, 690, side * 9200)
      for (let x = -TILE / 2; x < TILE / 2; x += 3000) joints.push({ x, z: side * 9200 })
    }
    scatter(g, new T.BoxGeometry(36, 640, 268).translate(0, 310, 0), joint, joints)
    const boards = [0, 1, 2].map((i) => ({
      x: -TILE / 2 + 2600 + i * 1400,
      z: 7900,
      color: new T.Color(i % 2 ? 0x8f8b82 : 0x1f3c78),
    }))
    scatter(g, new T.BoxGeometry(60, 900, 700).translate(0, 900, 0), new T.MeshLambertMaterial(), boards)
    place(g, new T.PlaneGeometry(TILE * 3, 3000).rotateX(-Math.PI / 2), verged(0x7a6a52), 0, -28, -5200).renderOrder = 4
    backdrop(g, 'fence', 9600, 3000, 36000, 0xffffff)
    backdrop(g, 'trees', 21000, 3300, 52000, 0xffffff)
    backdrop(g, 'trees', 31000, 5400, 83000, 0xd8d0c8)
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
        scale: 40 + rand() ** 3 * 420,
        color: new T.Color().setHSL(0.07, 0.16, 0.13 + rand() * 0.13),
      })
    }
    scatter(g, geo, new T.MeshLambertMaterial({ flatShading: true }), items)
    return g
  }

  seed = 77
  const settings = {
    track: track(),
    forest: (() => {
      const g = rocks(70, 4000, 2300)
      backdrop(g, 'pines', 6200, 7400, 31000, 0xb8b0a4)
      backdrop(g, 'pines', 11500, 8600, 43000, 0xe6dccf)
      backdrop(g, 'pines', 19000, 10500, 67000, 0xffffff)
      return g
    })(),
    rough: (() => {
      const g = rocks(190, 9000, 2200)
      backdrop(g, 'scrub', 12500, 1500, 37000, 0xffffff)
      backdrop(g, 'scrub', 24000, 2300, 61000, 0xffffff)
      return g
    })(),
  }
  // Strips repeat on their own length and stay outside the scrolling group.
  for (const g of Object.values(settings)) {
    const fixed = new T.Group()
    for (const m of g.children.filter((m) => m.userData.still)) fixed.add(m)
    const moving = new T.Group()
    for (const m of [...g.children]) moving.add(m)
    g.add(moving, fixed)
    g.userData.moving = moving
    props.add(g)
  }

  // Scenery can pass between the orbit camera and the bike when zoomed out.
  // Slice away the near side then, leaving the road and ground intact.
  const sightLine = new T.Plane(new T.Vector3(0, 0, -1), 1400)
  props.traverse((mesh) => {
    if (mesh.isMesh && mesh.renderOrder !== 4) mesh.material.clippingPlanes = [sightLine]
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
    studio: { env: 0.8, key: 1.25, back: 0, hemi: 0, exposure: 1.08 },
    engineering: { env: 0.55, key: 1.1, back: 0.8, hemi: 0.3, exposure: 0.95 },
    world: { env: 1.3, key: 2.5, back: 0, hemi: 0, exposure: 0.95 },
  }
  const fog = new T.Fog(0x8d7f78, 3500, 40000)

  let sunlight
  function apply(mode, { key, back }) {
    sunlight = key
    if (!look[mode]) mode = 'studio'
    if (mode === current) return false
    current = mode
    const l = look[mode]
    renderer.toneMapping = T.CustomToneMapping
    renderer.toneMappingExposure = l.exposure
    scene.environmentIntensity = l.env
    key.intensity = l.key
    back.intensity = l.back
    hemi.intensity = l.hemi
    // Unused lights would still cost time in every pixel.
    back.visible = l.back > 0
    hemi.visible = l.hemi > 0
    key.color.set(mode === 'world' ? 0xffd2ab : 0xfff4e6)
    key.position.set(...(mode === 'world' ? SUN : [-300, 3700, 800]))
    key.shadow.intensity = 1
    back.position.set(-1, 1.6, -3)
    surroundings.nearby.value = mode === 'world' ? 0 : 1 / 3400
    back.color.set(mode === 'world' ? 0xbcd4ff : 0xe5f1ff)
    key.shadow.radius = mode === 'world' ? 4.5 : 4
    sky.visible = world.visible = mode === 'world'
    scene.fog = mode === 'world' ? fog : null
    if (mode === 'engineering') {
      renderer.setClearColor(0x05080f)
      scene.environment = studioEnv
      hemi.color.set(0xbcd4ff)
      hemi.groundColor.set(0x1b2c4a)
    } else if (mode === 'studio') {
      renderer.setClearColor(0x050506)
      scene.environment = studioEnv
    } else {
      currentSetting = ''
    }
    return true
  }

  // Per frame in world mode: choose the setting and scroll the props.
  function update(sim, roadCode, course, cameraZ) {
    const crashing = sim.crash && sim.crash !== '' && Number.isFinite(sim.crashAge) && sim.crashAge < 2.6
    updateSparks(sim, crashing)
    if (current !== 'world') return
    sightLine.normal.z = cameraZ >= 0 ? -1 : 1
    // Continuous, so nothing pops while the camera orbits.
    sightLine.constant = Math.max(1400, 1400 + (3400 - Math.abs(cameraZ)) * 40)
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
      const [grass, dry] = { track: [0x3c4429, 0x5b5239], forest: [0x33352a, 0x463c30], rough: [0x6b5d49, 0x7f6f58] }[setting]
      groundMat.color.set(grass)
      verge.dry.value.set(dry)
      const u = skyMat.uniforms
      const dusk = wet
        ? [0x474c55, 0x7c7c7f, 0x4c4c4c, 0x4b4f55]
        : setting === 'rough'
          ? [0x525a69, 0xa59182, 0x5b4f43, 0x5c4b41]
          : [0x3f4857, 0x978a84, 0x4a463f, 0x4a4846]
      ;[u.top, u.horizon, u.ground, u.hills].forEach((c, i) => c.value.set(dusk[i]))
      u.haze.value = wet ? 1 : setting === 'rough' ? 0.2 : 0
      u.ridge.value = setting === 'rough' ? 1.9 : 1
      fog.color.copy(u.horizon.value)
      fog.near = wet ? 2000 : 3500
      fog.far = wet ? 30000 : 42000
      // Cloud hides the sun, so the light turns even and cool.
      sunlight.color.set(wet ? 0xc9d3e2 : 0xffd2ab)
      sunlight.intensity = wet ? 0.3 : look.world.key
      sunlight.shadow.intensity = wet ? 0.45 : 1
      scene.environment = skyEnvironment(key)
    }
    const shift = ((sim.distance % TILE) + TILE) % TILE
    settings[setting].userData.moving.position.x = -shift
    for (const [map, period] of strips) map.offset.x = (sim.distance / period) % 1
    verge.shift.value = sim.distance % 369000
    verge.streak.value = Math.min(320, Math.abs(sim.speed || 0) * 8)
  }

  function updateSparks(sim, on) {
    // three.js hides an object only for a strict false.
    sparks.visible = !!on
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
