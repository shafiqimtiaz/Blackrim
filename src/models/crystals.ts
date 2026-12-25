import { type BufferGeometry, Color, Vector3 } from 'three'
import { behaviourColor, palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, hull, pair, part, plate, type Spot, type Station } from '../shape.ts'
import type { Light, Model } from './model.ts'

// Living red crystal. The big ones wear dark plates round a burning core.

const red = new Color(behaviourColor.straight)
const garnet = new Color(palette.garnet)
/** The dark plates, from the side turned away to the faces that catch the light. */
const dusk = new Color(palette.night)
const worn = new Color(palette.umber).lerp(new Color(palette.silver), 0.16)
/** Where the light seems to sit, so each cut face takes its own depth. */
const lamp = new Vector3(0.6, 0.55, 0.45).normalize()

/** Every face its own shade between two colours. */
function faceted(shape: BufferGeometry, from: Color, to: Color, motion: Motion, glow: number): BufferGeometry {
  const stone = part(shape, 0, motion, glow)
  const { normal, color, glow: burn } = stone.attributes
  const face = new Vector3()
  const tint = new Color()
  for (let i = 0; i < normal.count; i += 3) {
    const lit = Math.max(0, Math.min(1, face.fromBufferAttribute(normal, i).dot(lamp) * 0.9 + 0.25))
    tint.lerpColors(from, to, lit * lit)
    for (let k = i; k < i + 3; k++) {
      color.setXYZ(k, tint.r, tint.g, tint.b)
      burn.setX(k, glow * (0.4 + 0.9 * lit))
    }
  }
  return stone
}

/** Cut stone, deep garnet in the shade and burning where the light sits. */
const cut = (shape: BufferGeometry, motion: Motion = {}, glow = 0.28) => faceted(shape, garnet, red, motion, glow)

/** A spike from one point to another, thickest at `waist` of the way. */
function spur([x, y, z]: Triple, [tx, ty, tz]: Triple, width: number, up: number, waist = 0.25): BufferGeometry {
  const flat = Math.hypot(tx - x, tz - z)
  const long = Math.hypot(flat, ty - y)
  return hull([{ z: 0, width: 0, up: 0 }, { z: long * waist, width, up }, { z: long, width: 0, up: 0 }])
    .rotateX(-Math.atan2(ty - y, flat))
    .rotateY(Math.atan2(tx - x, tz - z))
    .translate(x, y, z)
}

/** A burning line along a ridge or an edge. */
const seam = (from: Triple, to: Triple, width: number, motion: Motion = {}) =>
  part(spur(from, to, width, width / 2, 0.5), behaviourColor.straight, motion, 1.3)

/** A dark slab of armour. */
const armour = (stations: Station[], motion: Motion = {}) => faceted(hull(stations), dusk, worn, motion, 0.14)

const halo = (size: number, z = 0, y = 0): Light => ({ at: [0, y, z], size, color: behaviourColor.straight })

/** A rough stone with a splinter keeping it company. */
function shard(): Model {
  return {
    geometry: assemble([
      cut(hull([
        { z: -0.3, width: 0, up: 0, x: 0.03 }, { z: -0.13, width: 0.25, up: 0.09, down: 0.13, x: 0.01 },
        { z: 0.03, width: 0.28, up: 0.15, down: 0.09, x: -0.05 }, { z: 0.35, width: 0, up: 0 },
      ])),
      cut(spur([0.1, 0.02, -0.27], [0.27, 0.03, 0.09], 0.1, 0.06, 0.45), { slide: [0.025, 0, 0.03], rate: 0.8 }),
      seam([-0.04, 0.14, 0.04], [0, 0.01, 0.34], 0.025),
    ]),
    gait: 'tumble',
    lights: [halo(0.45)],
  }
}

/** One long needle with two barbs swept back. */
function dart(): Model {
  return {
    geometry: assemble([
      cut(hull([
        { z: -0.52, width: 0, up: 0 }, { z: -0.12, width: 0.08, up: 0.05 }, { z: 0.14, width: 0.14, up: 0.085 },
        { z: 0.62, width: 0, up: 0 },
      ])),
      seam([0, 0.088, -0.24], [0, 0.02, 0.56], 0.026),
      ...pair((side) => cut(spur([side * 0.02, 0, 0.14], [side * 0.19, 0, -0.27], 0.085, 0.035),
        { joint: [0, 0, 0.14], turn: [0, side * 0.13, 0], rate: 1.6 })),
    ]),
    gait: 'glide',
    lights: [halo(0.45, 0.12)],
  }
}

