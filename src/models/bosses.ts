import { type BufferGeometry, Color } from 'three'
import type { BossKind } from '../bosses.ts'
import { behaviourColor, palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, boulder, gem, loft, pair, part, plate, spike } from '../shape.ts'
import type { Model } from './model.ts'

// Giant toys, seen from almost straight above, so each is told apart by its outline and by what lies on top of it.

const { cream, bone, brass, ink } = palette
// Bosses hunt, so their tin is magenta, in three values.
const main = behaviourColor.hunts
const deep = new Color(main).offsetHSL(0, 0, -0.17).getHex()
const pale = new Color(main).offsetHSL(0, -0.05, 0.22).getHex()

/** A loft stood on end: rings from the floor up, as [height, width, depth]. For funnels, hats, drums and bodies. */
const tower = (sides: number, rings: [y: number, width: number, depth?: number][], x = 0, z = 0) =>
  loft(sides, rings.map(([y, width, depth = width]) => ({ at: [0, 0, y], width, height: depth })))
    .rotateX(-Math.PI / 2)
    .translate(x, 0, z)

/** A limb or rod between two points, thick at one end and thinner at the other. */
function rod(from: Triple, to: Triple, width: number, end = width, sides = 6) {
  const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  const length = Math.hypot(x, y, z)
  return loft(sides, [
    { at: [0, 0, 0], width, height: width },
    { at: [0, 0, length], width: end, height: end },
  ])
    .rotateX(-Math.asin(y / length))
    .rotateY(Math.atan2(x, z))
    .translate(...from)
}

const rivet = (color: number, x: number, y: number, z: number, size = 0.035, motion?: Motion) =>
  part(gem(size).translate(x, y, z), color, motion)

/** A wheel on an axle across the body, with studs so that its turning shows. */
function wheel(x: number, z: number, radius: number, thick: number): BufferGeometry[] {
  const motion: Motion = { spin: true, joint: [x, radius, z], turn: [1, 0, 0], rate: 0.6 }
  const disc = (size: number, width: number) =>
    tower(6, [[-width / 2, size], [width / 2, size]]).rotateZ(Math.PI / 2).translate(x, radius, z)
  const out = x + Math.sign(x) * (thick / 2 + 0.012)
  return [
    part(disc(radius * 2, thick), ink, motion),
    part(disc(radius * 1.3, thick + 0.02), main, motion),
    ...pair((side) => rivet(cream, out, radius + side * radius * 0.45, z, radius * 0.22, motion)),
  ]
}

/** A five pointed star lying flat. */
const star = (radius: number, thick: number) =>
  plate(
    Array.from({ length: 10 }, (_, i): [number, number] => {
      const angle = (i * Math.PI) / 5
      const out = i % 2 ? radius * 0.45 : radius
      return [Math.sin(angle) * out, Math.cos(angle) * out]
    }),
    thick,
  )

function jackbox(): BufferGeometry[] {
  return [...box(), ...jack().map((shape) => resize(shape, 1.22, 0.48))].map((shape) => resize(shape, 1.08, 0))
}

/** Grows a finished part and its joint about the middle of the body, from height `y` up. */
function resize(shape: BufferGeometry, scale: number, y: number) {
  for (const name of ['position', 'joint']) {
    const at = shape.getAttribute(name)
    for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i) * scale, (at.getY(i) - y) * scale + y, at.getZ(i) * scale)
  }
  return shape
}

