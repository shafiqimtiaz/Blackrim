import type { CrowdKind } from '../enemies.ts'
import { crystalModels } from './crystals.ts'
import { droneModels } from './drones.ts'
import { hunterModels } from './hunters.ts'
import type { Model } from './model.ts'

export const crowdModels: Record<CrowdKind, () => Model> = { ...crystalModels, ...hunterModels, ...droneModels }
