import type { Pad } from '../lobby.ts'
import { behaviourColor, palette } from '../palette.ts'
import { assemble, ball, band, gem, part } from '../shape.ts'
import type { Pickup } from '../world.ts'
import type { Model } from './model.ts'

const { accent, white, ice } = palette
const { coins, straight } = behaviourColor

/** Stands in until each has its own shape. */
const token = (color: number, size = 0.13) => (): Model => ({
  geometry: assemble([part(gem(size), color, {}, 0.6), part(band(size * 1.5, 0.012), white, {}, 0.5)]),
  gait: 'hover',
  lights: [{ at: [0, 0, 0], size: size * 5, color }],
})

export const pickupModels: Record<Pickup['kind'], () => Model> = {
  coin: token(coins, 0.08), weapon: token(accent), shield: token(ice), bomb: token(straight), hourglass: token(white),
}

/** What waits at a pad in the start area. The ships wait at theirs in person. */
export const padModels: Record<'weapon' | 'gift' | 'pod' | 'hard', () => Model> = {
  weapon: token(accent), gift: token(coins), pod: token(white, 0.18), hard: token(straight, 0.18),
}
export type StandingPad = keyof typeof padModels
export const stands = (kind: Pad['kind']): kind is StandingPad => kind in padModels

export const guardModel = (): Model => ({
  geometry: assemble([part(ball(0.1), accent, {}, 0.7)]), gait: 'hover', lights: [{ at: [0, 0, 0], size: 0.4, color: accent }],
})
export const helperModel = (): Model => ({
  geometry: assemble([part(gem(0.12), white, {}, 0.1)]), gait: 'hover', lights: [{ at: [0, 0, -0.12], size: 0.3, color: accent }],
})