function box(): BufferGeometry[] {
  const top = 0.48
  const crank: Motion = { spin: true, joint: [-0.72, 0.28, 0], turn: [1, 0, 0], rate: 1.5 }
  return [
    // The box: chamfered tin with brass rims and a diamond on each side.
    part(tower(4, [[0.03, 1.5], [0.08, 1.62], [0.42, 1.62], [top, 1.52]]), main),
    part(tower(4, [[0, 1.66], [0.07, 1.66]]), brass),
    part(tower(4, [[0.4, 1.69], [0.46, 1.69]]), brass),
    part(tower(4, [[top, 1.38], [top + 0.012, 1.38]]), deep),
    part(star(0.56, 0.02).translate(0, top + 0.02, 0), main),
    ...pair((side) => part(gem(0.18).scale(0.3, 1, 1).translate(side * 0.58, 0.24, 0), cream)),
    part(gem(0.18).scale(1, 1, 0.3).translate(0, 0.24, 0.58), cream),
    ...pair((side) => [rivet(cream, side * 0.54, top, 0.54, 0.06), rivet(cream, side * 0.54, top, -0.54, 0.06)]).flat(),
    // The lid, thrown open behind.
    part(tower(4, [[0, 1.45], [0.08, 1.35]]).scale(1, 1, 0.55).rotateX(-0.5).translate(0, top + 0.18, -0.75), deep),
    part(star(0.24, 0.05).rotateX(-0.5).translate(0, top + 0.29, -0.76), cream),
    // The crank on the right side, which turns as it creeps closer.
    part(rod([-0.56, 0.28, 0], [-0.74, 0.28, 0], 0.09), brass),
    part(rod([-0.72, 0.28, 0], [-0.72, 0.62, 0], 0.085), brass, crank),
    part(gem(0.12).translate(-0.76, 0.64, 0), cream, crank),
  ]
}

/** What bursts out of the box. */
function jack(): BufferGeometry[] {
  const top = 0.48
  const headY = 0.9
  // The spring and everything on it nods together.
  const nod: Motion = { slide: [0, 0.05, 0], rate: 1.2 }
  const hat = (to: Triple, color: number) => {
    const from: Triple = [to[0] * 0.2, headY + 0.14, -0.1]
    const bend: Triple = [to[0] * 0.65, headY + 0.28, (to[2] - 0.1) * 0.6]
    return [
      part(rod(from, bend, 0.22, 0.14), color, nod),
      part(rod(bend, to, 0.14, 0.04), color, nod),
      rivet(brass, to[0], to[1], to[2], 0.085, nod),
    ]
  }
  return [
    // The coil.
    ...[0, 1, 2, 3].map((i) =>
      part(tower(8, [[top + i * 0.07, 0.3], [top + i * 0.07 + 0.035, 0.38]]), i % 2 ? bone : brass, {
        slide: [0, i * 0.012, 0], rate: 1.2,
      }),
    ),
    // Jack: a ruff, a painted face tipped up to you, mitts, and a three pointed cap.
    part(star(0.4, 0.06).rotateY(Math.PI / 10).translate(0, 0.74, 0.03), cream, nod),
    part(star(0.31, 0.06).translate(0, 0.77, 0.03), pale, nod),
    part(boulder(0.23, 1).translate(0, headY, 0.04), bone, nod),
    ...pair((side) => [
      rivet(ink, side * 0.09, headY + 0.19, 0.18, 0.05, nod),
      rivet(main, side * 0.17, headY + 0.11, 0.21, 0.048, nod),
      part(rod([side * 0.22, 0.64, 0.1], [side * 0.43, 0.68, 0.34], 0.1, 0.08), deep, nod),
      part(boulder(0.1).translate(side * 0.46, 0.69, 0.38), cream, nod),
    ]).flat(),
    rivet(main, 0, headY + 0.13, 0.27, 0.07, nod),
    part(plate([[-0.12, 0.2], [0, 0.17], [0.12, 0.2], [0, 0.29]], 0.035).translate(0, headY + 0.06, 0), ink, nod),
    part(tower(8, [[headY + 0.12, 0.38], [headY + 0.24, 0.22]], 0, -0.12), deep, nod),
    ...hat([-0.54, headY + 0.12, -0.16], main),
    ...hat([0.54, headY + 0.12, -0.16], pale),
    ...hat([0, headY + 0.18, -0.6], main),
  ]
}

