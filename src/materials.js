import * as T from 'three'

// Finishes shared by every motorcycle. makeBike() clones them per bike, so
// ghost and cutaway changes never leak between two bikes in one scene.
//
// The model strips UVs, so surface detail is projected from object space in
// the shader. `surroundings` holds the uniforms that every finish shares.
export const surroundings = {
  grain: { value: grainTexture() },
  // Inverse distance to the softboxes, 0 for a distant sky. Reflections then
  // slide along tubes and panels as they do beside a real light.
  nearby: { value: 0 },
}

// Tileable noise. RG tilt the surface, B is fine and A coarse variation.
// Mipmaps average it away below pixel size, so it cannot shimmer.
function grainTexture(n = 256) {
  let seed = 9137
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const layer = (cells) => {
    const v = Float32Array.from({ length: cells * cells }, rand)
    return (x, y) => {
      const u = (x / n) * cells,
        w = (y / n) * cells,
        i = Math.floor(u),
        j = Math.floor(w)
      const a = (u - i) ** 2 * (3 - 2 * (u - i)),
        b = (w - j) ** 2 * (3 - 2 * (w - j))
      const at = (p, q) => v[(p % cells) + (q % cells) * cells]
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
    }
  }
  const mix = (cells, shares) => {
    const layers = cells.map(layer)
    return Float32Array.from({ length: n * n }, (_, i) =>
      layers.reduce((sum, f, k) => sum + f(i % n, Math.floor(i / n)) * shares[k], 0),
    )
  }
  const fine = mix([128, 64], [0.6, 0.4]),
    coarse = mix([6, 13, 29], [0.5, 0.3, 0.2])
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = i - x
    const dx = fine[y + ((x + 1) % n)] - fine[y + ((x + n - 1) % n)],
      dy = fine[((y + n) % (n * n)) + x] - fine[((y - n + n * n) % (n * n)) + x]
    data.set([128 + dx * 127, 128 + dy * 127, fine[i] * 255, coarse[i] * 255], i * 4)
  }
  const t = new T.DataTexture(data, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

// One lookup of the grain on the object plane that faces the surface best.
const project = `
vec4 grainAt(float size){
  vec3 q=vObj/size,a=abs(vFacing),dx=dFdx(q),dy=dFdy(q);
  if(a.z>=max(a.x,a.y))return textureGrad(grain,q.xy,dx.xy,dy.xy);
  if(a.x>=a.y)return textureGrad(grain,q.zy,dx.zy,dy.zy);
  return textureGrad(grain,q.xz,dx.xz,dy.xz);
}
vec3 tilted(vec3 n,vec2 g){
  vec3 t=normalize(cross(n,vec3(.31,.72,.62)));
  return normalize(n+t*g.x+cross(n,t)*g.y);
}`

// Most finishes share one shader and differ in these numbers:
// [grain size in mm, tilt along, tilt across, fine gloss, coarse gloss],
// [base, fine, coarse] color. Tilt bends the base normal only, so clearcoat
// stays smooth on top of it.
const grains = {
  plain: [[400, 0, 0, 0, 0], [1, 0, 0]],
  // Fine metallic flake under the clearcoat.
  paint: [[46, 0.34, 0.34, 0.1, 0], [1, 0, 0]],
  // Bead blasted castings with slightly uneven gloss.
  cast: [[90, 0.6, 0.6, 0, 0.3], [0.8, 0.4, 0]],
  rubber: [[120, 0.5, 0.5, 0, 0.4], [0.75, 0, 0.5]],
  polished: [[420, 0, 0, 0, 0.1], [1, 0, 0]],
  anodized: [[300, 0.08, 0, 0, 0.04], [1, 0, 0]],
  brushed: [[240, 0.16, 0, 0, 0.26], [0.88, 0, 0.24]],
}
const grained = `vec4 g=grainAt(grainSize);tilt=(g.rg-.5)*grainTilt;roughnessFactor+=dot(g.ba-.5,grainGloss);
  diffuseColor.rgb*=grainTone.x+dot(g.ba,grainTone.yz);`
const details = {
  // Straw to violet heat tint on the exhaust.
  heat: `vec4 g=grainAt(700.);roughnessFactor+=(g.a-.5)*.2;
    diffuseColor.rgb*=mix(vec3(.82,.72,.7),vec3(1.16,1.2,1.22),smoothstep(.32,.68,g.a));`,
  // Fluted reflector behind clear glass.
  lens: `float rib=.5+.5*sin(vObj.z*.42);diffuseColor.rgb*=.5+rib;roughnessFactor+=rib*.2;`,
  // Turned friction ring. The lines run around the axle. The vent bores stay
  // dark, as little light gets into them.
  disc: `float reach=length(vObj.xy);
    float turned=textureGrad(grain,vec2(reach/34.,.3),vec2(dFdx(reach)/34.,0.),vec2(dFdy(reach)/34.,0.)).b;
    roughnessFactor+=(turned-.5)*.3;diffuseColor.rgb*=(.74+turned*.52)*mix(.12,1.,step(.5,abs(vFacing.z)));`,
}

const lightsBegin = () =>
  T.ShaderChunk.lights_fragment_begin.replace(
    /directLight\.color \*= (\([^;]*getShadow\( directionalShadowMap[^;]*);/,
    'keyShade = $1; directLight.color *= keyShade;',
  )
const environment = () =>
  T.ShaderChunk.envmap_physical_pars_fragment.replace(
    /(reflectVec = transformDirectionByInverseViewMatrix\( reflectVec, viewMatrix \);)/,
    '$1\nreflectVec += ( vPlace - vec3( 0., 550., 0. ) ) * nearby;',
  )

function patch(shader, kind) {
  Object.assign(shader.uniforms, surroundings)
  const disc = kind === 'disc'
  if (!details[kind]) {
    const [[size, along, across, fine, coarse], tone] = grains[kind]
    Object.assign(shader.uniforms, {
      grainSize: { value: size },
      grainTilt: { value: new T.Vector2(along, across) },
      grainGloss: { value: new T.Vector2(fine, coarse) },
      grainTone: { value: new T.Vector3(...tone) },
    })
  }
  shader.vertexShader =
    'varying vec3 vObj,vFacing,vPlace;\n' +
    (disc ? 'varying vec3 vSpoke;\n' : '') +
    shader.vertexShader.replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>
      vObj=position;vFacing=normal;vPlace=(modelMatrix*vec4(transformed,1.)).xyz;
      ${disc ? 'vSpoke=normalMatrix*vec3(position.xy,0.);' : ''}`,
    )
  shader.fragmentShader =
    `varying vec3 vObj,vFacing,vPlace;
    uniform sampler2D grain;uniform float nearby;
    ${details[kind] ? '' : 'uniform float grainSize;uniform vec2 grainTilt,grainGloss;uniform vec3 grainTone;'}
    ${disc ? 'varying vec3 vSpoke;' : ''}
    ${project}\n` +
    shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', environment)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        vec2 tilt=vec2(0.);
        {${details[kind] || grained}}
        roughnessFactor=clamp(roughnessFactor,.045,1.);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${details[kind] ? '' : 'normal=tilted(normal,tilt);'}`,
      )
      .replace('#include <lights_fragment_begin>', () => 'float keyShade=1.;\n' + lightsBegin())
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        ${
          disc
            ? // Turned metal smears a reflection along the spokes.
              `{vec3 across=normalize(vSpoke)*.42;
              radiance=.4*radiance
                +.3*getIBLRadiance(geometryViewDir,normalize(normal+across),material.roughness)
                +.3*getIBLRadiance(geometryViewDir,normalize(normal-across),material.roughness);
              // A leaned disc faces the studio floor, which returns a little light.
              if(nearby>0.)radiance+=vec3(.105,.1,.095);}`
            : ''
        }
        {
          // Parts that the overhead light cannot reach do not reflect it
          // either. This stands in for ambient occlusion inside the machine.
          vec3 up=viewMatrix[1].xyz;
          float above=dot(reflect(-geometryViewDir,normal),up);
          float hidden=1.-keyShade;
          float low=1.-smoothstep(20.,520.,vPlace.y);
          radiance*=1.-hidden*.72*smoothstep(-.25,.6,above)-low*.3*smoothstep(.2,-.5,above);
          iblIrradiance*=(nearby>0.?.72:1.)*(1.-hidden*.55)*(1.-low*.45);
          #ifdef USE_CLEARCOAT
            clearcoatRadiance*=1.-hidden*.6*smoothstep(-.1,.7,dot(reflect(-geometryViewDir,geometryClearcoatNormal),up));
          #endif
        }`,
      )
}

// Material.clone() drops shader hooks and the model adds its own for tires and
// carbon. Accessors on the class keep the finish and run both.
const finish = (Base) =>
  class extends Base {
    get kind() {
      return this.userData.finish || 'plain'
    }
    get onBeforeCompile() {
      return (shader, renderer) => {
        patch(shader, this.kind)
        this.extraHook?.(shader, renderer)
      }
    }
    set onBeforeCompile(hook) {
      this.extraHook = hook
    }
    get customProgramCacheKey() {
      return () => `${details[this.kind] ? this.kind : 'grain'}/${this.extraKey?.() ?? this.extraHook ?? ''}`
    }
    set customProgramCacheKey(key) {
      this.extraKey = key
    }
  }
const Standard = finish(T.MeshStandardMaterial),
  Physical = finish(T.MeshPhysicalMaterial)

export const mat = (color, metalness = 0.2, roughness = 0.38, extras = {}) =>
  new Standard({ color, metalness, roughness, side: T.DoubleSide, ...extras })
// Clearcoated physical finishes for anodized, machined and molded parts.
export const phys = (color, metalness, roughness, extras = {}) =>
  new Physical({ color, metalness, roughness, side: T.DoubleSide, ...extras })
const as = (finish, m) => {
  m.userData.finish = finish
  return m
}
export const ink = phys(0x161718, 0, 0.42, { clearcoat: 0.8, clearcoatRoughness: 0.07 }),
  rim = as('cast', phys(0x1a1b1d, 0.6, 0.36, { clearcoat: 0.5, clearcoatRoughness: 0.12 })),
  black = as('rubber', mat(0x131415, 0, 0.54)),
  rubber = as('rubber', mat(0x151516, 0, 0.72)),
  silver = as('polished', mat(0xdcdcda, 1, 0.09)),
  steel = as('brushed', mat(0xaaa9a6, 1, 0.3)),
  graphite = as('cast', mat(0x3a3b3e, 0.85, 0.44)),
  bronze = as('heat', mat(0xad9076, 1, 0.27)),
  gold = as('anodized', mat(0xc98225, 1, 0.21)),
  discF = as('disc', mat(0xb6b5b3, 0.8, 0.38)),
  discR = as('disc', mat(0xb6b5b3, 0.8, 0.38)),
  chainPlate = as('brushed', mat(0x595856, 1, 0.3)),
  chainRoller = as('polished', mat(0xc4bcad, 1, 0.24)),
  red = phys(0xc81e08, 0.1, 0.3, { clearcoat: 1, clearcoatRoughness: 0.03 }),
  white = phys(0xdedcd6, 0, 0.32, { clearcoat: 1, clearcoatRoughness: 0.03 }),
  light = as('lens', phys(0x3b3e42, 0.6, 0.3, { emissive: 0xfff1de, emissiveIntensity: 0.03, clearcoat: 1, clearcoatRoughness: 0.03 })),
  glass = mat(0x18202d, 0.44, 0.06, { transparent: true, opacity: 0.6 })

export const shared = new Set([
  ink,
  rim,
  black,
  rubber,
  silver,
  steel,
  graphite,
  bronze,
  gold,
  discF,
  discR,
  chainPlate,
  chainRoller,
  red,
  white,
  light,
  glass,
])

export function makePaint(name) {
  return as(
    'paint',
    new Physical({
      color:
        {
          Enduro: 0x0a5fc4,
          Motocross: 0xe23c0c,
          Adventure: 0x7d8460,
          'Naked sport': 0xc41c05,
          Cruiser: 0x3a4049,
          'Sport touring': 0x123f8c,
        }[name] || 0xdd3204,
      metalness: 0.25,
      roughness: 0.34,
      clearcoat: 1,
      clearcoatRoughness: 0.035,
      side: T.DoubleSide,
    }),
  )
}
