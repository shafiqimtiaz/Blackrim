import type { BufferGeometry } from 'three'
import { palette } from '../palette.ts'
import type { Motion } from '../rig.ts'
import { chamfered, panel, part, rim, round, type Spot } from '../shape.ts'

// The wheels and wind-up key that the player toys share.

const { brass, cream, ink } = palette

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