function express(): BufferGeometry[] {
  // The wagons sway behind the engine.
  const sway = (phase: number): Motion => ({ slide: [0.04, 0, 0], phase })
  const wagon = (z: number, color: number, phase: number) => [
    part(tower(4, [[0.14, 0.82, 0.44], [0.36, 1.02, 0.54]], 0, z), color, sway(phase)),
    part(tower(4, [[0.36, 1.08, 0.58], [0.4, 1.08, 0.58]], 0, z), brass, sway(phase)),
    part(tower(4, [[0.38, 0.88, 0.44], [0.415, 0.88, 0.44]], 0, z), ink, sway(phase)),
    ...[[-0.2, 0.04], [0.02, -0.07], [0.19, 0.05], [-0.04, 0.08], [0.14, -0.08]].map(([x, dz], i) =>
      part(gem(0.1).rotateY(i).translate(x, 0.42, z + dz), i % 2 ? ink : deep, sway(phase)),
    ),
    part(rod([0, 0.2, z + 0.18], [0, 0.2, z + 0.34], 0.08, 0.08, 4), brass, sway(phase)),
    ...pair((side) => wheel(side * 0.39, z, 0.13, 0.08)).flat(),
  ]
  const band = (z: number) =>
    part(loft(8, [
      { at: [0, 0.47, z], width: 0.57, height: 0.53 },
      { at: [0, 0.47, z + 0.045], width: 0.57, height: 0.53 },
    ]), brass)
  return [
    // The footplate and the boiler, banded in brass.
    part(tower(4, [[0.16, 0.86, 1.1], [0.26, 0.98, 1.2]], 0, 0.3), deep),
    part(loft(8, [
      { at: [0, 0.47, 0.18], width: 0.52, height: 0.48 },
      { at: [0, 0.47, 0.66], width: 0.52, height: 0.48 },
    ]), main),
    ...[0.28, 0.62].map(band),
    part(loft(8, [
      { at: [0, 0.47, 0.68], width: 0.46, height: 0.43 },
      { at: [0, 0.47, 0.75], width: 0.4, height: 0.37 },
      { at: [0, 0.47, 0.78], width: 0.14, height: 0.14 },
    ]), ink),
    rivet(cream, 0, 0.66, 0.73, 0.085),
    // The wide chimney, the steam dome, and two puffs that rise from the stack.
    part(tower(8, [[0.66, 0.14], [0.85, 0.18], [0.91, 0.32], [0.95, 0.3]], 0, 0.56), ink),
    part(tower(8, [[0.95, 0.22], [0.965, 0.2]], 0, 0.56), main),
    part(tower(8, [[0.66, 0.24], [0.75, 0.2], [0.8, 0.06]], 0, 0.33), brass),
    part(gem(0.11).translate(0.02, 1.08, 0.5), cream, { slide: [0.02, 0.08, -0.05], rate: 2 }),
    part(gem(0.08).translate(-0.04, 1.2, 0.4), bone, { slide: [-0.03, 0.08, -0.05], rate: 2, phase: 0.5 }),
    // The cab and its roof.
    part(tower(4, [[0.24, 0.92, 0.42], [0.68, 0.88, 0.38]], 0, -0.04), main),
    ...pair((side) => part(tower(4, [[0.44, 0.04, 0.2], [0.62, 0.04, 0.16]], side * 0.32, -0.02), cream)),
    part(tower(4, [[0.68, 1.14, 0.52], [0.73, 1.1, 0.48], [0.8, 0.68, 0.34]], 0, -0.05), deep),
    part(tower(4, [[0.8, 0.12, 0.36], [0.83, 0.1, 0.32]], 0, -0.05), cream),
    // The cowcatcher.
    part(plate([[-0.47, 0.72], [0, 1.02], [0.47, 0.72]], 0.09).translate(0, 0.14, 0), brass),
    ...[-0.22, 0, 0.22].map((x) => part(rod([x, 0.22, 0.73], [x * 0.3, 0.16, 0.96], 0.05, 0.05, 4), cream)),
    ...pair((side) => [...wheel(side * 0.42, 0.5, 0.17, 0.09), ...wheel(side * 0.45, 0.05, 0.23, 0.1)]).flat(),
    ...wagon(-0.45, pale, 0),
    ...wagon(-1, main, 0.4),
  ].map((shape) => shift(shape, 0.12))
}

/** Moves a finished part along the body, joint and all. */
function shift(shape: BufferGeometry, z: number) {
  const joint = shape.getAttribute('joint')
  for (let i = 0; i < joint.count; i++) joint.setZ(i, joint.getZ(i) + z)
  return shape.translate(0, 0, z)
}

