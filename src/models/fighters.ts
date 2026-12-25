import { palette } from '../palette.ts'
import { assemble, hull, pair, part, plate } from '../shape.ts'
import type { Model } from './model.ts'

const { white, silver, glass, accent } = palette

const needle = (): Model => ({
  geometry: assemble([
    part(hull([
      { z: 0.44, width: 0, up: 0 }, { z: 0.08, width: 0.12, up: 0.08, down: 0.03 },
      { z: -0.22, width: 0.1, up: 0.05 },
    ]), white, {}, 0.12),
    ...pair((s) => part(plate([[s * 0.04, 0.14], [s * 0.4, -0.3], [s * 0.24, -0.24], [s * 0.05, -0.16]], 0.03), silver, {}, 0.06)),
    ...pair((s) => part(plate([[s * 0.04, -0.04], [s * 0.13, -0.37], [s * 0.04, -0.2]], 0.03).translate(0, 0.04, 0), accent, {}, 0.5)),
    part(hull([
      { z: 0.14, width: 0, up: 0, y: 0.07 }, { z: 0.02, width: 0.06, up: 0.035, y: 0.07 }, { z: -0.12, width: 0, up: 0, y: 0.06 },
    ]), glass),
  ]),
  gait: 'glide',
  lights: [{ at: [0, 0, -0.3], size: 0.6, color: accent }],
})

export const fighterModels = {
  needle, frost: needle, fantail: needle, scythe: needle, lance: needle, seeker: needle, helix: needle, trident: needle,
  mortar: needle,
}
