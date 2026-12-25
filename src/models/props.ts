import { BufferGeometry, Float32BufferAttribute } from 'three'
import { palette, rooms } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, gem, loft, part, plate, spike } from '../shape.ts'
import type { Obstacle } from '../world.ts'
import type { WorldKind } from '../worlds.ts'

/** A turned shape standing on the floor, from [height, radius] pairs going up. */
const turned = (sides: number, profile: [y: number, radius: number][]) =>
  loft(sides, profile.map(([y, radius]) => ({ at: [0, 0, y], width: radius * 2, height: radius * 2 }))).rotateX(-Math.PI / 2)

/** A rod along z with chamfered ends, lying on the floor. */
const rod = (sides: number, length: number, width: number, height = width) => {
  const ring = (z: number, scale: number) => ({ at: [0, height / 2, z] as Triple, width: width * scale, height: height * scale })
  const end = length / 2
  const chamfer = Math.min(0.05, length / 5)
  return loft(sides, [ring(-end, 0.7), ring(-end + chamfer, 1), ring(end - chamfer, 1), ring(end, 0.7)])
}

/** A slab with chamfered corners and top edge, its base on the floor. Toy blocks, trunks, books, towels. */
function slab(width: number, height: number, depth: number, bevel = 0.05) {
  const [x, z] = [width / 2, depth / 2]
  const point = (i: number, y: number, inset: number): Triple => {
    const around: [number, number][] = [
      [-x + bevel, -z + inset], [x - bevel, -z + inset], [x - inset, -z + bevel], [x - inset, z - bevel],
      [x - bevel, z - inset], [-x + bevel, z - inset], [-x + inset, z - bevel], [-x + inset, -z + bevel],
    ]
    const [px, pz] = around[i % 8]
    return [px, y, pz]
  }
  const levels: [y: number, inset: number][] = [[0, bevel * 0.6], [bevel, 0], [height - bevel, 0], [height, bevel * 0.6]]
  const corners: number[] = []
  for (let i = 0; i < 8; i++) {
    for (let level = 0; level + 1 < levels.length; level++) {
      const [a, b] = [point(i, ...levels[level]), point(i + 1, ...levels[level])]
      const [c, d] = [point(i, ...levels[level + 1]), point(i + 1, ...levels[level + 1])]
      corners.push(...a, ...c, ...b, ...b, ...c, ...d)
    }
    corners.push(0, height, 0, ...point(i + 1, ...levels[3]), ...point(i, ...levels[3]))
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3))
}

/** A cog lying flat. */
function cog(radius: number, teeth: number, thickness: number) {
  const outline = Array.from({ length: teeth * 4 }, (_, i): [number, number] => {
    const angle = (i / (teeth * 4)) * Math.PI * 2
    const reach = radius * (i % 4 < 2 ? 1 : 0.8)
    return [Math.sin(angle) * reach, Math.cos(angle) * reach]
  })
  return plate(outline, thickness)
}

/** A leaf, a petal or the bowl of a spoon: a plate from its tail at z = 0 to its tip. */
const leaf = (width: number, length: number, thickness: number) =>
  plate(
    [[0, 0], [width * 0.35, length * 0.15], [width / 2, length * 0.45], [width * 0.3, length * 0.78], [0, length],
      [-width * 0.3, length * 0.78], [-width / 2, length * 0.45], [-width * 0.35, length * 0.15]],
    thickness,
    [0, length * 0.45],
  )

/** A run of small gems between two points, weaving to either side: chains, springs and thread. */
const beads = (count: number, from: Triple, to: Triple, radius: number, wave = 0) =>
  Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1)
    const [x, y, z] = from.map((value, axis) => value + (to[axis] - value) * t)
    return gem(radius).translate(x + Math.sin(t * Math.PI * 3) * wave, y, z)
  })

type Props = {
  /** Lies anywhere on the floor, so it stays flat. */
  small: [BufferGeometry, BufferGeometry]
  /** Huge to a toy. It stands to the sides of where a run starts, thinly spread. */
  big: BufferGeometry[]
}

/** A dust sheet thrown over something round: its hem spreads in folds. */
function drape() {
  const shape = turned(16, [[0, 0.72], [0.1, 0.56], [0.36, 0.45], [0.43, 0.24], [0.44, 0.01]])
  const at = shape.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    const fold = 1 + (0.22 * Math.sin(Math.atan2(x, z) * 5 + 1) * (0.45 - y)) / 0.45
    at.setXYZ(i, x * fold, y, z * fold)
  }
  return shape
}

