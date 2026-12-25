import { Matrix4, TorusGeometry } from 'three'
import { behaviourColor, palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, ball, band, hull, pair, part } from '../shape.ts'
import type { Model } from './model.ts'

const { accent, flame, rim, bone, iron, slate, night, glass } = palette
const { straight: red, hunts: cyan } = behaviourColor

/** A point on the way of a blade: across, along, how wide it is there and how high its ridge. */
type Knot = [x: number, z: number, width: number, up?: number]

const blade = (knots: Knot[], y = 0) =>
  hull(knots.map(([x, z, width, up = width * 0.3]) => ({ x, y, z, width, up })))

/** Held by the wind-up alone: at rest it is moved once by this much, and twice at a full wind-up. */
const drawn = (motion: Pick<Motion, 'joint' | 'turn' | 'slide'>): Motion => ({ ...motion, rate: 0, phase: 0.25 })

/** Four hooked jaws round a furnace. They gape as it gathers itself, and snap to as it leaps. */
const maul = (): Model => {
  const jaws = pair((side) => [false, true].flatMap((rear) => {
    const size = rear ? 0.76 : 1
    const [jx, jz] = [(rear ? -side : side) * 0.34 * size, rear ? -0.1 : 0.1]
    // The back pair is the front pair turned half round, which also puts it on the other side.
    const lay = (knots: Knot[], y: number, color: number, glow = 0) => {
      const shape = blade(knots.map(([x, z, width, up]) => [side * x * size, z * size, width * size, up]), y)
      if (rear) shape.rotateY(Math.PI)
      // Built shut past the middle, so the wind-up has a long way to open.
      shape.translate(-jx, 0, -jz).rotateY(-side * 0.3).translate(jx, 0, jz)
      return part(shape, color, drawn({ joint: [jx, 0, jz], turn: [0, side * 0.45, 0] }), glow)
    }
    const tooth = (x: number, z: number, long: number) =>
      lay([[x - long, z - 0.02, 0], [x - long * 0.45, z + 0.02, 0.06], [x + 0.02, z + 0.11, 0.1]], 0.02, flame, 0.9)
    return [
      lay([[0.3, 0, 0.2], [0.72, 0.34, 0.56, 0.2], [0.86, 0.72, 0.36, 0.17], [0.72, 1.07, 0.27], [0.42, 1.32, 0.17], [-0.04, 1.46, 0]], 0, night),
      // A steel plate laid over the shoulder, and a second spine to the tip.
      lay([[0.48, 0.12, 0], [0.82, 0.42, 0.28, 0.14], [0.86, 0.72, 0.13], [0.72, 1.04, 0]], 0.15, iron),
      lay([[0.82, 0.62, 0], [0.71, 1.04, 0.11], [0.4, 1.3, 0.07], [0, 1.45, 0]], 0.08, bone, 0.08),
      // The outer barb.
      lay([[1.22, 0.04, 0], [1.02, 0.36, 0.15], [0.82, 0.6, 0.1]], 0, slate),
      lay([[0.34, 0.16, 0], [0.56, 0.4, 0.055], [0.68, 0.72, 0.075], [0.56, 1.03, 0.055], [0.3, 1.24, 0.045], [-0.04, 1.46, 0]], 0.09, accent, 1.3),
      tooth(0.55, 0.45, 0.24),
      tooth(0.62, 0.74, 0.28),
      tooth(0.5, 0.99, 0.22),
    ]
  })).flat()

  // Vanes of the cage turn slowly round the fire.
  const cage = Array.from({ length: 6 }, (_, i) =>
    part(
      blade([[0.05, -0.15, 0], [0, 0, 0.12], [-0.13, 0.2, 0]], 0.02).translate(0.37, 0, 0).rotateY((i * Math.PI) / 3),
      slate, { turn: [0, 1, 0], rate: 0.25, spin: true }))

  return {
    geometry: assemble([
      ...jaws,
      ...cage,
      part(ball(0.44, 10).scale(1, 0.42, 1), glass),
      part(band(0.43, 0.035, 28).translate(0, 0.09, 0), iron),
      part(band(0.49, 0.009, 36).translate(0, 0.06, 0), accent, {}, 1.2),
      part(ball(0.21, 8).translate(0, 0.14, 0), flame, {}, 1.1),
      part(ball(0.09).translate(0, 0.32, 0.03), rim, {}, 1.5),
      // Ribs over the furnace.
      ...pair((side) => part(
        blade([[side * 0.3, -0.36, 0], [side * 0.11, 0, 0.09, 0.07], [side * 0.3, 0.36, 0]], 0.3), night)),
      // Side spurs, so the outline is never a ring.
      ...pair((side) => [
        part(blade([[side * 0.95, -0.34, 0], [side * 0.6, -0.03, 0.2], [side * 0.34, 0.05, 0.14]]), night),
        part(blade([[side * 0.95, -0.34, 0], [side * 0.62, -0.05, 0.045], [side * 0.38, 0.04, 0]], 0.08), red, {}, 1),
      ]).flat(),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0.3, 0], size: 1.5, color: flame }],
  }
}

