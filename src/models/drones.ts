import { behaviourColor, palette } from '../palette.ts'
import type { Motion } from '../rig.ts'
import { assemble, ball, band, gem, hull, pair, part, plate, type Spot, type Station } from '../shape.ts'
import type { tuning } from '../tuning.ts'
import type { Model } from './model.ts'
import { stone } from './rocks.ts'

const magenta = behaviourColor.shoots
const gold = behaviourColor.coins
const amber = 0xc9861c
const orange = behaviourColor.weapon
const { bone, iron, slate, night, glass, silver } = palette

/** A wing or blade given by its outline on one side; -1 and 1 mirror it. */
const wing = (side: -1 | 1, outline: Spot[], thickness: number, color: number, motion: Motion = {}, glow = 0, y = 0) =>
  part(plate(outline.map(([x, z]) => [x * side, z]), thickness).translate(0, y, 0), color, motion, glow)

const spar = (stations: Station[], color: number, motion: Motion = {}, glow = 0) =>
  part(hull(stations), color, motion, glow)

/** A lens in a slow dark ring of four crescents, with a port on each of the eight ways its shots leave. */
function beacon(): Model {
  const turning: Motion = { turn: [0, 1, 0], rate: 0.12, spin: true }
  const arc = (from: number, to: number, radius: number, width: number, height: number) =>
    hull(Array.from({ length: 4 }, (_, i) => {
      const angle = from + ((to - from) * i) / 3
      const thin = 1 - Math.abs(i - 1.5) / 2
      return { z: Math.sin(angle) * radius, x: Math.cos(angle) * radius, width: width * thin, up: height * thin }
    }))
  return {
    geometry: assemble([
      ...[0, 1, 2, 3].flatMap((i) => {
        const turn = (i * Math.PI) / 2
        return [
          part(arc(-0.66, 0.66, 0.29, 0.14, 0.07).rotateY(turn), slate, turning, 0.05),
          part(arc(-0.6, 0.6, 0.345, 0.03, 0.05).rotateY(turn), bone, turning, 0.2),
          // A long claw between two crescents, and the port in its root.
          part(hull([{ z: 0.22, width: 0.07, up: 0.05 }, { z: 0.34, width: 0.08, up: 0.04 }, { z: 0.5, width: 0, up: 0 }])
            .rotateY(turn + Math.PI / 4), iron, turning, 0.08),
          part(gem(0.04).translate(0, 0.05, 0.27).rotateY(turn + Math.PI / 4), magenta, turning, 1.2),
          part(gem(0.024).translate(0, 0.08, 0.29).rotateY(turn), magenta, turning, 1.2),
        ]
      }),
      part(band(0.16, 0.022, 14), bone, {}, 0.15),
      part(ball(0.13, 5).scale(1, 0.6, 1), magenta, {}, 0.45),
      // A slit for a pupil.
      part(gem(0.1).scale(0.3, 0.3, 1).translate(0, 0.075, 0), night),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0.1, 0], size: 0.55, color: magenta }],
  }
}

/** A narrow dark dart behind one long glowing barrel. */
function gunner(): Model {
  return {
    geometry: assemble([
      spar([{ z: -0.42, width: 0, up: 0 }, { z: -0.24, width: 0.22, up: 0.11 }, { z: -0.04, width: 0.14, up: 0.1 },
        { z: 0.1, width: 0.11, up: 0.05 }], slate),
      // The barrel: a line of light held between two thin rails.
      spar([{ z: 0, width: 0.06, up: 0.05 }, { z: 0.52, width: 0.035, up: 0.03 }], magenta, {}, 1),
      ...pair((side) => [
        spar([{ z: -0.05, width: 0.05, up: 0.06, x: side * 0.085 }, { z: 0.4, width: 0.04, up: 0.045, x: side * 0.065 },
          { z: 0.6, width: 0, up: 0, x: side * 0.04 }], bone, { slide: [side * 0.012, 0, 0], rate: 1.3 }, 0.06),
        // Swept vanes, and thin canards by the muzzle.
        wing(side, [[0.07, -0.06], [0.36, -0.4], [0.31, -0.45], [0.07, -0.27]], 0.05, iron,
          { joint: [0, 0, -0.15], turn: [0, 0, side * 0.2], rate: 0.8 }, 0.08),
        wing(side, [[0.33, -0.34], [0.38, -0.5], [0.31, -0.45]], 0.035, magenta,
          { joint: [0, 0, -0.15], turn: [0, 0, side * 0.2], rate: 0.8 }, 0.9),
        wing(side, [[0.08, 0.14], [0.2, 0.06], [0.08, 0.04]], 0.02, silver),
      ]).flat(),
      part(gem(0.055).scale(1, 0.8, 1.6).translate(0, 0.11, -0.19), magenta, {}, 1),
    ]),
    gait: 'glide',
    lights: [{ at: [0, 0.04, 0.55], size: 0.32, color: magenta }],
  }
}

