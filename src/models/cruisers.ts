import type { BufferGeometry } from 'three'
import { palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, ball, band, hull, pair, part, plate, type Spot } from '../shape.ts'
import type { Model } from './model.ts'

// The strange, powerful ships, each built round a machine. Same fleet as the Needle.
const { white, silver, glass, accent, needle: spark, rim, flame } = palette

const canopy = (z: number, y: number, long = 0.14, width = 0.06) =>
  part(hull([{ z: z + long, width: 0, up: 0, y }, { z, width, up: 0.035, y }, { z: z - long, width: 0, up: 0, y }]), glass)

/** A sharp spar from one spot to another: rays, struts, barrels. `waist` is how far along it is widest. */
function spar([x, z]: Spot, [toX, toZ]: Spot, width: number, waist = 0.3, y = 0): BufferGeometry {
  const long = Math.hypot(toX - x, toZ - z)
  return hull([{ z: 0, width: 0, up: 0 }, { z: long * waist, width, up: width / 2 }, { z: long, width: 0, up: 0 }])
    .rotateY(Math.atan2(toX - x, toZ - z))
    .translate(x, y, z)
}

/** A blade that curves as it runs: stations of how far ahead, how far out, how wide and how tall. */
const curve = (side: number, stations: [z: number, x: number, width: number, up: number][], y = 0) =>
  hull(stations.map(([z, x, width, up]) => ({ z, x: side * x, width, up, y })))

/** A bar lying across the ship: stations of how far across, how far ahead, how deep and how tall. */
const bow = (stations: [across: number, ahead: number, deep: number, up: number][]) =>
  hull(stations.map(([across, ahead, deep, up]) => ({ z: across, x: -ahead, width: deep, up }))).rotateY(Math.PI / 2)

/** One side of a split hull: stations of how far ahead, its inner and outer edge, and how tall. */
const half = (side: number, stations: [z: number, inner: number, outer: number, up: number][]) =>
  curve(side, stations.map(([z, inner, outer, up]) => [z, (inner + outer) / 2, outer - inner, up]))

const turning = (rate: number, joint?: Triple): Motion => ({ turn: [0, 1, 0], spin: true, rate, joint })

/** A long blade bent round the middle: stations of how many degrees round, how wide and how tall. */
function arc(radius: number, stations: [degrees: number, width: number, up: number][]): BufferGeometry {
  const shape = hull(stations.map(([degrees, width, up]) => ({ z: (degrees * Math.PI * radius) / 180, width, up })))
  const at = shape.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const angle = at.getZ(i) / radius
    const out = radius - at.getX(i)
    at.setXYZ(i, Math.sin(angle) * out, at.getY(i), Math.cos(angle) * out)
  }
  return shape
}

// A needle of a dart inside three long arcs that turn round it, its nose reaching out past them.
const halo = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: 0.74, width: 0, up: 0 }, { z: 0.04, width: 0.11, up: 0.09, down: 0.04 }, { z: -0.28, width: 0.06, up: 0.045 },
    ]), white, {}, 0.12),
    ...pair((s) => [
      part(plate([[s * 0.025, 0.1], [s * 0.19, -0.3], [s * 0.03, -0.17]], 0.035), silver, {}, 0.08),
      part(spar([s * 0.035, -0.12], [s * 0.075, -0.4], 0.05), accent, {}, 0.7),
    ]).flat(),
    canopy(0.08, 0.08, 0.15, 0.05),
    // A little under the dart, so the nose stays on top as they pass. A gap lies ahead at rest.
    ...[60, 180, 300].flatMap((middle) => [
      part(arc(0.43, [[-28, 0.055, 0.03], [-14, 0.075, 0.042], [0, 0.085, 0.048], [14, 0.075, 0.042], [28, 0.055, 0.03]]),
        white, turning(0.22), 0.25),
      ...pair((s) => part(arc(0.43, [[s * 28, 0.055, 0.03], [s * 37, 0.035, 0.02], [s * 46, 0, 0]]),
        accent, turning(0.22), 1)),
    ].map((piece) => piece.rotateY((middle * Math.PI) / 180).translate(0, -0.035, 0))),
  ]),
  gait: 'glide',
  lights: [{ at: [0, 0, -0.36], size: 0.45, color: accent }],
})

