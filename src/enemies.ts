import type { WeaponKind } from './arsenal.ts'
import { type BossKind, moveBoss } from './bosses.ts'
import { fall } from './physics.ts'
import { ball, circle, seek, sway, turnTowards, vee } from './steer.ts'
import { tuning } from './tuning.ts'
import type { TwistKind } from './twists.ts'
import type { Point, World } from './world.ts'

export type CrowdKind = keyof typeof tuning.enemies
export type EnemyKind = CrowdKind | BossKind
export const crowdKinds = Object.keys(tuning.enemies) as CrowdKind[]
export const enemyStats: Record<EnemyKind, { width: number; length: number; points: number }> = {
  ...tuning.enemies,
  ...tuning.bosses,
}
export const isBoss = (kind: string): kind is BossKind => kind in tuning.bosses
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
  /** Which pack it came with, and its place in it. */
  pack: number
  slot: number
  /** What its attack is up to, and the travel left of that. */
  act: number
  timer: number
  /** From 0 to 1 while it gathers itself to strike, for the picture. */
  windup: number
  /** Speed left from being shoved. */
  pushX: number
  pushZ: number
  /** Already counted as a near miss. */
  close: boolean
  /** It leads its pack: see `captain` in tuning.ts. */
  captain: boolean
  /** What whoever breaks it takes from it: a captain's twist, a courier's weapon. */
  loot: TwistKind | WeaponKind | null
  /** Travel left sliding as a pin, see combos.ts. */
  slide: number
  /** Coins on the rival's head, which also tells it apart. 0 for everything else. */
  bounty: number
}

// The stages of an attack, in `act`.
const STALKING = 0
const WINDING = 1
const STRIKING = 2
const RESTING = 3

export function moveEnemy(world: World, enemy: Enemy, travel: number) {
  enemy.tint -= travel
  enemy.frozen -= travel
  enemy.x += enemy.pushX * travel
  enemy.z += enemy.pushZ * travel
  if (enemy.slide > 0) return void (enemy.slide = enemy.slide - travel || -1)
  if (!isBoss(enemy.kind)) {
    const { mass } = tuning.enemies[enemy.kind]
    const fade = Math.exp((-tuning.pushFade / (1 + mass * tuning.massGlide)) * travel)
    const down = fall(world, enemy)
    enemy.pushX = (enemy.pushX + (down.x / mass) * travel) * fade
    enemy.pushZ = (enemy.pushZ + (down.z / mass) * travel) * fade
  }
  if (enemy.frozen > 0) return
  enemy.age += travel
  enemy.windup = 0
  if (isBoss(enemy.kind)) return moveBoss(world, enemy, enemy.kind, travel)
  minds[enemy.kind](world, enemy, travel, groupOf(world, enemy))
}

/** How much of a shot gets through. An aegis's shield takes half of whatever meets it head on. */
export const shotShare = (target: { kind: string; dx?: number; dz?: number }, shot: { dx: number; dz: number }) =>
  target.kind === 'aegis' && shot.dx * target.dx! + shot.dz * target.dz! < -0.7 ? tuning.moves.bladeShare : 1

/** What the members of one pack know about each other, taken once per step. */
type Group = {
  count: number
  /** How many there were the step before. */
  was: number
  /** The member with the lowest slot. */
  lead: Enemy
  /** One of them is striking. */
  busy: boolean
  /** How many of them are motes, and where the middle of their bunch is. */
  bunched: number
  x: number
  z: number
  /** The world's travel until which a bunch that lost one stays scattered. */
  scattered: number
}

const groupsOf = new WeakMap<World, { travel: number; groups: Map<number, Group> }>()

function groupOf(world: World, enemy: Enemy): Group {
  let known = groupsOf.get(world)
  if (!known) groupsOf.set(world, (known = { travel: -1, groups: new Map() }))
  if (known.travel !== world.travel || !known.groups.has(enemy.pack)) {
    known.travel = world.travel
    gather(world, known.groups)
  }
  return known.groups.get(enemy.pack)!
}

