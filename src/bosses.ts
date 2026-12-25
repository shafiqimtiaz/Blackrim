import type { Enemy } from './enemies.ts'
import { turnTowards } from './steer.ts'
import { tuning } from './tuning.ts'
import type { Point, World } from './world.ts'
import { stretchAt, worldKinds } from './worlds.ts'

export type BossKind = keyof typeof tuning.bosses
export const bossKinds = Object.keys(tuning.bosses) as BossKind[]

// The stages of an attack, in `act`: move about, show what is coming, do it, catch breath.
// `timer` is the travel left in the stage, and `slot` is whatever the boss needs to remember about its attack.
const ROAMING = 0
const WINDING = 1
const STRIKING = 2
const RESTING = 3

const brains: Record<BossKind, (world: World, boss: Enemy, travel: number) => void> = {
  maul, spear, eye, ringkeeper, matriarch, metronome,
}

/** Every boss hunts the player, and comes round again from the top when outrun. */
export function moveBoss(world: World, boss: Enemy, kind: BossKind, travel: number) {
  const { returnsBeyond } = tuning.boss
  const { player } = world
  if (distance(boss, player) > returnsBeyond) {
    Object.assign(boss, { x: player.x, z: player.z - returnsBeyond + 0.2, dx: 0, dz: 1 })
    enter(boss, ROAMING, 0)
  }
  boss.timer -= travel
  brains[kind](world, boss, travel)
}

/** How high off the floor a boss is mid-leap. Up there it can't touch the player. */
export function leapHeight(boss: Enemy) {
  if (boss.kind !== 'maul' || boss.act !== STRIKING) return 0
  const { leap, height } = tuning.attacks.maul
  return Math.sin(Math.PI * Math.min(1, 1 - boss.timer / leap)) * height
}

/** Gathers itself while it shuffles closer, leaps to where you were, throws a ring of shots, then rests. */
function maul(world: World, boss: Enemy, travel: number) {
  const { interval, windup, shuffle, leap, ring, gaps, speed, rest } = tuning.attacks.maul
  const { player } = world
  if (boss.act === ROAMING) {
    face(boss, player, travel)
    forward(boss, boss.speedX * shuffle * travel)
    if (ready(world, boss)) enter(boss, WINDING, windup)
  } else if (boss.act === WINDING) {
    face(boss, player, travel * 3)
    forward(boss, boss.speedX * shuffle * travel)
    if (!wound(boss, windup)) return
    face(boss, player, Infinity)
    boss.slot = distance(boss, player)
    enter(boss, STRIKING, leap)
  } else if (boss.act === STRIKING) {
    forward(boss, (boss.slot * travel) / leap)
    if (boss.timer > 0) return
    // One way through opens a short step to one side of you, the other straight behind.
    const open = towards(boss, player) + (world.random() < 0.5 ? -gaps.aside : gaps.aside)
    ringOfShots(world, boss, ring, open, gaps.width, speed)
    catchBreath(world, boss, rest)
  } else if (boss.timer <= 0) enter(boss, ROAMING, interval)
}

/** Prowls after you, shakes, then charges down a line it can no longer change. */
function spear(world: World, boss: Enemy, travel: number) {
  const { prowl, windup, lock, past, brake, rest, shortRest, embers, emberSpeed, gap } = tuning.attacks.spear
  const { player } = world
  if (boss.act === ROAMING) {
    face(boss, player, travel)
    forward(boss, boss.speedX * prowl * travel)
    if (ready(world, boss)) enter(boss, WINDING, windup)
  } else if (boss.act === WINDING) {
    if (boss.timer > windup * (1 - lock)) face(boss, world.foresee(boss, boss.speedX), travel)
    if (wound(boss, windup)) enter(boss, STRIKING, (distance(boss, player) + past) / boss.speedX)
  } else if (boss.act === STRIKING) {
    forward(boss, boss.speedX * Math.max(0.3, Math.min(1, boss.timer / brake)) * travel)
    if (boss.timer > 0) return
    // Ending up behind you, where your guns can't reach, it soon charges back.
    catchBreath(world, boss, boss.z > player.z ? shortRest : rest)
    const back = heading(boss) + Math.PI
    for (let i = 0; i < embers; i++) volley(world, boss, back + (i - (embers - 1) / 2) * gap, emberSpeed)
  } else if (boss.timer <= 0) enter(boss, ROAMING, 0.3)
}