function steamboat(): BufferGeometry[] {
  const hull = (y: number, scale: number, height: number) =>
    loft(8, ([[-0.74, 0.52], [-0.6, 0.86], [0.2, 0.92], [0.55, 0.62], [0.8, 0]] as const).map(([z, width]) => ({
      at: [0, y, z * scale], width: width * scale, height: width ? height : 0,
    })))
  // Paddle wheels: the boards go round a brass hub, half under a painted guard.
  const paddle = (side: -1 | 1) => {
    const x = side * 0.53
    const motion: Motion = { spin: true, joint: [x, 0.3, -0.08], turn: [1, 0, 0], rate: 0.45 }
    return [
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
        part(
          tower(4, [[0.08, 0.24, 0.1], [0.36, 0.26, 0.07]]).rotateX((i * Math.PI) / 4).translate(x, 0.3, -0.08),
          i % 2 ? cream : deep,
          motion,
        ),
      ),
      part(tower(8, [[-0.12, 0.18], [0.12, 0.18]]).rotateZ(Math.PI / 2).translate(x, 0.3, -0.08), brass, motion),
    ]
  }
  const funnel = (x: number, z: number) => [
    part(tower(8, [[0.45, 0.28], [0.88, 0.25]], x, z), cream),
    part(tower(8, [[0.62, 0.295], [0.74, 0.285]], x, z), main),
    part(tower(8, [[0.88, 0.3], [0.98, 0.3]], x, z), ink),
    part(tower(8, [[0.98, 0.18], [0.99, 0.18]], x, z), deep),
  ]
  // The searchlight sweeps from side to side ahead.
  const swing: Motion = { joint: [0, 0.66, 0.42], turn: [0, 0.8, 0], rate: 0.5 }
  return [
    part(hull(0.14, 1, 0.24), deep),
    part(hull(0.29, 1.04, 0.14), main),
    part(hull(0.36, 0.96, 0.07), cream),
    part(hull(0.39, 0.84, 0.05), pale),
    ...[-0.55, -0.34, 0.3, 0.52].flatMap((z) =>
      pair((side) => rivet(ink, side * (z > 0.4 ? 0.25 : 0.34), 0.42, z, 0.045)),
    ),
    part(tower(8, [[0.38, 0.56, 0.78], [0.52, 0.54, 0.74]], 0, -0.2), main),
    part(tower(8, [[0.52, 0.64, 0.86], [0.57, 0.58, 0.8]], 0, -0.2), cream),
    ...funnel(0, 0.04),
    ...funnel(0, -0.38),
    ...pair((side) => [
      ...paddle(side),
      part(tower(4, [[0.54, 0.28, 0.3], [0.64, 0.24, 0.22], [0.69, 0.12, 0.12]], side * 0.53, -0.08), main),
      part(tower(4, [[0.69, 0.07, 0.13], [0.72, 0.05, 0.1]], side * 0.53, -0.08), cream),
    ]).flat(),
    part(tower(8, [[0.38, 0.13], [0.56, 0.09]], 0, 0.42), brass),
    part(loft(8, [
      { at: [0, 0.66, 0.32], width: 0.12, height: 0.12 },
      { at: [0, 0.66, 0.52], width: 0.34, height: 0.32 },
    ]), brass, swing),
    part(loft(8, [
      { at: [0, 0.66, 0.52], width: 0.27, height: 0.25 },
      { at: [0, 0.66, 0.58], width: 0.1, height: 0.1 },
    ]), cream, swing),
    part(rod([0, 0.42, 0.74], [0, 0.46, 0.96], 0.05, 0.02), brass),
    part(rod([0, 0.4, -0.68], [0, 0.72, -0.72], 0.04), ink),
    part(plate([[0, -0.72], [0.03, -0.96], [-0.03, -0.84]], 0.03).translate(0, 0.7, 0), brass, {
      joint: [0, 0.7, -0.72], turn: [0, 0.5, 0], rate: 2,
    }),
  ]
}