/** One immense spear. Its barbs fold back and a sight runs out ahead of the point as it takes aim. */
const spear = (): Model => {
  const fold = (side: number) => drawn({ joint: [side * 0.12, 0, 0.1], turn: [0, side * 0.16, 0] })
  const brace = (side: number) => drawn({ joint: [side * 0.05, 0, -1.2], turn: [0, side * 0.14, 0] })
  // Three claws to a collar, turning round the shaft like a drill.
  const collars = [-0.55, -0.92].flatMap((z, i) => [0, 1, 2].map((n) =>
    part(
      blade([[0, -0.2, 0], [0.02, 0, 0.1], [0, 0.17, 0]]).translate(0.25 - i * 0.02, 0, 0)
        .rotateZ((n / 3) * Math.PI * 2).translate(0, 0, z),
      iron, { joint: [0, 0, z], turn: [0, 0, i ? -1 : 1], rate: 0.6, spin: true, phase: i / 6 }, 0.1)))

  const geometry = assemble([
    // The head: black, with a steel ridge and both edges burning.
    part(hull([
      { z: 0.05, width: 0.24, up: 0.11 }, { z: 0.5, width: 0.9, up: 0.18 }, { z: 1.05, width: 0.46, up: 0.11 },
      { z: 2, width: 0, up: 0 },
    ]), night),
    ...pair((side) => [
      part(blade([[side * 0.12, 0.04, 0], [side * 0.47, 0.5, 0.11], [side * 0.24, 1.05, 0.08], [0, 2.02, 0]], 0.01), flame, {}, 1.3),
      part(blade([[side * 0.06, 0.18, 0], [side * 0.22, 0.55, 0.17], [side * 0.11, 1.1, 0.08], [0, 1.65, 0]], 0.12), slate),
      part(blade([[side * 0.2, 0.3, 0], [side * 0.33, 0.52, 0.035], [side * 0.14, 1.1, 0]], 0.17), bone, {}, 0.08),
      // Hooks at the shoulders of the head.
      part(blade([[side * 0.76, 0.12, 0], [side * 0.56, 0.4, 0.14], [side * 0.34, 0.58, 0.2]]), iron),
      part(blade([[side * 0.76, 0.12, 0], [side * 0.56, 0.42, 0.035], [side * 0.42, 0.56, 0]], 0.06), red, {}, 1.2),
    ]).flat(),
    part(blade([[0, 0.15, 0], [0, 0.5, 0.11], [0, 1.2, 0.045], [0, 1.8, 0]], 0.18), red, {}, 1.2),
    // The sight, hidden in the head until it aims.
    part(blade([[0, 0.1, 0], [0, 0.6, 0.05], [0, 1, 0]]), cyan, drawn({ slide: [0, 0, 0.85] }), 1.5),
    // Teeth raked back off the edges, and two rails down the shaft.
    ...pair((side) => [
      ...[0.78, 1.02, 1.26].map((z, i) => part(blade([
        [side * (0.66 - i * 0.12), z - 0.3, 0], [side * (0.36 - i * 0.08), z, 0.11], [side * (0.22 - i * 0.05), z + 0.14, 0.04],
      ], -0.04), iron, {}, 0.15)),
      part(blade([[side * 0.2, -1.55, 0], [side * 0.27, -0.85, 0.08], [side * 0.21, -0.2, 0.05], [side * 0.08, 0.35, 0]], -0.06), night),
    ]).flat(),
    // Great barbs swept back from the neck, and a lesser pair behind.
    ...pair((side) => [
      part(blade([[side * 1.12, -0.95, 0], [side * 0.68, -0.25, 0.27], [side * 0.14, 0.16, 0.38, 0.1]]), night, fold(side)),
      part(blade([[side * 1.12, -0.95, 0], [side * 0.76, -0.24, 0.07], [side * 0.22, 0.32, 0]], 0.03), accent, fold(side), 1.3),
      part(blade([[side * 0.86, -0.74, 0], [side * 0.52, -0.23, 0.11], [side * 0.1, 0.04, 0.12]], 0.09), iron, fold(side)),
      part(blade([[side * 0.66, -1.16, 0], [side * 0.39, -0.66, 0.18], [side * 0.06, -0.33, 0.18]]), slate, fold(side)),
    ]).flat(),
    // The shaft, the eye it aims with, and the fire that drives it.
    part(hull([
      { z: -1.55, width: 0.13, up: 0.08 }, { z: -1.2, width: 0.22, up: 0.11 }, { z: -0.7, width: 0.12, up: 0.08 },
      { z: -0.15, width: 0.3, up: 0.14 }, { z: 0.12, width: 0.18, up: 0.1 },
    ]), glass),
    part(blade([[0, -1.45, 0], [0, -0.9, 0.035], [0, -0.3, 0]], 0.11), accent, {}, 1.2),
    part(ball(0.095).translate(0, 0.13, -0.08), rim, {}, 1.4),
    part(band(0.14, 0.022, 20).translate(0, 0.12, -0.08), iron),
    ...collars,
    // Tail blades that spread as it braces.
    ...pair((side) => [
      part(blade([[side * 0.46, -1.95, 0], [side * 0.22, -1.6, 0.14], [side * 0.05, -1.2, 0.1]]), night, brace(side)),
      part(blade([[side * 0.46, -1.95, 0], [side * 0.25, -1.62, 0.035], [side * 0.1, -1.32, 0]], 0.04), red, brace(side), 1.2),
    ]).flat(),
    part(blade([[0, -2.15, 0], [0, -1.65, 0.16], [0, -1.45, 0.08]]), flame, drawn({ slide: [0, 0, -0.14] }), 1.3),
])
  // Set back, so that the broad of the head lies in the hitbox and only the point reaches past it.
  const back = new Matrix4().makeTranslation(0, 0, -0.35)
  geometry.getAttribute('joint').applyMatrix4(back)
  return {
    geometry: geometry.applyMatrix4(back),
    gait: 'hover',
    lights: [{ at: [0, 0.2, -0.43], size: 0.8, color: accent }, { at: [0, 0, -2], size: 1, color: flame }],
  }
}

