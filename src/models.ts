import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute,
  IcosahedronGeometry, OctahedronGeometry, TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { BulletKind } from './arsenal.ts'
import { type BossKind, bossKinds, type EnemyKind, enemyStats, isBoss } from './enemies.ts'
import type { CharacterKind } from './lobby.ts'
import { tuning } from './tuning.ts'

// Colour tells you behaviour. Coral comes straight, magenta hunts you, blue shoots, green weaves,
// gold drops coins, violet drops a weapon.
export const palette = {
  light: 0xfffdf6,
  line: 0x14808a,
  player: 0x14808a,
  playerTrim: 0x7cc4c0,
  key: 0x5b6670,
  ink: 0x23303a,
  darkness: 0x15121f,
  darknessBack: 0x3a3150,
  ember: 0x7a5fa8,
  straight: 0xf0603f,
  hunts: 0xc2268a,
  shoots: 0x3b62c4,
  weaves: 0x4f9e3a,
  obstacle: 0x9a958a,
  coins: 0xf0b429,
  weapon: 0x7a4fd0,
  ice: 0x58b7e8,
}

export const enemyColor: Record<EnemyKind, number> = {
  basic: palette.straight,
  vehicle: palette.straight,
  homing: palette.hunts,
  soldier: palette.shoots,
  turret: palette.shoots,
  zigzag: palette.weaves,
  coinCarrier: palette.coins,
  weaponCarrier: palette.weapon,
  ...(Object.fromEntries(bossKinds.map((kind) => [kind, palette.hunts])) as Record<BossKind, number>),
}

export const bulletColor: Record<BulletKind, number> = {
  gun: palette.ink,
  homing: palette.ink,
  rocket: palette.ink,
  ice: palette.ice,
  beam: palette.line,
  missile: palette.ink,
  mine: palette.ink,
}

export const box = (width: number, height: number, length: number) => new BoxGeometry(width, height, length)

/** One flat-shaded, single-colour piece of a model. */
export function part(geometry: BufferGeometry, color: number, x = 0, y = 0, z = 0) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  flat.computeVertexNormals()
  flat.translate(x, y, z)
  const { r, g, b } = new Color(color)
  const count = flat.getAttribute('position').count
  flat.setAttribute(
    'color',
    new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3),
  )
  return flat
}

const { ink } = palette
const spike = (size: number, height: number) => new ConeGeometry(size, height, 4)

const coin = () => new CylinderGeometry(0.13, 0.13, 0.05, 8)

// Models face +z, towards the player.
export function enemyModel(kind: EnemyKind): BufferGeometry {
  const color = enemyColor[kind]
  const { width, length } = enemyStats[kind]
  if (isBoss(kind)) return bossModel(kind, width, length)
  switch (kind) {
    case 'basic':
      return mergeGeometries([
        part(box(width * 0.9, 0.24, length * 0.8), color, 0, 0.18, 0),
        part(spike(0.06, 0.16), ink, -0.12, 0.36, 0.04),
        part(spike(0.06, 0.16), ink, 0.12, 0.36, 0.04),
        part(box(0.24, 0.05, 0.03), ink, 0, 0.22, length * 0.41),
      ])
    case 'homing':
      return mergeGeometries([
        part(spike(width * 0.62, length * 1.2).rotateX(Math.PI / 2), color, 0, 0.24, 0),
        part(box(width * 1.1, 0.06, 0.12), color, 0, 0.2, -length * 0.35),
        part(new OctahedronGeometry(0.09), ink, 0, 0.42, -0.04),
      ])
    case 'vehicle':
      return mergeGeometries([
        part(box(width * 0.86, 0.26, length), color, 0, 0.26, 0),
        part(box(width * 0.66, 0.18, length * 0.4), ink, 0, 0.46, -0.06),
        ...[-1, 1].flatMap((side) =>
          [-0.3, 0.3].map((end) => part(box(0.1, 0.2, 0.22), ink, side * width * 0.46, 0.12, end * length)),
        ),
      ])
    case 'soldier':
      return mergeGeometries([
        part(box(width * 0.85, 0.3, width * 0.55), color, 0, 0.22, 0),
        part(new IcosahedronGeometry(0.11), ink, 0, 0.45, 0),
        part(box(0.07, 0.07, 0.34), ink, width * 0.36, 0.26, 0.16),
      ])
    case 'turret':
      return mergeGeometries([
        part(new CylinderGeometry(width * 0.5, width * 0.6, 0.2, 6), ink, 0, 0.1, 0),
        part(new CylinderGeometry(width * 0.3, width * 0.4, 0.22, 6), color, 0, 0.3, 0),
        part(box(0.12, 0.12, width * 0.8), color, 0, 0.32, width * 0.35),
      ])
    case 'coinCarrier':
      return mergeGeometries([
        part(box(width * 0.85, 0.26, length * 0.8), color, 0, 0.2, 0),
        part(coin(), color, 0, 0.4, 0),
        part(box(0.22, 0.05, 0.03), ink, 0, 0.24, length * 0.41),
      ])
    case 'weaponCarrier':
      return mergeGeometries([
        part(box(width * 0.85, 0.24, length * 0.8), color, 0, 0.18, 0),
        part(box(0.26, 0.18, 0.26), palette.playerTrim, 0, 0.4, -0.02),
        part(box(0.26, 0.05, 0.03), ink, 0, 0.22, length * 0.41),
      ])
    case 'zigzag':
      return mergeGeometries([
        part(new OctahedronGeometry(width * 0.55), color, 0, 0.22, 0),
        part(box(width * 1.1, 0.04, 0.08), ink, 0, 0.24, 0),
      ])
  }
}

