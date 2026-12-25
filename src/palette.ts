import { type EnemyKind, isBoss } from './enemies.ts'
import { type Behaviour, tuning } from './tuning.ts'
import type { WorldKind } from './worlds.ts'

// Everything flies through the dark, so a body shows by its lit facets and says what it does by what glows on it.
// Red comes straight, cyan hunts you, magenta shoots, green weaves, gold drops coins. Orange is yours: your fins and
// engines, and the pods that bring you weapons.
export const behaviourColor: Record<Behaviour, number> = {
  straight: 0xff3b55,
  hunts: 0x5ff3ff,
  shoots: 0xff5fd8,
  weaves: 0x6dff8a,
  coins: 0xffd24a,
  weapon: 0xff8038,
}

export const palette = {
  /** The player's ships, from lit to shaded, with dark glass and one accent. */
  white: 0xf4f6fb,
  silver: 0xc4cbdc,
  glass: 0x14161f,
  accent: 0xff8038,
  /** Your shots. */
  needle: 0xfff3e4,
  /** Enemy hulls, from pale to dark. */
  bone: 0xd9deea,
  iron: 0x4a5268,
  slate: 0x3f4d66,
  night: 0x27303f,
  // Dark hulls that lean towards the colour of what they do.
  teal: 0x2f6f8c,
  moss: 0x35704f,
  plum: 0x6a4580,
  /** Red crystal in its shade, and the dark plates round it. */
  garnet: 0x9b1d38,
  umber: 0x39222f,
  ice: 0xc9f1ff,
  rock: 0x45434f,
  /** The burning gas round the hole, from its rim outwards. */
  rim: 0xffdba0,
  flame: 0xff7324,
}

type Region = {
  /** Shown as it is entered. */
  name: string
  /** The dark itself, and the lines of the grid. */
  void: number
  grid: number
  /** Two tints of the gas far below. */
  gas: [number, number]
  /** Light from above and thrown back from below. The hole's own light is the same everywhere. */
  sky: number
  under: number
}

/** Regions differ in their dark, their gas and what drifts far below. All stay near black, so every threat shows. */
export const regions: Record<WorldKind, Region> = {
  drift: { name: 'The Drift', void: 0x05060c, grid: 0x5868a4, gas: [0x101836, 0x0a0e22], sky: 0xcfd8ff, under: 0x3a1408 },
  belt: { name: 'Shatter Belt', void: 0x0a0806, grid: 0x8c6c48, gas: [0x2c1c0e, 0x1a1410], sky: 0xffe6cc, under: 0x3a1408 },
  nebula: { name: 'Veil Nebula', void: 0x090512, grid: 0x7c58b8, gas: [0x2e1250, 0x072a38], sky: 0xe2d2ff, under: 0x3a1430 },
  graveyard: { name: 'Ship Graveyard', void: 0x040a0a, grid: 0x447c78, gas: [0x0a2a28, 0x081a20], sky: 0xccf0ee, under: 0x2e1a0c },
  hive: { name: 'The Hive', void: 0x0c0409, grid: 0x9c3e6c, gas: [0x380a26, 0x20061a], sky: 0xffd6e6, under: 0x3a0c1c },
  rim: { name: 'Last Light', void: 0x0d0603, grid: 0xb45e28, gas: [0x3e1804, 0x280a02], sky: 0xffe2c4, under: 0x5a2008 },
}

export const enemyColor = (kind: EnemyKind) =>
  behaviourColor[isBoss(kind) ? 'hunts' : tuning.enemies[kind].behaviour]
