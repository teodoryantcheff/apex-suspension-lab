import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { makeRoad } from './road.js'
import { makeBike } from './model.js'
import { makeScenery } from './scenery.js'
import { shots, flight } from './cameras.js'

export function createView(host, onOrbit, invalidate) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  const canvas = renderer.domElement
  host.prepend(canvas)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(26, 1, 25, 40000)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.enableDamping = true
  controls.dampingFactor = 0.15
  controls.minPolarAngle = 0.06
  controls.maxPolarAngle = Math.PI / 2 - 0.012
  let fly = null
  controls.addEventListener('start', () => {
    fly = null
    onOrbit()
  })
  controls.addEventListener('change', invalidate)
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.localClippingEnabled = true
  const scenery = makeScenery(scene, renderer)
  scene.environment = scenery.studioEnv
  scene.environmentIntensity = 0.46
  const key = new T.DirectionalLight(0xfffefa, 2.1)
  key.position.set(-1400, 3200, 1750)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  key.castShadow = true
  renderer.shadowMap.autoUpdate = false
  let previousPose = ''
  Object.assign(key.shadow.camera, {
    left: -1360,
    right: 1360,
    bottom: -1200,
    top: 1760,
    near: 100,
    far: 6700,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1536, 1536)
  key.shadow.normalBias = 3
  key.shadow.bias = -0.0002
  key.shadow.radius = 3
  const back = new T.DirectionalLight(0xe5f1ff, 1.8)
  back.position.set(1, 3, -4)
  scene.add(key, back)
  const floor = new T.Mesh(
    new T.PlaneGeometry(23000, 23000),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { offset: { value: 0 }, blueprint: { value: 0 } },
      vertexShader: `varying vec2 world;
    void main(){world=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 world;
    uniform float offset,blueprint;
    float lines(vec2 uv){vec2 l=abs(fract(uv-.5)-.5)/fwidth(uv);return 1.-min(1.,min(l.x,l.y));}
    void main(){
      vec2 p=world+vec2(offset,0.);
      float fade=1.-smoothstep(600.,4500.,length(world*vec2(1.,1.5)));
      if(blueprint>.5){
        // 100 mm minor and 500 mm major grid with a bold centre datum.
        float minor=lines(p/100.)*.22,major=lines(p/500.)*.55;
        float datum=1.-smoothstep(0.,2.*fwidth(world.y),abs(world.y));
        float fadeB=1.-smoothstep(1500.,7000.,length(world*vec2(1.,1.3)));
        gl_FragColor=vec4(.16,.39,.72,max(max(minor,major),datum*.8)*fadeB);
        return;
      }
      float a=lines(p/295.)*.19*fade;
      gl_FragColor=vec4(.45,.49,.55,a);
    }`,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  function shadow(w, h, o) {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const ctx = c.getContext('2d'),
      grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
    grad.addColorStop(0, 'rgba(16,18,24,1)')
    grad.addColorStop(0.47, 'rgba(22,24,31,.45)')
    grad.addColorStop(1, 'rgba(33,38,47,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 256)
    const plane = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(c),
        transparent: true,
        opacity: o,
        depthWrite: false,
      }),
    )
    plane.rotation.x = -Math.PI / 2
    plane.position.y = 0.2
    scene.add(plane)
    return plane
  }
  const shade = shadow(3080, 920, 0.34),
    shade2 = shadow(1870, 630, 0.32)
  const contacts = [0, 1].map(() => [shadow(775, 302, 0.42), shadow(362, 166, 0.82)])
  const bumpGeometry = new T.PlaneGeometry(1, 1100, 60, 1)
  bumpGeometry.rotateX(-Math.PI / 2)
  const attr = bumpGeometry.attributes.position
  for (let i = 0; i < attr.count; i++) {
    const u = attr.getX(i) + 0.5
    attr.setXYZ(i, u, Math.sin(u * Math.PI) ** 2, attr.getZ(i))
  }
  bumpGeometry.computeVertexNormals()
  const obstacle = new T.Mesh(
    bumpGeometry,
    new T.MeshStandardMaterial({ color: 0x747981, roughness: 0.7, side: T.DoubleSide }),
  )
  scene.add(obstacle)
  const road = makeRoad(scene)
  let bike,
    second,
    layout = 'single',
    fullWidth,
    withRider = false,
    showingLift = false,
    camMode = '3D',
    W = 1,
    H = 1
  // Panels can cover part of the canvas. Frame the bike in what stays visible.
  let inset = { left: 0, right: 0, top: 0, bottom: 0 }
  const goal = new T.Vector3()
  const shift = { x: 0, y: 0 },
    shiftFrom = { x: 0, y: 0 }
  function aim(e = 1) {
    const x = (inset.right - inset.left) / 2,
      y = (inset.bottom - inset.top) / 2
    shift.x = shiftFrom.x + (x - shiftFrom.x) * e
    shift.y = shiftFrom.y + (y - shiftFrom.y) * e
    camera.setViewOffset(W, H, shift.x, shift.y, W, H)
  }
  function setView(view, glide = false, keep = false) {
    // Drain any inertia left by an orbit before placing the preset camera.
    controls.enableDamping = false
    controls.update()
    controls.enableDamping = true
    camMode = shots[view] ? view : '3D'
    const shot = shots[camMode]
    const freeW = Math.max(120, W - inset.left - inset.right),
      freeH = Math.max(120, H - inset.top - inset.bottom)
    const height = shot.at
      ? Math.max(shot.size, (shot.size * 1.12 * freeH) / freeW)
      : Math.max((2540 * freeH) / freeW, withRider ? 2250 : showingLift ? 1930 : 1650) *
        (shot.fit ? Math.max(0.85, Math.min(1, (freeW / freeH) * 0.68)) : 1)
    goal
      .set(...shot.dir)
      .normalize()
      .multiplyScalar((height * (H / freeH)) / 0.46)
    if (glide) {
      Object.assign(shiftFrom, shift)
      fly = flight(camera.position.clone().sub(controls.target), controls.target)
    } else if (!keep) fly = null
    if (!fly) {
      aim()
      if (!shot.at) controls.target.set(45, withRider ? 750 : 536, 0)
      camera.position.copy(goal).add(controls.target)
      controls.update()
    }
    invalidate()
  }
  function resize() {
    fullWidth = host.clientWidth
    if (!fullWidth || !host.clientHeight) return
    W = layout === 'split' ? Math.floor(fullWidth / 2) : fullWidth
    H = host.clientHeight
    renderer.setSize(fullWidth, H)
    camera.aspect = W / H
    if (fly) camera.setViewOffset(W, H, shift.x, shift.y, W, H)
    controls.minDistance = 430
    controls.maxDistance = 16000
    setView(camMode, false, true)
  }
  new ResizeObserver(resize).observe(host)
  resize()
  function render(sim, reference, options) {
    const look = ['studio', 'engineering', 'world'].includes(options.mode) ? options.mode : 'studio'
    if (scenery.apply(look, { key, back })) {
      floor.material.uniforms.blueprint.value = look === 'engineering' ? 1 : 0
      previousPose = ''
    }
    options = { ...options, engineering: look === 'engineering' }
    const next = reference ? options.layout : 'single'
    const liftRun = sim.course === 'launch' || sim.course === 'endo'
    if (layout !== next || withRider !== options.rider || liftRun !== showingLift) {
      showingLift = liftRun
      layout = next
      withRider = options.rider
      resize()
    }
    if (reference && !second) second = build(reference.p)
    const split = layout === 'split'
    renderer.setScissorTest(split)
    renderer.setViewport(0, 0, W, H)
    renderer.setScissor(0, 0, W, H)
    bike.root.visible = true
    if (second) second.root.visible = !!reference && !split
    bike.display?.({ ...options, ghost: false })
    if (reference) {
      second.display?.({ ...options, ghost: !split })
      if (!split) second.move(reference)
    }
    const a = pass(sim, bike, options)
    if (split) {
      renderer.setViewport(W, 0, fullWidth - W, H)
      renderer.setScissor(W, 0, fullWidth - W, H)
      bike.root.visible = false
      second.root.visible = true
      a.b = pass(reference, second, options)
    }
    return a
  }
  function pass(sim, model, options) {
    model.setSection?.(camera.position)
    const points = model.move(sim)
    const shot = shots[camMode],
      inspect = !!shot.tire
    const center = 490 * Math.sin((sim.lean * Math.PI) / 180)
    const target = shot.at
      ? points[shot.at].clone().add(new T.Vector3(...shot.offset))
      : new T.Vector3(45, (withRider ? 750 : 536) + Math.max(0, sim.heave * 0.91), center)
    if (fly && model === bike) {
      const offset = new T.Vector3()
      const e = fly(goal, target.clone(), offset, target)
      aim(e)
      if (e < 1) invalidate()
      else fly = null
      camera.position.copy(target).add(offset)
    } else camera.position.sub(controls.target).add(target)
    controls.target.copy(target)
    if (model === bike) controls.update()
    const outdoor = scenery.mode === 'world',
      blueprint = scenery.mode === 'engineering'
    const textured =
      outdoor || options.road || sim.p.road > 0 || ['curbs', 'jump', 'wash', 'rocks'].includes(sim.course)
    road(sim, textured, outdoor)
    const roadCode = ['jump', 'rocks'].includes(sim.course) ? 3 : sim.course === 'wash' ? 4 : sim.p.road
    scenery.update(sim, roadCode, sim.course, camera.position.z)
    floor.visible = !textured || blueprint
    floor.position.y = textured ? 3 : 0
    obstacle.visible = !textured && Math.abs(sim.obstacle - sim.distance) < 4000
    if (obstacle.visible) {
      obstacle.position.x = sim.obstacle - sim.distance
      obstacle.scale.set(Math.max(800, sim.p.bump * 22), sim.p.bump, 1)
    }
    const { front, rear } = points
    shade.position.z = shade2.position.z = points.cg.z * 0.83
    const patches = [front, rear].map((v, i) => {
      const w = i ? sim.r : sim.f
      const pt = v.clone()
      pt.z -= Math.sin((sim.lean * Math.PI) / 180) * (i ? 91 : 58)
      pt.y = w.road
      for (const s of contacts[i]) {
        s.position.y = w.road + 1
        s.visible = w.normal > 1
        s.position.x = pt.x
        s.position.z = pt.z
        s.scale.x = Math.max(0.5, Math.min(1.35, Math.sqrt(w.load * 2)))
      }
      return pt
    })
    floor.material.uniforms.offset.value = blueprint ? sim.roll % 500 : sim.roll % 295
    // Spinning wheels need no new shadow pass while the chassis is steady.
    const pose = [
      sim.lean * 4,
      sim.steer * 200,
      sim.shift,
      sim.p.tuck,
      sim.p.hang,
      +options.rider,
      +options.cutaway,
      sim.p.height,
      sim.p.base,
      sim.rake * 10,
      sim.r.y,
      sim.f.y,
      sim.r.travel,
      sim.f.travel,
      (sim.pitch || 0) * 2000,
      (sim.riderLean || 0) * 4,
      sim.crash ? sim.crashAge * 30 : 0,
      Number.isFinite(sim.wheelbase) ? sim.wheelbase : 0,
    ]
      .map(Math.round)
      .join('/')
    renderer.shadowMap.needsUpdate = previousPose !== pose || layout !== 'single' || textured
    previousPose = pose
    renderer.render(scene, camera)
    const projection = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const projectPoint = (v) => {
      const a = v.clone().applyMatrix4(projection)
      return [((1 + a.x) * W) / 2, ((1 - a.y) * H) / 2]
    }
    return { points, patches, project: projectPoint, W, H, inspect }
  }
  function build(p) {
    const model = makeBike(scene, p)
    model.root.traverse((o) => {
      if (o.isMesh && !o.material.transparent) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    return model
  }
  return {
    render,
    setView,
    // Takes effect with the next setView or resize.
    setInset(next) {
      for (const k of Object.keys(inset)) inset[k] = next[k] || 0
    },
    zoom(f) {
      fly = null
      camera.position.sub(controls.target).multiplyScalar(f).add(controls.target)
      controls.update()
    },
    setSeat(p, i = 0) {
      ;(i ? second : bike)?.setSeat(p.height)
    },
    build(p) {
      previousPose = ''
      bike?.dispose()
      second?.dispose()
      second = null
      bike = build(p)
    },
    rebuildB() {
      second?.dispose()
      second = null
    },
  }
}
