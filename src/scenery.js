import * as T from 'three'
import { studioEnvironment } from './studio.js'
import { surroundings } from './materials.js'
import trackBand from '../assets/scenes/track.webp?inline'
import trackLight from '../assets/scenes/track-light.webp?inline'
import dirtBand from '../assets/scenes/dirt.webp?inline'
import dirtLight from '../assets/scenes/dirt-light.webp?inline'

// Environment presets for the 3D view. Everything is bundled so the standalone
// build stays offline. The bike stays near the origin while the ground scrolls
// by sim.distance, so rocks are tiled and shifted along x.
//   studio      dark room with softbox reflections (default), see studio.js
//   engineering dark blueprint grid, transparent sectional bike
//   world       low sun, verges and a photographed place chosen by the surface
const TILE = 18000
// Low evening sun behind the bike and beyond the far side of the road. It
// stands higher than in the photographs, which keeps the shadows on the road.
const SUN = [-2650, 1150, -1900]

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

// Photographed places from Poly Haven (CC0). Each is a sharp band around the
// horizon, from 6 degrees below to 24 above, and a small full sphere for the
// light. Stored values are (radiance / 2) ^ (1 / 2.2). The road of the
// photographs runs along x.
const skyShader = {
  uniforms: {
    band: { value: null },
    sphere: { value: null },
    gain: { value: new T.Color(1, 1, 1) },
    // 1 turns the evening into an overcast day.
    overcast: { value: 0 },
    sun: { value: new T.Vector3(...SUN).normalize() },
    // The photographs clip the sun. It is added back in the reflections only.
    sunColor: { value: new T.Color(0, 0, 0) },
    // Reflections get more open sky behind the camera, like a large bounce.
    fill: { value: 0 },
  },
  vertexShader: `varying vec3 dir;
    void main(){dir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader: `varying vec3 dir;
    uniform sampler2D band,sphere;uniform vec3 gain,sun,sunColor;uniform float overcast,fill;
    vec3 light(sampler2D map,vec2 uv){return pow(textureLod(map,uv,0.).rgb,vec3(2.2))*2.;}
    void main(){
      vec3 d=normalize(dir);
      float turn=.5+atan(-d.z,-d.x)/6.2831853,rise=degrees(asin(clamp(d.y,-1.,1.)));
      vec3 c=light(sphere,vec2(turn,.5+rise/180.));
      if(rise>-6.&&rise<24.)
        c=mix(light(band,vec2(turn,(rise+6.)/30.)),c,max(smoothstep(18.,23.5,rise),smoothstep(-4.5,-6.,rise)));
      float grey=dot(c,vec3(.2126,.7152,.0722));
      c=mix(c,vec3(.93,.98,1.05)*mix(grey,.42,rise>0.?smoothstep(0.,5.,rise)*.85:0.),overcast*.86);
      c=c*gain+sunColor*pow(max(dot(d,sun),0.),1400.);
      c*=1.+fill*smoothstep(-.2,.9,d.z)*smoothstep(-.05,.25,d.y);
      // Fine noise hides the steps of an 8-bit sky.
      c*=1.+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.02;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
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

export function makeScenery(scene, renderer, invalidate = () => {}) {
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
  // The photographs decode on first use. Until then the sky is black, for a
  // frame or two.
  const loader = new T.TextureLoader()
  const photo = (url) => {
    const t = loader.load(url, () => {
      t.userData.ready = true
      currentSetting = ''
      invalidate()
    })
    t.wrapS = T.RepeatWrapping
    t.generateMipmaps = false
    t.minFilter = T.LinearFilter
    return t
  }
  const places = {}
  const photos = (dirt) =>
    (places[dirt ? 'dirt' : 'track'] ||= (dirt ? [dirtBand, dirtLight] : [trackBand, trackLight]).map(photo))
  const envCache = new Map()
  function skyEnvironment(key) {
    if (envCache.has(key)) return envCache.get(key)
    const s = new T.Scene()
    const dome = new T.Mesh(new T.SphereGeometry(100, 32, 16), skyMat.clone())
    dome.material.uniforms = skyMat.uniforms
    s.add(dome)
    const gain = skyMat.uniforms.gain.value,
      seen = gain.clone()
    // Light keeps more of its own color than the darkened view of the place.
    gain.setRGB(0.95, 0.9, 0.86)
    skyMat.uniforms.fill.value = 0.7
    skyMat.uniforms.sunColor.value.setRGB(90, 58, 30).multiplyScalar(1 - skyMat.uniforms.overcast.value)
    const env = pmrem.fromScene(s, 0, 1, 2000).texture
    skyMat.uniforms.sunColor.value.setRGB(0, 0, 0)
    skyMat.uniforms.fill.value = 0
    gain.copy(seen)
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
        `varying vec2 spot;uniform sampler2D grain;uniform float streak,shift;uniform vec3 dry;
        vec4 blades(vec2 p,float size){vec2 dx=dFdx(p),dy=dFdy(p);dx.x+=streak;return textureGrad(grain,p/size,dx/size,dy/size);}\n` +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.a*=1.-smoothstep(16000.,42000.,length(spot-vec2(shift,0.)));
          float near=blades(spot,900.).b,wide=blades(spot.yx,9000.).a,far=blades(spot,41000.).a;
          diffuseColor.rgb=mix(diffuseColor.rgb,dry,smoothstep(.35,.65,wide*.6+far*.4))*(.35+near*.9+wide*.4);`,
        )
    }
    m.customProgramCacheKey = () => 'verge'
    return m
  }
  // The far ground gives way to the photographed one.
  const groundMat = verged(0xffffff, { transparent: true, depthWrite: false })
  const ground = new T.Mesh(new T.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), groundMat)
  ground.position.y = -32
  ground.renderOrder = -5
  world.add(ground)
  function rocks(count, spread, near) {
    const g = new T.Group()
    const geo = new T.IcosahedronGeometry(1, 3)
    const pos = geo.attributes.position,
      v = new T.Vector3()
    // Weathered lumps: a few chipped faces on a rounded stone.
    const cuts = Array.from({ length: 9 }, () => [
      new T.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
      0.62 + rand() * 0.25,
    ])
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      for (const [n, d] of cuts) v.addScaledVector(n, -Math.max(0, v.dot(n) - d) * 0.9)
      pos.setXYZ(i, v.x * 1.3, v.y * 0.75, v.z)
    }
    geo.computeVertexNormals()
    const items = []
    for (let i = 0; i < count; i++) {
      const side = rand() > 0.5 ? 1 : -1
      items.push({
        x: rand() * TILE - TILE / 2,
        z: side * (near + rand() ** 1.4 * spread),
        y: -40,
        rot: rand() * 6,
        scale: 25 + rand() ** 4 * 260,
        color: new T.Color().setHSL(0.09, 0.16, 0.13 + rand() * 0.13),
      })
    }
    scatter(g, geo, verged(0xffffff), items)
    return g
  }

  seed = 77
  const settings = { track: new T.Group(), forest: rocks(60, 5000, 2300), rough: rocks(150, 9000, 2200) }
  props.add(...Object.values(settings))

  // Scenery can pass between the orbit camera and the bike when zoomed out.
  // Slice away the near side then, leaving the road and ground intact.
  const sightLine = new T.Plane(new T.Vector3(0, 0, -1), 1400)
  props.traverse((mesh) => {
    if (mesh.isMesh) mesh.material.clippingPlanes = [sightLine]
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
    world: { env: 1.25, key: 2.9, back: 0, hemi: 0, exposure: 0.9 },
  }
  const fog = new T.Fog(0x8d7f78, 9000, 60000)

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
      const [grass, dry] = { track: [0x2c331d, 0x4a442e], forest: [0x33352a, 0x463c30], rough: [0x6b5d49, 0x7f6f58] }[setting]
      groundMat.color.set(wet ? 0x272b22 : grass)
      verge.dry.value.set(wet ? 0x37372f : dry)
      const u = skyMat.uniforms
      const [band, sphere] = photos(setting !== 'track')
      u.band.value = band
      u.sphere.value = sphere
      u.overcast.value = +wet
      u.gain.value.set(...(wet ? [0.4, 0.4, 0.4] : setting === 'track' ? [0.4, 0.35, 0.33] : [0.36, 0.32, 0.29]))
      fog.color.set(wet ? 0x55585c : setting === 'track' ? 0x4d4844 : 0x5a4c3c)
      if (!band.userData.ready || !sphere.userData.ready) return
      // Cloud hides the sun, so the light turns even and cool.
      sunlight.color.set(wet ? 0xc9d3e2 : 0xffd2ab)
      sunlight.intensity = wet ? 0.3 : look.world.key
      sunlight.shadow.intensity = wet ? 0.45 : 1
      scene.environment = skyEnvironment(key)
    }
    const shift = ((sim.distance % TILE) + TILE) % TILE
    props.position.x = -shift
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
