import type { CrowdKind } from '../enemies.ts'
import type { Model } from './model.ts'
import {
  chatterer, hopper, marble, moneybox, musicbox, parcel, popgun, pulltrain, soldier, speedboat,
} from './walkers.ts'
import { buggy, bulldozer, bumper, puncher, racer, steamroller, tank, truck } from './wheels.ts'
import { helicopter, kite, paperplane, pinwheel, stuntplane, whirligig } from './wings.ts'

export const crowdModels: Record<CrowdKind, () => Model> = {
  soldier, racer, puncher, pulltrain, steamroller, truck, paperplane, marble, speedboat, musicbox, buggy, bulldozer,
  popgun, hopper, pinwheel, kite, stuntplane, whirligig, helicopter, chatterer, bumper, tank, moneybox, parcel,
}
