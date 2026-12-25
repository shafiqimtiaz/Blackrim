import { Vector3 } from 'three'
import { palette } from '../palette.ts'
import { assemble, boulder, hull, part, plate, type Spot, triangles } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Motion, Triple } from '../rig.ts'
import type { ObstacleKind } from '../world.ts'
import type { Model } from './model.ts'

const { asteroid, fragment } = tuning.obstacles

// Grey-violet stone: broken faces catch the light, hollows stay dark.
const pale = 0x8b96bd
const mid = 0x50577a
const deep = 0x333a58

/** A way out from the middle, and how far: a flat break at that depth, or the rim of a hollow. */
type Mark = [x: number, y: number, z: number, at: number]

/**
 * A lump of stone one cell or so across: a lumpy ball, sheared flat by the breaks and dented by the hollows,
 * then stretched to size. Each face takes its tone from what shaped it.
 */
export function stone(size: [number, number, number], breaks: Mark[], hollows: Mark[] = [], detail = 3,
  motion: Motion = {}, offset: Triple = [0, 0, 0]) {
  const v = new Vector3()
  const way = (mark: Mark) => new Vector3(mark[0], mark[1], mark[2]).normalize()
  const flats = breaks.map((mark) => ({ way: way(mark), depth: mark[3] }))
  const dents = hollows.map((mark) => ({ way: way(mark), rim: mark[3] }))
  const at = boulder(1, detail).getAttribute('position')
  const tones: Record<number, number[]> = { [pale]: [], [mid]: [], [deep]: [] }
  for (let i = 0; i < at.count; i += 3) {
    let broken = 0
    let sunk = 0
    const face = [0, 1, 2].flatMap((k) => {
      v.fromBufferAttribute(at, i + k).normalize()
      let r = 1 + 0.2 * Math.sin(v.x * 4 + v.y * 3 + 1) * Math.sin(v.z * 5 - v.y * 2) + 0.08 * Math.sin(v.x * 11 + v.z * 7)
      for (const flat of flats) {
        const facing = v.dot(flat.way)
        if (facing * r > flat.depth) {
          r = flat.depth / facing
          broken++
        }
      }
      for (const dent of dents) {
        const inside = (v.dot(dent.way) - dent.rim) / (1 - dent.rim)
        if (inside > 0) {
          r *= 1 - 0.24 * Math.min(1, inside * 2)
          sunk++
        }
      }
      return [v.x * r * size[0], v.y * r * size[1], v.z * r * size[2]]
    })
    tones[sunk === 3 ? deep : broken === 3 ? pale : mid].push(...face)
  }
  return Object.entries(tones)
    .filter(([, corners]) => corners.length)
    .map(([tone, corners]) => part(triangles(corners).translate(...offset), Number(tone), motion, 0.04))
}

/** A flat piece of wreck: its outline seen from above, how high it lies and how thick it is. */
const slab = (outline: Spot[], y: number, thickness: number, color: number, glow = 0.04) =>
  part(plate(outline, thickness).translate(0, y, 0), color, {}, glow)

/** A long thin member from one point to another, pointed where it was torn off. */
function strut(from: Triple, to: Triple, thick: number, tip = 0) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
  const beam = hull([
    { z: 0, width: thick, up: thick / 2 }, { z: length * 0.7, width: thick * 0.8, up: thick * 0.4 },
    { z: length, width: thick * tip, up: thick * tip },
  ])
  return beam.lookAt(new Vector3(...to).sub(new Vector3(...from))).translate(...from)
}

/** A length of fuselage lying along x, from stations of [x, width, height]. */
const shell = (stations: [x: number, width: number, up: number][], color: number) =>
  part(hull(stations.map(([z, width, up]) => ({ z, width, up, down: up / 2 }))).rotateY(Math.PI / 2), color, {}, 0.05)

