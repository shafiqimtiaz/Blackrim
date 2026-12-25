import { palette } from '../palette.ts'
import { assemble, boulder, hull, part } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { ObstacleKind } from '../world.ts'
import type { Model } from './model.ts'

const { asteroid, fragment, hulk } = tuning.obstacles

export const rockModels: Record<ObstacleKind, () => Model> = {
  asteroid: () => ({ geometry: assemble([part(boulder(asteroid.width / 2, 1), palette.rock)]), gait: 'hover' }),
  fragment: () => ({ geometry: assemble([part(boulder(fragment.width / 2), palette.rock)]), gait: 'hover' }),
  hulk: () => ({
    geometry: assemble([
      part(hull([
        { z: -hulk.width / 2, width: hulk.length * 0.6, up: 0.1 }, { z: 0, width: hulk.length, up: 0.18 },
        { z: hulk.width / 2, width: 0, up: 0 },
      ]).rotateY(Math.PI / 2), palette.iron),
    ]),
    gait: 'hover',
  }),
}
