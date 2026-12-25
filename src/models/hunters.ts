import { behaviourColor, palette } from '../palette.ts'
import type { Motion } from '../rig.ts'
import { assemble, hull, pair, part, plate, type Spot } from '../shape.ts'
import type { Model } from './model.ts'

const { bone, iron, slate, night } = palette
const cyan = behaviourColor.hunts
const green = behaviourColor.weaves

/** A blade from one spot to another: ribs, edges, horns and threads. A width of 0 is a point. */
function spar([x, z]: Spot, [toX, toZ]: Spot, width: number, end = width, y = 0) {
  const length = Math.hypot(toX - x, toZ - z)
  return hull([
    { z: 0, width, up: width * 0.6 }, { z: length, width: end, up: end * 0.6 },
  ]).rotateY(Math.atan2(toX - x, toZ - z)).translate(x, y, z)
}

/** A lit line along a run of spots, thinning at its far end. */
const seam = (spots: Spot[], width: number, color: number, motion: Motion = {}, y = 0, glow = 0.2) =>
  spots.slice(1).map((to, i) =>
    part(spar(spots[i], to, width, i === spots.length - 2 ? width * 0.3 : width, y), color, motion, glow))

/** A slit of an eye or a core: a small burning diamond. */
const slit = (x: number, y: number, z: number, width: number, length: number, color: number, motion: Motion = {}) =>
  part(hull([
    { z: z - length / 2, width: 0, up: 0, x, y }, { z, width, up: width * 0.6, x, y },
    { z: z + length / 2, width: 0, up: 0, x, y },
  ]), color, motion, 0.7)

/** An outline drawn for one side, put on side `s`. */
const sided = (s: number, spots: Spot[]): Spot[] => spots.map(([x, z]) => [s * x, z])

// A deep-swept raptor: a long beak, two great scythe wings reaching back past a short tail.
const stalker = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: -0.34, width: 0, up: 0 }, { z: -0.1, width: 0.16, up: 0.09 }, { z: 0.08, width: 0.1, up: 0.07 },
      { z: 0.2, width: 0.19, up: 0.11 }, { z: 0.46, width: 0, up: 0 },
    ]), slate),
    ...pair((s) => {
      const flap: Motion = { joint: [s * 0.07, 0, 0], turn: [0, s * 0.12, 0], rate: 1.3 }
      return [
        part(plate(sided(s, [[0.05, 0.2], [0.3, 0.16], [0.49, -0.08], [0.5, -0.52], [0.36, -0.2], [0.23, -0.32], [0.2, -0.13], [0.06, -0.14]]), 0.09,
          [s * 0.25, 0]), iron, flap, 0.08),
        part(plate(sided(s, [[0.05, -0.14], [0.18, -0.42], [0.06, -0.3]]), 0.04), night, {}, 0.1),
        ...seam(sided(s, [[0.08, 0.2], [0.3, 0.16], [0.49, -0.08], [0.5, -0.52]]), 0.034, cyan, flap, 0.012),
        ...seam(sided(s, [[0.09, 0.25], [0.15, 0.47]]), 0.03, bone, {}, 0.01, 0.2),
      ]
    }).flat(),
    slit(0, 0.11, 0.21, 0.09, 0.19, cyan),
  ]),
  gait: 'glide',
  lights: [{ at: [0, 0.14, 0.21], size: 0.42, color: cyan }],
})

