import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute,
  IcosahedronGeometry, OctahedronGeometry, TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { EnemyKind } from './enemies.ts'
import { tuning } from './tuning.ts'

// Colour tells you behaviour. Coral comes straight, magenta hunts you, blue shoots, green weaves.
export const palette = {
  floor: 0xe8e4db,
  mark: 0xcbc5b8,
  line: 0x14808a,
  player: 0x14808a,
  playerTrim: 0x7cc4c0,
  key: 0x5b6670,
  ink: 0x23303a,
  darkness: 0x15121f,
  straight: 0xf0603f,
  hunts: 0xc2268a,
  shoots: 0x3b62c4,
  weaves: 0x4f9e3a,
  obstacle: 0x9a958a,
}

export const enemyColor: Record<EnemyKind, number> = {
  basic: palette.straight,
  vehicle: palette.straight,
  homing: palette.hunts,
  soldier: palette.shoots,
  turret: palette.shoots,
  zigzag: palette.weaves,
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

// Models face +z, towards the player.
export function enemyModel(kind: EnemyKind): BufferGeometry {
  const color = enemyColor[kind]
  const { width, length } = tuning.enemies[kind]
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
    case 'zigzag':
      return mergeGeometries([
        part(new OctahedronGeometry(width * 0.55), color, 0, 0.22, 0),
        part(box(width * 1.1, 0.04, 0.08), ink, 0, 0.24, 0),
      ])
  }
}

export function playerModel() {
  const { width, length } = tuning.player
  const loop = () => new TorusGeometry(0.07, 0.022, 4, 8).rotateX(Math.PI / 2)
  return {
    body: mergeGeometries([
      part(box(width * 0.8, 0.2, length * 0.62), palette.player, 0, 0.2, 0.05),
      part(box(width * 0.66, 0.18, length * 0.34), palette.playerTrim, 0, 0.25, -length * 0.33),
      part(box(0.05, 0.06, 0.02), ink, -0.06, 0.29, -length * 0.5),
      part(box(0.05, 0.06, 0.02), ink, 0.06, 0.29, -length * 0.5),
    ]),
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
