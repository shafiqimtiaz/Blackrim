import type { BufferGeometry } from 'three'
import type { Triple } from '../rig.ts'

/**
 * How the whole body carries itself, on top of its moving parts. Gliders bob and rock, tumblers roll about their
 * own nose, swimmers wag, and whatever hovers stays level.
 */
export type Gait = 'glide' | 'tumble' | 'swim' | 'hover'

/** A soft halo in the model's own space: engines, eyes, cores. */
export type Light = { at: Triple; size: number; color: number }

export type Model = { geometry: BufferGeometry; gait: Gait; lights?: Light[] }

/** Everything flies this high over the grid. */
export const FLIGHT = 0.25
