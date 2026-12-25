import {
  BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, OctahedronGeometry, ConeGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Motion, Triple } from './rig.ts'

// The building blocks of every body. Models face +z, stand on y = 0 and are measured in cells.

/** One cross-section of a body: where its middle is, and how wide and tall it is there. */
export type Ring = { at: Triple; width: number; height: number }

export const triangles = (corners: number[]) =>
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

/** A flat polygon of corners in space, fanned from its first. */
const fan = (out: number[], ...[first, ...rest]: Triple[]) => {
  for (let i = 0; i + 1 < rest.length; i++) out.push(...first, ...rest[i], ...rest[i + 1])
}

/**
 * A pressed tin panel: a top-view outline raised from bottom to top, its upper edge chamfered. No underside,
 * because nothing ever looks from there. The outline must be seen whole from its own middle.
 */
export function panel(outline: Spot[], bottom: number, top: number, chamfer = 0.025): BufferGeometry {
  const { ring, middle: [midX, midZ] } = arrange(outline)
  const shoulder = top - Math.min(chamfer, top - bottom)
  const inset = ([x, z]: Spot): Triple => {
    const far = Math.hypot(x - midX, z - midZ)
    const keep = far ? Math.max(0, 1 - chamfer / far) : 0
    return [midX + (x - midX) * keep, top, midZ + (z - midZ) * keep]
  }
  const corners: number[] = []
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]
    if (shoulder > bottom) fan(corners, [a[0], bottom, a[1]], [b[0], bottom, b[1]], [b[0], shoulder, b[1]], [a[0], shoulder, a[1]])
    if (chamfer) fan(corners, [a[0], shoulder, a[1]], [b[0], shoulder, b[1]], inset(b), inset(a))
    fan(corners, [midX, top, midZ], inset(a), inset(b))
  })
  return triangles(corners)
}

/** A flat rim between two outlines of as many corners, with its outer wall: hoops, loops, gunwales. */
export function rim(outer: Spot[], inner: Spot[], bottom: number, top: number): BufferGeometry {
  const [out, back] = [arrange(outer).ring, arrange(inner).ring]
  const corners: number[] = []
  out.forEach((a, i) => {
    const j = (i + 1) % out.length
    const [b, c, d] = [out[j], back[j], back[i]]
    fan(corners, [a[0], top, a[1]], [b[0], top, b[1]], [c[0], top, c[1]], [d[0], top, d[1]])
    fan(corners, [a[0], bottom, a[1]], [b[0], bottom, b[1]], [b[0], top, b[1]], [a[0], top, a[1]])
  })
  return triangles(corners)
}

/** An outline of so many sides round a middle. */
export const round = (radius: number, sides = 8, x = 0, z = 0, long = radius): Spot[] =>
  Array.from({ length: sides }, (_, i) => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2
    return [x + Math.sin(angle) * radius, z + Math.cos(angle) * long]
  })

/** A rectangle with its corners cut off. */
export function chamfered(width: number, length: number, x = 0, z = 0, cut = Math.min(width, length) * 0.28): Spot[] {
  const [w, l] = [width / 2, length / 2]
  // Without a cut it is a plain four-cornered plate, for details too small to show one.
  if (!cut) return [[x + w, z + l], [x + w, z - l], [x - w, z - l], [x - w, z + l]]
  return ([
    [w - cut, l], [w, l - cut], [w, cut - l], [w - cut, -l], [cut - w, -l], [-w, cut - l], [-w, l - cut], [cut - w, l],
  ] as Spot[]).map(([across, along]) => [x + across, z + along])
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
