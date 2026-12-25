import { nearestEnemy } from './arsenal.ts'
import { type CrowdKind, type Enemy, enemyStats, isBoss } from './enemies.ts'
import { gather } from './physics.ts'
import { seek, turnTowards } from './steer.ts'
import { tuning } from './tuning.ts'
import { overlaps, type Point, type World } from './world.ts'

export type TwistKind = keyof typeof tuning.twists
export const twistKinds = Object.keys(tuning.twists) as TwistKind[]
/** One of a pack that has changed sides. It is no enemy, so nothing that looks at those sees it. */
export type Ally = Point & { kind: CrowdKind; dx: number; dz: number; life: number; untilHit: number }

/** Opens a pick among those not yet held. */
export function offerTwists(world: World) {
  const left = twistKinds.filter((kind) => !world.twists.has(kind))
  if (!left.length) return
  world.choice = Array.from({ length: Math.min(tuning.twist.offered, left.length) }, () =>
    left.splice(Math.floor(world.random() * left.length), 1)[0])
  world.events.push({ type: 'choice' })
}

/** The hole gives rocks back: from its rim, fanned up the screen and clear of the player on both sides. */
export function throwUp(world: World) {
  const { count, speedX: [slow, fast], aside, apart } = tuning.twists.overfed
  const { radius } = tuning.hole
  const { x } = world.player
  const centre = world.rimZ + radius
  for (let i = 0; i < count; i++) {
    const angle = (i % 2 ? -1 : 1) * (aside + Math.floor(i / 2) * apart)
    const [dx, dz] = [Math.sin(angle), -Math.cos(angle)]
    const speed = slow + world.random() * (fast - slow)
    // Just off the rim, or it would be swallowed again at once.
    world.addObstacle('fragment', x + dx * (radius + 0.1), centre + dz * (radius + 0.1), dx * speed, dz * speed)
  }
  world.events.push({ type: 'throwUp', x, z: world.rimZ })
}

export function defect(world: World, enemy: Enemy) {
  const { kind, x, z, dx, dz } = enemy
  const life = tuning.twists.mutiny.travel
  Object.assign(world.allies.spawn(), { kind: kind as CrowdKind, x, z, dx, dz, life, untilHit: 0 })
  world.enemies.remove(enemy)
}

/** Goes for the nearest enemy, or else keeps by the player. False once its time is up. */
export function moveAlly(world: World, ally: Ally, travel: number) {
  const { speedX, turn, sight, damage, rest } = tuning.twists.mutiny
  ally.life -= travel
  ally.untilHit -= travel
  if (ally.life <= 0) return false
  const target = nearestEnemy(world, ally, sight)
  if (target) {
    turnTowards(ally, target.x - ally.x, target.z - ally.z, turn * travel)
    ally.x += ally.dx * speedX * travel
    ally.z += ally.dz * speedX * travel
  } else {
    // Each has its own place ahead of the player, or they would pile up.
    const i = world.allies.items.indexOf(ally)
    const { x, z } = world.player
    seek(ally, x + ((i % 3) - 1) * 0.6, z - 0.8 - Math.floor(i / 3) * 0.5, speedX * travel)
  }
  if (ally.untilHit > 0) return true
  const hit = world.enemies.find((enemy) => overlaps(ally, enemyStats[ally.kind], enemy, enemyStats[enemy.kind]))
  if (hit) {
    ally.untilHit = rest
    world.damage(hit, damage)
  }
  return true
}

/** The little one keeps up as a helper does, and eats one thing at a time while time runs. */
export function movePup(world: World, travel: number, hungry: boolean) {
  const stats = tuning.twists.pup
  const pup = (world.pup ??= { ...world.player, rest: 0 })
  const follow = 1 - Math.exp(-travel * 6)
  pup.x += (world.player.x - stats.beside - pup.x) * follow
  pup.z += (world.player.z + 0.15 - pup.z) * follow
  if (!hungry) return
  gather(world, pup, stats.reach, stats.pull * travel)
  pup.rest -= travel
  if (pup.rest > 0) return
  const shot = world.shots.find((shot) => overlaps(pup, stats, shot, tuning.shot))
  if (shot) world.shots.remove(shot)
  else {
    const enemy = world.enemies.find((enemy) =>
      !isBoss(enemy.kind) && tuning.enemies[enemy.kind].mass <= stats.mass && overlaps(pup, stats, enemy, enemyStats[enemy.kind]))
    if (!enemy) return
    world.damage(enemy, Infinity)
  }
  pup.rest = stats.every
  world.events.push({ type: 'spark', x: pup.x, z: pup.z, from: 'player' })
}

/** Every enemy shot on screen becomes one of the player's, from where it hangs. */
export function turnCoats(world: World) {
  const { across, ahead, behind } = tuning.twists.turncoat
  const { player } = world
  world.shots.filter((shot) => {
    const z = shot.z - player.z
    if (Math.abs(shot.x - player.x) > across || z < -ahead || z > behind) return true
    const target = nearestEnemy(world, shot, tuning.bulletRange)
    world.launch('homing', shot.x, shot.z, target ? Math.atan2(target.x - shot.x, shot.z - target.z) : 0)
    world.events.push({ type: 'spark', x: shot.x, z: shot.z, from: 'player' })
    return false
  })
}
