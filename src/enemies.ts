import { type BossKind, type BossPhase, bossKinds, moveBoss } from './bosses.ts'
import { turnTowards } from './steer.ts'
import { tuning } from './tuning.ts'
import type { Point, World } from './world.ts'

export type CrowdKind = keyof typeof tuning.enemies
export type EnemyKind = CrowdKind | BossKind
export const crowdKinds = Object.keys(tuning.enemies) as CrowdKind[]
export const enemyKinds: EnemyKind[] = [...crowdKinds, ...bossKinds]
export const enemyStats: Record<EnemyKind, { width: number; length: number; hits: number; points: number }> = {
  ...tuning.enemies,
  ...tuning.bosses,
}
export const isBoss = (kind: EnemyKind): kind is BossKind => kind in tuning.bosses
export type Enemy = Point & {
  kind: EnemyKind
  /** Unit heading. */
  dx: number
  dz: number
  speedX: number
  hits: number
  fullHits: number
  /** Travel since it arrived. */
  age: number
  untilShot: number
  tint: number
  /** Travel left standing still. */
  frozen: number
  coins: number
  /** Which herd it came with, and its place in it. */
  pack: number
  slot: number
  /** Speed left from being shoved. */
  pushX: number
  pushZ: number
  /** Already counted as a near miss. */
  close: boolean
  /** What a boss is doing. */
  phase: BossPhase
  /** How close the attack is, from 0 to 1. */
  windup: number
}

export function moveEnemy(world: World, enemy: Enemy, travel: number) {
  const { player } = world
  enemy.tint -= travel
  enemy.frozen -= travel
  enemy.x += enemy.pushX * travel
  enemy.z += enemy.pushZ * travel
  const fade = Math.exp(-tuning.pushFade * travel)
  enemy.pushX *= fade
  enemy.pushZ *= fade
  if (enemy.frozen > 0) return
  enemy.age += travel
  if (isBoss(enemy.kind)) return moveBoss(world, enemy, enemy.kind, travel)
  const { behaviour } = tuning.enemies[enemy.kind]
  if (behaviour === 'hunts') {
    turnTowards(enemy, player.x - enemy.x, player.z - enemy.z, tuning.homingTurn * travel)
  }
  enemy.x += enemy.dx * enemy.speedX * travel
  enemy.z += enemy.dz * enemy.speedX * travel
  if (behaviour === 'weaves') {
    const { across, perCell } = tuning.zigzag
    enemy.x += across * (Math.sin(enemy.age * perCell) - Math.sin((enemy.age - travel) * perCell))
  }
  if (enemy.kind === 'helicopter') streamSideways(world, enemy, travel)
  else if (behaviour === 'shoots') shootAtPlayer(world, enemy, travel)
}

function shootAtPlayer(world: World, enemy: Enemy, travel: number) {
  enemy.untilShot -= travel
  const x = world.player.x - enemy.x
  const z = world.player.z - enemy.z
  if (enemy.untilShot > 0 || z < 0) return
  enemy.untilShot = tuning.aimedShot.every
  const speed = tuning.aimedShot.speedX / Math.hypot(x, z)
  world.shoot(enemy, x * speed, z * speed)
}

function streamSideways(world: World, enemy: Enemy, travel: number) {
  const { every, speedX, burst, rest } = tuning.sideStream
  enemy.untilShot -= travel
  if (enemy.untilShot > 0 || enemy.age % (burst + rest) > burst) return
  enemy.untilShot = every
  world.shoot(enemy, speedX * enemy.dx, 0)
}