/** A great dial with a blade swinging over it and a white-hot weight behind. It swings wider as it winds up. */
const metronome = (): Model => {
  const pivot: Triple = [0, 0, -0.3]
  /** How far round the dial goes each way from straight ahead, in radians. */
  const reach = 1.05
  const arc = (radius: number, tube: number, color: number, glow: number) =>
    part(new TorusGeometry(radius, tube, 4, 30, reach * 2).rotateZ(Math.PI / 2 - reach).rotateX(Math.PI / 2)
      .translate(0, -0.08, pivot[2]), color, {}, glow)
  const ticks = Array.from({ length: 13 }, (_, i) => {
    const long = i % 3 === 0
    return part(
      blade([[0, long ? 1.19 : 1.29, 0], [0, 1.38, long ? 0.07 : 0.04], [0, 1.44, 0]])
        .rotateY(((i - 6) / 6) * reach).translate(0, -0.05, pivot[2]),
      long ? rim : accent, {}, long ? 1.3 : 0.8)
  })
  // The arm and all it carries swing as one, a full stroke to each beat.
  const swing: Motion = { joint: pivot, turn: [0, 0.34, 0], rate: 1.25 }
  const arm = (knots: Knot[], y: number, color: number, glow = 0) =>
    part(blade(knots.map(([x, z, width, up]) => [x, z + pivot[2], width, up]), y), color, swing, glow)

  return {
    geometry: assemble([
      arc(1.47, 0.07, night, 0),
      arc(1.55, 0.012, accent, 1.2),
      arc(1.15, 0.009, red, 1),
      ...ticks,
      // The two cheeks of the case, heavy blades from the dial's ends back past the pivot.
      ...pair((side) => {
        const [x, z] = [side * Math.sin(reach) * 1.5, Math.cos(reach) * 1.5 + pivot[2]]
        return [
          part(blade([[side * 0.35, -1.25, 0], [side * 0.56, -0.55, 0.42, 0.16], [side * 0.6, -0.1, 0.24], [x, z + 0.22, 0]], -0.05), night),
          part(blade([[side * 0.4, -1.05, 0], [side * 0.58, -0.55, 0.2, 0.1], [side * 0.84, 0.05, 0.08], [x, z + 0.2, 0]], 0.09), slate),
          part(blade([[side * 0.44, -1.2, 0], [side * 0.77, -0.5, 0.04], [x * 1.02, z + 0.2, 0]], -0.02), bone, {}, 0.08),
          part(blade([[side * 1.27, -0.78, 0], [side * 0.93, -0.38, 0.17], [side * 0.66, -0.22, 0.12]], -0.04), iron),
        ]
      }).flat(),
      // The blade: a long pale edge down a dark spine, ending in a crescent with three points.
      arm([[0, 0, 0.2], [0, 0.35, 0.1], [0, 0.8, 0.18], [0, 1.45, 0]], 0.17, iron),
      arm([[0, 0.05, 0], [0, 0.5, 0.035], [0, 1.2, 0.035], [0, 1.5, 0]], 0.25, rim, 1.3),
      ...pair((side) => [
        arm([[side * 0.56, 0.72, 0], [side * 0.44, 1.02, 0.14], [side * 0.22, 1.2, 0.3, 0.07], [0, 1.28, 0.34, 0.08]], 0.15, bone, 0.1),
        arm([[side * 0.56, 0.72, 0], [side * 0.48, 1.07, 0.05], [side * 0.26, 1.33, 0.06], [0, 1.45, 0]], 0.18, flame, 1.3),
      ]).flat(),
      // The weight, caged in two black claws.
      arm([[0, -0.75, 0.12], [0, -0.3, 0.16], [0, 0, 0.2]], 0.1, night),
      part(ball(0.27, 9).translate(0, 0.14, -1.05), flame, swing, 1.1),
      part(ball(0.13, 7).translate(0, 0.36, -1.02), rim, swing, 1.5),
      part(band(0.31, 0.04, 28).translate(0, 0.18, -1.05), night, swing),
      ...pair((side) =>
        arm([[side * 0.16, -1.2, 0], [side * 0.38, -0.82, 0.19], [side * 0.12, -0.45, 0]], 0.2, night)),
      // The hub and its escape wheel, which only goes on while time does.
      part(ball(0.3, 8).scale(1, 0.55, 1).translate(...pivot), glass),
      ...Array.from({ length: 9 }, (_, i) => part(
        blade([[0.05, -0.07, 0], [0, 0, 0.08], [-0.09, 0.14, 0]], 0.04).translate(0.33, 0, 0)
          .rotateY((i / 9) * Math.PI * 2).translate(...pivot),
        iron, { joint: pivot, turn: [0, -1, 0], rate: 0.4, spin: true }, 0.1)),
      part(ball(0.085).translate(0, 0.33, pivot[2]), cyan, {}, 1.4),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0.45, -1.05], size: 1.3, color: flame }],
  }
}

export const raiderModels = { maul, spear, metronome }
