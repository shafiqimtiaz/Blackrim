import { type BufferGeometry, SphereGeometry } from 'three'
import { behaviourColor, palette } from '../palette.ts'
import type { Triple } from '../rig.ts'
import { assemble, ball, band, gem, hull, pair, part, plate, type Spot } from '../shape.ts'
import type { Model } from './model.ts'

const { accent, flame, bone, iron, slate, night, glass, garnet, umber, white } = palette
const cyan = behaviourColor.hunts
const violet = 0x4a34ff
const deep = 0x5c0f2c
const lit = 0xe0486a

const around = <T>(count: number, make: (angle: number, i: number) => T) =>
  Array.from({ length: count }, (_, i) => make((i / count) * Math.PI * 2, i))

/** A blade with its root on `from` and its point on `to`, widest a third of the way. */
const blade = (from: Spot, to: Spot, width: number, up: number, y = 0) => {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
  const long = Math.hypot(dx, dz)
  return hull([{ z: 0, width: 0, up: 0 }, { z: long * 0.3, width, up }, { z: long, width: 0, up: 0 }])
    .rotateY(Math.atan2(dx, dz)).translate(from[0], y, from[1])
}

/** Two rings of blades that counter-turn, with three long scythes in the outer one for the sweep. */
const ringkeeper = (): Model => {
  const ring = (radius: number, blades: number, color: number, rate: number) => {
    const motion = { turn: [0, Math.sign(rate), 0] as Triple, rate: Math.abs(rate), spin: true }
    return [
      ...around(blades, (angle, i) => {
        const long = color === iron && i % 6 === 0
        return [
          part(
            hull([
              { z: -0.19, width: 0, up: 0 }, { z: -0.03, width: long ? 0.17 : 0.13, up: 0.05 },
              { z: long ? 0.55 : 0.28, width: 0, up: 0 },
            ]).rotateY(angle + (long ? 1.1 : 0.75)).translate(Math.sin(angle) * radius, 0.01, Math.cos(angle) * radius),
            long ? bone : color, motion, color === bone ? 0.12 : 0.05),
          // A dark barb behind each blade gives the ring depth.
          part(blade([0, radius - 0.02], [-0.19, radius - 0.09], 0.07, 0.02, -0.03).rotateY(angle + Math.PI / blades),
            slate, motion),
        ]
      }).flat(),
      part(band(radius, 0.012, 40), flame, {}, 0.9),
    ]
  }
  const grip = { turn: [0, -1, 0] as Triple, rate: 0.12, spin: true }
  return {
    geometry: assemble([
      part(ball(0.36, 12).scale(1, 0.8, 1), night),
      // Armour claws gripping the sphere.
      ...around(3, (angle) => [
        part(blade([0.14, 0.27], [-0.16, 0.5], 0.2, 0.1, 0.06).rotateY(angle), iron, grip, 0.08),
        part(blade([-0.19, 0.28], [0.16, 0.34], 0.07, 0.04, 0.18).rotateY(angle), bone, grip, 0.1),
      ]).flat(),
      part(band(0.15, 0.028, 32).translate(0, 0.25, 0.11), iron),
      part(ball(0.14, 10).translate(0, 0.22, 0.11), flame, {}, 0.6),
      part(blade([0, 0], [0, 0.22], 0.045, 0.02, 0.355), glass),
      ...ring(0.57, 12, bone, 0.08),
      ...ring(0.85, 18, iron, -0.05),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0.35, 0.06], size: 1.3, color: flame }],
  }
}

/** Makes a shape swim: each corner slides by its own amount and at its own point of the wave, so it stays whole. */
const swim = (geometry: BufferGeometry, wave: (x: number, z: number) => { slide: Triple; phase: number }) => {
  const [at, slide, beat] = ['position', 'slide', 'beat'].map((name) => geometry.getAttribute(name))
  for (let i = 0; i < at.count; i++) {
    const { slide: by, phase } = wave(at.getX(i), at.getZ(i))
    slide.setXYZ(i, ...by)
    beat.setX(i, phase)
  }
  return geometry
}

/** A chain of blades curling out of the eye the way its spirals of shots trail. The two long ones burn. */
const tendril = (start: number, long: number, width: number, burns: boolean) => {
  const root = 0.45
  const spot = (t: number): Spot => {
    const [radius, angle] = [root + long * t, start - 1.9 * long * t]
    return [Math.sin(angle) * radius, Math.cos(angle) * radius]
  }
  const links = burns ? 6 : 4
  const chain = Array.from({ length: links }, (_, i) => {
    const from = spot(i / links)
    const to = spot(Math.min(1, (i + 1.45) / links))
    const wide = width * (1 - (i / links) * 0.65)
    // A barb thrown outwards off each joint.
    const barb: Spot = [from[0] * 1.16 + (to[0] - from[0]) * 0.8, from[1] * 1.16 + (to[1] - from[1]) * 0.8]
    return [
      part(blade(from, to, wide, wide * 0.45, -0.08), i % 2 ? slate : iron, {}, 0.18),
      part(blade(from, barb, wide * 0.45, 0.03, -0.1), i % 2 ? iron : bone, {}, 0.08),
      ...(burns ? [part(blade(from, to, wide * 0.2, 0.02, -0.08 + wide * 0.45), i < 3 ? accent : flame, {}, 1.1)] : []),
    ]
  }).flat()
  return swim(assemble(chain), (x, z) => {
    const radius = Math.hypot(x, z)
    const t = Math.max(0, Math.min(1, (radius - root) / long))
    const reach = (0.16 * t) / radius
    return { slide: [reach * z, 0, -reach * x], phase: start / 6.28 - t }
  })
}

