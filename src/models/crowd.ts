import { type CrowdKind, crowdKinds } from '../enemies.ts'
import type { Model } from './model.ts'
import { standIn } from './stand-in.ts'

export const crowdModels = Object.fromEntries(crowdKinds.map((kind) => [kind, standIn(kind)])) as Record<
  CrowdKind,
  () => Model
>
