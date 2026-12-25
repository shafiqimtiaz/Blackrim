import { tuning } from './tuning.ts'
import type { Point, World } from './world.ts'

export type EnemyKind = keyof typeof tuning.enemies
export const enemyKinds = Object.keys(tuning.enemies) as EnemyKind[]
export type Enemy = Point & {
  kind: EnemyKind
  /** Unit heading. */
  dx: number
  dz: number
  speedX: number
  hits: number
  /** Travel since it arrived. */
  age: number
  untilShot: number
  tint: number
  /** Travel left standing still. */
  frozen: number
  coins: number
}

export function turnTowards(mover: { dx: number; dz: number }, x: number, z: number, most: number) {
  const now = Math.atan2(mover.dx, mover.dz)
  const off = Math.atan2(x, z) - now
  const shortest = Math.atan2(Math.sin(off), Math.cos(off))
  const next = now + Math.max(-most, Math.min(most, shortest))
  mover.dx = Math.sin(next)
  mover.dz = Math.cos(next)
}

export function moveEnemy(world: World, enemy: Enemy, travel: number) {
  const { player } = world
  enemy.tint -= travel
  enemy.frozen -= travel
  if (enemy.frozen > 0) return
  enemy.age += travel
  if (enemy.kind === 'homing') {
    turnTowards(enemy, player.x - enemy.x, player.z - enemy.z, tuning.homingTurn * travel)
  }
  enemy.x += enemy.dx * enemy.speedX * travel
  enemy.z += enemy.dz * enemy.speedX * travel
  if (enemy.kind === 'zigzag') {
    const { across, perCell } = tuning.zigzag
    enemy.x += across * (Math.sin(enemy.age * perCell) - Math.sin((enemy.age - travel) * perCell))
  }
  if (enemy.kind === 'soldier') shootAtPlayer(world, enemy, travel)
  if (enemy.kind === 'turret') streamSideways(world, enemy, travel)
}

function shootAtPlayer(world: World, enemy: Enemy, travel: number) {
  enemy.untilShot -= travel
  const x = world.player.x - enemy.x
  const z = world.player.z - enemy.z
  if (enemy.untilShot > 0 || z < 0) return
  enemy.untilShot = tuning.soldierShot.every
  const speed = tuning.soldierShot.speedX / Math.hypot(x, z)
  world.shoot(enemy, x * speed, z * speed)
}

function streamSideways(world: World, enemy: Enemy, travel: number) {
  const { every, speedX, burst, rest } = tuning.turretShot
  enemy.untilShot -= travel
  if (enemy.untilShot > 0 || enemy.age % (burst + rest) > burst) return
  enemy.untilShot = every
  world.shoot(enemy, speedX * enemy.dx, 0)
}
