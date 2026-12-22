import * as T from 'three'

// Finishes shared by every motorcycle. makeBike() clones them per bike, so
// ghost and cutaway changes never leak between two bikes in one scene.
export const mat = (color, metalness = 0.2, roughness = 0.38, extras = {}) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide, ...extras })
// Clearcoated physical finishes for anodized, machined and molded parts.
export const phys = (color, metalness, roughness, extras = {}) =>
  new T.MeshPhysicalMaterial({ color, metalness, roughness, side: T.DoubleSide, ...extras })
export const ink = mat(0x16181d, 0.48, 0.28),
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
  return new T.MeshPhysicalMaterial({
    color:
      {
        Enduro: 0x0876eb,
        Motocross: 0xf84913,
        Adventure: 0x959c72,
        'Naked sport': 0xe32a16,
        Cruiser: 0x373c45,
        'Sport touring': 0x1451ac,
      }[name] || 0xff4b04,
    metalness: 0.22,
    roughness: 0.32,
    clearcoat: 0.65,
    clearcoatRoughness: 0.19,
    side: T.DoubleSide,
  })
}