/** A smooth black eye looking at you, in tendrils that already draw the spiral it will fire. */
const eye = (): Model => {
  const radius = 0.55
  /** A round patch of the eyeball round its gaze. */
  const patch = (angle: number, lift: number) =>
    new SphereGeometry(radius + lift, 28, 3, 0, Math.PI * 2, 0, angle)
  const gaze = <T extends BufferGeometry>(shape: T) => shape.rotateX(0.3).scale(1, 0.85, 1.12)
  const over = (z: number, lift: number) => Math.sqrt((radius + lift) ** 2 - z * z)
  return {
    geometry: assemble([
      part(gaze(ball(radius, 14)), glass),
      part(gaze(patch(0.56, 0.004)), violet, {}, 0.3),
      part(gaze(patch(0.38, 0.008)), cyan, {}, 0.25),
      part(gaze(patch(0.29, 0.012)), violet, {}, 0.05),
      // Spokes of the iris.
      ...around(16, (angle, i) => part(
        gaze(hull([0.08, 0.17, i % 2 ? 0.23 : 0.29].map((z, j) =>
          ({ z, y: over(z, 0.018), width: j === 1 ? 0.03 : 0, up: j === 1 ? 0.008 : 0 }))).rotateY(angle)),
        cyan, {}, 0.6)),
      // A slit pupil.
      part(gaze(hull([-0.25, -0.13, 0, 0.13, 0.25].map((z, i) =>
        ({ z, y: over(z, 0.03), width: [0, 0.08, 0.12, 0.08, 0][i], up: 0.012 })))), 0x000000),
      // The wet shine that shows how round it is.
      part(gaze(gem(0.04).scale(1, 0.4, 1.6).rotateY(0.7).translate(0.2, over(0.3, 0.02), 0.16)), white, {}, 1.2),
      part(gaze(gem(0.022).translate(-0.17, over(0.25, 0.02), -0.17)), cyan, {}, 1),
      // Two steel lids, sharp at both ends, with a burning seam inside.
      ...pair((side) => [
        { lift: 0.07, width: 0.17, color: iron, glow: 0.1, y: 0.05 },
        { lift: -0.01, width: 0.035, color: accent, glow: 1.2, y: 0.17 },
      ].map(({ lift, width, color, glow, y }) => part(
        hull(Array.from({ length: 13 }, (_, i) => {
          const a = -1.25 + (i / 12) * 2.7
          const end = i === 0 || i === 12
          const size = end ? 0 : width * (0.4 + 0.6 * Math.sin((i / 12) * Math.PI))
          return {
            z: Math.sin(a) * (radius + lift) * 1.15 + (i === 12 ? 0.08 : 0),
            x: side * Math.cos(a) * (radius + lift), y, width: size, up: size * 0.5,
          }
        })),
        color, {}, glow))).flat(),
      // The two arms of the spiral, and thinner ones between.
      tendril(1.9, 0.85, 0.36, true), tendril(1.9 + Math.PI, 0.85, 0.36, true),
      ...[0.85, 2.95, 4, 6.1].map((start, i) => tendril(start, i % 2 ? 0.45 : 0.6, 0.24, false)),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0.55, 0.18], size: 1.3, color: violet }],
  }
}