function bossModel(kind: BossKind, width: number, length: number) {
  const color = palette.hunts
  const eyes = (y: number, z: number) =>
    [-0.22, 0.22].map((x) => part(box(width * 0.16, 0.12, 0.06), palette.light, x * width, y, z))
  switch (kind) {
    case 'hauler':
      return mergeGeometries([
        part(box(width * 0.9, 0.5, length * 0.6), color, 0, 0.4, -length * 0.18),
        part(box(width * 0.7, 0.36, length * 0.3), ink, 0, 0.32, length * 0.3),
        ...eyes(0.36, length * 0.46),
        ...[-0.3, 0, 0.3].map((x) => part(box(0.12, 0.12, 0.3), ink, x * width, 0.5, -length * 0.5)),
      ])
    case 'colossus':
      return mergeGeometries([
        part(new IcosahedronGeometry(width * 0.5).scale(1, 0.7, 1), color, 0, 0.5, 0),
        ...eyes(0.6, length * 0.44),
        ...[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => part(box(0.4, 0.3, 0.4), ink, x * width * 0.38, 0.15, z * length * 0.38)),
        ),
      ])
    case 'lurcher':
      return mergeGeometries([
        part(box(width * 0.8, 0.5, length * 0.7), color, 0, 0.45, 0),
        part(box(width, 0.2, 0.24), ink, 0, 0.12, length * 0.36),
        part(box(width, 0.2, 0.24), ink, 0, 0.12, -length * 0.36),
        ...eyes(0.5, length * 0.37),
      ])
    case 'pacer':
      return mergeGeometries([
        part(new CylinderGeometry(width * 0.4, width * 0.55, 0.5, 6).rotateY(Math.PI / 6), color, 0, 0.4, 0),
        ...eyes(0.4, length * 0.35),
        part(spike(0.16, 0.5), ink, 0, 0.85, 0),
      ])
    case 'sprinter':
      return mergeGeometries([
        part(spike(width * 0.55, length).rotateX(Math.PI / 2), color, 0, 0.35, 0),
        part(box(width, 0.08, 0.3), ink, 0, 0.35, -length * 0.3),
        part(box(0.08, 0.3, 0.3), ink, 0, 0.6, -length * 0.35),
      ])
  }
}

/** Everyone is the player's colour, so only the shape changes. They face -z, up the screen. */
function characterModel(kind: CharacterKind): BufferGeometry {
  const { width, length } = tuning.player
  const { player: main, playerTrim: trim } = palette
  const front = -length / 2
  const eyes = (y: number, z: number) => [-0.06, 0.06].map((x) => part(box(0.05, 0.06, 0.02), ink, x, y, z))
  switch (kind) {
    case 'sprocket':
      return mergeGeometries([
        part(box(width * 0.8, 0.2, length * 0.62), main, 0, 0.2, 0.05),
        part(box(width * 0.66, 0.18, length * 0.34), trim, 0, 0.25, -length * 0.33),
        ...eyes(0.29, front),
      ])
    case 'dart':
      return mergeGeometries([
        part(spike(width * 0.7, length).rotateX(-Math.PI / 2).scale(1, 0.3, 1), main, 0, 0.2, 0),
        part(box(0.04, 0.16, length * 0.7), trim, 0, 0.26, 0.08),
        ...eyes(0.28, front * 0.2),
      ])
    case 'kettle':
      return mergeGeometries([
        part(new CylinderGeometry(width * 0.4, width * 0.5, 0.28, 8), main, 0, 0.24, 0.06),
        part(new CylinderGeometry(width * 0.2, width * 0.3, 0.07, 8), trim, 0, 0.41, 0.06),
        part(spike(0.09, 0.26).rotateX(-Math.PI / 3), trim, 0, 0.3, -0.2),
        ...eyes(0.36, -0.12),
      ])
    case 'globe':
      return mergeGeometries([
        part(box(width * 0.85, 0.14, length * 0.6), main, 0, 0.13, 0.03),
        part(new IcosahedronGeometry(width * 0.48, 1), trim, 0, 0.32, 0.03),
        ...eyes(0.36, -0.16),
      ])
    case 'top':
      return mergeGeometries([
        part(new CylinderGeometry(width * 0.5, 0.05, 0.22, 8), main, 0, 0.2, 0.02),
        part(new CylinderGeometry(width * 0.52, width * 0.52, 0.06, 8), trim, 0, 0.32, 0.02),
        ...eyes(0.36, -0.12),
      ])
    case 'lantern':
      return mergeGeometries([
        part(box(width * 0.7, 0.08, width * 0.7), main, 0, 0.12, 0),
        part(box(width * 0.5, 0.2, width * 0.5), trim, 0, 0.25, 0),
        part(spike(width * 0.52, 0.16).rotateY(Math.PI / 4), main, 0, 0.42, 0),
        ...eyes(0.27, -width * 0.26),
      ])
  }
}