function bedroom(): Props {
  const [pale, soft, mid, deep] = rooms.bedroom.props
  const pencil = () =>
    assemble([
      part(rod(6, 1.1, 0.13), soft),
      part(loft(6, [{ at: [0, 0.065, 0.55], width: 0.12, height: 0.12 }, { at: [0, 0.065, 0.76], width: 0.02, height: 0.02 }]), pale),
      part(gem(0.028).translate(0, 0.065, 0.76), deep),
      part(rod(6, 0.1, 0.13).translate(0, 0, -0.58), mid),
    ])
  const button = assemble([
    part(turned(10, [[0, 0.17], [0.03, 0.19], [0.07, 0.17], [0.05, 0.12]]), mid),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => part(gem(0.03).translate(x * 0.045, 0.06, z * 0.045), deep)),
  ])
  const shapes = assemble([
    part(slab(0.34, 0.16, 0.24, 0.035).rotateY(0.4).translate(-0.12, 0, 0), pale),
    part(rod(3, 0.34, 0.24, 0.2).rotateY(1.9).translate(0.25, 0, 0.14), soft),
    part(turned(8, [[0, 0.09], [0.02, 0.11], [0.15, 0.11], [0.17, 0.09]]).translate(0.16, 0, -0.24), mid),
  ])
  const slipper = assemble([
    part(rod(8, 1.45, 0.66, 0.12), mid),
    part(rod(8, 1.3, 0.54, 0.1).translate(0, 0.07, 0), pale),
    part(
      loft(8, [
        { at: [0, 0.15, 0.02], width: 0.62, height: 0.2 },
        { at: [0, 0.2, 0.3], width: 0.66, height: 0.34 },
        { at: [0, 0.14, 0.68], width: 0.3, height: 0.14 },
      ]),
      soft,
    ),
    part(gem(0.14).scale(1, 0.6, 1).translate(0, 0.38, 0.28), pale),
  ])
  return { small: [button, shapes], big: [slipper, pencil().scale(1.3, 1.3, 1.3)] }
}

function kitchen(): Props {
  const [pale, soft, mid, deep] = rooms.kitchen.props
  const sugar = assemble([
    part(slab(0.22, 0.18, 0.22, 0.02).rotateY(0.3), pale),
    part(slab(0.22, 0.18, 0.22, 0.02).rotateY(-0.5).translate(0.28, 0, 0.14), pale),
    part(slab(0.2, 0.16, 0.2, 0.02).rotateY(0.9).translate(0.04, 0, 0.32), pale),
    ...[[-0.2, 0.3], [0.22, -0.1], [-0.14, -0.34], [0.18, 0.42]].map(([x, z], i) =>
      part(gem(0.035 + (i % 2) * 0.015).scale(1, 0.6, 1).translate(x, 0.02, z), soft),
    ),
  ])
  /** A handle running back from a head at the origin. */
  const handle = () =>
    part(
      loft(6, [
        { at: [0, 0.035, -1], width: 0.12, height: 0.06 },
        { at: [0, 0.035, -0.8], width: 0.15, height: 0.07 },
        { at: [0, 0.03, -0.45], width: 0.06, height: 0.05 },
        { at: [0, 0.035, 0], width: 0.1, height: 0.05 },
      ]),
      soft,
    )
  const fork = assemble([
    handle(),
    part(rod(6, 0.12, 0.26, 0.05), soft),
    ...[-0.09, -0.03, 0.03, 0.09].map((x) =>
      part(spike(0.028, 0.32, 4).rotateX(Math.PI / 2).translate(x, 0.03, 0.04), mid),
    ),
  ])
  const spoon = assemble([
    handle(),
    part(leaf(0.3, 0.42, 0.08).translate(0, 0.04, -0.04), soft),
    part(leaf(0.18, 0.26, 0.05).translate(0, 0.075, 0.04), pale),
  ])
  const cup = assemble([
    part(
      loft(10, [
        { at: [0, 0.29, -0.38], width: 0.46, height: 0.46 },
        { at: [0, 0.31, 0.36], width: 0.62, height: 0.62 },
        { at: [0, 0.31, 0.4], width: 0.58, height: 0.58 },
      ]),
      pale,
    ),
    part(turned(10, [[0, 0.25], [0.012, 0.25]]).rotateX(Math.PI / 2).translate(0, 0.31, 0.405), deep),
    // Two painted bands round it, and the handle lying to one side.
    ...[-0.16, 0.08].map((z) =>
      part(
        loft(10, [-0.035, 0.035].map((along) => {
          const width = 0.46 + ((z + along + 0.38) / 0.74) * 0.16 + 0.012
          return { at: [0, 0.3, z + along] as Triple, width, height: width }
        })),
        soft,
      ),
    ),
    part(
      loft(6, [[0.26, -0.2], [0.45, -0.11], [0.45, 0.09], [0.26, 0.18]].map(([x, z]) => (
        { at: [x, 0.24, z] as Triple, width: 0.09, height: 0.09 }
      ))),
      pale,
    ),
  ])
  return { small: [sugar, fork], big: [cup, spoon.scale(1.3, 1.3, 1.3)] }
}