// A smooth round core with eight rays, long and short, turning about a burning eye.
const pulsar = (): Model => ({
  geometry: assemble([
    part(ball(0.19, 8).scale(1, 0.7, 1), white, {}, 0.12),
    part(band(0.12, 0.034, 20).translate(0, 0.095, 0), glass),
    part(ball(0.05, 4).translate(0, 0.125, 0), rim, {}, 0.9),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const long = i % 2 === 0
      const ray = spar([0, 0.15], [0, long ? 0.62 : 0.38], long ? 0.085 : 0.065, 0.25)
      return part(ray.rotateY((i * Math.PI) / 4), long ? white : accent, turning(0.12), long ? 0.25 : 0.8)
    }),
  ]),
  gait: 'hover',
  lights: [{ at: [0, 0.15, 0], size: 0.5, color: accent }],
})

// Four curved blades clawed round a burning star, two closing ahead of it and two behind.
const nova = (): Model => {
  const star = 0.07
  return {
    geometry: assemble([
      ...pair((s) => {
        const jaw = (z: number, open: number): Motion =>
          ({ joint: [s * 0.36, 0, z], turn: [0, s * open, 0], rate: 0.6 })
        const front = jaw(0.12, 0.1)
        const back = jaw(-0.06, -0.07)
        return [
          part(curve(s, [[0, 0.52, 0, 0], [0.14, 0.37, 0.18, 0.08], [0.34, 0.37, 0.14, 0.07], [0.66, 0.08, 0, 0]]),
            white, front, 0.12),
          part(curve(s, [[0.14, 0.31, 0, 0], [0.33, 0.29, 0.045, 0.02], [0.54, 0.13, 0, 0]], 0.04), accent, front, 0.8),
          part(curve(s, [[-0.62, 0.11, 0, 0], [-0.3, 0.36, 0.13, 0.06], [-0.09, 0.35, 0.16, 0.07], [0.08, 0.52, 0, 0]]),
            silver, back, 0.1),
          part(curve(s, [[-0.45, 0.19, 0, 0], [-0.28, 0.29, 0.035, 0.02], [-0.1, 0.27, 0, 0]], 0.04), accent, back, 0.8),
          part(spar([s * 0.04, -0.3], [s * 0.36, 0.14], 0.06, 0.3, -0.02), silver, {}, 0.06),
          part(spar([s * 0.04, -0.34], [s * 0.36, -0.14], 0.07, 0.3, -0.02), silver, {}, 0.06),
        ]
      }).flat(),
      part(hull([{ z: -0.08, width: 0, up: 0 }, { z: -0.28, width: 0.17, up: 0.09 }, { z: -0.56, width: 0, up: 0 }]),
        white, {}, 0.1),
      canopy(-0.28, 0.09, 0.12),
      part(ball(0.095, 6).translate(0, 0, star), spark, {}, 1.6),
      // Flares, long and short, turning about the star.
      ...[0, 1, 2, 3, 4, 5].map((i) => part(
        spar([0, 0.05], [0, i % 2 ? 0.18 : 0.25], 0.055, 0.2, 0.01).rotateY((i * Math.PI) / 3).translate(0, 0, star),
        rim, turning(0.35, [0, 0, star]), 1.2,
      )),
    ]),
    gait: 'glide',
    lights: [{ at: [0, 0.1, star], size: 0.85, color: flame }, { at: [0, 0, -0.55], size: 0.4, color: accent }],
  }
}

// Two long hooked arms reaching forward from a slim body: callipers about to close.
const caliper = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: 0.24, width: 0, up: 0 }, { z: -0.14, width: 0.18, up: 0.1, down: 0.04 }, { z: -0.34, width: 0.1, up: 0.06 },
      { z: -0.52, width: 0, up: 0 },
    ]), white, {}, 0.12),
    canopy(-0.08, 0.085, 0.13),
    ...pair((s) => {
      const jaw: Motion = { joint: [s * 0.08, 0, -0.2], turn: [0, s * 0.11, 0], rate: 0.8 }
      return [
        part(spar([s * 0.02, -0.24], [s * 0.45, -0.01], 0.13, 0.65), silver, jaw, 0.08),
        part(curve(s, [
          [-0.15, 0.3, 0, 0], [0.06, 0.43, 0.15, 0.07], [0.34, 0.45, 0.08, 0.05], [0.53, 0.39, 0.09, 0.05], [0.66, 0.27, 0, 0],
        ]), white, jaw, 0.14),
        // The hook, turned back in towards the body.
        part(plate([[s * 0.38, 0.57], [s * 0.27, 0.66], [s * 0.11, 0.42], [s * 0.27, 0.52]], 0.05, [s * 0.29, 0.57]),
          accent, jaw, 0.8),
        part(spar([s * 0.4, 0.04], [s * 0.41, 0.42], 0.035, 0.5, 0.07), accent, jaw, 0.7),
        part(spar([s * 0.03, -0.3], [s * 0.2, -0.54], 0.06), accent, {}, 0.6),
      ]
    }).flat(),
  ]),
  gait: 'glide',
  lights: [{ at: [0, 0, -0.46], size: 0.5, color: accent }],
})

