import type { CharacterKind } from '../lobby.ts'
import { cruiserModels } from './cruisers.ts'
import { fighterModels } from './fighters.ts'
import type { Model } from './model.ts'

export const shipModels: Record<CharacterKind, () => Model> = { ...fighterModels, ...cruiserModels }
