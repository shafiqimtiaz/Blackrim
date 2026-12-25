import type { Enemy } from './enemies.ts'
import { turnTowards } from './steer.ts'
import { tuning } from './tuning.ts'
import type { Point, World } from './world.ts'
import { stretchAt, worldKinds } from './worlds.ts'

export type BossKind = keyof typeof tuning.bosses
export const bossKinds = Object.keys(tuning.bosses) as BossKind[]
/** Roam until ready, show the attack coming, make it, then catch breath. */
export type BossPhase = 'roam' | 'windup' | 'strike' | 'rest'

// A boss reads its own Enemy: untilShot is the travel left in this phase, slot says which attack is coming.
const brains: Record<BossKind, (world: World, boss: Enemy, travel: number) => void> = {
  rhino, angler, longneck, dragon, elk, scorpion,
}

/** Every boss hunts the player, and comes round again from the top when outrun. */
export function moveBoss(world: World, boss: Enemy, kind: BossKind, travel: number) {
  const { returnsBeyond } = tuning.boss
  const { player } = world
  if (distance(boss, player) > returnsBeyond) {
    Object.assign(boss, { x: player.x, z: player.z - returnsBeyond + 0.2, dx: 0, dz: 1, windup: 0 })
    enter(boss, 'roam', 0)
  }
  boss.untilShot -= travel
  brains[kind](world, boss, travel)
}

/** The share of a hit that gets through. The scorpion's claws cover its front until it has to rest. */
export function landed(world: World, boss: Enemy) {
  if (boss.kind !== 'scorpion' || boss.phase === 'rest') return 1
  const { guards, share } = tuning.attacks.scorpion
  const x = world.player.x - boss.x
  const z = world.player.z - boss.z
  return x * boss.dx + z * boss.dz > guards * Math.hypot(x, z) ? share : 1
}

/** Trots after you, lowers its head, and charges down a line it can no longer change. */
function rhino(world: World, boss: Enemy, travel: number) {
  const { trot, windup, lock, past, skid, rest, shortRest, stones, stoneSpeed, gap } = tuning.attacks.rhino
  const { player } = world
  if (boss.phase === 'roam') {
    face(boss, player, travel)
    forward(boss, boss.speedX * trot * travel)
    if (ready(world, boss)) enter(boss, 'windup', windup)
  } else if (boss.phase === 'windup') {
    if (boss.windup < lock) face(boss, player, travel)
    if (wound(boss, windup)) enter(boss, 'strike', (distance(boss, player) + past) / boss.speedX)
  } else if (boss.phase === 'strike') {
    forward(boss, boss.speedX * Math.max(0.3, Math.min(1, boss.untilShot / skid)) * travel)
    if (boss.untilShot > 0) return
    // Ending up behind you, where your guns can't reach, it soon charges back.
    catchBreath(world, boss, boss.z > player.z ? shortRest : rest)
    const back = heading(boss) + Math.PI
    for (let i = 0; i < stones; i++) volley(world, boss, back + (i - (stones - 1) / 2) * gap, stoneSpeed)
  } else if (boss.untilShot <= 0) enter(boss, 'roam', 0.3)
}

/** Drifts after you and breathes two slow spirals of bubbles. */
function angler(world: World, boss: Enemy, travel: number) {
  const { interval, windup, strike, every, spin, arms, speed, rest } = tuning.attacks.angler
  if (boss.phase !== 'strike') {
    face(boss, world.player, travel)
    forward(boss, boss.speedX * travel)
  }
  if (boss.phase === 'roam') {
    if (ready(world, boss)) enter(boss, 'windup', windup)
  } else if (boss.phase === 'windup') {
    if (wound(boss, windup)) enter(boss, 'strike', strike)
  } else if (boss.phase === 'strike') {
    if (beat(boss.untilShot, travel, every)) {
      const turned = heading(boss) + (strike - boss.untilShot) * spin
      for (let arm = 0; arm < arms; arm++) volley(world, boss, turned + (arm * Math.PI * 2) / arms, speed)
    }
    if (boss.untilShot <= 0) catchBreath(world, boss, rest)
  } else if (boss.untilShot <= 0) enter(boss, 'roam', interval)
}