// A tuning fork: two long tines, and lightning jumping between their tips.
const tether = (): Model => {
  const arc = (points: Spot[], width: number, motion: Motion) =>
    points.slice(1).map((to, i) => part(spar(points[i], to, width, 0.5, 0.01), spark, motion, 1.5))
  return {
    geometry: assemble([
      part(hull([
        { z: 0.06, width: 0, up: 0 }, { z: -0.2, width: 0.15, up: 0.09, down: 0.04 }, { z: -0.55, width: 0, up: 0 },
      ]), white, {}, 0.12),
      canopy(-0.19, 0.085, 0.13),
      ...pair((s) => [
        part(curve(s, [[-0.3, 0.08, 0, 0], [-0.12, 0.19, 0.12, 0.06], [0.36, 0.17, 0.06, 0.04], [0.68, 0.2, 0, 0]]),
          white, {}, 0.14),
        part(plate([[s * 0.04, -0.06], [s * 0.18, -0.16], [s * 0.04, -0.24]], 0.04), silver, {}, 0.08),
        part(plate([[s * 0.18, -0.16], [s * 0.34, -0.48], [s * 0.19, -0.3]], 0.04), accent, {}, 0.55),
        // The terminals the arc jumps from.
        part(spar([s * 0.215, 0.44], [s * 0.1, 0.49], 0.055, 0.2), accent, {}, 0.9),
      ]).flat(),
      ...arc([[-0.15, 0.48], [-0.07, 0.55], [-0.01, 0.47], [0.07, 0.53], [0.15, 0.48]], 0.04,
        { slide: [0, 0, 0.035], rate: 2.4 }),
      ...arc([[-0.16, 0.36], [-0.05, 0.31], [0.04, 0.39], [0.16, 0.35]], 0.024,
        { slide: [0, 0, 0.05], rate: 1.7, phase: 0.4 }),
    ]),
    gait: 'glide',
    lights: [{ at: [0, 0, 0.47], size: 0.55, color: rim }, { at: [0, 0, -0.5], size: 0.45, color: accent }],
  }
}

// A long hull with three raked blades a side that row as it goes, and a gun run out abeam between them.
const corsair = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: 0.68, width: 0, up: 0 }, { z: 0.26, width: 0.19, up: 0.1, down: 0.04 }, { z: 0, width: 0.15, up: 0.08 },
      { z: -0.34, width: 0.24, up: 0.11 }, { z: -0.52, width: 0.08, up: 0.04 },
    ]), white, {}, 0.12),
    canopy(0.24, 0.095, 0.16),
    ...pair((s) => [
      // Oars, longest amidships, each a thin shaft with a hot blade.
      ...[[0.42, 0.43], [0.26, 0.55], [-0.19, 0.53], [-0.35, 0.37]].flatMap(([z, out], i) => {
        const oar: Motion = { joint: [s * 0.07, 0, z], turn: [0, s * 0.16, 0], rate: 0.9, phase: i * 0.14 }
        const tip: Spot = [s * out, z - out * 0.36]
        return [
          part(spar([s * 0.05, z], tip, 0.09, 0.25), i % 2 ? silver : white, oar, 0.12),
          part(spar([s * (out - 0.2), z - out * 0.36 + 0.1], [s * (out + 0.03), tip[1] - 0.025], 0.1, 0.6, 0.02),
            accent, oar, 0.6),
        ]
      }),
      part(hull([
        { z: 0.1, width: 0, up: 0 }, { z: 0.03, width: 0.15, up: 0.08 }, { z: -0.08, width: 0.12, up: 0.07 },
        { z: -0.14, width: 0, up: 0 },
      ]).translate(s * 0.1, 0.03, 0), white, {}, 0.12),
      part(spar([s * 0.08, -0.03], [s * 0.46, -0.03], 0.13, 0.75, 0.05), white, {}, 0.2),
      part(spar([s * 0.36, -0.03], [s * 0.57, -0.03], 0.13, 0.55, 0.06), accent, {}, 1.2),
      part(spar([s * 0.05, -0.4], [s * 0.1, -0.68], 0.08), accent, {}, 0.7),
    ]).flat(),
  ]),
  gait: 'glide',
  lights: [{ at: [0, 0, -0.56], size: 0.55, color: accent }],
})

