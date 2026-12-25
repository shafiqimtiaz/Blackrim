import { behaviourColor, palette } from '../palette.ts'
import { assemble, ball, hull, part } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Model } from './model.ts'

/** Stands in until each has its own shape. */
const drone = (kind: keyof typeof tuning.enemies) => (): Model => {
  const { width: w, length: l, behaviour } = tuning.enemies[kind]
  const color = behaviourColor[behaviour]
  return {
    geometry: assemble([
      ...[0, 1, 2, 3].map((i) => part(hull([
        { z: l * 0.55, width: 0, up: 0 }, { z: l * 0.25, width: w * 0.3, up: w * 0.12 }, { z: l * 0.12, width: w * 0.1, up: 0.03 },
      ]).rotateY((i * Math.PI) / 2), palette.iron, { turn: [0, 1, 0], rate: 0.3, spin: true })),
      part(ball(w * 0.18), color, {}, 0.8),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0, 0], size: 0.7, color }],
  }
}

export const droneModels = {
  beacon: drone('beacon'), gunner: drone('gunner'), strafer: drone('strafer'), turret: drone('turret'),
  geode: drone('geode'), courier: drone('courier'),
}
