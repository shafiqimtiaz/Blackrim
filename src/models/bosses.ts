import { type BossKind, bossKinds } from '../bosses.ts'
import type { Model } from './model.ts'
import { standIn } from './stand-in.ts'

export const bossModels = Object.fromEntries(bossKinds.map((kind) => [kind, standIn(kind)])) as Record<
  BossKind,
  () => Model
>
