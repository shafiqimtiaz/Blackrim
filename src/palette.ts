import { type EnemyKind, isBoss } from './enemies.ts'
import { type Behaviour, tuning } from './tuning.ts'
import type { WorldKind } from './worlds.ts'

// Colour tells you behaviour, in painted tin. Red comes straight, magenta hunts you, blue shoots, green weaves,
// gold drops coins, violet drops a weapon. Teal is always you.
export const behaviourColor: Record<Behaviour, number> = {
  straight: 0xe2483a,
  hunts: 0xbf2a80,
  shoots: 0x335fc0,
  weaves: 0x3f9645,
  coins: 0xf0b020,
  weapon: 0x7648c6,
}

export const palette = {
  player: 0x127f89,
  playerPale: 0x7cc4c0,
  playerDeep: 0x0c5660,
  cream: 0xfff6e3,
  bone: 0xe6d8bd,
  brass: 0xc49a48,
  ink: 0x23303a,
  ice: 0x58b7e8,
  darkness: 0x120f1c,
  darknessBack: 0x342b4a,
  ember: 0xd9843c,
  steel: 0x9a958a,
  // The two obstacles: walnut and beech.
  wood: 0x8a6a50,
  woodPale: 0xa88a6c,
}

type Room = {
  /** The floor, its second material (rug, path, spill, tile) and its seams. All close in lightness. */
  floor: number
  second: number
  seam: number
  /** Where a window or lamp falls on the floor. */
  light: number
  /** The night beyond, the lamp or moon, and the light thrown back up by the floor. */
  fog: number
  sun: number
  bounce: number
  /** Where the sun stands, seen from the player. */
  sunFrom: [x: number, y: number, z: number]
  mote: number
  /** What lies about, from pale to deep. */
  props: [pale: number, soft: number, mid: number, deep: number]
}

/** It is night in every room, but floors stay pale to mid so shots, toys and the dark all show. */
export const rooms: Record<WorldKind, Room> = {
  bedroom: {
    floor: 0xbcb1b6, second: 0xa7aac2, seam: 0xaa9fa5, light: 0xd9dfee, fog: 0x6d7092, sun: 0xdfe6ff,
    bounce: 0xb9b4c8, sunFrom: [-3.5, 6, -1], mote: 0xeef2ff, props: [0xe9e3d8, 0xc9aeb4, 0x8f93ab, 0x6f6a80],
  },
  kitchen: {
    floor: 0xd8d0bd, second: 0xcdc4b0, seam: 0xc3beb2, light: 0xf6e9c8, fog: 0x8c7a6c, sun: 0xffe9c4,
    bounce: 0xd2c2a8, sunFrom: [1.5, 7, -2], mote: 0xfffaee, props: [0xf4efe2, 0xc6d0d2, 0xa3a9ac, 0x7d7f86],
  },
  bathroom: {
    floor: 0xb9d3d2, second: 0xa8c6ca, seam: 0xd0e2df, light: 0xdcf0ea, fog: 0x5f7f8c, sun: 0xe9fbff,
    bounce: 0xaecbcc, sunFrom: [2.5, 7, 1], mote: 0xffffff, props: [0xf1f3ee, 0xd9c7c4, 0x93aab0, 0x6b6e7c],
  },
  garden: {
    floor: 0xa3b595, second: 0xb6a991, seam: 0x90a384, light: 0xc5d6c2, fog: 0x3f5560, sun: 0xeaf1ff,
    bounce: 0x8fa08c, sunFrom: [-2, 6.5, 2], mote: 0xf2dbe0, props: [0xd5ddc9, 0x94a58b, 0x78897a, 0x9c7764],
  },
  attic: {
    floor: 0xbca893, second: 0xb29e8a, seam: 0xa8937f, light: 0xdbceb8, fog: 0x55463f, sun: 0xffe4bd,
    bounce: 0xa38f7c, sunFrom: [-3.2, 7, 1.6], mote: 0xfff0d2, props: [0xd8cdb8, 0xb5a58c, 0xa38d79, 0x7d6a5d],
  },
  workshop: {
    floor: 0x99adc0, second: 0x90a5b9, seam: 0xaec1d3, light: 0xd6cfb4, fog: 0x3d4a62, sun: 0xfbf3ea,
    bounce: 0x97a9bd, sunFrom: [3.5, 6, -0.5], mote: 0xf3e6c4, props: [0xd5d9da, 0xbfae85, 0x9b8a67, 0x74706e],
  },
}

export const enemyColor = (kind: EnemyKind) =>
  behaviourColor[isBoss(kind) ? 'hunts' : tuning.enemies[kind].behaviour]