export const characterModels = Object.fromEntries(
  (Object.keys(tuning.characters) as CharacterKind[]).map((kind) => [kind, characterModel(kind)]),
) as Record<CharacterKind, BufferGeometry>

export function playerParts() {
  const loop = () => new TorusGeometry(0.07, 0.022, 4, 8).rotateX(Math.PI / 2)
  return {
    key: mergeGeometries([
      part(box(0.04, 0.16, 0.04), palette.key),
      part(loop(), palette.key, -0.08, 0.09, 0),
      part(loop(), palette.key, 0.08, 0.09, 0),
    ]),
    foot: part(box(0.12, 0.08, 0.2), ink, 0, 0.04, 0),
  }
}

export const obstacleModels = {
  rock: part(new IcosahedronGeometry(0.5).scale(1.15, 1, 1.1), palette.obstacle, 0, 0.2, 0),
  wall: part(box(1, 0.5, 1), palette.obstacle, 0, 0.25, 0),
}

export const pickupColor = {
  coin: palette.coins,
  weapon: palette.weapon,
  shield: palette.player,
  bomb: palette.ink,
}

export const pickupModels = {
  coin: part(coin().rotateX(Math.PI / 2), palette.coins, 0, 0.2, 0),
  weapon: mergeGeometries([
    part(box(0.32, 0.26, 0.32), palette.weapon, 0, 0.2, 0),
    part(box(0.1, 0.28, 0.34), palette.playerTrim, 0, 0.2, 0),
    part(box(0.34, 0.28, 0.1), palette.playerTrim, 0, 0.2, 0),
  ]),
  shield: mergeGeometries([
    part(new TorusGeometry(0.17, 0.045, 4, 10), palette.player, 0, 0.24, 0),
    part(new OctahedronGeometry(0.1), palette.playerTrim, 0, 0.24, 0),
  ]),
  bomb: mergeGeometries([
    part(new IcosahedronGeometry(0.18), palette.ink, 0, 0.22, 0),
    part(box(0.06, 0.12, 0.06), palette.coins, 0, 0.42, 0),
  ]),
}

export const padModels = {
  weapon: pickupModels.weapon,
  gift: mergeGeometries([0, 1, 2].map((i) => part(coin(), palette.coins, 0, 0.08 + i * 0.09, 0))),
  pod: mergeGeometries([
    part(new CylinderGeometry(0.19, 0.19, 0.16, 8), palette.player, 0, 0.12, 0),
    part(new IcosahedronGeometry(0.19, 1), palette.light, 0, 0.26, 0),
  ]),
  ...characterModels,
}

export function bulletModel(kind: BulletKind) {
  const { width, length } = tuning.bullets[kind]
  const color = bulletColor[kind]
  if (kind === 'mine') {
    return mergeGeometries([
      part(new CylinderGeometry(width * 0.5, width * 0.6, 0.12, 6), color, 0, -0.14, 0),
      part(box(0.07, 0.06, 0.07), palette.playerTrim, 0, -0.05, 0),
    ])
  }
  if (kind === 'rocket' || kind === 'missile') {
    return mergeGeometries([
      part(box(width, width, length * 0.7), color, 0, 0, -length * 0.1),
      part(spike(width * 0.7, length * 0.4).rotateX(Math.PI / 2), palette.playerTrim, 0, 0, length * 0.42),
    ])
  }
  return part(box(width, width, length), color)
}

export const guardModel = part(new IcosahedronGeometry(tuning.guard.width * 0.6), palette.player, 0, 0.24, 0)
export const helperModel = mergeGeometries([
  part(box(tuning.helper.width, 0.18, tuning.helper.length), palette.player, 0, 0.18, 0),
  part(box(tuning.helper.width * 0.7, 0.12, 0.1), palette.playerTrim, 0, 0.24, -tuning.helper.length * 0.5),
])