/** A queen of crystal: swept wings, a crown of thorns she dashes behind, and three seeds for the swarm she calls. */
const matriarch = (): Model => {
  const tail = { joint: [0, 0, -0.3] as Triple, turn: [0, 0.14, 0] as Triple, rate: 0.6 }
  const wing = pair((side) => {
    const flap = (widest: number, phase: number) => ({
      joint: [side * 0.2, 0, 0] as Triple, turn: [0, 0, side * widest] as Triple, rate: 0.8, phase,
    })
    const at = ([x, z]: Spot): Spot => [side * x * 0.76, z * 0.9]
    const sheet = (spots: Spot[], thickness: number, peak: Spot, y: number) =>
      plate(spots.map(at), thickness, at(peak)).translate(0, y, 0)
    const vein = (from: Spot, to: Spot, width: number, y: number) => blade(at(from), at(to), width, 0.025, y)
    const high = flap(0.24, 0)
    const low = flap(0.2, 0.2)
    return [
      // The great crystal wing, raked back to a point, its trailing edge in teeth.
      part(sheet([
        [0.18, 0.28], [0.95, 0.3], [1.75, -0.42], [1.14, -0.18], [1.2, -0.62], [0.74, -0.27], [0.68, -0.6], [0.2, -0.14],
      ], 0.13, [0.7, -0.02], 0), deep, high, 0.4),
      // Every other tooth a brighter facet.
      ...([
        [[0.2, 0.12], [1.75, -0.42], [1.14, -0.18]], [[0.2, 0.04], [1.2, -0.62], [0.74, -0.27]],
        [[0.2, -0.04], [0.68, -0.6], [0.2, -0.14]],
      ] as Spot[][]).map((tooth) => part(sheet(tooth, 0.05, tooth[0], 0.055), garnet, high, 0.45)),
      // Its steel spar, and pale veins running out to each tooth.
      part(vein([0.16, 0.24], [1.02, 0.29], 0.14, 0.06), iron, high, 0.15),
      part(vein([0.96, 0.3], [1.78, -0.45], 0.1, 0.01), bone, high, 0.2),
      ...([[1.19, -0.6], [0.69, -0.58]] as Spot[]).map((tip) => part(vein([0.25, 0.14], tip, 0.06, 0.07), lit, high, 0.55)),
      // A smaller second wing under it.
      part(sheet([[0.16, -0.08], [0.6, -0.42], [0.98, -1.2], [0.44, -0.76], [0.14, -0.4]], 0.08, [0.38, -0.46], -0.07),
        deep, low, 0.35),
      part(vein([0.18, -0.16], [0.98, -1.2], 0.07, -0.03), lit, low, 0.55),
    ]
  }).flat()

  // A crown of thorns: a bristling circlet, and two great horns that close ahead of her into the point of the dash.
  const head = 0.52
  const spot = (angle: number, far: number): Spot => [Math.sin(angle) * far, head + Math.cos(angle) * far]
  const crown = [
    // Every thorn leans the same way round, and every other one is longer.
    ...around(13, (angle, i) =>
      part(blade(spot(angle, 0.19), spot(angle + 0.45, i % 2 ? 0.4 : 0.52), 0.085, 0.05, 0.2), bone, {}, 0.2)),
    ...pair((side) => {
      const horn: Spot[] = [[0.2, 0.42], [0.62, 0.72], [0.46, 1.14], [0.05, 1.56], [0.28, 1.08], [0.38, 0.79], [0.16, 0.62]]
      const at = ([x, z]: Spot): Spot => [side * x, z]
      return [
        part(plate(horn.map(at), 0.13, at([0.44, 0.82])).translate(0, 0.18, 0), iron, {}, 0.2),
        part(blade(at([0.46, 1]), at([0.05, 1.56]), 0.08, 0.04, 0.23), accent, {}, 1.1),
        part(blade(at([0.5, 0.74]), at([0.9, 0.86]), 0.08, 0.04, 0.19), bone, {}, 0.2),
      ]
    }).flat(),
  ]

  return {
    geometry: assemble([
      // Thorax and the long crystal tail.
      part(hull([
        { z: -0.4, width: 0.24, up: 0.1 }, { z: 0.02, width: 0.6, up: 0.24, down: 0.16 }, { z: 0.4, width: 0.18, up: 0.12 },
      ]), night),
      part(hull([
        { z: -1.45, width: 0, up: 0 }, { z: -0.86, width: 0.46, up: 0.17 }, { z: -0.6, width: 0.18, up: 0.09 },
        { z: -0.32, width: 0.34, up: 0.12 },
      ]), garnet, tail, 0.45),
      ...pair((side) => [
        // Shoulder shards and the barbs of the tail.
        part(blade([side * 0.14, 0.32], [side * 0.42, -0.52], 0.22, 0.13, 0.11), iron, {}, 0.12),
        part(blade([side * 0.12, -0.8], [side * 0.34, -1.36], 0.1, 0.05), bone, tail, 0.1),
      ]).flat(),
      // Three seeds of the swarm.
      ...[[-0.86, 0.11], [-0.55, 0.085], [-1.12, 0.065]].map(([z, size]) =>
        part(gem(size).scale(1, 0.8, 1.5).translate(0, 0.16, z), accent, tail, 1.1)),
      // The burning heart.
      part(band(0.14, 0.024, 24).scale(1, 1, 1.3).translate(0, 0.23, -0.04), iron),
      part(gem(0.13).scale(1, 0.9, 1.6).translate(0, 0.22, -0.04), flame, {}, 1),
      // Head, mask and eyes.
      part(hull([
        { z: 0.24, width: 0.1, up: 0.05 }, { z: 0.54, width: 0.32, up: 0.14 }, { z: 0.92, width: 0, up: 0 },
      ]).translate(0, 0.18, 0), umber, {}, 0.35),
      ...pair((side) => part(blade([side * 0.14, 0.52], [side * 0.02, 0.74], 0.06, 0.03, 0.29), flame, {}, 1.3)),
      part(band(0.2, 0.02, 32).translate(0, 0.2, head), accent, {}, 0.8),
      ...crown,
      ...wing,
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0.3, -0.04], size: 1.1, color: flame }],
  }
}

export const titanModels = { eye, ringkeeper, matriarch }