/** A wide gunship that flies sideways on screen: its row of ports faces the way it fires. */
function strafer(): Model {
  return {
    geometry: assemble([
      spar([{ z: -0.36, width: 0, up: 0 }, { z: -0.14, width: 0.2, up: 0.13 }, { z: 0.12, width: 0.26, up: 0.12 },
        { z: 0.27, width: 0.12, up: 0.05 }], slate),
      ...pair((side) => [
        wing(side, [[0.06, 0.18], [0.5, 0.16], [0.6, 0.02], [0.44, -0.2], [0.34, -0.1], [0.1, -0.2]], 0.1, iron, {}, 0.06),
        wing(side, [[0.1, 0.17], [0.5, 0.155], [0.55, 0.09], [0.12, 0.09]], 0.04, bone, {}, 0.1, 0.05),
        // End blades, raked back, that trim as it goes.
        spar([{ z: -0.34, width: 0, up: 0, x: side * 0.54 }, { z: -0.02, width: 0.09, up: 0.08, x: side * 0.56 },
          { z: 0.3, width: 0, up: 0, x: side * 0.53 }], night, { joint: [side * 0.54, 0, 0], turn: [side * 0.3, 0, 0] }, 0.1),
        ...[0.16, 0.3, 0.44].flatMap((x) => [
          spar([{ z: 0.06, width: 0.13, up: 0.11, x: side * x }, { z: 0.27, width: 0.08, up: 0.06, x: side * x }], iron, {}, 0.08),
          spar([{ z: 0.19, width: 0.1, up: 0.02, x: side * x, y: 0.07 }, { z: 0.27, width: 0.08, up: 0.015, x: side * x, y: 0.05 }], silver, {}, 0.02),
          part(gem(0.042).scale(1, 1.1, 0.8).translate(side * x, 0.035, 0.27), magenta, {}, 1.3),
        ]),
        part(gem(0.04).scale(1, 0.7, 2).translate(side * 0.36, 0.06, -0.06), magenta, {}, 0.8),
      ]).flat(),
      spar([{ z: -0.14, width: 0.05, up: 0.02, y: 0.13 }, { z: 0.14, width: 0.07, up: 0.02, y: 0.12 },
        { z: 0.31, width: 0, up: 0, y: 0.05 }], magenta, {}, 0.9),
    ]),
    gait: 'glide',
    lights: [{ at: [-0.3, 0.05, 0.28], size: 0.36, color: magenta }, { at: [0.3, 0.05, 0.28], size: 0.36, color: magenta }],
  }
}

/** A heavy hexapod: six blade legs round a dark body and one thick barrel. */
function turret(): Model {
  // Each leg: the way it reaches, as an angle from the nose, and how far.
  const legs: [angle: number, reach: number][] = [[0.85, 0.56], [1.7, 0.5], [2.55, 0.56]]
  return {
    geometry: assemble([
      ...pair((side) => legs.flatMap(([angle, reach], i) => {
        const motion: Motion = { turn: [0, side * 0.09, 0], phase: i / 3, rate: 0.9 }
        const leg = (stations: Station[], color: number, glow: number) =>
          part(hull(stations).rotateY(side * angle), color, motion, glow)
        return [
          leg([{ z: 0.14, width: 0.1, up: 0.07 }, { z: reach * 0.68, width: 0.17, up: 0.1, y: 0.03 },
            { z: reach, width: 0, up: 0, x: -side * 0.07 }], iron, 0.05),
          leg([{ z: reach * 0.62, width: 0.035, up: 0.02, y: 0.12 }, { z: reach, width: 0, up: 0, x: -side * 0.07 }], bone, 0.35),
        ]
      })).flat(),
      spar([{ z: -0.34, width: 0.12, up: 0.08 }, { z: -0.12, width: 0.46, up: 0.19 }, { z: 0.12, width: 0.4, up: 0.17 },
        { z: 0.24, width: 0.2, up: 0.1 }], slate),
      // The barrel: two heavy jaws round the charge.
      spar([{ z: 0.05, width: 0.1, up: 0.1, y: 0.07 }, { z: 0.46, width: 0.07, up: 0.07, y: 0.07 }], magenta, {}, 0.8),
      ...pair((side) => [
        spar([{ z: 0, width: 0.09, up: 0.1, x: side * 0.1, y: 0.07 }, { z: 0.38, width: 0.11, up: 0.12, x: side * 0.095, y: 0.07 },
          { z: 0.58, width: 0, up: 0, x: side * 0.06, y: 0.07 }], night, {}, 0.1),
        spar([{ z: 0.04, width: 0.02, up: 0.02, x: side * 0.1, y: 0.18 }, { z: 0.38, width: 0.03, up: 0.02, x: side * 0.095, y: 0.19 },
          { z: 0.58, width: 0, up: 0, x: side * 0.06, y: 0.07 }], bone, {}, 0.3),
      ]).flat(),
      part(band(0.09, 0.02, 20).translate(0, 0.2, -0.12), magenta, {}, 1),
      part(ball(0.055, 4).translate(0, 0.19, -0.12), magenta, {}, 1),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0.1, 0.52], size: 0.5, color: magenta }],
  }
}

