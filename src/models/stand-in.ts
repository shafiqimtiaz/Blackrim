import { enemyStats, type EnemyKind } from '../enemies.ts'
import { enemyColor } from '../palette.ts'
import { assemble, loft, part } from '../shape.ts'
import type { Model } from './model.ts'

/** Holds an enemy's place until its own model is in. Delete this file with the last use. */
export const standIn = (kind: EnemyKind) => (): Model => {
  const { width, length } = enemyStats[kind]
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(
        loft(6, [
          { at: [0, 0.2, -length / 2], width: width * 0.4, height: 0.15 },
          { at: [0, 0.24, 0], width, height: 0.4 },
          { at: [0, 0.2, length / 2], width: 0, height: 0 },
        ]),
        enemyColor(kind),
      ),
    ]),
  }
}