/** A walking hill. It stomps a ring of shots with two ways through, or sweeps its tail at whoever got behind. */
function longneck(world: World, boss: Enemy, travel: number) {
  const { interval, stomp, tail, ring, gaps, speed, arc, sweep, every, rest } = tuning.attacks.longneck
  const { player } = world
  if (boss.phase === 'roam') {
    face(boss, player, travel)
    forward(boss, boss.speedX * travel)
    if (!ready(world, boss)) return
    const ahead = (player.x - boss.x) * boss.dx + (player.z - boss.z) * boss.dz
    boss.slot = ahead < 0.35 * distance(boss, player) ? 1 : 0
    enter(boss, 'windup', boss.slot ? tail : stomp)
  } else if (boss.phase === 'windup') {
    if (!wound(boss, boss.slot ? tail : stomp)) return
    if (boss.slot) return enter(boss, 'strike', sweep)
    // One way through opens a short step to one side of you, the other behind the beast.
    const open = towards(boss, player) + (world.random() < 0.5 ? -gaps.aside : gaps.aside)
    for (let i = 0; i < ring; i++) {
      const angle = (i / ring) * Math.PI * 2
      if ([open, open + Math.PI].every((gap) => Math.cos(angle - gap) < Math.cos(gaps.width / 2))) {
        volley(world, boss, angle, speed)
      }
    }
    catchBreath(world, boss, rest)
  } else if (boss.phase === 'strike') {
    if (beat(boss.untilShot, travel, every)) {
      const along = 1 - Math.max(0, boss.untilShot) / sweep
      const root = { x: boss.x - boss.dx * 0.6, z: boss.z - boss.dz * 0.6 }
      volley(world, root, heading(boss) + Math.PI + (along - 0.5) * arc, speed)
    }
    if (boss.untilShot <= 0) catchBreath(world, boss, rest)
  } else if (boss.untilShot <= 0) enter(boss, 'roam', interval)
}

/** Weaves from side to side ahead of you, and by turns breathes two fans and swoops across. */
function dragon(world: World, boss: Enemy, travel: number) {
  const { interval, ahead, across, sway, windup, lock, shots, gap, speed, breaths, swoop, past, rest } =
    tuning.attacks.dragon
  const { player } = world
  const hover = { x: player.x + Math.sin(boss.age * sway) * across, z: player.z - ahead }
  const swooping = boss.slot === 1
  // A swoop passes to your far side, never straight at you.
  const through = { x: player.x + (boss.x > player.x ? -past : past), z: player.z }
  const breathe = () => {
    for (let i = 0; i < shots; i++) volley(world, boss, heading(boss) + (i - (shots - 1) / 2) * gap, speed)
  }
  if (boss.phase === 'roam') {
    runTo(boss, hover, boss.speedX * travel)
    face(boss, player, travel)
    if (ready(world, boss)) enter(boss, 'windup', windup)
  } else if (boss.phase === 'windup') {
    runTo(boss, hover, boss.speedX * 0.4 * travel)
    if (boss.windup < lock) face(boss, swooping ? through : player, travel * 3)
    if (!wound(boss, windup)) return
    if (swooping) return enter(boss, 'strike', (distance(boss, through) + swoop.beyond) / (boss.speedX * swoop.speed))
    breathe()
    enter(boss, 'strike', breaths)
  } else if (boss.phase === 'strike') {
    if (swooping) forward(boss, boss.speedX * swoop.speed * travel)
    if (boss.untilShot > 0) return
    if (!swooping) breathe()
    boss.slot = swooping ? 0 : 1
    catchBreath(world, boss, rest)
  } else {
    runTo(boss, hover, boss.speedX * 0.6 * travel)
    face(boss, player, travel)
    if (boss.untilShot <= 0) enter(boss, 'roam', interval)
  }
}

