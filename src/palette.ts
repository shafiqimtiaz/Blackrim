import { type EnemyKind, isBoss } from './enemies.ts'
import { type Behaviour, tuning } from './tuning.ts'

// Colour tells you behaviour. Coral comes straight, magenta hunts you, blue shoots, green weaves,
// gold drops coins, violet drops a weapon. Teal is always you.
export const behaviourColor: Record<Behaviour, number> = {
  straight: 0xf0603f,
  hunts: 0xc2268a,
  shoots: 0x3b62c4,
  weaves: 0x4f9e3a,
  coins: 0xf0b429,
  weapon: 0x7a4fd0,
}

export const palette = {
  player: 0x14808a,
  playerPale: 0x7cc4c0,
  playerDeep: 0x0c5660,
  cream: 0xfff6e3,
  bone: 0xe6d8bd,
  stone: 0x9a958a,
  brass: 0xc9973f,
  ink: 0x23303a,
  ice: 0x58b7e8,
  darkness: 0x15121f,
  darknessBack: 0x3a3150,
  ember: 0x7a5fa8,
}

export const enemyColor = (kind: EnemyKind) =>
  behaviourColor[isBoss(kind) ? 'hunts' : tuning.enemies[kind].behaviour]
