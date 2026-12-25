import { palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, ball, band, hull, pair, part, plate, triangles } from '../shape.ts'
import type { Light, Model } from './model.ts'

const { white, silver, glass, accent, ice } = palette
const shot = palette.needle

/** A point on a blade's spine seen from above, how wide the blade is there, and how high it lies. */
type Knot = [x: number, z: number, width: number, y?: number]

/** `hull` bent along a path: a ridged blade for crescents, feathers, arms and prongs. A width of 0 makes a point. */
function blade(path: Knot[], thickness: number) {
  const rings = path.map(([x, z, width, y = 0], i): Triple[] => {
    const [backX, backZ] = path[Math.max(0, i - 1)]
    const [aheadX, aheadZ] = path[Math.min(path.length - 1, i + 1)]
    const long = Math.hypot(aheadX - backX, aheadZ - backZ)
    const [acrossX, acrossZ] = [((aheadZ - backZ) / long) * (width / 2), ((backX - aheadX) / long) * (width / 2)]
    const up = width ? thickness / 2 : 0
    return [[x + acrossX, y, z + acrossZ], [x, y + up, z], [x - acrossX, y, z - acrossZ], [x, y - up, z]]
  })
  const corners: number[] = []
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < 4; i++) {
      const [a, b] = [rings[r][i], rings[r][(i + 1) % 4]]
      const [c, d] = [rings[r + 1][i], rings[r + 1][(i + 1) % 4]]
      if (path[r][2]) corners.push(...a, ...c, ...b)
      if (path[r + 1][2]) corners.push(...b, ...c, ...d)
    }
  }
  return triangles(corners)
}

const sided = (side: number, path: Knot[]): Knot[] => path.map(([x, z, width, y]) => [side * x, z, width, y])

/** A long four-sided splinter from tail to nose: canopies, muzzles, seams. */
const sliver = (tail: number, middle: number, nose: number, width: number, up: number, x = 0, y = 0) => hull([
  { z: tail, width: 0, up: 0, x, y }, { z: middle, width, up, x, y }, { z: nose, width: 0, up: 0, x, y },
])

const engine = (z: number, size = 0.55, x = 0): Light => ({ at: [x, 0, z], size, color: accent })

const needle = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: 0.5, width: 0, up: 0 }, { z: 0.1, width: 0.12, up: 0.08, down: 0.03 },
      { z: -0.06, width: 0.095, up: 0.065 }, { z: -0.25, width: 0.11, up: 0.045 },
    ]), white, {}, 0.12),
    ...pair((s) => part(plate([[s * 0.04, 0.14], [s * 0.42, -0.31], [s * 0.24, -0.24], [s * 0.05, -0.17]], 0.035), silver, {}, 0.06)),
    // The long leading edge catches the light.
    ...pair((s) => part(blade(sided(s, [[0.045, 0.13, 0, 0.012], [0.2, -0.05, 0.022, 0.012], [0.42, -0.31, 0]]), 0.01), white, {}, 0.45)),
    ...pair((s) => part(plate([[s * 0.04, -0.04], [s * 0.13, -0.37], [s * 0.04, -0.2]], 0.03).translate(0, 0.04, 0), accent,
      { joint: [s * 0.04, 0.04, -0.04], turn: [0, s * 0.1, 0] }, 0.5)),
    part(sliver(-0.12, 0.02, 0.15, 0.06, 0.035, 0, 0.07), glass),
    part(sliver(0.3, 0.42, 0.56, 0.022, 0.014), shot, {}, 1.2),
  ]),
  gait: 'glide',
  lights: [engine(-0.3, 0.6)],
})

// Ice blades fanned back off a white splinter, and the two shards it fires held ready beside the nose.
const frost = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: 0.46, width: 0, up: 0 }, { z: 0.04, width: 0.13, up: 0.085, down: 0.03 },
      { z: -0.12, width: 0.07, up: 0.05 }, { z: -0.3, width: 0, up: 0 },
    ]), white, {}, 0.14),
    ...pair((s) => part(blade(sided(s, [[0.03, 0.1, 0], [0.16, 0, 0.1], [0.5, -0.34, 0]]), 0.05), ice,
      { joint: [s * 0.04, 0, 0.08], turn: [0, s * 0.09, 0] }, 0.12)),
    ...pair((s) => part(blade(sided(s, [[0.02, -0.03, 0], [0.09, -0.16, 0.08], [0.2, -0.5, 0]]), 0.045), ice,
      { joint: [s * 0.03, 0, -0.03], turn: [0, s * 0.12, 0], phase: 0.25 }, 0.22)),
    ...pair((s) => part(sliver(0.08, 0.17, 0.4, 0.05, 0.03, s * 0.11), ice, {}, 0.45)),
    ...pair((s) => part(plate([[s * 0.02, -0.1], [s * 0.07, -0.28], [s * 0.02, -0.22]], 0.02).translate(0, 0.04, 0), accent, {}, 0.6)),
    part(sliver(-0.08, 0.04, 0.2, 0.055, 0.03, 0, 0.075), glass),
  ]),
  gait: 'glide',
  lights: [engine(-0.3, 0.45), { at: [0, 0.02, 0], size: 0.7, color: 0x3f7f9f }],
})