// Lopsided on purpose: a long hull on one side, one longer blade held out on the other.
const orbiter = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: -0.5, width: 0.03, up: 0.02, x: -0.13 }, { z: -0.28, width: 0.2, up: 0.1, x: -0.13 },
      { z: -0.04, width: 0.11, up: 0.07, x: -0.13 }, { z: 0.2, width: 0.22, up: 0.12, x: -0.13 },
      { z: 0.54, width: 0, up: 0, x: -0.13 },
    ]), slate, {}, 0.06),
    part(plate([[-0.18, 0.08], [-0.4, -0.3], [-0.18, -0.18]], 0.04), iron, {}, 0.1),
    // The two struts, and the blade they carry.
    part(spar([-0.1, 0.1], [0.3, -0.03], 0.055, 0.04), iron, {}, 0.15),
    part(spar([-0.1, -0.24], [0.3, -0.18], 0.055, 0.04), iron, {}, 0.15),
    part(plate([[0.27, 0.62], [0.42, 0.06], [0.36, -0.56], [0.27, -0.2], [0.23, 0.08]], 0.09, [0.31, 0.02]), iron, {}, 0.08),
    ...seam([[0.36, -0.56], [0.42, 0.06], [0.27, 0.62]], 0.034, cyan, {}, 0.01),
    ...seam([[-0.21, -0.28], [-0.4, -0.3]], 0.026, cyan),
    ...seam([[-0.24, 0.2], [-0.13, 0.54]], 0.026, bone),
    slit(-0.13, 0.12, 0.24, 0.09, 0.2, cyan),
  ]),
  gait: 'glide',
  lights: [{ at: [-0.13, 0.15, 0.24], size: 0.4, color: cyan }],
})

// An X: wings swept forward to two points, twin tails splayed behind.
const flanker = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: -0.22, width: 0.07, up: 0.04 }, { z: -0.04, width: 0.14, up: 0.09 }, { z: 0.16, width: 0.07, up: 0.05 },
      { z: 0.42, width: 0, up: 0 },
    ]), slate, {}, 0.06),
    ...pair((s) => {
      const sweep: Motion = { joint: [s * 0.05, 0, -0.06], turn: [0, s * 0.1, 0], rate: 1.6 }
      return [
        part(plate(sided(s, [[0.05, 0.03], [0.4, 0.4], [0.3, 0.02], [0.05, -0.17]]), 0.06, [s * 0.17, -0.01]), iron, sweep, 0.1),
        ...seam(sided(s, [[0.06, -0.17], [0.3, 0.02], [0.4, 0.4]]), 0.03, cyan, sweep, 0.012),
        // Two tail booms running straight back, each with its own fin.
        part(hull([
          { z: -0.52, width: 0, up: 0, x: s * 0.14 }, { z: -0.24, width: 0.09, up: 0.06, x: s * 0.14 },
          { z: 0.06, width: 0, up: 0, x: s * 0.12 },
        ]), slate, {}, 0.15),
        part(plate(sided(s, [[0.16, -0.26], [0.27, -0.52], [0.15, -0.42]]), 0.03), iron, {}, 0.15),
        slit(s * 0.14, 0.07, -0.34, 0.035, 0.14, cyan),
      ]
    }).flat(),
    slit(0, 0.1, 0.08, 0.075, 0.2, cyan),
  ]),
  gait: 'glide',
  lights: [{ at: [0, 0.12, 0.08], size: 0.36, color: cyan }],
})

// All span and no body: a ragged night wing whose whole front edge burns.
const diver = (): Model => ({
  geometry: assemble(pair((s) => {
    const flap: Motion = { turn: [0, 0, s * 0.22], rate: 1.1 }
    return [
      part(plate(sided(s, [
        [0, 0.19], [0.3, 0.14], [0.68, -0.12], [0.45, -0.05], [0.42, -0.22], [0.3, -0.07], [0.19, -0.25], [0.11, -0.08], [0, -0.17],
      ]), 0.08, [s * 0.2, 0.04]), iron, flap, 0.08),
      ...seam(sided(s, [[0, 0.19], [0.3, 0.14], [0.68, -0.12]]), 0.036, cyan, flap, 0.014),
      slit(s * 0.08, 0.07, 0.1, 0.055, 0.13, cyan),
    ]
  }).flat()).scale(0.88, 1, 0.88),
  gait: 'glide',
  lights: [{ at: [0, 0.1, 0.1], size: 0.4, color: cyan }],
})

