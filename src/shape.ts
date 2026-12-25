import {
  BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry, ConeGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Motion, Triple } from './rig.ts'

// The building blocks of every body. Models face +z, stand on y = 0 and are measured in cells.

/** One cross-section of a body: where its middle is, and how wide and tall it is there. */
export type Ring = { at: Triple; width: number; height: number }

const triangles = (corners: number[]) =>
  new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3))

/**
 * A closed faceted body through a row of rings that run roughly along z. The way to make torsos, heads, necks,
 * tails and limbs: few rings and 5 to 8 sides give big clean facets. A ring of width 0 makes a point.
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
export function flip(geometry: BufferGeometry): BufferGeometry {
  const at = geometry.getAttribute('position')
  for (let i = 0; i < at.count; i += 3) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    at.setXYZ(i, at.getX(i + 1), at.getY(i + 1), at.getZ(i + 1))
    at.setXYZ(i + 1, x, y, z)
  }
  return geometry
}

/**
 * A flat plate with a raised middle, lying on the floor plane: wings, fins, ears, shells, leaves.
 * The outline goes round once in either direction, and `peak` is the raised point.
 */
export function plate(outline: [x: number, z: number][], thickness: number, peak?: [x: number, z: number]) {
  const middle = peak ?? [
    outline.reduce((sum, [x]) => sum + x, 0) / outline.length,
    outline.reduce((sum, [, z]) => sum + z, 0) / outline.length,
  ]
  const area = outline.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = outline[(i + 1) % outline.length]
    return sum + x * nextZ - nextX * z
  }, 0)
  const ordered = area < 0 ? outline : [...outline].reverse()
  const corners: number[] = []
  ordered.forEach(([x, z], i) => {
    const [nextX, nextZ] = ordered[(i + 1) % ordered.length]
    corners.push(middle[0], thickness / 2, middle[1], x, 0, z, nextX, 0, nextZ)
    corners.push(middle[0], -thickness / 2, middle[1], nextX, 0, nextZ, x, 0, z)
  })
  return triangles(corners)
}

/** A cone standing on its base, for horns, teeth, quills and beaks. */
export const spike = (radius: number, height: number, sides = 4) =>
  new ConeGeometry(radius, height, sides).translate(0, height / 2, 0)
export const gem = (radius: number) => new OctahedronGeometry(radius)
export const boulder = (radius: number, detail = 0) => new IcosahedronGeometry(radius, detail)

const scratch = new Color()
/** Neighbouring facets differ a touch in lightness, so big flat areas still read as cut polygons. */
const FACET_CONTRAST = 0.05

/** Gives a shape its colour and its motion, ready to be assembled. */
export function part(shape: BufferGeometry, color: number, motion: Motion = {}): BufferGeometry {
  const flat = shape.index ? shape.toNonIndexed() : shape
  const at = flat.getAttribute('position')
  const { joint = [0, 0, 0], turn = [0, 0, 0], slide = [0, 0, 0], phase = 0, rate = 1, spin = false } = motion
  const colors: number[] = []
  for (let i = 0; i < at.count; i++) {
    const facet = Math.floor(i / 3)
    scratch.set(color).offsetHSL(0, 0, (((facet * 7) % 5) / 4 - 0.5) * FACET_CONTRAST)
    colors.push(scratch.r, scratch.g, scratch.b)
  }
  const every = (values: number[]) =>
    new Float32BufferAttribute(Array.from({ length: at.count }, () => values).flat(), values.length)
  return new BufferGeometry()
    .setAttribute('position', at)
    .setAttribute('color', new Float32BufferAttribute(colors, 3))
    .setAttribute('joint', every(joint))
    .setAttribute('turn', every(turn))
    .setAttribute('slide', every(slide))
    .setAttribute('beat', every([phase, rate, Number(spin)]))
}

export const assemble = (parts: BufferGeometry[]): BufferGeometry => mergeGeometries(parts)

/** The same part on both sides. The maker gets -1 for the body's right and 1 for its left. */
export const pair = <T>(make: (side: -1 | 1) => T): T[] => [make(-1), make(1)]
