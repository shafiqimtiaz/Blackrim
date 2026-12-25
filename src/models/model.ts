import type { BufferGeometry } from 'three'

/** How the whole body carries itself, on top of its moving parts. */
export type Gait = 'walk' | 'hop' | 'fly' | 'swim' | 'roll'

export type Model = {
  geometry: BufferGeometry
  gait: Gait
  /** How far off the floor it is drawn. Its hitbox stays on the floor. */
  altitude: number
}
