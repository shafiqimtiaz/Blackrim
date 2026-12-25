import type { BossKind } from '../bosses.ts'
import type { Model } from './model.ts'
import { raiderModels } from './raiders.ts'
import { titanModels } from './titans.ts'

export const bossModels: Record<BossKind, () => Model> = { ...raiderModels, ...titanModels }