// Five feathers, each a blade it can throw, spread from a short sharp body.
const fantail = (): Model => ({
  geometry: assemble([
    ...[-2, -1, 0, 1, 2].flatMap((i) => {
      const angle = i * 0.56
      const reach = 0.56 - Math.abs(i) * 0.025
      const y = -0.01 - Math.abs(i) * 0.008
      const at = (far: number, width: number, up = 0): Knot =>
        [Math.sin(angle) * far, 0.02 - Math.cos(angle) * far, width, y + up]
      const sway: Motion = { joint: [0, 0, 0.02], turn: [0, -i * 0.05, 0] }
      return [
        part(blade([at(0.06, 0), at(0.2, 0.07), at(reach * 0.76, 0.15), at(reach, 0)], 0.035), i % 2 ? silver : white, sway, 0.1),
        // The quill burns up into an orange tip.
        part(blade([at(reach * 0.62, 0, 0.02), at(reach * 0.78, 0.055, 0.02), at(reach * 1.04, 0, 0.012)], 0.02), accent, sway, 0.8),
      ]
    }),
    part(hull([
      { z: 0.44, width: 0, up: 0 }, { z: 0.08, width: 0.17, up: 0.09, down: 0.04 }, { z: -0.14, width: 0.09, up: 0.06 },
      { z: -0.22, width: 0, up: 0 },
    ]), white, {}, 0.12),
    ...pair((s) => part(plate([[s * 0.04, 0.2], [s * 0.2, 0.03], [s * 0.05, 0.05]], 0.025), silver, {}, 0.08)),
    part(sliver(-0.06, 0.08, 0.26, 0.075, 0.04, 0, 0.075), glass),
  ]),
  gait: 'glide',
  lights: [engine(-0.27, 0.32)],
})

/** A smooth sickle round (0, 0.12) with its horns forward. `inset` draws a line along it, that far inside its spine. */
const crescent = (inset: number, width: number, y: number, from = -1, to = 1) =>
  Array.from({ length: 13 }, (_, i): Knot => {
    const along = from + ((to - from) * i) / 12
    const angle = along * 2.3
    const fat = Math.cos((along * Math.PI) / 2) ** 0.85
    const radius = 0.45 - inset * fat
    return [Math.sin(angle) * radius, 0.12 - Math.cos(angle) * radius, i % 12 || Math.abs(along) < 0.99 ? width * fat : 0, y]
  })

// One great blade, its inner edge lit: that is what it sweeps with.
const scythe = (): Model => ({
  geometry: assemble([
    part(blade(crescent(0, 0.23, 0), 0.075), white, {}, 0.1),
    part(blade(crescent(0.07, 0.028, 0.03, -0.94, 0.94), 0.025), accent, {}, 1.1),
    part(hull([
      { z: 0.32, width: 0, up: 0 }, { z: 0, width: 0.13, up: 0.11, down: 0.04 }, { z: -0.22, width: 0.11, up: 0.08 },
      { z: -0.4, width: 0, up: 0 },
    ]), silver, {}, 0.1),
    ...pair((s) => part(plate([[s * 0.05, -0.22], [s * 0.16, -0.49], [s * 0.04, -0.35]], 0.025), accent,
      { joint: [s * 0.05, 0, -0.22], turn: [0, s * 0.14, 0] }, 0.55)),
    part(sliver(-0.12, 0.04, 0.22, 0.065, 0.04, 0, 0.095), glass),
  ]),
  gait: 'glide',
  lights: [engine(-0.4, 0.5)],
})