// A spark in a dark claw, three threads streaming after it.
const wisp = (): Model => ({
  geometry: assemble([
    // A four-pointed spark.
    slit(0, 0.05, 0.08, 0.1, 0.42, cyan),
    ...pair((s) => [
      part(spar([0, 0.08], [s * 0.21, 0.08], 0.07, 0, 0.04), cyan, {}, 0.5),
      // Thorns that cup it.
      part(plate(sided(s, [[0.05, -0.1], [0.19, 0.01], [0.16, 0.24], [0.13, 0.05]]), 0.06), iron, {}, 0.25),
      ...seam(sided(s, [[0.05, -0.1], [0.19, 0.01], [0.16, 0.24]]), 0.016, cyan, {}, 0.012),
    ]).flat(),
    ...[-1, 0, 1].flatMap((s) => {
      const knee: Spot = [s * 0.14, -0.26]
      const end: Spot = [s * 0.17, s ? -0.52 : -0.62]
      const phase = s * 0.2
      return [
        part(spar([s * 0.03, -0.06], knee, 0.055, 0.035), iron, { slide: [0.035, 0, 0], phase, rate: 2 }, 0.45),
        part(spar(knee, end, 0.035, 0), iron, { slide: [0.08, 0, 0], phase: phase + 0.25, rate: 2 }, 0.45),
        slit(end[0], 0.02, end[1], 0.04, 0.09, cyan, { slide: [0.08, 0, 0], phase: phase + 0.25, rate: 2 }),
      ]
    }),
  ]).scale(0.85, 1, 0.85),
  gait: 'swim',
  lights: [{ at: [0, 0.1, 0.07], size: 0.3, color: cyan }],
})

// Two sickle jaws on one dark knot, biting.
const fang = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: -0.46, width: 0, up: 0 }, { z: -0.24, width: 0.2, up: 0.11 }, { z: -0.06, width: 0, up: 0 },
    ]), slate, {}, 0.08),
    ...pair((s) => {
      const bite: Motion = { joint: [s * 0.04, 0, -0.22], turn: [0, s * 0.2, 0], rate: 1.6 }
      return [
        // Hooked, with a barb at the elbow, and never quite shut.
        part(plate(sided(s, [
          [0.03, -0.25], [0.23, -0.18], [0.39, -0.08], [0.29, 0.02], [0.3, 0.25], [0.09, 0.47], [0.18, 0.25], [0.08, 0.19],
          [0.19, 0.11], [0.09, 0.02], [0.16, -0.04], [0.05, -0.12],
        ]), 0.09, [s * 0.23, 0.04]), iron, bite, 0.08),
        ...seam(sided(s, [[0.05, -0.12], [0.16, -0.04], [0.09, 0.02], [0.19, 0.11], [0.08, 0.19], [0.18, 0.25], [0.09, 0.47]]),
          0.024, cyan, bite, 0.015),
        ...seam(sided(s, [[0.23, -0.18], [0.39, -0.08], [0.29, 0.02], [0.3, 0.25], [0.09, 0.47]]), 0.02, bone, bite, 0.008, 0.2),
        part(spar([s * 0.06, -0.26], [s * 0.21, -0.45], 0.06, 0), iron, {}, 0.12),
      ]
    }).flat(),
    slit(0, 0.12, -0.23, 0.09, 0.17, cyan),
  ]),
  gait: 'glide',
  lights: [{ at: [0, 0.14, -0.23], size: 0.38, color: cyan }],
})

// A serpent in joints, each a little behind the one before, so a wave runs down it.
const tendril = (): Model => {
  const swim = (joint: number): Motion => ({ slide: [0.02 + joint * 0.018, 0, 0], phase: -joint * 0.14, rate: 1.4 })
  return {
    geometry: assemble([
      part(hull([
        { z: 0.2, width: 0.04, up: 0.03 }, { z: 0.34, width: 0.27, up: 0.13 }, { z: 0.54, width: 0, up: 0 },
      ]), slate, swim(0), 0.08),
      ...pair((s) => [
        slit(s * 0.05, 0.085, 0.39, 0.035, 0.1, green, swim(0)),
        ...seam(sided(s, [[0.09, 0.36], [0.24, 0.44], [0.18, 0.62]]), 0.03, green, swim(0)),
      ]).flat(),
      ...Array.from({ length: 6 }, (_, i) => {
        const z = 0.14 - i * 0.16
        const size = 1 - i * 0.11
        const motion = swim(i + 1)
        return [
          part(hull([
            { z: z - 0.1, width: 0.02, up: 0.02 }, { z: z - 0.01, width: 0.2 * size, up: 0.11 * size },
            { z: z + 0.07, width: 0.02, up: 0.02 },
          ]), iron, motion, 0.12),
          ...pair((s) => [
            part(plate(sided(s, [[0.03, z + 0.04], [0.26 * size, z - 0.11], [0.03, z - 0.05]]), 0.03), slate, motion, 0.15),
            ...seam(sided(s, [[0.03, z + 0.04], [0.26 * size, z - 0.11]]), 0.028, green, motion, 0.012),
          ]).flat(),
        ]
      }).flat(),
      part(spar([0, -0.82], [0, -1.02], 0.05, 0), green, swim(7), 0.35),
    ]),
    gait: 'swim',
    lights: [{ at: [0, 0.12, 0.39], size: 0.36, color: green }],
  }
}