/** Four dark slabs closed round a furnace of crystal, which shows through every seam. */
function monolith(): Model {
  return {
    geometry: assemble([
      cut(hull([
        { z: -0.4, width: 0, up: 0 }, { z: -0.14, width: 0.4, up: 0.22 }, { z: 0.1, width: 0.46, up: 0.26 },
        { z: 0.42, width: 0, up: 0 },
      ]), {}, 0.55),
      ...pair((side) => [1, -1].flatMap((end) => {
        // The front pair is the longer: it is the face of the wall.
        const long = end > 0 ? 0.6 : 0.52
        const breathe: Motion = { slide: [side * 0.035, 0, end * 0.035], rate: 0.6 }
        const at = (share: number, out: number) => ({ x: side * out, z: end * share * long })
        return [
          armour([
            { ...at(0.05, 0.36), width: 0.1, up: 0.14 }, { ...at(0.22, 0.34), width: 0.26, up: 0.29 },
            { ...at(0.7, 0.22), width: 0.2, up: 0.24 }, { ...at(1, 0.07), width: 0, up: 0 },
          ], breathe),
          seam([side * 0.47, 0.02, end * long * 0.22], [side * 0.08, 0.02, end * long], 0.035, breathe),
          // A red blade set into each slab keeps it red from above.
          cut(spur([side * 0.33, 0.27, end * long * 0.14], [side * 0.16, 0.2, end * long * 0.82], 0.09, 0.05, 0.3), breathe),
        ]
      })).flat(),
      ...pair((side) => cut(spur([side * 0.2, 0.02, 0], [side * 0.57, 0, -0.08], 0.14, 0.08), { slide: [side * 0.035, 0, 0], rate: 0.6 })),
    ]).scale(0.84, 1, 0.9),
    gait: 'hover',
    lights: [halo(0.95, 0, 0.2)],
  }
}

/** Three fat stones in a row, strung on a dark spine. */
function hauler(): Model {
  const car = (z: number, width: number, phase: number) => {
    const sway: Motion = { joint: [0, 0, z], turn: [0, 0.14, 0], phase, rate: 1.2 }
    return [
      cut(hull([
        { z: z - 0.15, width: 0, up: 0 }, { z: z - 0.07, width: width * 0.8, up: 0.13 }, { z: z + 0.03, width, up: 0.17 },
        { z: z + 0.2, width: 0, up: 0 },
      ]), sway),
      // Dark claws grip each stone from behind.
      ...pair((side) => faceted(spur([side * 0.03, 0.09, z - 0.19], [side * (width / 2 + 0.07), 0, z + 0.04], 0.09, 0.07, 0.5),
        dusk, worn, sway, 0.14)),
    ]
  }
  return {
    geometry: assemble([
      armour([
        { z: -0.62, width: 0, up: 0 }, { z: -0.5, width: 0.1, up: 0.07 }, { z: 0.42, width: 0.1, up: 0.07 },
        { z: 0.5, width: 0, up: 0 },
      ]),
      ...car(0.4, 0.54, 0),
      ...car(-0.01, 0.44, 0.3),
      ...car(-0.41, 0.34, 0.6),
      seam([0, 0.02, 0.5], [0, 0.02, 0.68], 0.05),
    ]),
    gait: 'glide',
    lights: [halo(0.6, 0.4, 0.1), halo(0.45, -0.38, 0.1)],
  }
}

/** A flat swept wing that is nearly all cutting edge. */
function arrowhead(): Model {
  return {
    geometry: assemble(pair((side) => {
      const half = (outline: Spot[], thickness: number, peak: Spot) =>
        plate(outline.map(([x, z]): Spot => [side * x, z]), thickness, [side * peak[0], peak[1]])
      return [
        cut(half([[0, 0.25], [0.47, -0.22], [0.17, -0.1], [0, 0.01]], 0.13, [0.12, 0.04])),
        cut(half([[0, 0.01], [0.09, -0.04], [0, -0.21]], 0.08, [0.02, -0.06])),
        seam([0, 0.015, 0.26], [side * 0.47, 0.015, -0.22], 0.03),
      ]
    }).flat()),
    gait: 'glide',
    lights: [halo(0.5, 0.05)],
  }
}