function carousel(): BufferGeometry[] {
  const round: Motion = { spin: true, turn: [0, 1, 0], rate: 0.2 }
  const sides = 12
  const around = (angle: number, radius: number): [number, number] =>
    [Math.sin(angle) * radius, Math.cos(angle) * radius]
  // Canvas wedges of the roof, turn about, each with a brass tassel.
  const wedge = (i: number) => {
    const corner = (j: number) => around((j / sides) * Math.PI * 2, 0.52)
    const [x, z] = around(((i + 0.5) / sides) * Math.PI * 2, 0.16)
    const [tipX, tipZ] = around(((i + 0.5) / sides) * Math.PI * 2, 0.5)
    return [
      part(plate([[0, 0], corner(i), corner(i + 1)], 0.3, [x, z]).translate(0, 0.82, 0), i % 2 ? cream : main, round),
      part(spike(0.075, 0.14).rotateX(Math.PI).translate(tipX, 0.82, tipZ), brass, round),
    ]
  }
  // What hangs from the arms: a boat, a moon and a star, twice round.
  const charms: (() => [BufferGeometry, number][])[] = [
    () => [
      [loft(6, [
        { at: [0, 0, -0.17], width: 0.16, height: 0.11 },
        { at: [0, 0, 0.04], width: 0.22, height: 0.13 },
        { at: [0, 0.02, 0.21], width: 0, height: 0 },
      ]), pale],
      [spike(0.08, 0.17).translate(0, 0.05, -0.02), cream],
    ],
    () => [
      [plate(
        [[0, 0.21], [0.15, 0.12], [0.2, -0.03], [0.1, -0.18], [-0.07, -0.2], [0.05, -0.08], [0.07, 0.05]],
        0.1,
        [0.11, -0.04],
      ), brass],
    ],
    () => [[star(0.21, 0.1), cream]],
  ]
  const arm = (i: number) => {
    const angle = (i / 6) * Math.PI * 2
    const at = (radius: number, y: number): Triple => [around(angle, radius)[0], y, around(angle, radius)[1]]
    return [
      part(rod(at(0.2, 0.66), at(0.8, 0.6), 0.075, 0.055), brass, round),
      part(gem(0.06).translate(...at(0.8, 0.62)), main, round),
      part(rod(at(0.78, 0.6), at(0.78, 0.36), 0.02), ink, round),
      ...charms[i % 3]().map(([shape, color]) =>
        part(shape.rotateY(angle + Math.PI / 2).translate(...at(0.78, 0.36)), color, round),
      ),
    ]
  }
  return [
    // The still base with its painted deck.
    part(tower(12, [[0, 1.1], [0.1, 1.14], [0.16, 1]]), deep),
    part(tower(12, [[0.16, 0.92], [0.2, 0.88]]), bone),
    ...Array.from({ length: 12 }, (_, i) => {
      const [x, z] = around((i / 12) * Math.PI * 2, 0.55)
      return rivet(cream, x, 0.09, z, 0.045)
    }),
    part(tower(8, [[0.2, 0.34], [0.34, 0.16], [0.8, 0.14]]), brass),
    ...Array.from({ length: sides }, (_, i) => wedge(i)).flat(),
    ...[0, 1, 2, 3, 4, 5].flatMap(arm),
    part(tower(8, [[0.96, 0.24], [1.02, 0.14], [1.06, 0.1]]), deep, round),
    part(boulder(0.11).translate(0, 1.14, 0), brass, round),
    part(spike(0.035, 0.16).translate(0, 1.2, 0), cream, round),
  ]
}