/** Drifts after you, spinning out two slow spirals of shots. */
function eye(world: World, boss: Enemy, travel: number) {
  const { interval, windup, strike, every, spin, arms, speed, rest } = tuning.attacks.eye
  if (boss.act !== STRIKING) {
    face(boss, world.player, travel)
    forward(boss, boss.speedX * travel)
  }
  if (boss.act === ROAMING) {
    if (ready(world, boss)) enter(boss, WINDING, windup)
  } else if (boss.act === WINDING) {
    if (wound(boss, windup)) enter(boss, STRIKING, strike)
  } else if (boss.act === STRIKING) {
    if (beat(boss.timer, travel, every)) {
      const turned = heading(boss) + (strike - boss.timer) * spin
      for (let arm = 0; arm < arms; arm++) volley(world, boss, turned + (arm * Math.PI * 2) / arms, speed)
    }
    if (boss.timer <= 0) catchBreath(world, boss, rest)
  } else if (boss.timer <= 0) enter(boss, ROAMING, interval)
}

/** Huge and slow. It spins up and throws rings with two ways through, or swings its arms at whoever is close. */
function ringkeeper(world: World, boss: Enemy, travel: number) {
  const { interval, near, spinUp, rings, apart, ring, gaps, speed, reach, arc, sweep, every, rest } =
    tuning.attacks.ringkeeper
  const { player } = world
  // Below 0 in `slot` means the arms, anything else is where the rings' way through lies.
  const sweeping = boss.slot < 0
  if (boss.act === ROAMING) {
    face(boss, player, travel)
    forward(boss, boss.speedX * travel)
    if (!ready(world, boss)) return
    boss.slot = distance(boss, player) < near ? -1 : 0
    enter(boss, WINDING, boss.slot < 0 ? reach : spinUp)
  } else if (boss.act === WINDING) {
    if (!wound(boss, sweeping ? reach : spinUp)) return
    if (sweeping) face(boss, player, Infinity)
    // Kept above 0, so that the rings are never mistaken for the arms.
    else boss.slot = towards(boss, player) + (world.random() < 0.5 ? -gaps.aside : gaps.aside) + Math.PI * 4
    enter(boss, STRIKING, sweeping ? sweep : rings * apart - 0.1)
  } else if (boss.act === STRIKING) {
    if (sweeping) {
      const along = 1 - Math.max(0, boss.timer) / sweep
      if (beat(boss.timer, travel, every)) volley(world, boss, heading(boss) + (along - 0.5) * arc, speed)
    } else if (beat(boss.timer, travel, apart)) {
      ringOfShots(world, boss, ring, boss.slot, gaps.width, speed)
      boss.slot += gaps.drift
    }
    if (boss.timer <= 0) catchBreath(world, boss, rest)
  } else if (boss.timer <= 0) enter(boss, ROAMING, interval)
}

/** Runs wide arcs ahead of you, turns in for a dash, and every third time calls its fangs instead. */
function matriarch(world: World, boss: Enemy, travel: number) {
  const { interval, radius, across, circling, swing, windup, lock, dash, past, rest, call, fangs } =
    tuning.attacks.matriarch
  const { player } = world
  const calling = boss.slot % 3 === 2
  if (boss.act === ROAMING) {
    const angle = Math.sin(boss.age * circling) * swing
    const next = { x: player.x + Math.sin(angle) * across, z: player.z - Math.cos(angle) * radius }
    face(boss, next, travel * 4)
    runTo(boss, next, boss.speedX * travel)
    if (ready(world, boss)) enter(boss, WINDING, calling ? call : windup)
  } else if (boss.act === WINDING) {
    if (boss.timer > windup * (1 - lock)) face(boss, world.foresee(boss, boss.speedX * dash), travel * 4)
    if (!wound(boss, calling ? call : windup)) return
    if (!calling) return enter(boss, STRIKING, (distance(boss, player) + past) / (boss.speedX * dash))
    let here = 0
    for (let i = 0; i < world.enemies.count; i++) if (world.enemies.items[i].kind === 'fang') here++
    for (let i = here; i < fangs; i++) {
      const side = i % 2 ? 1 : -1
      world.addEnemy('fang', boss.x + side * (0.8 + i * 0.1), boss.z - 0.3, tuning.enemies.fang.speed[0]).slot = i
    }
    boss.slot++
    catchBreath(world, boss, rest)
  } else if (boss.act === STRIKING) {
    forward(boss, boss.speedX * dash * travel)
    if (boss.timer > 0) return
    boss.slot++
    catchBreath(world, boss, rest)
  } else if (boss.timer <= 0) enter(boss, ROAMING, interval)
}

