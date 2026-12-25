import {
  BufferGeometry, Color, ConeGeometry, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry,
  SphereGeometry, TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Motion, Triple } from './rig.ts'

// The building blocks of every body. Models face +z, lie round y = 0 and are measured in cells.

/** One cross-section of a body: where its middle is, and how wide and tall it is there. */
export type Ring = { at: Triple; width: number; height: number }

export const triangles = (corners: number[]) =>
  new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3))

/** A diamond cross-section at z: half as wide as `width` each way, `up` to its ridge and `down` to its keel. */
export type Station = { z: number; width: number; up: number; down?: number; x?: number; y?: number }

/**
 * The look of the game: a body lofted through a few diamonds, so its facets run long and sharp.
 * Hulls, wings with some depth, blades, crystals, claws. A station of width 0 makes a point.
 */
export function hull(stations: Station[]): BufferGeometry {
  const corners: number[] = []
  const at = ({ z, width, up, down = up, x = 0, y = 0 }: Station, i: number): Triple =>
    [[x + width / 2, y, z], [x, y + up, z], [x - width / 2, y, z], [x, y - down, z]][i % 4] as Triple
  const from = [...stations].sort((a, b) => a.z - b.z)
  for (let s = 0; s + 1 < from.length; s++) {
    for (let i = 0; i < 4; i++) {
      const [a, b, c, d] = [at(from[s], i), at(from[s], i + 1), at(from[s + 1], i), at(from[s + 1], i + 1)]
      if (from[s].width) corners.push(...a, ...c, ...b)
      if (from[s + 1].width) corners.push(...b, ...c, ...d)
    }
  }
  const [tail, nose] = [from[0], from[from.length - 1]]
  if (tail.width) corners.push(...at(tail, 0), ...at(tail, 1), ...at(tail, 2), ...at(tail, 0), ...at(tail, 2), ...at(tail, 3))
  if (nose.width) corners.push(...at(nose, 0), ...at(nose, 2), ...at(nose, 1), ...at(nose, 0), ...at(nose, 3), ...at(nose, 2))
  return triangles(corners)
}

/**
 * A closed faceted body through a row of rings that run roughly along z.  Six sides or eight look like toys: take `hull` for sharp things and 20 sides for round ones.
 * A ring of width 0 makes a point.
 */
export function loft(sides: number, rings: Ring[]): BufferGeometry {
  const corner = ({ at, width, height }: Ring, i: number): Triple => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2
    return [at[0] + (Math.sin(angle) * width) / 2, at[1] + (Math.cos(angle) * height) / 2, at[2]]
  }
  const corners: number[] = []
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [corner(rings[r], i), corner(rings[r], i + 1)]
      const [c, d] = [corner(rings[r + 1], i), corner(rings[r + 1], i + 1)]
      if (rings[r].width) corners.push(...a, ...b, ...c)
      if (rings[r + 1].width) corners.push(...b, ...d, ...c)
    }
  }
  const [first, last] = [rings[0], rings[rings.length - 1]]
  for (let i = 0; i < sides; i++) {
    if (first.width) corners.push(...first.at, ...corner(first, i + 1), ...corner(first, i))
    if (last.width) corners.push(...last.at, ...corner(last, i), ...corner(last, i + 1))
  }
  const forward = last.at[2] >= first.at[2]
  return forward ? flip(triangles(corners)) : triangles(corners)
}

/** Turns a shape inside out, for one mirrored with a negative scale. */
function flip(geometry: BufferGeometry): BufferGeometry {
  const at = geometry.getAttribute('position')
  for (let i = 0; i < at.count; i += 3) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    at.setXYZ(i, at.getX(i + 1), at.getY(i + 1), at.getZ(i + 1))
    at.setXYZ(i + 1, x, y, z)
  }
  return geometry
}

/** A corner of a top-view outline: across and along. */
export type Spot = [x: number, z: number]