function nutcracker(): BufferGeometry[] {
  const leg = (side: -1 | 1) => {
    const motion: Motion = { joint: [side * 0.18, 0.46, 0], turn: [0.55, 0, 0], phase: side < 0 ? 0 : 0.5 }
    return [
      part(tower(6, [[0.1, 0.17], [0.46, 0.22]], side * 0.18), cream, motion),
      part(tower(6, [[0, 0.24, 0.32], [0.14, 0.2, 0.24], [0.2, 0.2, 0.2]], side * 0.18, 0.05), ink, motion),
    ]
  }
  const epaulette = (side: -1 | 1) => [
    part(tower(8, [[0.92, 0.36], [0.98, 0.34], [1.03, 0.2]], side * 0.41, -0.02), brass),
    ...[-2, -1, 0, 1, 2].map((i) => {
      const angle = (side * Math.PI) / 2 + i * 0.5
      const fringe = (radius: number, y: number): Triple =>
        [side * 0.41 + Math.sin(angle) * radius, y, -0.02 + Math.cos(angle) * radius]
      return part(rod(fringe(0.14, 0.95), fringe(0.25, 0.85), 0.055, 0.03, 4), cream)
    }),
    rivet(main, side * 0.41, 1.04, -0.02, 0.06),
  ]
  const march: Motion = { joint: [0.42, 0.9, 0], turn: [0.35, 0, 0], phase: 0.5 }
  const slash: Motion = { joint: [-0.42, 0.9, 0], turn: [0.3, 0.12, 0] }
  return [
    ...pair(leg).flat(),
    // The coat, with its sash and buttons, and tails behind.
    part(tower(8, [[0.42, 0.56, 0.36], [0.62, 0.48, 0.32], [0.94, 0.68, 0.42], [1, 0.5, 0.32]]), main),
    part(tower(8, [[0.56, 0.54, 0.37], [0.64, 0.52, 0.36]]), ink),
    rivet(brass, 0, 0.6, 0.19, 0.075),
    ...pair((side) =>
      part(plate([[side * 0.02, -0.14], [side * 0.3, -0.16], [side * 0.2, -0.5]], 0.06).translate(0, 0.5, 0), deep, {
        joint: [0, 0.5, -0.14], turn: [0.2, 0, 0], phase: side < 0 ? 0 : 0.5,
      }),
    ),
    ...pair(epaulette).flat(),
    // The head, the great jaw, the moustache and the beard.
    part(tower(8, [[1, 0.36, 0.32], [1.24, 0.38, 0.34]], 0, 0.04), bone),
    part(tower(6, [[0.92, 0.2, 0.12], [1.04, 0.3, 0.16]], 0, 0.25), bone, { slide: [0, 0.03, 0.02], rate: 2 }),
    part(
      plate([[0, 0.19], [0.17, 0.25], [0.13, 0.34], [0, 0.45], [-0.13, 0.34], [-0.17, 0.25]], 0.09)
        .translate(0, 0.93, 0),
      cream,
    ),
    ...pair((side) => [
      part(rod([0, 1.13, 0.23], [side * 0.3, 1.16, 0.23], 0.08, 0.02, 4), ink),
      rivet(ink, side * 0.09, 1.21, 0.22, 0.042),
      part(tower(4, [[1.1, 0.09, 0.14], [1.2, 0.07, 0.1]], side * 0.21), cream),
    ]).flat(),
    rivet(main, 0, 1.17, 0.25, 0.055),
    // The tall hat, tipped back so the face shows, with a brass badge and a plume.
    ...[
      part(tower(8, [[0, 0.44, 0.4], [0.06, 0.44, 0.4]]), brass),
      part(tower(8, [[0.06, 0.38, 0.34], [0.42, 0.42, 0.38]]), ink),
      part(tower(8, [[0.14, 0.4, 0.36], [0.2, 0.41, 0.37]]), main),
      part(tower(8, [[0.42, 0.45, 0.41], [0.47, 0.4, 0.36]]), brass),
      part(tower(8, [[0.47, 0.3, 0.26], [0.49, 0.28, 0.24]]), main),
      part(gem(0.08).scale(1, 1.2, 0.5).translate(0, 0.3, 0.21), brass),
      part(loft(6, [
        { at: [0, 0.48, 0.1], width: 0.05, height: 0.05 },
        { at: [0, 0.66, 0.02], width: 0.19, height: 0.15 },
        { at: [0, 0.6, -0.22], width: 0.02, height: 0.02 },
      ]), cream),
    ].map((shape) => shape.rotateX(-0.28).translate(0, 1.22, -0.02)),
    // Arms, and the sword held out ahead.
    part(rod([0.42, 0.92, 0], [0.46, 0.58, 0.06], 0.16, 0.13), deep, march),
    part(boulder(0.08).translate(0.46, 0.53, 0.07), bone, march),
    part(rod([-0.42, 0.92, 0], [-0.5, 0.74, 0.14], 0.16, 0.14), deep, slash),
    part(rod([-0.5, 0.74, 0.14], [-0.48, 0.76, 0.34], 0.13, 0.11), main, slash),
    part(boulder(0.085).translate(-0.48, 0.76, 0.37), bone, slash),
    part(rod([-0.62, 0.77, 0.43], [-0.34, 0.77, 0.43], 0.065), brass, slash),
    part(plate([[-0.55, 0.45], [-0.55, 0.9], [-0.46, 1.06], [-0.43, 0.45]], 0.055).translate(0, 0.77, 0), cream, slash),
    rivet(brass, -0.48, 0.76, 0.3, 0.05, slash),
  ]
}

