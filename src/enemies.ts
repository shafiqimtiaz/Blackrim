import { tuning } from './tuning.ts'
import type { Point, World } from './world.ts'

export type CrowdKind = keyof typeof tuning.enemies
export type BossKind = keyof typeof tuning.bosses
export type EnemyKind = CrowdKind | BossKind
export const crowdKinds = Object.keys(tuning.enemies) as CrowdKind[]
export const bossKinds = Object.keys(tuning.bosses) as BossKind[]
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
  if (isBoss(enemy.kind)) return moveBoss(world, enemy, tuning.bosses[enemy.kind], travel)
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

function moveBoss(world: World, boss: Enemy, stats: (typeof tuning.bosses)[BossKind], travel: number) {
  const { returnsBeyond, lurchTravel, rearShotSpeedX } = tuning.boss
  const { player } = world
  if (Math.hypot(player.x - boss.x, player.z - boss.z) > returnsBeyond) {
    Object.assign(boss, { x: player.x, z: player.z - returnsBeyond + 0.2, dx: 0, dz: 1 })
  }
  turnTowards(boss, player.x - boss.x, player.z - boss.z, stats.turn * travel)
  const resting = stats.lurch && boss.age % (lurchTravel * 2) > lurchTravel
  if (!resting) {
    boss.x += boss.dx * boss.speedX * travel
    boss.z += boss.dz * boss.speedX * travel
  }
  if (!stats.rearGunEvery) return
  boss.untilShot -= travel
  if (boss.untilShot > 0) return
  boss.untilShot = stats.rearGunEvery
  for (const aside of [-0.35, 0, 0.35]) {
    const angle = Math.atan2(-boss.dx, -boss.dz) + aside
    world.shoot(boss, Math.sin(angle) * rearShotSpeedX, Math.cos(angle) * rearShotSpeedX)
  }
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
