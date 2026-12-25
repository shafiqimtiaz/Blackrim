import { behaviourColor, palette } from '../palette.ts'
import { assemble, ball, hull, pair, part, plate } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Model } from './model.ts'

/** Stands in until each has its own shape. */
const stalker = (kind: keyof typeof tuning.enemies) => (): Model => {
  const { width: w, length: l, behaviour } = tuning.enemies[kind]
  const color = behaviourColor[behaviour]
  return {
    geometry: assemble([
      part(hull([
        { z: l * 0.5, width: w * 0.1, up: w * 0.05 }, { z: 0, width: w * 0.4, up: w * 0.2 }, { z: -l * 0.6, width: 0, up: 0 },
      ]), palette.slate),
      ...pair((s) => part(plate([
        [s * w * 0.1, l * 0.35], [s * w * 0.8, -l * 0.55], [s * w * 0.4, -l * 0.1], [s * w * 0.12, -l * 0.15],
      ], 0.04), palette.iron)),
      part(ball(w * 0.12).translate(0, w * 0.16, l * 0.05), color, {}, 1),
    ]),
    gait: 'glide',
    lights: [{ at: [0, w * 0.2, l * 0.05], size: 0.5, color }],
  }
}

export const hunterModels = {
  stalker: stalker('stalker'), orbiter: stalker('orbiter'), flanker: stalker('flanker'), diver: stalker('diver'),
  wisp: stalker('wisp'), fang: stalker('fang'), tendril: stalker('tendril'), mote: stalker('mote'),
  twister: stalker('twister'), vane: stalker('vane'),
}
