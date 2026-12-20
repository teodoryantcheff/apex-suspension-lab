import * as T from 'three'
import { terrain } from './runs.js'

// The exact centerline used by the wheel contacts is sampled at ~32 mm.
// UVs are attached to the road, so stones and painted lines move with it.
// Painted markings and ruts are drawn in the fragment shader from road
// coordinates (world x + ride distance), so they stay crisp at any zoom.
export function makeRoad(scene) {
  const n = 384,
    cols = 12,
    length = 12500,
    width = 3800
  const geo = new T.PlaneGeometry(length, width, n, cols).rotateX(-Math.PI / 2)
  const { position, uv } = geo.attributes
  const c = document.createElement('canvas')
  c.width = c.height = 768
  const ctx = c.getContext('2d')
  const pic = ctx.createImageData(768, 768)
  let seed = 423
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < pic.data.length; i += 4) {
    const value = 135 + rand() ** 3 * 108 - rand() ** 3 * 115
    pic.data.set([value, value, value, 255], i)
  }
  ctx.putImageData(pic, 0, 0)
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#16181945' : '#fff9ec49'
    ctx.beginPath()
    ctx.ellipse(rand() * 768, rand() * 768, rand() * 3, rand() * 2, rand() * 6, 0, Math.PI * 2)
    ctx.fill()
  }
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  const uniforms = {
    roadShift: { value: 0 },
    // 0 none, 1 road lines, 2 race track, 3 dirt ruts
    marking: { value: 1 },
    wet: { value: 0 },
  }
  const patch = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      'uniform float roadShift;\nvarying vec2 roadPos;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        roadPos=(modelMatrix*vec4(transformed,1.)).xz+vec2(roadShift,0.);`,
      )
    shader.fragmentShader =
      'uniform float marking,wet;\nvarying vec2 roadPos;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        {
          vec2 q=roadPos;
          float aa=max(fwidth(q.y),1.);
          float band=0.;
          if(marking>.5&&marking<2.5){
            // Solid edge lines and a dashed lane divider (3 m dash, 9 m gap).
            float edge=1.-smoothstep(55.-aa,55.+aa,abs(abs(q.y)-1650.));
            float dash=step(mod(q.x,12000.),3000.);
            float lane=(1.-smoothstep(50.-aa,50.+aa,abs(q.y+1150.)))*dash;
            band=max(edge,marking>1.5?0.:lane);
            if(marking>1.5){
              // Track: wide white edge plus a painted grid slot box every 60 m.
              float slot=step(mod(q.x,60000.),9000.)*(1.-smoothstep(45.-aa,45.+aa,abs(abs(q.y+700.)-500.)))*step(mod(q.x,60000.),9000.);
              band=max(band,slot*.9);
            }
            vec3 paint=vec3(.93,.93,.9);
            diffuseColor.rgb=mix(diffuseColor.rgb,paint,band*.92);
          }
          if(marking>2.5){
            // Compacted wheel ruts are darker and smoother.
            float rut=exp(-pow((q.y-40.)/170.,2.))+.55*exp(-pow((q.y+620.)/150.,2.));
            float crumb=.5+.5*sin(q.x*.011+sin(q.x*.0023)*3.);
            diffuseColor.rgb*=1.-rut*(.22+.06*crumb);
          }
          roadBand=band;
          roadWet=wet*(.65+.35*sin(q.x*.0013+q.y*.004)*sin(q.x*.0007));
          diffuseColor.rgb*=1.-roadWet*.28;
        }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.08,clamp(roadWet,0.,1.));
          roughnessFactor=mix(roughnessFactor,.55,roadBand);`,
        )
        .replace('void main() {', 'void main() {\nfloat roadBand=0.,roadWet=0.;')
  }
  const m = new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 2,
    vertexColors: true,
    side: T.DoubleSide,
  })
  m.onBeforeCompile = patch
  m.customProgramCacheKey = () => 'road-markings'
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  geo.setAttribute('color', colors)
  const mesh = new T.Mesh(geo, m)
  mesh.receiveShadow = true
  scene.add(mesh)
  // A flat continuation for the outdoor view so the road reaches the horizon.
  const apronGeo = new T.PlaneGeometry(90000, width, 1, 1).rotateX(-Math.PI / 2)
  apronGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(12), 3))
  const apronMat = m.clone()
  apronMat.onBeforeCompile = patch
  apronMat.customProgramCacheKey = () => 'road-markings'
  apronMat.polygonOffset = true
  apronMat.polygonOffsetFactor = 2
  apronMat.polygonOffsetUnits = 8
  const apron = new T.Mesh(apronGeo, apronMat)
  apron.position.y = -7
  apron.receiveShadow = true
  apron.visible = false
  scene.add(apron)
  const palettes = ['#797d83', '#464c59', '#c5bfb3', '#b48361', '#b39c82'].map((hex) => new T.Color(hex))
  const red = new T.Color('#da301c'),
    white = new T.Color('#fcfaf8')
  return (s, show, outdoor = false) => {
    const { p, course, distance } = s
    mesh.visible = show
    apron.visible = show && outdoor
    if (!show) return
    const code = ['jump', 'rocks'].includes(course) ? 3 : course === 'wash' ? 4 : p.road
    const dirt = code >= 2
    m.roughness = apronMat.roughness = code === 1 ? 0.26 : 0.87
    uniforms.roadShift.value = distance
    uniforms.marking.value = dirt ? 3 : course === 'curbs' || outdoor ? 2 : 1
    uniforms.wet.value = code === 1 ? 1 : 0
    const offset = Math.round(distance / 32) * 32
    mesh.position.x = offset - distance
    for (let i = 0; i <= n; i++) {
      const x = position.getX(i) + offset
      const center = terrain(x, p, s.obstacle, course)
      for (let j = 0; j <= cols; j++) {
        const k = i + j * (n + 1),
          z = position.getZ(k)
        const curb = course === 'curbs' && x >= 18500 && x <= 65800 && Math.abs(z) < 700
        const hue = curb ? (Math.floor((x - 18500) / 550) % 2 ? red : white) : palettes[code]
        const rough = dirt
          ? Math.min(1, Math.abs(z) / 700) * Math.sin(z * 1.52 + x * 0.028) * Math.cos(x * 0.033) * 17
          : 0
        position.setY(k, center + rough - (j === 0 || j === cols ? 27 : 1))
        const b = 0.95 + 0.05 * Math.sin(z * 0.7 + x * 0.012) + 0.04 * Math.sin(z + x * 0.008)
        colors.setXYZ(k, hue.r * b, hue.g * b, hue.b * b)
        uv.setXY(k, x / 1800, z / 1800)
      }
    }
    position.needsUpdate = uv.needsUpdate = colors.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    if (apron.visible) {
      const ap = apronGeo.attributes.position,
        auv = apronGeo.attributes.uv,
        ac = apronGeo.attributes.color
      const hue = palettes[code]
      for (let k = 0; k < 4; k++) {
        auv.setXY(k, (ap.getX(k) + distance) / 1800, ap.getZ(k) / 1800)
        ac.setXYZ(k, hue.r * 0.97, hue.g * 0.97, hue.b * 0.97)
      }
      auv.needsUpdate = ac.needsUpdate = true
    }
  }
}