/** Moves in ticks, then holds still, and strikes on the beat. */
function metronome(world: World, boss: Enemy, travel: number) {
  const { tick, step, near, interval, windup, strikes, shots, gap, speed, rest } = tuning.attacks.metronome
  const { player } = world
  const ticking = ((boss.age % tick) + tick) % tick < step
  if ((boss.act === ROAMING || boss.act === WINDING) && ticking) {
    face(boss, player, (travel * tick) / step)
    if (distance(boss, player) > near) forward(boss, (boss.speedX * travel * tick) / step)
  }
  if (boss.act === ROAMING) {
    if (ready(world, boss)) enter(boss, WINDING, windup)
  } else if (boss.act === WINDING) {
    const over = wound(boss, windup)
    // The wind-up goes in clicks, like everything else about it.
    boss.windup = Math.ceil(boss.windup * 4) / 4
    // Just short of a whole number of beats, so that there is one burst to a strike.
    if (over) enter(boss, STRIKING, strikes * tick - 0.1)
  } else if (boss.act === STRIKING) {
    if (beat(boss.timer, travel, tick)) {
      const aim = towards(boss, world.foresee(boss, speed))
      for (let i = 0; i < shots; i++) volley(world, boss, aim + (i - (shots - 1) / 2) * gap, speed)
    }
    if (boss.timer <= 0) catchBreath(world, boss, rest)
  } else if (boss.timer <= 0) enter(boss, ROAMING, interval)
}

function enter(boss: Enemy, act: number, travel: number) {
  boss.act = act
  boss.timer = travel
}

/** Whether it has waited long enough and is near enough that you can see the attack coming. */
function ready(world: World, boss: Enemy) {
  return boss.timer <= 0 && distance(boss, world.player) < tuning.boss.attackWithin
}

/** Moves the wind-up on, and says when the attack is due. */
function wound(boss: Enemy, length: number) {
  boss.windup = 1 - Math.max(0, boss.timer) / length
  return boss.timer <= 0
}

/** The opening to hit back. A boss that is badly hurt, or of a later round of the regions, takes a shorter one. */
function catchBreath(world: World, boss: Enemy, travel: number) {
  const later = stretchAt(world.player.z) >= worldKinds.length
  const hurt = boss.hits < boss.fullHits / 2
  enter(boss, RESTING, travel * (later ? tuning.boss.laterRest : 1) * (hurt ? tuning.boss.hurtRest : 1))
}

/** True once in every `every` cells of a stage's countdown. */
const beat = (left: number, travel: number, every: number) =>
  Math.floor((left + travel) / every) !== Math.floor(left / every)

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)
/** Angles here are atan2(x, z), the same way headings are turned. */
const towards = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z)
const heading = (boss: Enemy) => Math.atan2(boss.dx, boss.dz)

function volley(world: World, from: Point, angle: number, speed: number) {
  world.shoot(from, Math.sin(angle) * speed, Math.cos(angle) * speed)
}

/** A ring of shots, open at `open` and straight across from it. */
function ringOfShots(world: World, from: Point, count: number, open: number, width: number, speed: number) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2
    if (Math.abs(Math.cos(angle - open)) < Math.cos(width / 2)) volley(world, from, angle, speed)
  }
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
