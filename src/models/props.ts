import type { BufferGeometry } from 'three'
import { palette } from '../palette.ts'
import { boulder, loft, part } from '../shape.ts'
import type { Obstacle } from '../world.ts'

/** Each fills the size of its hitbox in tuning.ts. */
export const obstacleModels: Record<Obstacle['kind'], BufferGeometry> = {
  rock: part(boulder(0.4).scale(1, 0.8, 0.9).translate(0, 0.2, 0), palette.stone),
  wall: part(
    loft(5, [
      { at: [0, 0.2, -0.95], width: 0.24, height: 0.4 },
      { at: [0, 0.26, 0], width: 0.34, height: 0.55 },
      { at: [0, 0.2, 0.95], width: 0.24, height: 0.4 },
    ]).rotateY(Math.PI / 2),
    palette.stone,
  ),
}
