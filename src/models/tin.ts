import { type BufferGeometry, Color, Quaternion, Vector3 } from 'three'
import type { CrowdKind } from '../enemies.ts'
import { enemyColor, palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { gem, loft } from '../shape.ts'

// What the enemy toys add to toy-parts.ts: their colours, turned posts and rods.

/** The colours an enemy toy is painted in, all from the one that tells its behaviour. */
export function tones(kind: CrowdKind) {
  const main = enemyColor(kind)
  const mix = (towards: number, share: number) => new Color(main).lerp(new Color(towards), share).getHex()
  return { main, shade: mix(palette.ink, 0.38), pale: mix(palette.cream, 0.48), cream: palette.cream, ink: palette.ink }
}

/** A turned rod from one point to another, with a radius at each end. */
export function rod(from: Triple, to: Triple, start: number, end = start, sides = 5): BufferGeometry {
  const along = new Vector3(...to).sub(new Vector3(...from))
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), along.clone().normalize())
  return loft(sides, [
    { at: [0, 0, 0], width: start * 2, height: start * 2 },
    { at: [0, 0, along.length()], width: end * 2, height: end * 2 },
  ]).applyQuaternion(turn).translate(...from)
}

/** A turned post: rings of [height, width, depth] stacked over a spot on the floor. */
export const post = (sides: number, rings: [y: number, width: number, depth?: number][], x = 0, z = 0) =>
  loft(sides, rings.map(([y, width, depth = width]) => ({ at: [0, 0, y], width, height: depth })))
    .rotateX(-Math.PI / 2)
    .translate(x, 0, z)

/** Goes round its axis, a set number of turns per cell. */
export const spin = (joint: Triple, turn: Triple, rate: number): Motion => ({ spin: true, joint, turn, rate })

export const rivet = (x: number, y: number, z: number, size = 0.018) => gem(size).translate(x, y, z)
