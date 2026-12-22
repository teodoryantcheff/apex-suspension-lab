import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { makeRoad } from './road.js'
import { makeBike } from './model.js'
import { makeScenery } from './scenery.js'
import { makeStudio } from './studio.js'
import { shots, flight } from './cameras.js'
import { makePaint, surroundings } from './materials.js'

export function createView(host, onOrbit, invalidate) {
  const renderer = new T.WebGLRenderer({ antialias: true })
  const canvas = renderer.domElement
  host.prepend(canvas)
  // Software rendering gets plainer shaders and skips the depth pass below,
  // because there the number of triangles sets the pace.
  const gl = renderer.getContext(),
    info = gl.getExtension('WEBGL_debug_renderer_info')
  const software = /swiftshader|llvmpipe|software/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '')
  if (software) surroundings.grain.value.anisotropy = 1
  const pixelRatio = Math.min(window.devicePixelRatio, 2)
  renderer.setPixelRatio(pixelRatio)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(26, 1, 25, 100000)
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
  const scenery = makeScenery(scene, renderer, invalidate)
  scene.environment = scenery.studioEnv
  scene.environmentIntensity = 0.46
  const key = new T.DirectionalLight(0xfff4e6, 2)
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
  const back = new T.DirectionalLight(0xe5f1ff, 1)
  scene.add(key, back)
  const studio = makeStudio(scene, key, software)
  const { floor } = studio
  // Soft contact shading on roads. The studio floor has its own.
  function shadow(w, h, o) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const ctx = c.getContext('2d'),
      grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    grad.addColorStop(0, 'rgba(4,5,7,1)')
    grad.addColorStop(0.45, 'rgba(4,5,7,.46)')
    grad.addColorStop(1, 'rgba(4,5,7,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 128)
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
  const shade = shadow(2500, 900, 0.6)
  const contacts = [0, 1].map(() => [shadow(700, 290, 0.5), shadow(362, 166, 0.85)])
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
    new T.MeshLambertMaterial({ color: 0x202226, side: T.DoubleSide }),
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
      : Math.max(((layout === 'split' ? 2350 : 2540) * freeH) / freeW, withRider ? 2250 : showingLift ? 1930 : 1650) *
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
  // Shadow map size and share of the pixel ratio. Step down when frames stay
  // slow. Going back up would show, so a level holds until the scene mode
  // changes. The last level is for software rendering only.
  const levels = [
    [1536, 1],
    [1024, 1],
    [1024, 0.85],
    [1024, 0.7],
    [512, 0.55],
  ]
  const best = software ? levels.length - 1 : 0
  let level = 0,
    lastRender = 0,
    slow = 0
  function setLevel(next) {
    level = next
    slow = 0
    const [shadowSize, scale] = levels[level]
    if (key.shadow.mapSize.x !== shadowSize) {
      key.shadow.mapSize.set(shadowSize, shadowSize)
      previousPose = ''
    }
    // The caller draws right away, so the resized canvas never shows empty.
    if (renderer.getPixelRatio() !== pixelRatio * scale) renderer.setPixelRatio(pixelRatio * scale)
  }
  function pace() {
    const now = performance.now(),
      gap = now - lastRender
    lastRender = now
    // A longer gap is a pause, not a slow frame.
    if (gap > 400) slow = 0
    else slow = Math.max(0, slow + (gap > 36 ? 1 : -2))
    if (slow > 45 && level < levels.length - 2) setLevel(level + 1)
  }
  function render(sim, reference, options) {
    pace()
    const look = ['studio', 'engineering', 'world'].includes(options.mode) ? options.mode : 'studio'
    if (scenery.apply(look, { key, back })) {
      previousPose = ''
      setLevel(best)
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
      // Where both bikes coincide, the ghost loses instead of flickering.
      second.root.traverse((o) => {
        if (o.isMesh) Object.assign(o.material, { polygonOffset: !split, polygonOffsetFactor: 3, polygonOffsetUnits: 30 })
      })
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
    road(sim, textured, outdoor, blueprint)
    const roadCode = ['jump', 'rocks'].includes(sim.course) ? 3 : sim.course === 'wash' ? 4 : sim.p.road
    scenery.update(sim, roadCode, sim.course, camera.position.z)
    studio.show(!outdoor, !outdoor, blueprint)
    floor.position.y = textured ? -36 : 0
    obstacle.visible = !textured && Math.abs(sim.obstacle - sim.distance) < 4000
    if (obstacle.visible) {
      obstacle.position.x = sim.obstacle - sim.distance
      obstacle.scale.set(Math.max(800, sim.p.bump * 22), sim.p.bump, 1)
    }
    const { front, rear } = points
    shade.position.z = points.cg.z * 0.6
    shade.position.y = Math.min(sim.f.road, sim.r.road) + 2
    shade.visible = textured
    const patches = [front, rear].map((v, i) => {
      const w = i ? sim.r : sim.f
      const pt = v.clone()
      pt.z -= Math.sin((sim.lean * Math.PI) / 180) * (i ? 91 : 58)
      pt.y = w.road
      for (const s of contacts[i]) {
        s.position.y = w.road + 1
        s.visible = w.normal > 1 && textured
        s.position.x = pt.x
        s.position.z = pt.z
        s.scale.x = Math.max(0.5, Math.min(1.35, Math.sqrt(w.load * 2)))
      }
      return pt
    })
    if (floor.visible) studio.place(sim, patches, points, model.root.userData.paint)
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
    if (previousPose !== pose || layout !== 'single') {
      if (floor.visible) studio.castShadows(renderer)
      else renderer.shadowMap.needsUpdate = true
    }
    previousPose = pose
    draw(model)
    const projection = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const projectPoint = (v) => {
      const a = v.clone().applyMatrix4(projection)
      return [((1 + a.x) * W) / 2, ((1 - a.y) * H) / 2]
    }
    return { points, patches, project: projectPoint, W, H, inspect }
  }
  // Lay down the depth of the opaque parts first. The machine is dozens of
  // layers deep, and this way only the front one is lit.
  const depthOnly = new T.MeshBasicMaterial({
    colorWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 4,
  })
  const DEPTH_LAYER = 3
  function draw(model) {
    if (software) return renderer.render(scene, camera)
    model.root.traverse((o) => {
      const m = o.material
      // Skip shaders that move vertices, such as the flattened tires.
      if (!m || m.transparent || m.clippingPlanes || m.extraKey) o.layers.disable(DEPTH_LAYER)
      else o.layers.enable(DEPTH_LAYER)
    })
    scene.overrideMaterial = depthOnly
    camera.layers.set(DEPTH_LAYER)
    renderer.render(scene, camera)
    scene.overrideMaterial = null
    camera.layers.set(0)
    renderer.autoClear = false
    renderer.render(scene, camera)
    renderer.autoClear = true
  }
  function build(p) {
    const model = makeBike(scene, p)
    model.root.userData.paint = makePaint(p.name).color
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