function bathroom(): Props {
  const [pale, soft, mid, deep] = rooms.bathroom.props
  const soap = assemble([
    part(slab(0.42, 0.14, 0.28, 0.06), soft),
    part(slab(0.22, 0.03, 0.11, 0.012).translate(0, 0.13, 0), pale),
    ...[[0.3, 0.14, 0.05], [0.36, -0.02, 0.035], [-0.29, -0.14, 0.045]].map(([x, z, r]) =>
      part(gem(r).scale(1, 0.7, 1).translate(x, r * 0.5, z), pale),
    ),
  ])
  const plug = assemble([
    part(turned(10, [[0, 0.2], [0.04, 0.21], [0.07, 0.17], [0.05, 0.12]]), mid),
    part(turned(8, [[0.05, 0.05], [0.1, 0.035]]), soft),
    ...beads(14, [0, 0.14, 0.02], [0.1, 0.03, 0.9], 0.035, 0.14).map((bead) => part(bead, mid)),
  ])
  const towel = assemble([
    part(slab(1.3, 0.2, 1.5, 0.09), pale),
    ...[-0.42, -0.24].map((z) => part(slab(1.31, 0.02, 0.09, 0.005).translate(0, 0.19, z), soft)),
    part(slab(1.31, 0.02, 0.22, 0.005).translate(0, 0.19, 0.35), mid),
    ...Array.from({ length: 11 }, (_, i) =>
      part(spike(0.024, 0.1, 4).rotateX(Math.PI / 2).translate(-0.55 + i * 0.11, 0.05, 0.74), soft),
    ),
  ])
  const bottle = assemble([
    part(turned(8, [[0, 0.24], [0.06, 0.28], [0.34, 0.28], [0.44, 0.1], [0.5, 0.1]]), soft),
    part(turned(8, [[0.5, 0.13], [0.58, 0.12], [0.6, 0.09]]), deep),
    part(turned(8, [[0.12, 0.285], [0.26, 0.285]]), pale),
  ])
  return { small: [soap, plug], big: [towel, bottle] }
}

