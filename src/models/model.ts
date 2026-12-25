import type { BufferGeometry } from 'three'
import type { Triple } from '../rig.ts'

/** Bodies fly level and steady, but tumblers roll about their own nose, and swimmers, being alive, wag. */
export type Gait = 'tumble' | 'swim'

/** A soft halo in the model's own space: engines, eyes, cores. */
export type Light = { at: Triple; size: number; color: number }

export type Model = { geometry: BufferGeometry; gait?: Gait; lights?: Light[] }

/** Everything flies this high over the grid. */
export const FLIGHT = 0.25
