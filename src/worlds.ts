import { tuning } from './tuning.ts'

/** In the order a run goes through them. */
export const worldKinds = ['bedroom', 'kitchen', 'bathroom', 'garden', 'attic', 'workshop'] as const
export type WorldKind = (typeof worldKinds)[number]

/** Which stretch of the run a place is in, counting up without end. */
export const stretchAt = (z: number) => Math.floor(Math.max(0, -z) / tuning.worldEvery)

export const worldAt = (z: number): WorldKind => worldKinds[stretchAt(z) % worldKinds.length]