/** A dark stone split in two, full of gold crystal. */
function geode(): Model {
  // [turn from the nose, tilt up, length, thickness, colour]
  const crystals = [
    [0.3, 0.85, 0.3, 0.13, gold], [2.8, 0.65, 0.25, 0.12, gold], [-0.5, 1.2, 0.22, 0.1, amber],
    [1.2, 0.5, 0.17, 0.08, amber], [-2.3, 1, 0.18, 0.09, gold],
  ]
  return {
    geometry: assemble([
      // Each half is a stone with the side towards the crack sheared flat.
      ...pair((side) => stone([0.17, 0.17, 0.28], [[-side, 0.25, 0, 0.3], [side, 1, 0.3, 0.75], [side, -0.2, -1, 0.8]], [], 1,
        { slide: [side * 0.025, 0, 0], rate: 0.8 }, [side * 0.115, 0, 0])).flat(),
      ...crystals.map(([turn, tilt, length, thick, color]) => {
        const point = hull([{ z: 0, width: thick * 0.6, up: thick * 0.35 }, { z: length * 0.6, width: thick, up: thick * 0.55 },
          { z: length, width: 0, up: 0 }])
        return part(point.rotateX(-tilt).rotateY(turn), color, {}, 0.25)
      }),
      // The seam of gold down the crack.
      spar([{ z: -0.28, width: 0, up: 0 }, { z: -0.08, width: 0.09, up: 0.05 }, { z: 0.12, width: 0.11, up: 0.05 },
        { z: 0.3, width: 0, up: 0 }], gold, {}, 0.6),
    ]),
    gait: 'glide',
    lights: [{ at: [0, 0.2, 0], size: 0.45, color: gold }],
  }
}

/** A pale round pod with orange bands, a weapon on show and a lamp behind: something to catch. */
function courier(): Model {
  const [round, long] = [0.17, 0.33]
  // A hoop round the pod where it is this far from the middle.
  const hoop = (z: number, thick: number) =>
    band(round * Math.sqrt(1 - (z / long) ** 2), thick, 14).rotateX(Math.PI / 2).scale(1, 0.85, 1).translate(0, 0, z)
  return {
    geometry: assemble([
      part(ball(round, 6).scale(1, 0.85, long / round), bone, {}, 0.12),
      part(hoop(0.15, 0.028), orange, {}, 0.7),
      part(hoop(-0.13, 0.028), orange, {}, 0.7),
      // The cargo turns in its open cradle.
      part(ball(0.095, 3).scale(1, 0.5, 1).translate(0, 0.12, 0.01), glass),
      part(gem(0.075).scale(0.7, 0.8, 1.3).translate(0, 0.21, 0.01), orange,
        { joint: [0, 0.21, 0.01], turn: [0, 1, 0], rate: 0.5, spin: true }, 0.9),
      // Two slim arcs that ring it without touching.
      ...pair((side) => spar([-2, -1, 0, 1, 2].map((i) => ({
        z: i * 0.14, x: side * (0.29 - i * i * 0.02), width: 0.045 - Math.abs(i) * 0.02, up: 0.025 - Math.abs(i) * 0.012,
      })), silver, { slide: [side * 0.025, 0, 0], rate: 1.5 }, 0.3)),
      part(gem(0.06).scale(0.8, 0.8, 1.3).translate(0, 0, -0.37), orange, {}, 1.4),
    ]),
    gait: 'glide',
    lights: [{ at: [0, 0, -0.39], size: 0.45, color: orange }, { at: [0, 0.22, 0], size: 0.4, color: orange }],
  }
}

export const droneModels = { beacon, gunner, strafer, turret, geode, courier } satisfies
  Partial<Record<keyof typeof tuning.enemies, () => Model>>
