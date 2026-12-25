import { type BufferGeometry, CylinderGeometry, TorusGeometry } from 'three'
import type { BulletKind } from '../arsenal.ts'
import type { Pad } from '../lobby.ts'
import { behaviourColor, palette } from '../palette.ts'
import { assemble, boulder, gem, loft, part, spike } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Pickup } from '../world.ts'

const { player, playerPale, playerDeep, cream, ink, ice } = palette

/** A long cut stone, pointed at both ends. */
const dart = (width: number, length: number, color: number) =>
  part(
    loft(5, [
      { at: [0, 0, -length / 2], width: 0, height: 0 },
      { at: [0, 0, length * 0.15], width, height: width },
      { at: [0, 0, length / 2], width: 0, height: 0 },
    ]),
    color,
  )

export const bulletColor: Record<BulletKind, number> = {
  gun: ink, homing: playerDeep, rocket: ink, ice, beam: player, missile: ink, mine: ink,
}

export const bulletModel = (kind: BulletKind): BufferGeometry => {
  const { width, length } = tuning.bullets[kind]
  return dart(width * 1.2, length * 1.2, bulletColor[kind])
}

const coin = () => new CylinderGeometry(0.13, 0.13, 0.05, 8)

export const pickupColor: Record<Pickup['kind'], number> = {
  coin: behaviourColor.coins, weapon: behaviourColor.weapon, shield: player, bomb: ink, hourglass: cream,
}
export const pickupModels: Record<Pickup['kind'], BufferGeometry> = {
  coin: part(coin().rotateX(Math.PI / 2).translate(0, 0.2, 0), pickupColor.coin),
  weapon: part(gem(0.2).translate(0, 0.22, 0), pickupColor.weapon),
  shield: part(new TorusGeometry(0.17, 0.045, 4, 7).translate(0, 0.24, 0), pickupColor.shield),
  bomb: part(boulder(0.18).translate(0, 0.22, 0), pickupColor.bomb),
  hourglass: assemble([
    part(spike(0.14, 0.2, 6).translate(0, 0.04, 0), player),
    part(spike(0.14, 0.2, 6).rotateX(Math.PI).translate(0, 0.42, 0), cream),
  ]),
}

/** What stands on a pad in the start area. The characters stand on theirs in person. */
export const padModels: Record<'weapon' | 'gift' | 'pod' | 'hard', BufferGeometry> = {
  weapon: pickupModels.weapon,
  gift: assemble([0, 1, 2].map((i) => part(coin().translate(0, 0.08 + i * 0.09, 0), pickupColor.coin))),
  pod: assemble([
    part(new CylinderGeometry(0.19, 0.19, 0.16, 7).translate(0, 0.12, 0), player),
    part(boulder(0.19, 1).translate(0, 0.26, 0), cream),
  ]),
  // A horned stake, for hard mode.
  hard: assemble([
    part(spike(0.2, 0.2, 5), ink),
    part(gem(0.14).translate(0, 0.33, 0), behaviourColor.straight),
    part(spike(0.055, 0.2).rotateZ(0.75).translate(-0.08, 0.36, 0), behaviourColor.straight),
    part(spike(0.055, 0.2).rotateZ(-0.75).translate(0.08, 0.36, 0), behaviourColor.straight),
  ]),
}
export type StandingPad = keyof typeof padModels
export const stands = (kind: Pad['kind']): kind is StandingPad => kind in padModels

export const guardModel = part(gem(tuning.guard.width * 0.65).translate(0, 0.24, 0), player)
export const helperModel = part(boulder(tuning.helper.width * 0.6).translate(0, 0.2, 0), playerPale)
export const shotModel = part(gem(tuning.shot.width * 0.75), behaviourColor.shoots)
