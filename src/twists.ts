import { type Bullet, type BulletKind, moveBullet, nearestEnemy } from './arsenal.ts'
import { completes } from './combos.ts'
import { type CrowdKind, type Enemy, enemyStats, isBoss } from './enemies.ts'
import type { CharacterKind } from './lobby.ts'
import { gather } from './physics.ts'
import { seek, turnTowards } from './steer.ts'
import { tuning } from './tuning.ts'
import { overlaps, type Point, type World } from './world.ts'

export type TwistKind = keyof typeof tuning.twists
export const twistKinds = Object.keys(tuning.twists) as TwistKind[]
/** One of a pack that has changed sides. It is no enemy, so nothing that looks at those sees it. */
export type Ally = Point & { kind: CrowdKind; dx: number; dz: number; life: number; untilHit: number }

/** The score that brings the pair of this number, from 0. */
export function markAt(number: number) {
  const { at } = tuning.twist
  return number < at.length ? at[number] : at[at.length - 1] * 2 ** (number - at.length + 1)
}

/** Those that need no ship, or one that has been won. */
export const twistsOpen = (won: CharacterKind[]) =>
  twistKinds.filter((kind) => {
    const { ship } = tuning.twists[kind] as { ship?: CharacterKind }
    return !ship || won.includes(ship)
  })

/** What can still be drawn: not held, and open to this run. */
export const twistPool = ({ twists, won }: World) => twistsOpen(won).filter((kind) => !twists.has(kind))

/** So many of a list, in any order. */
export const draw = <T>({ random }: World, from: T[], count: number) => {
  const left = [...from]
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0])
}

/** So many of a pool of twists or weapons, with one that would complete a combo among them if there is any. */
export function deal<T extends string>(world: World, pool: T[], count: number) {
  const dealt = draw(world, pool, count)
  const finishers = pool.filter((kind) => completes(world, kind))
  if (finishers.length && !dealt.some((kind) => finishers.includes(kind))) {
    dealt[Math.floor(world.random() * dealt.length)] = draw(world, finishers, 1)[0]
  }
  return dealt
}

/** Two twists drift in side by side. Flown through, one is taken and the other goes. */
export function offerTwists(world: World) {
  const { ahead, aside } = tuning.twist
  const { x, z } = world.player
  const pair = deal(world, twistPool(world), 2)
  pair.forEach((twist, i) => {
    const at = { x: pair.length > 1 ? x + (i * 2 - 1) * aside : x, z: z - ahead }
    world.drop('twist', at, 0, { twist })
  })
  world.offeredAt = z
}

/** The hole gives rocks back: from its rim, up the screen on both sides of the player. */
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
    world.addObstacle('fragment', x + dx * (radius + 0.1), centre + dz * (radius + 0.1), dx * speed * 0.3, dz * speed)
  }
  world.events.push({ type: 'throwUp', x, z: world.rimZ })
  if (world.combos.has('spatBack')) spitUp(world, centre)
}

/** Indigestion: what it ate comes up with the rocks, on the player's side. */
function spitUp(world: World, centre: number) {
  const { aside, apart } = tuning.twists.overfed
  const { radius } = tuning.hole
  world.meals.forEach((kind, i) => {
    const angle = (i % 2 ? -1 : 1) * (aside / 2 + Math.floor(i / 2) * apart * 2)
    const [dx, dz] = [Math.sin(angle), -Math.cos(angle)]
    const [x, z] = [world.player.x + dx * radius, centre + dz * radius]
    Object.assign(world.allies.spawn(), { kind, x, z, dx, dz, life: tuning.twists.mutiny.travel, untilHit: 0 })
  })
  world.meals.length = 0
}

/** Press gang: what a helper or an ally has just broken joins the allies, while there is room. */
export function recruit(world: World, enemy: Enemy) {
  const { most } = tuning.combos.pressGang
  if (!world.combos.has('pressGang') || enemy.hits > 0 || isBoss(enemy.kind) || world.allies.count >= most) return
  defect(world, enemy)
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
    recruit(world, hit)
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
  if (world.combos.has('minelayer')) world.launch('mine', pup.x, pup.z, 0).power = tuning.combos.minelayer.power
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

/** Whether a bullet is one that can turn round: what stands, is lobbed, drags or lies in wait can't. */
export function returns(kind: BulletKind) {
  const { speedX, lob, pull } = tuning.bullets[kind]
  return speedX > 0 && !lob && !pull && kind !== 'mine'
}

/** Windbag: out, back past the player, and out again larger, until its times are up. */
function swing(world: World, bullet: Bullet, travel: number) {
  const { away, turn } = tuning.twists.boomerang
  const { grow } = tuning.combos.bigBreath
  const { life } = tuning.bullets[bullet.kind]
  const x = world.player.x - bullet.x
  const z = world.player.z - bullet.z
  if (bullet.back && z > 0) turnTowards(bullet, x, z, turn * travel)
  const flying = moveBullet(world, bullet, travel)
  if (!bullet.back) {
    if (flying && Math.hypot(x, z) < away) return true
    bullet.back = true
    // Long enough to get home.
    bullet.life = life * 3
    return true
  }
  if (z > -0.2) return flying
  Object.assign(bullet, { dx: 0, dz: -1, back: false, life, again: bullet.again - 1 })
  bullet.grown *= grow
  bullet.power *= grow
  bullet.struck.length = 0
  return bullet.again > 0
}

/** Moves one of the player's bullets on. With Nothing wasted a miss swings round and comes back, once. */
export function flyBullet(world: World, bullet: Bullet, travel: number) {
  if (!world.twists.has('boomerang')) return moveBullet(world, bullet, travel)
  if (bullet.again) return swing(world, bullet, travel)
  const { away, turn, times } = tuning.twists.boomerang
  const { life } = tuning.bullets[bullet.kind]
  const { player } = world
  const x = player.x - bullet.x
  const z = player.z - bullet.z
  // It turns until it has come down past the player, and then flies on.
  if (bullet.back && z > 0) turnTowards(bullet, x, z, turn * travel)
  const flying = moveBullet(world, bullet, travel)
  if (bullet.back || bullet.struck.length || !returns(bullet.kind)) return flying
  if (flying && Math.hypot(x, z) < away) return true
  bullet.back = true
  bullet.life = life
  bullet.power *= times
  return true
}