/** The outline turned to go round counter-clockwise seen from above, so its walls face out, and its middle. */
function arrange(outline: Spot[]) {
  const area = outline.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = outline[(i + 1) % outline.length]
    return sum + x * nextZ - nextX * z
  }, 0)
  const ring = area < 0 ? outline : [...outline].reverse()
  const middle: Spot = [
    ring.reduce((sum, [x]) => sum + x, 0) / ring.length,
    ring.reduce((sum, [, z]) => sum + z, 0) / ring.length,
  ]
  return { ring, middle }
}

/**
 * A flat plate with a raised middle, lying on the floor plane: wings, fins, ears, shells, leaves.
 * The outline goes round once in either direction, and `peak` is the raised point.
 */
export function plate(outline: Spot[], thickness: number, peak?: Spot) {
  const { ring, middle } = arrange(outline)
  const [midX, midZ] = peak ?? middle
  const corners: number[] = []
  ring.forEach(([x, z], i) => {
    const [nextX, nextZ] = ring[(i + 1) % ring.length]
    corners.push(midX, thickness / 2, midZ, x, 0, z, nextX, 0, nextZ)
    corners.push(midX, -thickness / 2, midZ, nextX, 0, nextZ, x, 0, z)
  })
  return triangles(corners)
}

/** A turned post: rings of [height, width, depth] stacked over a spot on the floor. */
export const post = (sides: number, rings: [y: number, width: number, depth?: number][], x = 0, z = 0) =>
  loft(sides, rings.map(([y, width, depth = width]) => ({ at: [0, 0, y], width, height: depth })))
    .rotateX(-Math.PI / 2)
    .translate(x, 0, z)

/** An outline of so many sides round a middle. */
export const round = (radius: number, sides = 8, x = 0, z = 0, long = radius): Spot[] =>
  Array.from({ length: sides }, (_, i) => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2
    return [x + Math.sin(angle) * radius, z + Math.cos(angle) * long]
  })

/** A cone standing on its base, for horns, teeth, quills and beaks. */
export const spike = (radius: number, height: number, sides = 4) =>
  new ConeGeometry(radius, height, sides).translate(0, height / 2, 0)
export const gem = (radius: number) => new OctahedronGeometry(radius)
export const boulder = (radius: number, detail = 0) => new IcosahedronGeometry(radius, detail)

/** Properly round, lit smoothly: eyes, cores, planets. */
export const ball = (radius: number, detail = 6) => new SphereGeometry(radius, detail * 2, detail)
/** A thin smooth ring lying flat. */
export const band = (radius: number, tube: number, detail = 48) =>
  new TorusGeometry(radius, tube, 6, detail).rotateX(Math.PI / 2)

const scratch = new Color()

/**
 * Gives a shape its colour, its motion and how much it glows by itself, ready to be assembled.
 * 0 is only lit, 0.3 stays bright in the dark, 1 and up burns. Round shapes keep their smooth shading.
 */
export function part(shape: BufferGeometry, color: number, motion: Motion = {}, glow = 0): BufferGeometry {
  const flat = shape.index ? shape.toNonIndexed() : shape
  if (!(shape instanceof SphereGeometry || shape instanceof TorusGeometry)) flat.computeVertexNormals()
  const at = flat.getAttribute('position')
  const { joint = [0, 0, 0], turn = [0, 0, 0], slide = [0, 0, 0], phase = 0, rate = 1, spin = false } = motion
  scratch.set(color)
  const every = (...values: number[]) =>
    new Float32BufferAttribute(Array.from({ length: at.count }, () => values).flat(), values.length)
  return new BufferGeometry()
    .setAttribute('position', at)
    .setAttribute('normal', flat.getAttribute('normal'))
    .setAttribute('color', every(scratch.r, scratch.g, scratch.b))
    .setAttribute('glow', every(glow))
    .setAttribute('joint', every(...joint))
    .setAttribute('turn', every(...turn))
    .setAttribute('slide', every(...slide))
    .setAttribute('beat', every(phase, rate, Number(spin)))
}

export const assemble = (parts: BufferGeometry[]): BufferGeometry => mergeGeometries(parts)

/** The same part on both sides. The maker gets -1 for the body's right and 1 for its left. */
export const pair = <T>(make: (side: -1 | 1) => T): T[] => [make(-1), make(1)]
