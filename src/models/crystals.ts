import { behaviourColor, palette } from '../palette.ts'
import { assemble, hull, part } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Model } from './model.ts'

const red = behaviourColor.straight

/** Stands in until each has its own shape. */
const crystal = (kind: keyof typeof tuning.enemies) => (): Model => {
  const { width: w, length: l } = tuning.enemies[kind]
  return {
    geometry: assemble([
      part(hull([{ z: l / 2, width: 0, up: 0 }, { z: 0, width: w, up: w / 2 }, { z: -l / 2, width: 0, up: 0 }]), red, {}, 0.35),
      part(hull([
        { z: l * 0.2, width: 0, up: 0, x: w * 0.4 }, { z: -l * 0.1, width: w * 0.3, up: w * 0.2, x: w * 0.38 },
        { z: -l * 0.35, width: 0, up: 0, x: w * 0.3 },
      ]), palette.garnet, {}, 0.3),
    ]),
    gait: 'tumble',
  }
}

export const crystalModels = {
  shard: crystal('shard'), dart: crystal('dart'), monolith: crystal('monolith'), hauler: crystal('hauler'),
  arrowhead: crystal('arrowhead'), skipper: crystal('skipper'), ram: crystal('ram'), aegis: crystal('aegis'),
}