// A spear split down its length: the beam gathers in the slot.
const lance = (): Model => ({
  geometry: assemble([
    ...pair((s) => part(blade(sided(s, [[0.05, -0.34, 0.07], [0.085, -0.08, 0.13], [0.06, 0.34, 0.07], [0.022, 0.74, 0]]), 0.09), white, {}, 0.12)),
    part(blade([[0, -0.2, 0, 0.012], [0, 0, 0.045, 0.012], [0, 0.44, 0.03, 0.012], [0, 0.64, 0, 0.012]], 0.03), accent, {}, 1.5),
    // The charge runs up and down the slot.
    part(sliver(0.04, 0.12, 0.24, 0.05, 0.035, 0, 0.025), shot, { slide: [0, 0, 0.2], rate: 0.8 }, 1.4),
    part(hull([
      { z: -0.02, width: 0, up: 0 }, { z: -0.24, width: 0.17, up: 0.08 }, { z: -0.46, width: 0.08, up: 0.045 },
    ]), silver, {}, 0.08),
    part(sliver(-0.34, -0.22, -0.07, 0.065, 0.035, 0, 0.075), glass),
    ...pair((s) => part(plate([[s * 0.11, 0.06], [s * 0.22, -0.13], [s * 0.11, -0.07]], 0.02), silver, {}, 0.1)),
    ...pair((s) => part(plate([[s * 0.04, -0.32], [s * 0.14, -0.55], [s * 0.04, -0.46]], 0.025), accent, {}, 0.55)),
  ]),
  gait: 'glide',
  lights: [engine(-0.5, 0.45), { at: [0, 0.03, 0.5], size: 0.28, color: accent }],
})

// Three points and an eye. Each arm carries the bolt it sends looking.
const seeker = (): Model => ({
  geometry: assemble([
    part(hull([{ z: 0.66, width: 0, up: 0 }, { z: 0.14, width: 0.13, up: 0.065 }, { z: -0.02, width: 0.1, up: 0.05 }]), white, {}, 0.13),
    ...pair((s) => part(blade(sided(s, [[0.05, 0.03, 0.15], [0.22, -0.12, 0.1], [0.42, -0.26, 0.055], [0.58, -0.38, 0]]), 0.07), white, {}, 0.1)),
    ...pair((s) => part(sliver(-0.3, -0.2, 0.06, 0.06, 0.035, s * 0.38, 0.03), accent,
      { joint: [s * 0.38, 0, -0.2], turn: [0, s * 0.16, 0] }, 0.8)),
    part(hull([{ z: 0.2, width: 0, up: 0 }, { z: -0.03, width: 0.26, up: 0.05 }, { z: -0.28, width: 0, up: 0 }]), silver, {}, 0.08),
    part(band(0.128, 0.018, 24).translate(0, 0.055, -0.02), silver, {}, 0.3),
    part(ball(0.11, 5).scale(1, 0.7, 1).translate(0, 0.05, -0.02), glass),
    part(sliver(-0.095, -0.015, 0.08, 0.05, 0.03, 0, 0.125), accent, {}, 1.6),
  ]),
  gait: 'glide',
  lights: [engine(-0.3, 0.5), { at: [0, 0.14, -0.015], size: 0.36, color: accent }],
})

// Two hulls, and crossed spars between them that work like the strands it spins.
const helix = (): Model => ({
  geometry: assemble([
    ...pair((s) => part(hull([
      { z: 0.6, width: 0, up: 0, x: s * 0.17 }, { z: 0.14, width: 0.13, up: 0.075, x: s * 0.19 },
      { z: -0.14, width: 0.08, up: 0.05, x: s * 0.18 }, { z: -0.3, width: 0.11, up: 0.06, x: s * 0.19 },
      { z: -0.44, width: 0.05, up: 0.03, x: s * 0.18 },
    ]), white, {}, 0.12)),
    ...pair((s) => part(plate([[s * 0.22, -0.12], [s * 0.36, -0.48], [s * 0.21, -0.34]], 0.025), accent, {}, 0.55)),
    ...pair((s) => part(sliver(-0.02, 0.14, 0.34, 0.055, 0.03, s * 0.185, 0.065), glass)),
    // The torpedoes' mouths.
    ...pair((s) => part(sliver(0.44, 0.53, 0.66, 0.035, 0.022, s * 0.17), accent, {}, 1.4)),
    ...[0.12, -0.2].flatMap((z) => pair((s) => part(
      blade([[-0.22, z - s * 0.07, 0.02, 0.085], [0, z, 0.036, 0.085], [0.22, z + s * 0.07, 0.02, 0.085]], 0.02), silver,
      { joint: [0, 0, z], turn: [0, s * 0.28, 0], phase: z > 0 ? 0 : 0.5 }, 0.35))),
    ...[0.12, -0.2].map((z) => part(sliver(z - 0.05, z, z + 0.05, 0.07, 0.04, 0, 0.09), accent, {}, 0.9)),
  ]),
  gait: 'glide',
  lights: [engine(-0.47, 0.38, -0.18), engine(-0.47, 0.38, 0.18)],
})

