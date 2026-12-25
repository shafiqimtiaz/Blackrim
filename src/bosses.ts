import type { Enemy } from './enemies.ts'
import { turnTowards } from './steer.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

export type BossKind = keyof typeof tuning.bosses
export const bossKinds = Object.keys(tuning.bosses) as BossKind[]

/** Every boss hunts the player, and comes round again from the top when outrun. */
export function moveBoss(world: World, boss: Enemy, kind: BossKind, travel: number) {
  const { returnsBeyond } = tuning.boss
  const { player } = world
  if (Math.hypot(player.x - boss.x, player.z - boss.z) > returnsBeyond) {
    Object.assign(boss, { x: player.x, z: player.z - returnsBeyond + 0.2, dx: 0, dz: 1 })
  }
  turnTowards(boss, player.x - boss.x, player.z - boss.z, tuning.bosses[kind].turn * travel)
  boss.x += boss.dx * boss.speedX * travel
  boss.z += boss.dz * boss.speedX * travel
}