function clock(): BufferGeometry[] {
  const face = 0.62
  // Four brass legs that step in pairs, once to a tick.
  const leg = (side: -1 | 1, end: -1 | 1) => {
    const hip: Triple = [side * 0.42, 0.34, end * 0.3]
    const knee: Triple = [side * 0.66, 0.42, end * 0.48]
    const foot: Triple = [side * 0.68, 0.03, end * 0.56]
    const motion: Motion = { joint: hip, turn: [0, 0.3, 0.12], rate: 2, phase: side * end < 0 ? 0 : 0.5 }
    return [
      part(rod(hip, knee, 0.15, 0.12), brass, motion),
      part(rod(knee, foot, 0.12, 0.08), brass, motion),
      part(boulder(0.085).translate(...knee), deep, motion),
      part(tower(6, [[0, 0.2], [0.07, 0.11]], foot[0], foot[2]), ink, motion),
    ]
  }
  // The hands are blades, long enough to reach past the rim. `rate` is turns per cell, `start` in turns.
  const hand = (length: number, width: number, height: number, color: number, rate: number, start: number) =>
    part(
      plate(
        [[-width * 0.4, -0.16], [-width / 2, length * 0.62], [-width, length * 0.66], [0, length],
          [width, length * 0.66], [width / 2, length * 0.62], [width * 0.4, -0.16]],
        0.05,
        [0, length * 0.3],
      ).rotateY(start * Math.PI * 2).translate(0, height, 0),
      color,
      { spin: true, turn: [0, -1, 0], rate },
    )
  return [
    ...pair((side) => [...leg(side, -1), ...leg(side, 1)]).flat(),
    // The case: a round drum with the mantel's sloping shoulders to either side.
    part(tower(12, [[0.2, 0.92], [0.28, 1.08], [0.56, 1.08], [face, 1]]), main),
    ...pair((side) => [
      part(
        plate([[side * 0.4, -0.34], [side * 0.7, -0.24], [side * 0.74, 0], [side * 0.7, 0.24], [side * 0.4, 0.34]], 0.2)
          .translate(0, 0.34, 0),
        deep,
      ),
      rivet(brass, side * 0.62, 0.45, 0, 0.075),
      // Two bells behind.
      part(tower(8, [[0.5, 0.36], [0.62, 0.32], [0.72, 0.18], [0.74, 0.05]], side * 0.34, -0.5), brass),
      rivet(cream, side * 0.34, 0.77, -0.5, 0.05),
      part(rod([side * 0.2, 0.4, -0.34], [side * 0.34, 0.52, -0.5], 0.07), ink),
    ]).flat(),
    // The hammer that rings them.
    part(rod([0, 0.55, -0.48], [0, 0.72, -0.55], 0.04), ink, { joint: [0, 0.55, -0.48], turn: [0, 0, 0.6], rate: 4 }),
    part(boulder(0.07).translate(0, 0.74, -0.55), ink, { joint: [0, 0.55, -0.48], turn: [0, 0, 0.6], rate: 4 }),
    // A cog that shows through the front of the case.
    ...Array.from({ length: 8 }, (_, i) => {
      const angle = (i / 8) * Math.PI * 2
      return part(gem(0.04).translate(Math.sin(angle) * 0.1, 0.62, 0.55 + Math.cos(angle) * 0.1), brass, {
        spin: true, joint: [0, 0.62, 0.55], turn: [0, 1, 0], rate: 0.8,
      })
    }),
    part(tower(8, [[0.56, 0.16], [0.63, 0.14]], 0, 0.55), ink),
    // The dial.
    part(tower(12, [[face - 0.02, 1.02], [face + 0.05, 0.98]]), brass),
    part(tower(12, [[face + 0.05, 0.84], [face + 0.065, 0.83]]), cream),
    ...Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2
      const size = i % 3 ? 0.028 : 0.05
      return rivet(i % 3 ? deep : ink, Math.sin(angle) * 0.35, face + 0.07, Math.cos(angle) * 0.35, size)
    }),
    hand(0.48, 0.1, face + 0.09, deep, 0.17, 0.83),
    hand(0.72, 0.075, face + 0.13, ink, 1, 0.17),
    part(tower(8, [[face + 0.1, 0.14], [face + 0.18, 0.08]]), brass),
  ]
}

const toy = (parts: () => BufferGeometry[], gait: Model['gait'] = 'walk') => (): Model => ({
  geometry: assemble(parts()),
  gait,
  altitude: 0,
})

export const bossModels: Record<BossKind, () => Model> = {
  jackbox: toy(jackbox),
  express: toy(express),
  steamboat: toy(steamboat, 'swim'),
  carousel: toy(carousel),
  nutcracker: toy(nutcracker),
  clock: toy(clock),
}
