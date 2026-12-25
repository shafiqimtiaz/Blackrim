import { palette } from '../palette.ts'
import { assemble, hull, pair, part, plate } from '../shape.ts'
import type { Model } from './model.ts'

// What a ship grows during a run. One set fits all of them: across is in widths of the ship and along in lengths, and
// everything starts on the centre line under the hull, so it is rooted in any shape. The barrels ride over it, clear of the nose.

const { white, silver, accent } = palette

/** Swept forward from the wing roots, with a bright leading edge. */
export const bladesModel = (): Model => ({
  geometry: assemble(pair((s) => [
    part(plate([[0, -0.02], [s * 0.5, 0], [s * 0.85, 0.2], [s * 0.6, -0.08], [0, -0.14]], 0.02)
      .translate(0, -0.02, 0), silver, {}, 0.1),
    part(plate([[s * 0.2, -0.02], [s * 0.5, 0], [s * 0.85, 0.2], [s * 0.52, -0.035]], 0.02).translate(0, -0.01, 0),
      white, {}, 0.7),
  ]).flat()),
})

/** A barrel each side of the nose, on a strut from the centre line. */
function barrels(thick: number, tip: number | null): Model {
  const [x, y] = [0.3, 0.05]
  return {
    geometry: assemble(pair((s) => {
      const tube = (from: number, to: number, width: number, color: number, glow: number) => part(hull([
        { z: from, width: width / 2, up: width * 0.1, x: s * x, y },
        { z: from + 0.04, width, up: width * 0.2, x: s * x, y },
        { z: to, width: width * 0.8, up: width * 0.16, x: s * x, y },
      ]), color, {}, glow)
      return [
        part(plate([[0, 0.02], [s * x, 0.12], [s * x, 0.04], [0, -0.08]], 0.02).translate(0, -0.02, 0), silver, {}, 0.1),
        tube(0, 0.48, thick, silver, 0.15),
        ...(tip === null ? [] : [tube(0.41, 0.52, thick * 1.1, tip, 0.8)]),
      ]
    }).flat()),
  }
}

export const gunModels = [() => barrels(0.1, null), () => barrels(0.15, accent)]