// Three prongs from one narrow tail, a muzzle at the head of each lane.
const trident = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: 0.68, width: 0, up: 0 }, { z: 0.14, width: 0.11, up: 0.06 }, { z: -0.12, width: 0.15, up: 0.09, down: 0.04 },
      { z: -0.54, width: 0.05, up: 0.035 },
    ]), white, {}, 0.12),
    ...pair((s) => {
      const flex: Motion = { joint: [0, 0, -0.2], turn: [0, s * 0.035, 0] }
      return [
        part(blade(sided(s, [[0.02, -0.24, 0.09], [0.21, -0.14, 0.13], [0.32, 0.03, 0.11], [0.32, 0.26, 0.07], [0.31, 0.54, 0]]),
          0.065), silver, flex, 0.1),
        // The barbs turn each prong into a spear head.
        part(plate([[s * 0.33, 0.33], [s * 0.45, 0.12], [s * 0.34, 0.22]], 0.02), white, flex, 0.2),
        part(sliver(0.36, 0.45, 0.6, 0.032, 0.025, s * 0.315, 0.015), accent, flex, 1.4),
      ]
    }).flat(),
    part(sliver(0.46, 0.57, 0.71, 0.03, 0.022, 0, 0.012), accent, {}, 1.4),
    ...pair((s) => part(plate([[s * 0.03, -0.3], [s * 0.2, -0.6], [s * 0.03, -0.48]], 0.025), accent, {}, 0.55)),
    part(sliver(-0.24, -0.08, 0.14, 0.07, 0.04, 0, 0.08), glass),
  ]),
  gait: 'glide',
  lights: [engine(-0.58, 0.5)],
})

// Wings swept forward like pincers, each cradling a round shell.
const mortar = (): Model => ({
  geometry: assemble([
    ...pair((s) => part(plate([
      [s * 0.05, -0.02], [s * 0.2, -0.09], [s * 0.37, -0.03], [s * 0.43, 0.15], [s * 0.58, 0.47], [s * 0.52, 0.04],
      [s * 0.4, -0.2], [s * 0.22, -0.24], [s * 0.05, -0.18],
    ], 0.06, [s * 0.4, -0.11]), silver, {}, 0.07)),
    ...pair((s) => part(blade(sided(s, [[0.58, 0.47, 0], [0.52, 0.04, 0.026], [0.4, -0.2, 0.026], [0.22, -0.24, 0.026], [0.06, -0.18, 0]]), 0.014), white, {}, 0.45)),
    // The shells are live, and each is strapped into its cradle.
    ...pair((s) => [
      part(ball(0.12, 5).translate(s * 0.25, 0.04, 0.08), accent, {}, 0.45),
      part(blade([-1.4, -0.7, 0, 0.7, 1.4].map((a): Knot =>
        [s * 0.25, 0.08 + Math.sin(a) * 0.125, 0.035, 0.04 + Math.cos(a) * 0.125]), 0.02), white, {}, 0.3),
      part(sliver(0.16, 0.22, 0.32, 0.045, 0.028, s * 0.25, 0.05), white, {}, 0.5),
    ]).flat(),
    part(hull([
      { z: 0.38, width: 0, up: 0 }, { z: 0.02, width: 0.14, up: 0.095, down: 0.04 }, { z: -0.18, width: 0.12, up: 0.07 },
      { z: -0.3, width: 0.07, up: 0.035 },
    ]), white, {}, 0.12),
    part(sliver(-0.1, 0.04, 0.2, 0.07, 0.04, 0, 0.085), glass),
    ...pair((s) => part(plate([[s * 0.04, -0.14], [s * 0.15, -0.38], [s * 0.04, -0.27]], 0.025).translate(0, 0.035, 0), accent, {}, 0.55)),
  ]),
  gait: 'glide',
  lights: [engine(-0.33)],
})

export const fighterModels = { needle, frost, fantail, scythe, lance, seeker, helix, trident, mortar }