// A wide arrow behind a bowed, burning shield plate.
const breaker = (): Model => ({
  geometry: assemble([
    ...pair((s) => [
      part(plate([[0, 0.24], [s * 0.52, -0.34], [s * 0.46, -0.44], [s * 0.2, -0.26], [0, -0.3]], 0.09, [s * 0.13, -0.1]),
        silver, {}, 0.08),
      part(plate([[s * 0.24, -0.1], [s * 0.45, -0.34], [s * 0.22, -0.22]], 0.04).translate(0, 0.045, 0), accent, {}, 0.6),
      // The arms that hold the plate.
      part(spar([s * 0.1, 0], [s * 0.24, 0.42], 0.065, 0.3, 0.02), white, {}, 0.12),
      part(spar([s * 0.09, -0.2], [s * 0.13, -0.5], 0.08), accent, {}, 0.7),
    ]).flat(),
    part(hull([
      { z: 0.34, width: 0, up: 0 }, { z: -0.04, width: 0.18, up: 0.11, down: 0.05 }, { z: -0.36, width: 0.11, up: 0.06 },
    ]), white, {}, 0.12),
    canopy(-0.04, 0.1),
    part(bow([
      [-0.54, 0.19, 0, 0], [-0.33, 0.4, 0.1, 0.05], [0, 0.53, 0.14, 0.07], [0.33, 0.4, 0.1, 0.05], [0.54, 0.19, 0, 0],
    ]), white, {}, 0.55),
    part(bow([[-0.45, 0.33, 0, 0], [-0.2, 0.5, 0.035, 0.02], [0, 0.56, 0.045, 0.02], [0.2, 0.5, 0.035, 0.02], [0.45, 0.33, 0, 0]])
      .translate(0, 0.055, 0), rim, {}, 1.1),
  ]),
  gait: 'glide',
  lights: [{ at: [0, 0, -0.42], size: 0.55, color: accent }, { at: [0, 0, 0.52], size: 0.45, color: rim }],
})

// The hull split in two, and a small black hole held between the halves.
const graviton = (): Model => {
  const hole = 0.06
  return {
    geometry: assemble([
      ...pair((s) => {
        // The halves breathe apart and back, as if the thing between them pushed.
        const breathe: Motion = { slide: [s * 0.025, 0, 0], rate: 0.7 }
        return [
          // Each half is flat towards the other, and bitten out where the hole sits.
          part(half(s, [
            [-0.48, 0.1, 0.2, 0], [-0.26, 0.07, 0.4, 0.09], [-0.09, 0.18, 0.39, 0.08], [0.06, 0.21, 0.37, 0.08],
            [0.21, 0.18, 0.32, 0.07], [0.34, 0.05, 0.25, 0.07], [0.7, 0.05, 0.05, 0],
          ]), white, breathe, 0.12),
          part(curve(s, [[-0.24, 0.3, 0, 0], [0.04, 0.31, 0.03, 0.02], [0.36, 0.17, 0, 0]], 0.075), accent, breathe, 0.8),
          part(plate([[s * 0.32, -0.12], [s * 0.53, -0.46], [s * 0.3, -0.3]], 0.05), silver, breathe, 0.08),
          part(spar([s * 0.22, -0.3], [s * 0.18, -0.6], 0.075), accent, breathe, 0.7),
          part(spar([s * 0.3, -0.27], [0, -0.32], 0.045, 0.5), silver, {}, 0.08),
        ]
      }).flat(),
      canopy(-0.3, 0.035, 0.1, 0.08),
      part(ball(0.12, 6).translate(0, 0.02, hole), 0x000000),
      part(band(0.145, 0.02, 24).translate(0, 0.02, hole), accent, {}, 1.4),
      // Gas winding in.
      ...[0, 1, 2].map((i) => part(
        curve(1, [[-0.13, 0.11, 0, 0], [0, 0.19, 0.03, 0.01], [0.15, 0.1, 0, 0]])
          .rotateY((i * Math.PI * 2) / 3).translate(0, 0.02, hole),
        accent, turning(0.5, [0, 0, hole]), 1.2,
      )),
    ]),
    gait: 'glide',
    lights: [{ at: [0, -0.05, hole], size: 0.7, color: flame }, { at: [0, 0, -0.52], size: 0.45, color: accent }],
  }
}

export const cruiserModels = { halo, pulsar, nova, caliper, tether, corsair, breaker, graviton }