/** Runs wide arcs ahead of you, turns in for a dash, and every third time calls wolves instead. */
function elk(world: World, boss: Enemy, travel: number) {
  const { interval, radius, across, circling, swing, windup, lock, dash, past, rest, call, pack } = tuning.attacks.elk
  const { player } = world
  const calling = boss.slot % 3 === 2
  if (boss.phase === 'roam') {
    const angle = Math.sin(boss.age * circling) * swing
    const next = { x: player.x + Math.sin(angle) * across, z: player.z - Math.cos(angle) * radius }
    face(boss, next, travel * 4)
    runTo(boss, next, boss.speedX * travel)
    if (ready(world, boss)) enter(boss, 'windup', calling ? call : windup)
  } else if (boss.phase === 'windup') {
    if (boss.windup < lock) face(boss, player, travel * 4)
    if (!wound(boss, calling ? call : windup)) return
    if (!calling) return enter(boss, 'strike', (distance(boss, player) + past) / (boss.speedX * dash))
    let wolves = 0
    for (let i = 0; i < world.enemies.count; i++) if (world.enemies.items[i].kind === 'wolf') wolves++
    for (let i = wolves; i < pack; i++) {
      const side = i % 2 ? 1 : -1
      world.addEnemy('wolf', boss.x + side * (0.8 + i * 0.1), boss.z - 0.3, tuning.enemies.wolf.speed[0])
    }
    boss.slot++
    catchBreath(world, boss, rest)
  } else if (boss.phase === 'strike') {
    forward(boss, boss.speedX * dash * travel)
    if (boss.untilShot > 0) return
    boss.slot++
    catchBreath(world, boss, rest)
  } else if (boss.untilShot <= 0) enter(boss, 'roam', interval)
}

/** Moves like the second hand of a watch: a tick, then still. Its tail stings on the beat. */
function scorpion(world: World, boss: Enemy, travel: number) {
  const { tick, step, near, interval, windup, stings, shots, gap, speed, rest } = tuning.attacks.scorpion
  const { player } = world
  const ticking = ((boss.age % tick) + tick) % tick < step
  if (boss.phase !== 'strike' && boss.phase !== 'rest' && ticking) {
    face(boss, player, (travel * tick) / step)
    if (distance(boss, player) > near) forward(boss, (boss.speedX * travel * tick) / step)
  }
  if (boss.phase === 'roam') {
    if (ready(world, boss)) enter(boss, 'windup', windup)
  } else if (boss.phase === 'windup') {
    const over = wound(boss, windup)
    // The tail goes up in clicks, like everything else about it.
    boss.windup = Math.ceil(boss.windup * 4) / 4
    if (over) enter(boss, 'strike', stings * tick)
  } else if (boss.phase === 'strike') {
    if (beat(boss.untilShot, travel, tick)) {
      const aim = towards(boss, player)
      for (let i = 0; i < shots; i++) volley(world, boss, aim + (i - (shots - 1) / 2) * gap, speed)
    }
    if (boss.untilShot <= 0) catchBreath(world, boss, rest)
  } else if (boss.untilShot <= 0) enter(boss, 'roam', interval)
}

function enter(boss: Enemy, phase: BossPhase, travel: number) {
  boss.phase = phase
  boss.untilShot = travel
}

/** Whether it has waited long enough and is near enough that you can see the attack coming. */
function ready(world: World, boss: Enemy) {
  return boss.untilShot <= 0 && distance(boss, world.player) < tuning.boss.attackWithin
}

/** Moves the wind-up on, and says when the attack is due. */
function wound(boss: Enemy, length: number) {
  boss.windup = 1 - Math.max(0, boss.untilShot) / length
  return boss.untilShot <= 0
}

/** The opening to hit back. Bosses of later rounds of the worlds take a shorter one. */
function catchBreath(world: World, boss: Enemy, travel: number) {
  const later = stretchAt(world.player.z) >= worldKinds.length
  boss.windup = 0
  enter(boss, 'rest', later ? travel * tuning.boss.laterRest : travel)
}

/** True once in every `every` cells of a phase's countdown. */
const beat = (left: number, travel: number, every: number) =>
  Math.floor((left + travel) / every) !== Math.floor(left / every)

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)
/** Angles here are atan2(x, z), the same way headings are turned. */
const towards = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z)
const heading = (boss: Enemy) => Math.atan2(boss.dx, boss.dz)

function volley(world: World, from: Point, angle: number, speed: number) {
  world.shoot(from, Math.sin(angle) * speed, Math.cos(angle) * speed)
}

function face(boss: Enemy, at: Point, travel: number) {
  turnTowards(boss, at.x - boss.x, at.z - boss.z, tuning.bosses[boss.kind as BossKind].turn * travel)
}

function forward(boss: Enemy, cells: number) {
  boss.x += boss.dx * cells
  boss.z += boss.dz * cells
}

function runTo(boss: Enemy, to: Point, cells: number) {
  const share = Math.min(1, cells / (distance(boss, to) || 1))
  boss.x += (to.x - boss.x) * share
  boss.z += (to.z - boss.z) * share
}