/** A long torn length of a wrecked ship, lying across the way: two broken hull sections, bare ribs between them. */
function wreck(): Model {
  return {
    geometry: assemble([
      // Two stringers hold it together, so it reads as one bar however broken.
      part(strut([-0.4, 0, -0.08], [0.45, 0.02, -0.06], 0.07, 1), mid, {}, 0.05),
      part(strut([-0.4, 0, 0.08], [0.45, -0.01, 0.07], 0.07, 1), pale, {}, 0.05),
      // The fore section, drawn to its old nose, and the stern, sheared off.
      shell([[-0.99, 0, 0], [-0.7, 0.26, 0.11], [-0.42, 0.34, 0.15], [-0.24, 0.3, 0.13]], mid),
      shell([[0.22, 0.24, 0.1], [0.4, 0.34, 0.14], [0.82, 0.28, 0.11], [0.9, 0.18, 0.07]], mid),
      // Torn skin hanging off the breaks.
      slab([[-0.3, -0.16], [-0.08, -0.12], [-0.22, -0.07], [-0.15, 0.01], [-0.3, 0.02]], 0.08, 0.04, pale),
      slab([[-0.27, 0.05], [-0.13, 0.16], [-0.4, 0.15]], 0.07, 0.04, deep),
      slab([[0.26, -0.12], [0.1, -0.02], [0.24, 0], [0.04, 0.11], [0.3, 0.13]], 0.07, 0.04, pale),
      // Loose plates lifting from the hull, and the dead bridge.
      slab([[-0.74, -0.13], [-0.45, -0.17], [-0.5, -0.06], [-0.69, -0.04]], 0.15, 0.03, pale, 0.08),
      slab([[-0.62, -0.02], [-0.44, -0.04], [-0.36, 0.04], [-0.56, 0.04]], 0.17, 0.02, deep),
      slab([[0.46, 0.04], [0.78, 0.03], [0.71, 0.15], [0.5, 0.17]], 0.14, 0.03, pale, 0.08),
      slab([[0.45, -0.09], [0.74, -0.1], [0.72, -0.05], [0.47, -0.04]], 0.16, 0.02, deep),
      // A broken tail fin.
      slab([[0.74, -0.05], [1.04, -0.2], [0.98, -0.07], [1.06, -0.03], [0.88, 0.04]], 0.07, 0.04, pale),
      part(strut([0.85, 0, 0.05], [1.05, 0.02, 0.14], 0.06), mid),
      part(strut([-0.62, 0.1, 0.04], [-0.9, 0.2, 0.17], 0.035), pale),
      // The bare ribs, arching over the gap.
      ...[[-0.2, 0.19, 0.02], [-0.04, 0.16, -0.05], [0.12, 0.2, 0.04]].flatMap(([x, reach, lean]) =>
        [-1, 1].flatMap((side) => [
          part(strut([x, 0, side * 0.06], [x + lean, 0.15, side * reach * 0.7], 0.055, 0.8), pale, {}, 0.08),
          part(strut([x + lean, 0.15, side * reach * 0.7], [x + lean * 3, 0.14, side * reach * 1.15], 0.045), pale, {}, 0.08),
        ])),
      // The last lamps.
      ...[[-0.7, 0.14, 0.05], [-0.3, 0.14, 0.02], [0.66, 0.15, 0.01]].map(([x, y, z]) =>
        part(boulder(0.022).translate(x, y, z), palette.rim, {}, 1)),
    ]),
    gait: 'hover',
    lights: [{ at: [-0.7, 0.16, 0.05], size: 0.22, color: palette.flame }, { at: [0.66, 0.17, 0.01], size: 0.16, color: palette.flame }],
  }
}

export const rockModels: Record<ObstacleKind, () => Model> = {
  asteroid: () => ({
    geometry: assemble(stone(
      [asteroid.width * 0.56, asteroid.width * 0.43, asteroid.length * 0.56],
      [[1, 0.5, 0.2, 0.72], [-0.6, 0.8, 0.5, 0.74], [-0.2, 0.5, -1, 0.7], [-1, -0.2, -0.3, 0.76], [0.3, -0.6, 0.8, 0.74],
        [0.4, -0.9, -0.4, 0.7], [0.2, 0.6, 1, 0.84]],
      [[0.1, 1, -0.05, 0.86], [0.85, -0.1, 0.55, 0.88], [-0.75, 0.3, -0.65, 0.9], [-0.3, -0.8, 0.4, 0.85]],
    )),
    gait: 'hover',
  }),
  fragment: () => ({
    geometry: assemble(stone(
      [fragment.width * 0.7, fragment.width * 0.5, fragment.length * 0.9],
      [[1, 0.6, 0.45, 0.42], [-1, 0.5, 0.35, 0.5], [0.15, 1, -0.3, 0.45], [0.2, -1, 0, 0.5], [-0.3, 0.1, -1, 0.62]],
      [], 2,
    )),
    gait: 'hover',
  }),
  hulk: wreck,
}