function garden(): Props {
  const [pale, soft, mid, terracotta] = rooms.garden.props
  const petals = assemble([
    ...[[0, 0, 0.3], [0.32, 0.22, 2.2], [-0.24, 0.3, 4.1]].map(([x, z, turn]) =>
      part(leaf(0.16, 0.24, 0.04).rotateY(turn).translate(x, 0.02, z), pale),
    ),
    ...[[0.2, -0.22], [-0.28, -0.06]].map(([x, z]) => part(gem(0.045).translate(x, 0.035, z), pale)),
  ])
  const sway = (phase: number): Motion => ({ turn: [0, 0.22, 0], phase, rate: 0.7 })
  const tuft = assemble(
    Array.from({ length: 7 }, (_, i) => {
      const blade = leaf(0.07, 0.3 + (i % 3) * 0.08, 0.025).rotateX(-0.45).rotateY(i * 0.9)
      return part(blade, i % 2 ? soft : mid, sway(i / 7))
    }),
  )
  /** A blade or leaf with its stalk at the origin, reaching towards +z, and its midrib. */
  const reaching = (width: number, length: number, lift: number, color: number, turn: number, phase: number) => {
    const motion: Motion = { turn: [0, 0.09, 0], phase, rate: 0.5 }
    return [
      part(leaf(width, length, 0.07).rotateX(-lift).rotateY(turn), color, motion),
      part(leaf(width * 0.08, length * 0.9, 0.03).translate(0, 0.045, 0).rotateX(-lift).rotateY(turn), pale, motion),
    ]
  }
  const leaves = assemble([...reaching(0.8, 1.5, 0.22, soft, 0, 0), ...reaching(0.55, 1.1, 0.3, mid, 1.1, 0.3)])
  const grass = assemble(
    [-0.7, -0.25, 0.2, 0.75].flatMap((turn, i) =>
      reaching(0.17, 1.1 + (i % 2) * 0.5, 0.42, i % 2 ? mid : soft, turn, i / 4),
    ),
  )
  const pot = assemble([
    part(turned(10, [[0, 0.34], [0.44, 0.46], [0.45, 0.53], [0.56, 0.53], [0.57, 0.44]]), terracotta),
    part(turned(10, [[0.5, 0.45], [0.575, 0.01]]), mid),
    ...[0, 2, 4.2].map((turn) => part(leaf(0.22, 0.5, 0.05).rotateX(-0.5).rotateY(turn).translate(0, 0.55, 0), soft)),
  ])
  return { small: [petals, tuft], big: [leaves, grass, pot] }
}

function attic(): Props {
  const [pale, soft, mid, deep] = rooms.attic.props
  const cards = assemble(
    [[0, 0, 0.2], [0.14, 0.16, -0.5]].flatMap(([x, z, turn], i) => [
      part(slab(0.34, 0.025, 0.44, 0.008).rotateY(turn).translate(x, i * 0.025, z), pale),
      part(slab(0.25, 0.008, 0.28, 0.002).rotateY(turn).translate(x, 0.022 + i * 0.025, z), soft),
    ]),
  )
  const spool = assemble([
    part(rod(8, 0.07, 0.24).translate(0, 0, -0.17), soft),
    part(rod(8, 0.3, 0.16).translate(0, 0.04, 0), pale),
    part(rod(8, 0.07, 0.24).translate(0, 0, 0.17), soft),
    ...beads(12, [0.08, 0.06, 0], [0.55, 0.012, 0.3], 0.012, 0.08).map((bead) => part(bead, mid)),
  ])
  const trunk = assemble([
    part(slab(1.2, 0.4, 0.75, 0.07), mid),
    part(rod(8, 1.18, 0.7, 0.2).rotateY(Math.PI / 2).translate(0, 0.32, 0), mid),
    ...[-0.36, 0.36].map((x) => part(rod(8, 0.1, 0.74, 0.22).rotateY(Math.PI / 2).translate(x, 0.325, 0), soft)),
    part(slab(0.14, 0.05, 0.1, 0.012).translate(0, 0.36, 0.34), pale),
    ...[-0.55, 0.55].flatMap((x) => [-0.3, 0.3].map((z) => part(gem(0.05).translate(x, 0.41, z), pale))),
  ])
  const sheet = part(drape(), pale)
  const books = assemble(
    ([[0.9, 0.62, 0.1, mid], [0.78, 0.56, -0.15, pale], [0.7, 0.5, 0.25, deep]] as const).map(
      ([width, depth, turn, color], i) => part(slab(width, 0.14, depth, 0.025).rotateY(turn).translate(0, i * 0.14, 0), color),
    ),
  )
  return { small: [cards, spool], big: [trunk, sheet, books] }
}

