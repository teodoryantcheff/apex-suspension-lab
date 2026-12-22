import * as T from 'three'
import { terrain } from './runs.js'
import { surroundings } from './materials.js'

// The exact centerline used by the wheel contacts is sampled at ~32 mm.
// Aggregate, painted markings and ruts are drawn in the fragment shader from
// road coordinates (world x + ride distance), so they move with the road and
// stay crisp at any zoom.
export function makeRoad(scene) {
  const n = 384,
    cols = 12,
    length = 12500,
    width = 3800
  const geo = new T.PlaneGeometry(length, width, n, cols).rotateX(-Math.PI / 2)
  geo.deleteAttribute('uv')
  const { position } = geo.attributes
  const uniforms = {
    grain: surroundings.grain,
    roadShift: { value: 0 },
    // 0 none, 1 road lines, 2 race track, 3 dirt ruts
    marking: { value: 1 },
    wet: { value: 0 },
    streak: { value: 0 },
    drawing: { value: 0 },
    // The studio lights are strong. Keep a road below the bike in brightness.
    dim: { value: 1 },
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
      `uniform sampler2D grain;uniform float marking,wet,streak,drawing,dim,roadShift;varying vec2 roadPos;
      // Travel during the exposure smears the surface along the road.
      vec4 stones(vec2 p,float size){vec2 dx=dFdx(p),dy=dFdy(p);dx.x+=streak;return textureGrad(grain,p/size,dx/size,dy/size);}
      float ruled(vec2 uv){vec2 w=fwidth(uv),l=abs(fract(uv-.5)-.5)/w;
        return (1.-min(1.,min(l.x,l.y)))*(1.-smoothstep(.25,.6,max(w.x,w.y)));}\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        {
          vec2 q=roadPos;
          vec4 chips=stones(q,marking>2.5?1150.:610.),patches=stones(q.yx+vec2(q.x*.17,0.),7300.);
          roadTilt=(chips.rg-.5)*(marking>2.5?1.5:.8)*(1.-wet*.6);
          float worn=.72+.56*patches.a;
          diffuseColor.rgb*=worn*(.55+chips.b*.9);
          float aa=max(fwidth(q.y),1.);
          float band=0.;
          if(marking>.5&&marking<2.5){
            // Two darker lanes where tires polish the asphalt.
            float lane=exp(-pow((abs(q.y)-420.)/300.,2.));
            diffuseColor.rgb*=1.-.16*lane;
            // Solid edge lines and a dashed lane divider (3 m dash, 9 m gap).
            float edge=1.-smoothstep(55.-aa,55.+aa,abs(abs(q.y)-1650.));
            float dash=step(mod(q.x,12000.),3000.);
            float divider=(1.-smoothstep(50.-aa,50.+aa,abs(q.y+1150.)))*dash;
            band=max(edge,marking>1.5?0.:divider);
            if(marking>1.5){
              // Track: painted grid slot box every 60 m.
              float slot=step(mod(q.x,60000.),9000.)*(1.-smoothstep(45.-aa,45.+aa,abs(abs(q.y+700.)-500.)));
              band=max(band,slot*.9);
            }
            band*=.55+.6*chips.b;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.49,.46),min(band,1.)*.85);
          }
          if(marking>2.5){
            // Compacted wheel ruts are darker and smoother.
            float rut=exp(-pow((q.y-40.)/170.,2.))+.55*exp(-pow((q.y+620.)/150.,2.));
            float crumb=.5+.5*sin(q.x*.011+sin(q.x*.0023)*3.);
            diffuseColor.rgb*=1.-rut*(.26+.06*crumb);
            roadTilt*=1.-rut*.5;
          }
          roadBand=band;
          // Standing water collects in the low, coarse patches.
          roadWet=wet*(.62+.38*smoothstep(.38,.62,patches.a));
          diffuseColor.rgb*=1.-roadWet*.45;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.013,.028),drawing);
        }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.17,smoothstep(.6,1.05,roadWet)*.8+roadWet*.2);
          roughnessFactor=mix(roughnessFactor,.55,roadBand*.6);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          normal=normalize(normal+(viewMatrix*vec4(roadTilt.x,0.,roadTilt.y,0.)).xyz*(1.-smoothstep(.6,1.,roadWet)*.8));`,
        )
        .replace(
          '#include <lights_fragment_end>',
          // Under cloud there is no sun to glint in the water.
          '#include <lights_fragment_end>\nreflectedLight.directSpecular*=1.-wet;',
        )
        .replace(
          '#include <opaque_fragment>',
          `outgoingLight=outgoingLight*dim+drawing*vec3(.1,.18,.32)*max(ruled(roadPos/100.)*.2,ruled(roadPos/500.)*.55);
          #ifndef OPAQUE
          // The far road gives way to the photographed one.
          diffuseColor.a*=1.-smoothstep(16000.,42000.,length(roadPos-vec2(roadShift,0.)));
          #endif
          #include <opaque_fragment>`,
        )
        .replace('void main() {', 'void main() {\nfloat roadBand=0.,roadWet=0.;vec2 roadTilt=vec2(0.);')
  }
  const surface = (extras) => {
    const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, ...extras })
    m.onBeforeCompile = patch
    m.customProgramCacheKey = () => 'road'
    return m
  }
  const m = surface()
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  geo.setAttribute('color', colors)
  const mesh = new T.Mesh(geo, m)
  mesh.receiveShadow = true
  // Draw behind the motorcycle, which covers much of it.
  mesh.renderOrder = 3
  scene.add(mesh)
  // A flat continuation for the outdoor view so the road reaches the horizon.
  const apronGeo = new T.PlaneGeometry(90000, width, 1, 1).rotateX(-Math.PI / 2)
  apronGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(12), 3))
  const apronMat = surface({ transparent: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 })
  const apron = new T.Mesh(apronGeo, apronMat)
  apron.position.y = -7
  apron.renderOrder = -4
  apron.receiveShadow = true
  apron.visible = false
  scene.add(apron)
  const palettes = ['#424144', '#393a3e', '#655e56', '#554335', '#6e604e'].map((hex) => new T.Color(hex))
  const red = new T.Color('#a3200f'),
    white = new T.Color('#a8a49c')
  return (s, show, outdoor = false, drawing = false) => {
    const { p, course, distance } = s
    mesh.visible = show
    apron.visible = show && outdoor
    if (!show) return
    const code = ['jump', 'rocks'].includes(course) ? 3 : course === 'wash' ? 4 : p.road
    const dirt = code >= 2
    m.roughness = apronMat.roughness = code === 1 ? 0.5 : dirt ? 0.95 : 0.8
    uniforms.roadShift.value = distance
    uniforms.marking.value = dirt ? 3 : course === 'curbs' || outdoor ? 2 : 1
    uniforms.wet.value = code === 1 ? 1 : 0
    uniforms.streak.value = Math.min(320, Math.abs(s.speed || 0) * 8)
    uniforms.drawing.value = +drawing
    uniforms.dim.value = drawing ? 0.09 : outdoor ? (dirt ? 0.8 : 0.6) : dirt ? 0.2 : 0.26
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
        colors.setXYZ(k, hue.r, hue.g, hue.b)
      }
    }
    position.needsUpdate = colors.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    if (apron.visible) {
      const ac = apronGeo.attributes.color,
        hue = palettes[code]
      for (let k = 0; k < 4; k++) ac.setXYZ(k, hue.r, hue.g, hue.b)
      ac.needsUpdate = true
    }
  }
}
