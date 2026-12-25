import { BufferGeometry, Float32BufferAttribute } from 'three'
import { palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { part } from '../shape.ts'

// The pressed tin, wheels and wind-up key that the player toys share.

/** A corner of a top-view outline: across and along. */
export type Spot = [x: number, z: number]

const { brass, cream, ink } = palette

/** A flat polygon of corners in space, fanned from its first. */
const fan = (out: number[], ...[first, ...rest]: Triple[]) => {
  for (let i = 0; i + 1 < rest.length; i++) out.push(...first, ...rest[i], ...rest[i + 1])
}
export const solid = (corners: number[]) =>
  new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3))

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
  return solid(corners)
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
  return solid(corners)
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

/** A wheel on an axle across the body. A cream mark on the tyre shows it turning. */
export function wheel(x: number, y: number, z: number, radius: number, width = 0.06): BufferGeometry[] {
  const motion: Motion = { spin: true, joint: [x, y, z], turn: [1, 0, 0], rate: 0.8 }
  return [
    // Only the outer face is ever seen, so the other one is left open.
    part(panel(round(radius, 6), -width / 2, width / 2, 0).rotateZ(-Math.sign(x) * Math.PI / 2).translate(x, y, z), ink, motion),
    part(panel(chamfered(width * 1.15, radius * 0.55, x, z, 0), y + radius * 0.8, y + radius * 1.08, 0), cream, motion),
  ]
}

/**
 * The brass wind-up key, the sign of the player: one solid butterfly of two broad wings on a thick stem, turning
 * slowly enough to read as the toy runs. The wings are at height y, and `foot` is the height the stem stands on.
 */
export function key(x: number, y: number, z: number, foot: number, size = 1): BufferGeometry[] {
  const motion: Motion = { spin: true, joint: [x, y, z], turn: [0, 1, 0], rate: 0.25, phase: 0.03 }
  const wing = (side: -1 | 1) => {
    const shape = (spots: Spot[]) => spots.map(([across, along]): Spot => [x + side * across * size * 0.9, z + along * size * 0.9])
    return rim(
      shape([[0.015, 0.035], [0.1, 0.085], [0.165, 0.05], [0.165, -0.05], [0.1, -0.085], [0.015, -0.035]]),
      shape([[0.082, 0.012], [0.1, 0.024], [0.116, 0.014], [0.116, -0.014], [0.1, -0.024], [0.082, -0.012]]),
      y - 0.028, y,
    )
  }
  return [
    part(wing(-1), brass, motion),
    part(wing(1), brass, motion),
    part(panel(round(0.033 * size, 6, x, z), foot, y + 0.014, 0.01), brass, motion),
  ]
}