function workshop(): Props {
  const [pale, brassy, brassDeep, iron] = rooms.workshop.props
  const cogs = assemble([
    part(cog(0.22, 9, 0.06).translate(0, 0.03, 0), brassy),
    part(turned(8, [[0.04, 0.07], [0.09, 0.06]]), brassDeep),
    part(cog(0.13, 7, 0.05).translate(0.3, 0.025, 0.14), brassDeep),
    part(gem(0.035).translate(0.3, 0.05, 0.14), pale),
  ])
  /** A loose clock hand, pointing to +z. */
  const hand = [
    plate([[-0.035, 0], [0.035, 0], [0.012, 0.38], [-0.012, 0.38]], 0.03),
    plate([[0, 0.3], [0.06, 0.38], [0, 0.52], [-0.06, 0.38]], 0.03),
    turned(8, [[0, 0.07], [0.04, 0.06]]),
  ]
  const litter = assemble([
    ...beads(18, [-0.35, 0.04, -0.3], [-0.05, 0.04, 0.25], 0.035, 0.07).map((bead) => part(bead, pale)),
    ...hand.map((shape) => part(shape.rotateY(2.3).translate(0.22, 0.02, 0.1), iron)),
    part(rod(6, 0.24, 0.05).rotateY(0.6).translate(0.1, 0, -0.3), pale),
    part(turned(6, [[0, 0.07], [0.05, 0.065]]).translate(0.165, 0, -0.205), pale),
  ])
  const wheel = assemble([
    part(cog(0.75, 16, 0.14).translate(0, 0.07, 0), brassy),
    part(turned(12, [[0.1, 0.5], [0.15, 0.48]]), pale),
    part(turned(12, [[0.14, 0.4], [0.18, 0.38]]), brassy),
    ...[0, Math.PI / 3, -Math.PI / 3].map((turn) =>
      part(slab(0.1, 0.05, 0.86, 0.02).rotateY(turn).translate(0, 0.16, 0), brassDeep),
    ),
    part(turned(8, [[0.18, 0.12], [0.26, 0.09]]), pale),
  ])
  const driver = assemble([
    part(rod(8, 0.66, 0.24).translate(0, 0, -0.45), brassDeep),
    part(rod(8, 0.1, 0.27).translate(0, -0.012, -0.15), brassy),
    part(rod(8, 0.8, 0.07).translate(0, 0.085, 0.26), pale),
    part(slab(0.11, 0.03, 0.12, 0.012).translate(0, 0.105, 0.68), iron),
  ])
  const tin = assemble([
    part(turned(10, [[0, 0.33], [0.03, 0.36], [0.32, 0.36], [0.34, 0.33], [0.3, 0.3]]), iron),
    part(turned(10, [[0.29, 0.31], [0.31, 0.01]]), pale),
    ...[[-0.1, -0.06], [0.11, 0.04], [-0.03, 0.14], [0.05, -0.14]].map(([x, z], i) =>
      part(cog(0.09, 6, 0.04).translate(x, 0.33 + i * 0.012, z), i % 2 ? brassy : brassDeep),
    ),
  ])
  return { small: [cogs, litter], big: [wheel, driver, tin] }
}

export const roomProps: Record<WorldKind, () => Props> = { bedroom, kitchen, bathroom, garden, attic, workshop }

/** A chamfered wooden building block with a raised diamond on top and a split in it. */
function toyBlock() {
  return assemble([
    part(slab(0.68, 0.42, 0.58, 0.075), palette.wood),
    part(slab(0.5, 0.045, 0.4, 0.02).translate(0, 0.4, 0), palette.woodPale),
    part(plate([[0, -0.14], [0.17, 0], [0, 0.14], [-0.17, 0]], 0.09).translate(0, 0.455, 0), palette.brass),
    part(plate([[-0.25, 0.06], [-0.13, 0.09], [-0.09, 0.19], [-0.12, 0.08]], 0.012).translate(0, 0.46, 0), palette.ink),
  ])
}

/** A row of wooden dominoes that toppled into each other and stuck fast. */
function dominoes() {
  const count = 7
  const spacing = 1.9 / count
  return assemble(
    Array.from({ length: count }, (_, i) => {
      const lean = 0.22 + (i % 3) * 0.05
      const x = (i + 0.5) * spacing - 0.98
      const domino = (shape: BufferGeometry, color: number) => part(shape.rotateZ(-lean).translate(x, 0, 0), color)
      const pips = i % 2 ? [-0.11, 0.11] : [-0.11, 0.07, 0.11]
      return [
        domino(slab(0.21, 0.44, 0.32, 0.035), i % 2 ? palette.woodPale : palette.wood),
        domino(slab(0.15, 0.012, 0.022, 0.004).translate(0, 0.436, 0), palette.ink),
        ...pips.map((z) => domino(gem(0.028).scale(1, 0.5, 1).translate(0, 0.445, z), palette.cream)),
      ]
    }).flat(),
  )
}

/** Each fills the size of its hitbox in tuning.ts. */
export const obstacleModels: Record<Obstacle['kind'], BufferGeometry> = { rock: toyBlock(), wall: dominoes() }
