import type { BufferGeometry } from 'three'
import type { Triple } from '../rig.ts'

/** A soft halo in the model's own space: engines, eyes, cores. */
export type Light = { at: Triple; size: number; color: number }

/** Everything flies level and steady, unless it tumbles about its own nose. */
export type Model = { geometry: BufferGeometry; tumbles?: boolean; lights?: Light[] }

/** Everything flies this high over the grid. */
export const FLIGHT = 0.25