function gather(world: World, groups: Map<number, Group>) {
  for (const group of groups.values()) {
    group.was = group.count
    group.busy = false
    group.count = group.bunched = group.x = group.z = 0
  }
  for (let i = 0; i < world.enemies.count; i++) {
    const member = world.enemies.items[i]
    if (isBoss(member.kind)) continue
    let group = groups.get(member.pack)
    if (!group) {
      group = { count: 0, was: 0, lead: member, busy: false, bunched: 0, x: 0, z: 0, scattered: 0 }
      groups.set(member.pack, group)
    }
    if (!group.count || member.slot < group.lead.slot) group.lead = member
    group.count++
    group.busy ||= member.act === WINDING || member.act === STRIKING
    if (member.kind !== 'mote') continue
    const place = ball(member.slot, tuning.enemies.mote.spacing)
    group.bunched++
    group.x += member.x - place.x
    group.z += member.z + place.back
  }
  for (const [pack, group] of groups) {
    if (!group.count) {
      groups.delete(pack)
      continue
    }
    group.x /= group.bunched || 1
    group.z /= group.bunched || 1
    if (group.count < group.was) group.scattered = world.travel + tuning.moves.mote.scatterTravel
  }
}

/** Keeps straight on along its heading. */
function advance(enemy: Enemy, speed: number, travel: number) {
  enemy.x += enemy.dx * speed * travel
  enemy.z += enemy.dz * speed * travel
}

/** Speeds up and slows down around its own pace, which keeps it on its line. */
function surge(enemy: Enemy, travel: number, share: number, perCell: number, offset: number) {
  advance(enemy, enemy.speedX * (1 + share * Math.sin(enemy.age * perCell + offset)), travel)
}

const straight = (_: World, enemy: Enemy, travel: number) => advance(enemy, enemy.speedX, travel)

/**
 * Once ready: winds up facing where the player will be, dashes in a straight line, rests.
 * Returns false while it is still stalking, for the kind to do that in its own way.
 */
function strike(world: World, enemy: Enemy, travel: number, ready: boolean, straightDown = false) {
  const { wind, leap, speedX, rest } = tuning.moves.strike[enemy.kind as keyof typeof tuning.moves.strike]
  if (enemy.act === STALKING) {
    if (!ready) return false
    enemy.act = WINDING
    enemy.timer = wind
  }
  enemy.timer -= travel
  if (enemy.act === WINDING) {
    enemy.windup = Math.min(1, 1 - enemy.timer / wind)
    const at = world.foresee(enemy, enemy.speedX * speedX)
    const x = at.x - enemy.x
    const z = at.z - enemy.z
    const distance = Math.hypot(x, z) || 1
    enemy.dx = straightDown ? 0 : x / distance
    enemy.dz = straightDown ? 1 : z / distance
    if (enemy.timer > 0) return true
    enemy.act = STRIKING
    enemy.timer = leap
    return true
  }
  advance(enemy, enemy.speedX * (enemy.act === STRIKING ? speedX : 0.5), travel)
  if (enemy.timer > 0) return true
  const dashed = enemy.act === STRIKING
  enemy.act = dashed ? RESTING : STALKING
  enemy.timer = dashed ? rest : 0
  return true
}

const distanceTo = (world: World, enemy: Enemy) => Math.hypot(world.player.x - enemy.x, world.player.z - enemy.z)

const barrelTurn = 8 // rad per cell
/** Holds still through a wind-up, then looses its shots. Returns true while it is winding up. */
function aim(world: World, enemy: Enemy, travel: number) {
  const { every, wind, speedX, ring } = tuning.moves.aim[enemy.kind as keyof typeof tuning.moves.aim]
  const { nearest, farthest } = tuning.moves.sight
  const x = world.player.x - enemy.x
  const z = world.player.z - enemy.z
  const distance = Math.hypot(x, z)
  enemy.untilShot -= travel
  // Nothing is loosed point blank or from off the screen, and whatever comes back into range winds up again.
  if (distance < nearest || distance > farthest || (!ring && z < 0)) {
    enemy.untilShot = Math.max(enemy.untilShot, wind)
    return false
  }
  if (enemy.untilShot > wind) return false
  enemy.windup = Math.min(1, 1 - enemy.untilShot / wind)
  // The barrel follows where the player will be, so the shot leaves where it points.
  const at = ring ? world.player : world.foresee(enemy, speedX)
  if (!ring) turnTowards(enemy, at.x - enemy.x, at.z - enemy.z, barrelTurn * travel)
  if (enemy.untilShot > 0) return true
  enemy.untilShot = every
  const towards = Math.atan2(at.x - enemy.x, at.z - enemy.z)
  // A ring leaves its gap where the player already is.
  const count = ring || 1
  for (let i = 0; i < count; i++) {
    const angle = towards + ((i + (ring ? 0.5 : 0)) / count) * Math.PI * 2
    world.shoot(enemy, Math.sin(angle) * speedX, Math.cos(angle) * speedX)
  }
  return true
}