/** A caltrop: four needles and one standing up, turning as it goes. */
function skipper(): Model {
  const turning: Motion = { turn: [0, 1, 0], rate: 0.45, spin: true }
  return {
    geometry: assemble([
      ...[0, 1, 2, 3].map((i) => {
        const angle = (i / 4 + 0.125) * Math.PI * 2
        return cut(spur([0, 0, 0], [Math.sin(angle) * 0.27, 0, Math.cos(angle) * 0.27], 0.12, 0.07), turning)
      }),
      part(hull([{ z: -0.07, width: 0, up: 0 }, { z: 0, width: 0.1, up: 0.16 }, { z: 0.07, width: 0, up: 0 }]),
        behaviourColor.straight, turning, 1.2),
    ]),
    gait: 'hover',
    lights: [halo(0.45, 0, 0.1)],
  }
}

/** A blunt block of stone behind two horns. */
function ram(): Model {
  return {
    geometry: assemble([
      cut(hull([
        { z: -0.27, width: 0.2, up: 0.08 }, { z: -0.12, width: 0.34, up: 0.13 }, { z: 0.12, width: 0.48, up: 0.17 },
        { z: 0.2, width: 0.3, up: 0.07 },
      ])),
      armour([
        { z: -0.05, width: 0.06, up: 0.17 }, { z: 0.14, width: 0.44, up: 0.23 }, { z: 0.24, width: 0.22, up: 0.1 },
      ]),
      seam([0, 0.17, -0.26], [0, 0.19, 0.08], 0.05),
      ...pair((side) => cut(
        hull([
          { z: 0.05, width: 0, up: 0, x: side * 0.16 }, { z: 0.16, width: 0.13, up: 0.1, x: side * 0.19 },
          { z: 0.31, width: 0.075, up: 0.06, x: side * 0.22 }, { z: 0.5, width: 0, up: 0, x: side * 0.17 },
        ]),
        { joint: [side * 0.18, 0, 0.12], turn: [0, side * 0.12, 0], rate: 1.5 }, 0.5,
      )),
    ]),
    gait: 'glide',
    lights: [halo(0.45, 0.25)],
  }
}

/** A thick bowed shield, and the dark wedge that carries it. */
function aegis(): Model {
  // Lofted across instead of along, then turned: a station's x is how far back that part of the bow sits.
  const bow = hull([-3, -2, -1, 0, 1, 2, 3].map((i) => {
    const angle = i * 0.36
    const taper = Math.abs(i) === 3 ? 0.45 : 1
    return { z: Math.sin(angle) * 0.46, x: 0.53 * (1 - Math.cos(angle)) - 0.43, width: 0.17 * taper, up: 0.14 * taper }
  })).rotateY(Math.PI / 2)
  return {
    geometry: assemble([
      cut(bow, {}, 0.4),
      seam([0, 0.14, 0.44], [0, 0.1, 0.53], 0.04),
      ...pair((side) => [
        seam([side * 0.16, 0.145, 0.4], [side * 0.37, 0.11, 0.25], 0.03),
        armour([
          { z: -0.44, width: 0, up: 0, x: side * 0.27 }, { z: -0.1, width: 0.09, up: 0.07, x: side * 0.25 },
          { z: 0.15, width: 0, up: 0, x: side * 0.3 },
        ], { slide: [side * 0.025, 0, 0], rate: 0.8 }),
        seam([side * 0.2, 0.1, -0.2], [side * 0.06, 0.13, -0.42], 0.025),
      ]).flat(),
      armour([
        { z: -0.5, width: 0, up: 0 }, { z: -0.28, width: 0.24, up: 0.12 }, { z: 0.02, width: 0.44, up: 0.17 },
        { z: 0.26, width: 0.12, up: 0.08 },
      ]),
      cut(hull([
        { z: -0.34, width: 0, up: 0, y: 0.11 }, { z: -0.07, width: 0.19, up: 0.12, y: 0.13 }, { z: 0.21, width: 0, up: 0, y: 0.11 },
      ]), {}, 0.55),
    ]),
    gait: 'hover',
    lights: [halo(0.5, 0.35, 0.1), halo(0.45, -0.07, 0.25)],
  }
}

export const crystalModels = { shard, dart, monolith, hauler, arrowhead, skipper, ram, aegis }