// A seed: a green kernel in a split husk that breathes, and one hair of a tail.
const mote = (): Model => ({
  geometry: assemble([
    slit(0, 0.04, 0.03, 0.11, 0.34, green),
    ...pair((s) => {
      const breathe: Motion = { joint: [0, 0, -0.14], turn: [0, s * 0.22, 0], rate: 2.4 }
      return [
        part(plate(sided(s, [[0.04, -0.17], [0.15, -0.02], [0.11, 0.12], [0.02, 0.24], [0.07, 0.04]]), 0.08), iron, breathe, 0.2),
        ...seam(sided(s, [[0.04, -0.17], [0.15, -0.02], [0.11, 0.12], [0.02, 0.24]]), 0.022, green, breathe, 0.012),
      ]
    }).flat(),
    part(spar([0, -0.14], [0, -0.34], 0.04, 0), green, { slide: [0.04, 0, 0], rate: 3 }, 0.35),
  ]).scale(0.88, 1, 0.88),
  gait: 'swim',
  lights: [{ at: [0, 0.08, 0.03], size: 0.24, color: green }],
})

// Three hooked blades going round.
const twister = (): Model => {
  const spin: Motion = { turn: [0, 1, 0], spin: true, rate: 0.6 }
  return {
    geometry: assemble([
      ...[0, 1, 2].flatMap((arm) => [
        part(plate([[-0.08, 0.04], [-0.05, 0.3], [0.07, 0.43], [0.3, 0.37], [0.12, 0.29], [0.08, 0.05]], 0.08, [0.01, 0.22]), iron, spin, 0.12),
        ...seam([[-0.08, 0.04], [-0.05, 0.3], [0.07, 0.43], [0.3, 0.37]], 0.032, green, spin, 0.015),
      ].map((piece) => piece.rotateY((arm * Math.PI * 2) / 3))),
      slit(0, 0.09, 0, 0.11, 0.13, green, spin),
    ]).scale(0.85, 1, 0.85),
    gait: 'hover',
    lights: [{ at: [0, 0.12, 0], size: 0.4, color: green }],
  }
}

// Two leaves side by side make a kite, a slot of black between them.
const vane = (): Model => ({
  geometry: assemble([
    ...pair((s) => {
      const flap: Motion = { turn: [0, 0, s * 0.35], rate: 1.8 }
      // Each leaf is pointed at both ends and fullest behind the shoulder.
      const rim = sided(s, [[0.05, 0.33], [0.2, 0.2], [0.34, -0.01], [0.3, -0.14], [0.17, -0.17], [0.07, -0.36]])
      return [
        part(plate([...rim, [s * 0.035, -0.06]], 0.08, [s * 0.15, 0]), slate, flap, 0.12),
        ...seam(rim, 0.03, green, flap, 0.012),
        ...seam(sided(s, [[0.07, -0.3], [0.15, 0], [0.08, 0.28]]), 0.014, green, flap, 0.045),
      ]
    }).flat(),
    part(hull([
      { z: -0.14, width: 0, up: 0 }, { z: 0.04, width: 0.07, up: 0.07 }, { z: 0.2, width: 0, up: 0 },
    ]), iron, {}, 0.15),
    slit(0, 0.08, 0.07, 0.045, 0.14, green),
  ]).scale(0.82, 1, 0.82),
  gait: 'glide',
  lights: [{ at: [0, 0.1, 0.07], size: 0.3, color: green }],
})

export const hunterModels = { stalker, orbiter, flanker, diver, wisp, fang, tendril, mote, twister, vane }