/** Which side of its pack a member takes. */
const sideOf = (enemy: Enemy) => (enemy.slot % 2 ? -1 : 1)

type Mind = (world: World, enemy: Enemy, travel: number, group: Group) => void

/** One way of moving for each kind. Its colour says which sort: see Behaviour in tuning.ts. */
const minds: Record<CrowdKind, Mind> = {
  shard: straight,
  monolith: straight,
  aegis: straight,
  hauler: straight,

  // The front goes ragged and closes up again.
  dart: (_, enemy, travel) => surge(enemy, travel, 0.25, 2.2, enemy.slot * 1.9),
  // The whole diamond glides on the same beat.
  arrowhead: (_, enemy, travel) => surge(enemy, travel, 0.45, 3, 0),

  skipper: (_, enemy, travel) => {
    const { rest, leap, wind } = tuning.moves.skipper
    const phase = (enemy.age + enemy.slot * 0.53) % (rest + leap)
    if (phase >= rest) advance(enemy, (enemy.speedX * (rest + leap)) / leap, travel)
    else if (phase > rest - wind) enemy.windup = 1 - (rest - phase) / wind
  },

  ram: (_, enemy, travel) => {
    const { charge, rev, speedX } = tuning.moves.ram
    const phase = enemy.age % (charge + rev)
    if (phase < charge) advance(enemy, enemy.speedX * speedX, travel)
    else enemy.windup = (phase - charge) / rev
  },

  tendril: (_, enemy, travel) => sway(enemy, enemy.age + enemy.slot, travel, enemy.speedX, 0.7, 1.5),

  mote: (world, enemy, travel, group) => {
    sway(enemy, enemy.age, travel, enemy.speedX, 0.6, 2.2)
    const place = ball(enemy.slot, tuning.enemies.mote.spacing)
    const open = world.travel < group.scattered ? tuning.moves.mote.scatter : 1
    const close = Math.min(1, travel * 4)
    enemy.x += (group.x + place.x * open - enemy.x) * close
    enemy.z += (group.z - place.back * open - enemy.z) * close
  },

  twister: (world, enemy, travel) => {
    enemy.timer -= travel
    if (enemy.act === STRIKING) {
      advance(enemy, enemy.speedX * 2.2, travel)
      if (enemy.timer > 0) return
      enemy.act = STALKING
      enemy.timer = 0.6 + (enemy.slot % 3) * 0.2
      return
    }
    // Hovering, barely drifting.
    enemy.z += enemy.speedX * 0.35 * travel
    if (enemy.timer > 0) return
    const off = world.player.x - enemy.x
    const side = Math.abs(off) > 1 ? Math.sign(off) : world.random() < 0.5 ? -1 : 1
    enemy.dx = side * 0.8
    enemy.dz = 0.6
    enemy.act = STRIKING
    enemy.timer = 0.45
  },

  vane: (_, enemy, travel, group) => {
    const { lead } = group
    if (enemy.slot === lead.slot) return sway(enemy, enemy.age, travel, enemy.speedX, 0.6, 1.8)
    const { spacing } = tuning.enemies.vane
    const place = vee(enemy.slot - lead.slot, spacing, spacing * 0.75)
    seek(enemy, lead.x + place.x, lead.z - place.back, enemy.speedX * 2.5 * travel)
    enemy.dx = lead.dx
    enemy.dz = lead.dz
  },

  stalker: (world, enemy, travel, group) => {
    const { player } = world
    const ready = !group.busy && distanceTo(world, enemy) < 1.7 && enemy.z < player.z + 0.5
    if (strike(world, enemy, travel, ready)) return void (group.busy = true)
    // They spread to both sides, the third comes up the middle.
    const side = enemy.slot % 3 === 2 ? 0 : sideOf(enemy)
    seek(enemy, player.x + side * 1.1, player.z - (side ? 0.7 : 1.5), enemy.speedX * travel)
  },

  fang: (world, enemy, travel, group) => {
    const ready = !group.busy && enemy.age > 1.5 + enemy.slot * 0.2 && distanceTo(world, enemy) < 2.4
    if (strike(world, enemy, travel, ready)) return void (group.busy = true)
    circle(enemy, world.player, 1.3, 1.9, sideOf(enemy) * 0.5, enemy.speedX * 1.6 * travel)
  },

  orbiter: (world, enemy, travel, group) => {
    const ready = !group.busy && enemy.age > 3 && distanceTo(world, enemy) < 2.6
    if (strike(world, enemy, travel, ready)) return void (group.busy = true)
    const tight = Math.max(0, enemy.age - 1) * 0.2
    const across = Math.max(1, 1.5 - tight)
    const deep = Math.max(1.5, 2.5 - tight)
    circle(enemy, world.player, across, deep, sideOf(enemy) * 0.5, enemy.speedX * 1.7 * travel)
  },

  flanker: (world, enemy, travel) => {
    const { player } = world
    // The first lies in wait ahead, the rest run round to the flanks and close together.
    const side = enemy.slot ? sideOf(enemy) : 0
    const x = player.x + side * 1.2
    const z = player.z - 0.3
    const distance = distanceTo(world, enemy)
    const inPlace = side ? Math.hypot(x - enemy.x, z - enemy.z) < 0.35 || enemy.age > 3.5 : distance < 2
    if (strike(world, enemy, travel, inPlace && distance < 2.6)) return
    if (side) seek(enemy, x, z, enemy.speedX * 1.7 * travel)
    else advance(enemy, enemy.speedX * 0.3, travel)
  },

  diver: (world, enemy, travel, group) => {
    const off = enemy.x - world.player.x
    const above = world.player.z - enemy.z
    const ready = !group.busy && enemy.age > 1 && Math.abs(off) < 0.2 && above > 1.2 && above < 3.2
    if (strike(world, enemy, travel, ready, true)) return void (group.busy = true)
    // Glides back and forth across the player's line, coming a little lower each pass.
    if (Math.abs(off) > 1.4 || !enemy.dx) enemy.dx = off > 0 ? -1 : 1
    enemy.dx = Math.sign(enemy.dx)
    enemy.dz = 0
    advance(enemy, enemy.speedX * 1.4, travel)
    enemy.z += enemy.speedX * 0.3 * travel
  },

  wisp: (world, enemy, travel) => {
    turnTowards(enemy, world.player.x - enemy.x, world.player.z - enemy.z, tuning.homingTurn * travel)
    advance(enemy, enemy.speedX, travel)
    const beat = enemy.age * 6 + enemy.slot * 2.1
    enemy.x += Math.cos(beat) * 1.3 * travel
    enemy.z += Math.sin(beat * 0.7) * 0.8 * travel
  },

  beacon: (world, enemy, travel) => {
    aim(world, enemy, travel)
    const { period, surge: share, speedX } = tuning.moves.beacon
    const surging = (enemy.age + enemy.slot * 0.4) % period < share
    advance(enemy, enemy.speedX * (surging ? speedX : 0.3), travel)
  },

  gunner: (world, enemy, travel) => {
    if (aim(world, enemy, travel)) return
    turnTowards(enemy, 0, 1, barrelTurn * travel)
    advance(enemy, enemy.speedX, travel)
  },

  turret: (world, enemy, travel) => {
    if (aim(world, enemy, travel)) return
    turnTowards(enemy, world.player.x - enemy.x, world.player.z - enemy.z, 0.3 * travel)
    advance(enemy, enemy.speedX, travel)
  },

  strafer: streamSideways,

  geode: (world, enemy, travel) => {
    sway(enemy, enemy.age, travel, enemy.speedX, 0.18, 6)
    const off = enemy.x - world.player.x
    if (Math.abs(off) < 1) enemy.x += (Math.sign(off) || 1) * 0.25 * travel
  },
  courier: (_, enemy, travel) => sway(enemy, enemy.age, travel, enemy.speedX, 0.12, 4),
}

function streamSideways(world: World, enemy: Enemy, travel: number) {
  const { every, speedX, burst, rest } = tuning.sideStream
  const phase = enemy.age % (burst + rest)
  const warning = burst + rest - 0.5
  if (phase > warning) enemy.windup = (phase - warning) / 0.5
  enemy.untilShot -= travel
  if (enemy.untilShot > 0 || phase > burst) return
  enemy.untilShot = every
  world.shoot(enemy, speedX * enemy.dx, 0)
}
