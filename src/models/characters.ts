import type { CharacterKind } from '../lobby.ts'
import { palette } from '../palette.ts'
import { assemble, loft, pair, part, plate } from '../shape.ts'
import type { Model } from './model.ts'

const { player, playerPale, playerDeep, cream, ink } = palette

// The camera looks almost straight down, so each animal must be told apart by its outline from above.

function hare(): Model {
  const leg = (side: -1 | 1, z: number, length: number, phase: number) =>
    part(
      loft(5, [
        { at: [side * 0.11, 0.05, z - length * 0.4], width: 0.07, height: 0.07 },
        { at: [side * 0.12, 0.05, z + length * 0.6], width: 0.09, height: 0.08 },
      ]),
      playerDeep,
      { joint: [side * 0.11, 0.16, z], turn: [0.9, 0, 0], phase, rate: 1.4 },
    )
  return {
    gait: 'hop',
    altitude: 0,
    geometry: assemble([
      part(
        loft(7, [
          { at: [0, 0.17, -0.27], width: 0.1, height: 0.12 },
          { at: [0, 0.2, -0.15], width: 0.29, height: 0.28 },
          { at: [0, 0.19, 0.02], width: 0.25, height: 0.24 },
          { at: [0, 0.2, 0.14], width: 0.14, height: 0.16 },
        ]),
        player,
      ),
      part(
        loft(6, [
          { at: [0, 0.27, 0.08], width: 0.12, height: 0.12 },
          { at: [0, 0.28, 0.17], width: 0.2, height: 0.18 },
          { at: [0, 0.25, 0.31], width: 0.07, height: 0.07 },
        ]),
        playerPale,
      ),
      ...pair((side) =>
        part(
          plate([[0, 0], [0.055, -0.14], [0.02, -0.33], [-0.045, -0.15]], 0.04)
            .rotateX(0.35).rotateY(side * -0.22).translate(side * 0.05, 0.36, 0.13),
          cream,
          { joint: [side * 0.05, 0.36, 0.13], turn: [0.25, 0, side * 0.1], rate: 1.4 },
        ),
      ),
      ...pair((side) =>
        part(loft(4, [
          { at: [side * 0.085, 0.3, 0.18], width: 0.04, height: 0.05 },
          { at: [side * 0.08, 0.3, 0.23], width: 0.03, height: 0.04 },
        ]), ink),
      ),
      part(loft(5, [
        { at: [0, 0.22, -0.36], width: 0.05, height: 0.05 },
        { at: [0, 0.22, -0.3], width: 0.13, height: 0.13 },
        { at: [0, 0.2, -0.24], width: 0.05, height: 0.05 },
      ]), cream),
      ...pair((side) => leg(side, -0.14, 0.22, 0)),
      ...pair((side) => leg(side, 0.1, 0.14, 0.5)),
    ]),
  }
}

export const characterModels: Record<CharacterKind, () => Model> = {
  hare,
  tortoise: hare, penguin: hare, hedgehog: hare, peacock: hare, bear: hare, mammoth: hare, narwhal: hare,
  octopus: hare, crab: hare, anteater: hare, stegosaur: hare, plesiosaur: hare, tyrannosaur: hare,
  pteranodon: hare, triceratops: hare,
}
