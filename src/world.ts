import {
  Arsenal, type Bullet, type BulletKind, bulletSize, ricochet, type WeaponKind,
} from './arsenal.ts'
import { type BossKind, leapHeight } from './bosses.ts'
import { bowl, type ComboKind, formCombos, pairs, strikePins } from './combos.ts'
import { type CrowdKind, type Enemy, type EnemyKind, enemyStats, isBoss, moveEnemy, shotShare } from './enemies.ts'
import { crossFork, type Fork, openFork } from './journey.ts'
import { type Gate, rushTravel, updateGate } from './gates.ts'
import type { CharacterKind, Lobby } from './lobby.ts'
import { collide, fall, lean, moveObstacle, shove, swallowed } from './physics.ts'
import { Pool } from './pool.ts'
import type { Rival, Wreck } from './save.ts'
import { tuning } from './tuning.ts'
import { freezeOnTrail, layTrail, type Moon, moveMoon } from './paths.ts'
import {
  type Ally, burst, enlist, flyBullet, moveAlly, movePup, recruit, returns, turnCoats, type TwistKind,
} from './twists.ts'
import { Waves } from './waves.ts'
import { type WorldKind, worldKinds } from './worlds.ts'

// Forward, up the screen, is -z.
export type Point = { x: number; z: number }
type Size = { width: number; length: number }
export type Shot = Point & { vx: number; vz: number; life: number; close: boolean; by: EnemyKind | null }
export type ObstacleKind = 'asteroid' | 'fragment' | 'hulk'
/** Loose things that drift, in cells per cell of travel, and turn, in radians. */
export type Obstacle = Point & {
  kind: ObstacleKind; hits: number; tint: number; vx: number; vz: number; mass: number; angle: number; spin: number
}
export type Pickup = Point & {
  kind: 'coin' | 'weapon' | 'shield' | 'bomb' | 'hourglass' | 'wreck'
  weapon: WeaponKind | null
  /** Speed left from being thrown up by the hole. */
  vx: number
  vz: number
}
export type Death = 'enemy' | 'hole'
/** Everything with a body that breaks into shards. */
export type BodyKind = CharacterKind | EnemyKind | Obstacle['kind']
export type GameEvent =
  | { type: 'wave'; wave: number; bonus: number }
  | { type: 'boss'; boss: BossKind }
  | { type: 'shoot'; bullet: BulletKind }
  | { type: 'enemyShoot' }
  | { type: 'hit' }
  /** A small burst where something struck. */
  | { type: 'spark'; x: number; z: number; from: SparkKind }
  /** A body comes apart. It was heading along dx, dz and the blow came along pushX, pushZ. */
  | { type: 'break'; x: number; z: number; kind: BodyKind; dx: number; dz: number; pushX: number; pushZ: number }
  /** Two bodies knock together, hard enough to hurt. `rock` if one is a rock that hit an enemy. */
  | { type: 'knock'; x: number; z: number; rock?: boolean }
  /** The hole has it. */
  | { type: 'swallow'; x: number; z: number; kind: BodyKind }
  | { type: 'blast'; x: number; z: number; radius: number }
  /** `chain` is the heat before it, for the climbing note and buzz. */
  | { type: 'kill'; x: number; z: number; kind: EnemyKind; points: number; chain: number }
  /** The ship burns a level hotter, from 1. */
  | { type: 'heat'; level: number }
  | { type: 'coin' }
  | { type: 'shield' }
  | { type: 'shieldBreak' }
  | { type: 'bomb' }
  | { type: 'hourglass' }
  /** A near miss. */
  | { type: 'close'; x: number; z: number; points: number }
  /** The clock is full, and a tap can stop time. */
  | { type: 'charged' }
  | { type: 'stop' }
  | { type: 'resume' }
  | { type: 'revive' }
  /** A weapon is had, and where it was. */
  | { type: 'weapon'; weapon: WeaponKind; x: number; z: number }
  /** A pack comes in behind a captain. */
  | { type: 'captain' }
  /** The last ship has been reached or left behind. */
  | { type: 'passed' }
  /** The captain fell, and its pack with it. */
  | { type: 'rout' }
  /** A risky gate was flown into, and later come out of alive. */
  | { type: 'gate' }
  | { type: 'prize' }
  /** `by` is the kind that did it: null for the hole, and whatever has no owner. */
  | { type: 'death'; cause: Death; by: EnemyKind | null }
  /** The rival is broken. */
  | { type: 'revenge'; x: number; z: number; coins: number }
  | { type: 'start' }
  | { type: 'poor'; price: number }
  | { type: 'gift' }
  /** The hard mode pad was touched. */
  | { type: 'hard'; locked: boolean }
  | { type: 'character'; character: CharacterKind }
  /** And a twist. */
  | { type: 'twist'; twist: TwistKind; x: number; z: number }
  /** Two halves have fused. */
  | { type: 'combo'; combo: ComboKind }
  /** The ship has grown, for this run. */
  | { type: 'evolve'; part: 'blades' | 'guns'; level: number }
  /** The hole has had its fill, and throws up loot from here on its rim. */
  | { type: 'burst'; x: number; z: number }
  /** The path has closed on itself. */
  | { type: 'lasso'; points: Point[] }
  /** Something the hole ate has paid. */
  | { type: 'bait'; x: number; z: number; points: number }
  /** A region begins, the first one too. */
  | { type: 'region'; kind: WorldKind }
export type SparkKind = BulletKind | 'shot' | 'player'

export function overlaps(a: Point, aSize: Size, b: Point, bSize: Size): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < aSize.width + bSize.width &&
    Math.abs(a.z - b.z) * 2 < aSize.length + bSize.length
  )
}

/** The space between two bodies, below 0 when they overlap. */
function gapBetween(a: Point, aSize: Size, b: Point, bSize: Size) {
  return Math.max(
    Math.abs(a.x - b.x) - (aSize.width + bSize.width) / 2,
    Math.abs(a.z - b.z) - (aSize.length + bSize.length) / 2,
  )
}

export class World {
  player: Point = { x: 0, z: 0 }
  arsenal = new Arsenal()
  bullets = new Pool<Bullet>(600, () => ({
    kind: 'gun', x: 0, z: 0, dx: 0, dz: -1, life: 0, side: 0, power: 1, back: false, struck: [], mate: false, again: 0, grown: 1,
    bore: 1,
  }))
  pickups = new Pool<Pickup>(64, () => ({ kind: 'coin', x: 0, z: 0, weapon: null, vx: 0, vz: 0 }))
  enemies = new Pool<Enemy>(128, () => ({
    kind: 'shard', x: 0, z: 0, dx: 0, dz: 1, speedX: 0, hits: 0, fullHits: 0, age: 0, untilShot: 0, tint: 0,
    frozen: 0, coins: 0, pack: 0, slot: 0, act: 0, timer: 0, windup: 0, pushX: 0, pushZ: 0, close: false,
    captain: false, loot: null, slide: 0, bounty: 0,
  }))
  shots = new Pool<Shot>(256, () => ({ x: 0, z: 0, vx: 0, vz: 0, life: 0, close: false, by: null }))
  obstacles = new Pool<Obstacle>(48, () => ({
    kind: 'asteroid', x: 0, z: 0, hits: 0, tint: 0, vx: 0, vz: 0, mass: 1, angle: 0, spin: 0,
  }))
  horizonZ = tuning.hole.startBehind
  /** Total distance moved in any direction while time ran. This is the world's clock. */
  travel = 0
  /** Total distance the player moved, also while time stood still. */
  stride = 0
  waves = new Waves()
  /** The regions of this run so far. The next is added as the player takes one of the ways on. */
  route: WorldKind[]
  /** The ways on, from when a boss falls until the player crosses its border. */
  fork: Fork | null = null
  /** The risky gate adrift, and the forward cells at which the next is due. */
  gate: Gate | null = null
  gateDue: number | null = null
  /** Seconds left of a gate's rush, in which time runs on without the finger. */
  rush = 0
  /** Where each region gave way to the next. The last one gives way to the collapse. */
  borders: number[] = []
  /** Seconds lasted in the collapse. */
  collapse = 0
  /** What happened since the page last looked. The page empties it. */
  events: GameEvent[] = []
  score = 0
  started = false
  death: Death | null = null
  /** Cells per second. */
  velocity: Point = { x: 0, z: 0 }
  /** Which way the player has been going of late, up to one cell per cell of travel. */
  heading: Point = { x: 0, z: 0 }
  shield = false
  /** Travel left during which nothing but the black hole can end the run. */
  safeTravel = 0
  /** Seconds left of the same safety, after a revive. */
  safeSeconds = 0
  /** How full the clock is, from 0 to 1. Near misses fill it. */
  charge = 0
  /** Travel left during which the player moves and nothing else does. */
  stopTravel = 0
  /** The player's past self, which runs the same path a little behind and fights along. */
  echo: Point | null = null
  private echoTravel = 0
  private path: (Point & { stride: number })[] = []
  revived = false
  hard = false
  /** Kills and near misses in a row, and the most there have been. */
  heat = 0
  bestHeat = 0
  /** Cells flown since the last. */
  private cooling = 0
  character: CharacterKind
  /** The start area, until the player crosses the first line. */
  lobby: Lobby | null
  /** The last ship, taken over from the save as the run starts. */
  wreck: Wreck | null = null
  private wreckOut = false
  private wreckPassed = false
  /** The old weapon has been taken back, not only passed. */
  wreckTaken = false
  /** What got the player last time, taken over from the save as the run starts. */
  rival: Rival | null = null
  /** Packs that lost their captain in this step. */
  private broken: number[] = []
  twists = new Set<TwistKind>()
  combos = new Set<ComboKind>()
  /** How often what is launched now comes back, see Windbag. */
  swings = 0
  /** The last enemies the hole ate, for it to spit up again. */
  meals: CrowdKind[] = []
  /** The ships won, which open more twists. */
  won: CharacterKind[]
  /** Seconds rested towards a held breath's heavier volley. */
  rested = 0
  /** How many times as hard what is launched now hits. */
  power = 1
  /** Which way the ship fires, 0 is up the screen and positive is right. */
  aim = 0
  /** Where the player has been of late, oldest first. */
  trail: Point[] = []
  moon: Moon | null = null
  allies = new Pool<Ally>(32, () => ({ kind: 'shard', x: 0, z: 0, dx: 0, dz: -1, life: 0, untilHit: 0 }))
  pup: (Point & { rest: number }) | null = null
  /** Enemies swallowed towards the next burst. */
  eaten = 0
  /** Enemies broken since Mutiny last took one. */
  sinceMutiny = 0
  /** Seconds the player's shots still fly on once it stops. */
  private lastWord = 0
  /** The share of its size a shaved ship is down to. */
  shave = 1
  /** What the ship has grown in this run, 0 to 2 each, and the near misses and cells near the hole that grew it. */
  blades = 0
  guns = 0
  misses = 0
  boldCells = 0
  /** Enemies missed in this step, for the blades to cut once nothing walks over them. */
  private grazed: Enemy[] = []

  private pending: Point = { x: 0, z: 0 }
  readonly random: () => number

  constructor(random: () => number = Math.random, lobby: Lobby | null = null) {
    this.random = random
    this.lobby = lobby
    this.character = lobby?.save.character ?? 'needle'
    this.route = [lobby?.region ?? 'drift']
    this.won = [...(lobby?.save.won ?? [])]
  }

  get size(): Size {
    const { width, length } = tuning.characters[this.character]
    return { width: width * this.shave, length: length * this.shave }
  }

  /** The nearer the hole, the more everything pays. */
  get multiplier() {
    const behind = this.horizonZ - this.player.z
    return this.lobby ? 1 : tuning.hole.pays.find(({ within }) => behind < within)?.times ?? 1
  }

  /** Fast enough to break a light enemy by flying into it. */
  get ramming() {
    return this.twists.has('ram') && Math.hypot(this.velocity.x, this.velocity.z) > tuning.twists.ram.speed
  }

  /** A Snowball at full speed, which nothing but a boss stops. */
  get unstoppable() {
    return this.combos.has('comet') && this.ramming && this.stopTravel <= 0
  }

  /** How many regions lie behind a place. */
  stretchAt(z: number) {
    return this.borders.filter((border) => z <= border).length
  }

  regionAt(z: number): WorldKind {
    return this.route[Math.min(this.stretchAt(z), this.route.length - 1)]
  }

  get collapsing() {
    return this.stretchAt(this.player.z) === worldKinds.length
  }

  /** 0 while the black hole is off screen, 1 when it touches the player. */
  get danger() {
    const touching = tuning.player.length / 2
    const gap = (this.horizonZ - this.player.z - touching) / (tuning.hole.dangerBehind - touching)
    return this.death ? 0 : Math.max(0, Math.min(1, 1 - gap))
  }

  /** The rim of the hole as it is drawn, straight below the player. What drifts past is swallowed there. */
  get rimZ() {
    const { trueUntil, beyondShare } = tuning.hole
    const behind = this.horizonZ - this.player.z
    return this.player.z + Math.min(behind, trueUntil + (behind - trueUntil) * beyondShare)
  }

  drag(x: number, z: number) {
    if (this.death) return
    this.started = true
    this.pending.x += x * tuning.player.dragGain
    this.pending.z += z * tuning.player.dragGain
  }

  update(seconds: number) {
    if (this.death || !this.started) {
      this.velocity = { x: 0, z: 0 }
      return
    }
    const { settleSeconds, maxSpeed } = tuning.player
    const reach = maxSpeed * settleSeconds
    const wanted = Math.hypot(this.pending.x, this.pending.z)
    const pushed = rushTravel(this, seconds)
    if (wanted || pushed) this.safeSeconds -= seconds
    if (wanted > reach) {
      this.pending.x *= reach / wanted
      this.pending.z *= reach / wanted
    }
    const share = wanted < 0.001 ? 1 : 1 - Math.exp(-seconds / settleSeconds)
    const moveX = this.pending.x * share
    const moveZ = this.pending.z * share
    this.pending.x -= moveX
    this.pending.z -= moveZ

    this.velocity = { x: moveX / seconds, z: moveZ / seconds }
    const travel = Math.hypot(moveX, moveZ)
    // The world's share of it, which in a rush can be more than the finger's.
    const run = Math.max(travel, pushed)
    if (travel) this.lastWord = tuning.twists.lastWord.seconds
    else if (!pushed) {
      this.flyOn(seconds)
      // Not while time is stopped: resting is paid for by the hole creeping on.
      if (this.twists.has('heldBreath') && this.stopTravel <= 0) {
        this.rested = Math.min(tuning.twists.heldBreath.seconds, this.rested + seconds)
      }
    }
    const steps = Math.ceil(run / tuning.maxStepTravel)
    for (let i = 0; i < steps && !this.death; i++) {
      this.movePlayer(moveX / steps, moveZ / steps)
      const settled = Math.min(1, (run / steps) * 3)
      this.heading.x += (moveX / run - this.heading.x) * settled
      this.heading.z += (moveZ / run - this.heading.z) * settled
      if (this.twists.has('looseCannon') && Math.hypot(this.heading.x, this.heading.z) > 0.2) {
        this.aim = Math.atan2(this.heading.x, -this.heading.z)
      }
      this.runWorld(run / steps)
    }
    if (!this.death && !this.lobby && this.stopTravel <= 0) this.moveHole(seconds, travel / seconds)
    // The rush's clock waits out a Full Stop.
    if (this.rush > 0 && this.stopTravel <= 0 && !this.death && (this.rush -= seconds) <= 0) this.comeOut()
  }

  private comeOut() {
    this.rush = 0
    this.events.push({ type: 'prize' })
    burst(this)
  }

  addEnemy(kind: EnemyKind, x: number, z: number, speedX: number, dx = 0, dz = 1): Enemy {
    const { toughFromWave, toughStep, toughMost } = tuning.waves
    const hits = isBoss(kind) ? tuning.boss.hits[Math.min(this.borders.length, tuning.boss.hits.length - 1)] : tuning.enemies[kind].hits
    const same = kind === 'geode' || kind === 'courier' || isBoss(kind)
    const extra = same ? 0 : Math.min(toughMost, Math.max(0, this.waves.wave - toughFromWave + 1) * toughStep)
    const { hard } = tuning
    const toughened = Math.round(hits * (1 + extra) * (this.hard ? hard.hits : 1))
    const enemy = this.enemies.spawn()
    // The pool hands old bodies out again. A bullet that went through the last one has not hit this one.
    this.bullets.each(({ struck }) => {
      const i = struck.indexOf(enemy)
      if (i >= 0) struck[i] = null
    })
    return Object.assign(enemy, {
      kind, x, z, dx, dz, speedX: speedX * (this.hard ? hard.speed : 1), age: 0, untilShot: 0.5, tint: 0, frozen: 0,
      coins: 0, hits: toughened, fullHits: toughened, pack: 0, slot: 0, act: 0, timer: 0, windup: 0, pushX: 0, pushZ: 0,
      close: false, captain: false, loot: null, slide: 0, bounty: 0,
    })
  }

  promote(enemy: Enemy, loot: TwistKind | null = null) {
    const { hits, atLeast } = tuning.captain
    enemy.captain = true
    enemy.loot = loot
    enemy.hits = enemy.fullHits = Math.max(atLeast, enemy.hits * hits)
    this.events.push({ type: 'captain' })
  }

  /** Where the player will be when something at this speed gets there from here, if it keeps its course. */
  foresee(from: Point, speed: number): Point {
    const { player, heading } = this
    const { share, most } = tuning.foresight
    const x = player.x - from.x
    const z = player.z - from.z
    const distance = Math.hypot(x, z) || 1
    const fleeing = (heading.x * x + heading.z * z) / distance
    const ahead = Math.min(most, distance / Math.max(0.1, speed - fleeing)) * share
    return { x: player.x + heading.x * ahead, z: player.z + heading.z * ahead }
  }

  shoot(from: Point & { kind?: EnemyKind }, vx: number, vz: number) {
    const { x, z, kind: by = null } = from
    Object.assign(this.shots.spawn(), { x, z, vx, vz, life: tuning.shot.lifeTravel, close: false, by })
    this.events.push({ type: 'enemyShoot' })
  }

  /** Angle 0 is up the screen, positive is right. */
  launch(kind: BulletKind, x: number, z: number, angle: number) {
    const bullet = this.bullets.spawn()
    const { life } = tuning.bullets[kind]
    const [dx, dz] = [Math.sin(angle), -Math.cos(angle)]
    const again = returns(kind) ? this.swings : 0
    Object.assign(bullet, {
      kind, x, z, dx, dz, life, side: 0, power: this.power, back: false, mate: false, again, grown: 1, bore: 1,
    })
    bullet.struck.length = 0
    return bullet
  }

  /** Spends a full clock: for a few cells the player moves and fires while everything else stands still. */
  stopTime() {
    if (this.charge < 1 || this.death || this.lobby) return
    this.charge = 0
    this.stopTravel = tuning.stop.travel
    this.events.push({ type: 'stop' })
    if (this.twists.has('turncoat')) turnCoats(this)
  }

  /** Winds a lost run back, once. Nothing moves until the player does. */
  revive() {
    const { safeSeconds, clears } = tuning.revive
    this.death = null
    this.revived = true
    this.started = false
    this.safeSeconds = safeSeconds
    this.pending = { x: 0, z: 0 }
    this.horizonZ = this.player.z + tuning.hole.startBehind
    this.shots.filter((shot) => !this.within(shot, clears))
    this.enemies.filter((enemy) => isBoss(enemy.kind) || !this.within(enemy, clears))
    this.events.push({ type: 'revive' })
  }

  /** Reports it gone and returns false, to end a filter with. */
  swallow({ x, z, kind }: Enemy | Obstacle, times = 1) {
    this.events.push({ type: 'swallow', x, z, kind })
    if (!(kind in tuning.enemies)) return false
    this.eaten++
    this.meals.push(kind as CrowdKind)
    if (this.meals.length > tuning.combos.spatBack.most) this.meals.shift()
    if (this.twists.has('bait')) {
      const points = this.earn(enemyStats[kind as EnemyKind].points * times)
      this.events.push({ type: 'bait', x, z, points })
    }
    return false
  }

  private within(at: Point, radius: number) {
    return Math.hypot(at.x - this.player.x, at.z - this.player.z) < radius
  }

  /** Slides along whatever is in the way and leans on it. Time still runs, so it can also be shot down. */
  private movePlayer(x: number, z: number) {
    const from = { ...this.player }
    this.player.x += x
    const beside = this.obstacleAt(this.player, this.size)
    if (beside && this.unstoppable) this.damage(beside, Infinity)
    else if (beside) {
      this.player.x = from.x
      if (this.stopTravel <= 0) lean(beside, x, 0)
    }
    this.player.z += z
    const ahead = this.obstacleAt(this.player, this.size)
    if (ahead && this.unstoppable) this.damage(ahead, Infinity)
    else if (ahead) {
      this.player.z = from.z
      if (this.stopTravel <= 0) lean(ahead, 0, z)
    }
    if (this.multiplier >= tuning.evolve.guns.near) {
      this.boldCells += Math.max(0, from.z - this.player.z)
      this.evolve('guns', this.boldCells)
    }
  }

  private evolve(part: 'blades' | 'guns', done: number) {
    const level = tuning.evolve[part].at.filter((at) => done >= at).length
    if (level <= this[part]) return
    this[part] = level
    this.events.push({ type: 'evolve', part, level })
  }

  private cut() {
    if (!this.grazed.length) return
    for (const enemy of this.grazed) this.damage(enemy, tuning.evolve.blades.cut[this.blades - 1], undefined, true)
    this.grazed.length = 0
    this.breakPacks()
  }

  private obstacleAt(at: Point, size: Size): Obstacle | undefined {
    return this.obstacles.find((obstacle) => overlaps(at, size, obstacle, tuning.obstacles[obstacle.kind]))
  }

  private runWorld(travel: number) {
    this.stride += travel
    this.moveEcho(travel)
    if (this.lobby) {
      this.travel += travel
      this.arsenal.follow(this, travel)
      return this.lobby.update(this)
    }
    this.meetWreck()
    crossFork(this)
    updateGate(this)
    if (this.stopTravel > 0) return this.runStopped(travel)
    this.travel += travel
    this.safeTravel -= travel
    this.cool(travel)
    this.waves.update(this, travel)
    if (this.twists.has('lasso') || this.twists.has('coldTrail')) layTrail(this)
    this.arsenal.update(this, travel)
    this.bullets.filter((bullet) => flyBullet(this, bullet, travel))
    this.enemies.filter((enemy) => {
      moveEnemy(this, enemy, travel)
      if (isBoss(enemy.kind)) return true
      if (swallowed(this, enemy)) return this.swallow(enemy)
      return Math.abs(enemy.x - this.player.x) < tuning.waves.leaveSideways
    })
    this.obstacles.filter((obstacle) => {
      if (!moveObstacle(this, obstacle, travel)) return this.swallow(obstacle)
      return Math.hypot(obstacle.x - this.player.x, obstacle.z - this.player.z) < tuning.waves.lostBeyond
    })
    if (this.combos.has('pins')) strikePins(this)
    if (this.eaten >= tuning.hole.burst.every) {
      this.eaten = 0
      burst(this)
    }
    this.allies.filter((ally) => {
      if (moveAlly(this, ally, travel)) return true
      this.break(ally, ally.kind, ally.dx, ally.dz, { x: 0, z: 0 })
      return false
    })
    if (this.twists.has('pup')) movePup(this, travel, true)
    if (this.twists.has('moon')) moveMoon(this, travel)
    if (this.twists.has('coldTrail')) freezeOnTrail(this)
    collide(this)
    this.shots.filter((shot) => {
      const down = fall(this, shot)
      shot.vx += down.x * travel
      shot.vz += down.z * travel
      shot.x += shot.vx * travel
      shot.z += shot.vz * travel
      shot.life -= travel
      if (!this.obstacleAt(shot, tuning.shot)) return shot.life > 0 && !swallowed(this, shot)
      this.events.push({ type: 'spark', x: shot.x, z: shot.z, from: 'shot' })
      return false
    })
    this.collect(travel)
    this.landBullets()
    this.breakPacks()
    if (this.ramming) this.ramThrough()
    if (this.safeTravel > 0 || this.safeSeconds > 0) return
    const hit = this.touched()
    this.cut()
    if (!hit) return
    if (this.shield) this.breakShield()
    else this.die('enemy', 'by' in hit ? hit.by : hit.kind)
  }

  /** It comes up ahead like any spawn, and going past it counts once. */
  private meetWreck() {
    const { wreck, player } = this
    if (!wreck) return
    if (this.wreckOut) {
      if (player.z < wreck.z) this.passWreck()
      return
    }
    if (wreck.z < player.z - tuning.waves.spawnAhead) return
    this.wreckOut = true
    const { aside, nearest } = tuning.wreck
    // One left by the start still comes in ahead.
    wreck.z = Math.min(wreck.z, player.z - nearest)
    const x = player.x + (this.random() * 2 - 1) * aside
    this.drop('wreck', { x, z: wreck.z }, 0, wreck.weapon)
  }

  private passWreck() {
    if (this.wreckPassed) return
    this.wreckPassed = true
    this.events.push({ type: 'passed' })
  }

  private salvage(wreck: Pickup) {
    this.passWreck()
    this.wreckTaken = this.take(wreck.weapon, wreck)
  }

  /** Has a weapon taken from here, or coins if there is no room for it. Returns whether there was. */
  private take(weapon: WeaponKind | null, at: Point) {
    const room = weapon !== null && this.arsenal.offers().includes(weapon)
    if (room) this.arm(weapon, at)
    else for (let i = 0; i < tuning.arms.coins; i++) this.drop('coin', at, 0.45)
    return room
  }

  /** Time stands still, but the player's own weapons still fire. Their bullets hang where they left the barrel. */
  private runStopped(travel: number) {
    this.arsenal.update(this, travel)
    if (this.twists.has('pup')) movePup(this, travel, false)
    this.collect(travel)
    this.stopTravel -= travel
    if (this.stopTravel > 0) return
    this.safeTravel = Math.max(this.safeTravel, tuning.stop.safeTravel)
    this.events.push({ type: 'resume' })
  }

  private ramThrough() {
    for (let i = this.enemies.count - 1; i >= 0; i--) {
      const enemy = this.enemies.items[i]
      if (isBoss(enemy.kind) || (!this.unstoppable && tuning.enemies[enemy.kind].mass > tuning.twists.ram.mass)) continue
      if (!overlaps(this.player, this.size, enemy, enemyStats[enemy.kind])) continue
      this.damage(enemy, Infinity, { x: this.velocity.x / 3, z: this.velocity.z / 3 })
    }
    // A boss's shots can still stop it.
    if (!this.unstoppable || this.boss) return
    this.shots.filter((shot) => {
      if (!overlaps(this.player, this.size, shot, tuning.shot)) return true
      this.events.push({ type: 'spark', x: shot.x, z: shot.z, from: 'player' })
      return false
    })
  }

  /** What touches the player, if anything does. Whatever only just misses fills the clock, once each. */
  private touched() {
    const nears = (at: Point & { close: boolean }, size: Size, enemy?: Enemy) => {
      const gap = gapBetween(this.player, this.size, at, size)
      if (gap >= 0 && gap < tuning.close.gap && !at.close) {
        at.close = true
        this.nearMiss(at)
        if (enemy && this.blades) this.grazed.push(enemy)
      }
      return gap < 0
    }
    return (
      this.enemies.find((enemy) => !enemy.slide && leapHeight(enemy) < 0.3 && nears(enemy, enemyStats[enemy.kind], enemy)) ??
      this.shots.find((shot) => nears(shot, tuning.shot))
    )
  }

  private nearMiss({ x, z }: Point) {
    const { charge } = tuning.close
    this.warm()
    const points = this.earn(tuning.close.points)
    this.events.push({ type: 'close', x, z, points })
    this.evolve('blades', ++this.misses)
    const { step, least } = tuning.twists.closeShave
    if (this.twists.has('closeShave')) this.shave = Math.max(least, this.shave - step)
    if (this.twists.has('tailgater')) {
      this.arsenal.volley(this, { x, z })
      this.events.push({ type: 'spark', x, z, from: 'player' })
    }
    if (this.charge >= 1) return
    this.charge = Math.min(1, this.charge + charge)
    if (this.charge === 1) this.events.push({ type: 'charged' })
  }

  /** Returns what it comes to with the hole as near as it is. */
  private earn(points: number) {
    const { multiplier } = this
    this.score += points * multiplier
    return points * multiplier
  }

  /** 0 to 3. */
  get heatLevel() {
    return tuning.heat.at.filter((from) => this.heat >= from).length
  }

  private warm() {
    this.heat++
    this.bestHeat = Math.max(this.bestHeat, this.heat)
    this.cooling = 0
    if (tuning.heat.at.includes(this.heat)) this.events.push({ type: 'heat', level: this.heatLevel })
  }

  /** Only flying on cools the ship. Standing still never does. */
  private cool(travel: number) {
    this.cooling += travel
    if (this.cooling < tuning.heat.lasts) return
    this.cooling = 0
    this.heat = tuning.heat.at[this.heatLevel - 2] ?? 0
  }

  private moveEcho(travel: number) {
    this.path.push({ ...this.player, stride: this.stride })
    while (this.path[0].stride < this.stride - tuning.echo.behind) this.path.shift()
    this.echoTravel -= travel
    this.echo = this.echoTravel > 0 ? this.path[0] : null
  }

  private moveHole(seconds: number, playerSpeed: number) {
    const { creepSpeed, chaseSpeed, chaseAtPlayerSpeed, maxBehind } = tuning.hole
    const along = Math.min(1, this.stretchAt(this.player.z) / (worldKinds.length - 1))
    const now = ([first, last]: number[]) => first + (last - first) * along
    if (this.collapsing) this.collapse += seconds
    const { speed, after } = tuning.collapse
    const chase = Math.min(1, playerSpeed / chaseAtPlayerSpeed)
    const gaining = speed * (this.collapse / after) ** 2
    this.horizonZ -= (now(creepSpeed) + (now(chaseSpeed) - now(creepSpeed)) * chase + gaining) * seconds
    this.horizonZ = Math.min(this.horizonZ, this.player.z + now(maxBehind))
    if (this.horizonZ < this.player.z + tuning.player.length / 2) this.die('hole')
  }

  private collect(travel: number) {
    const { magnetSpeedX } = tuning.pickup
    const slowed = Math.exp(-tuning.hole.burst.slows * travel)
    this.pickups.filter((pickup) => {
      pickup.x += pickup.vx * travel
      pickup.z += pickup.vz * travel
      pickup.vx *= slowed
      pickup.vz *= slowed
      const magnet = pickup.weapon ? tuning.arms.magnet : tuning.pickup.magnet
      const x = this.player.x - pickup.x
      const z = this.player.z - pickup.z
      const distance = Math.hypot(x, z)
      if (distance < magnet && distance > 0) {
        const pull = Math.min(1, (magnetSpeedX * travel) / distance)
        pickup.x += x * pull
        pickup.z += z * pull
      }
      if (!overlaps(this.player, this.size, pickup, tuning.pickup)) return !swallowed(this, pickup)
      this.pickUp(pickup)
      return false
    })
  }

  private pickUp(pickup: Pickup) {
    const { kind, weapon } = pickup
    if (kind === 'wreck') return this.salvage(pickup)
    if (kind === 'weapon') return void this.take(weapon, pickup)
    if (kind === 'shield') this.shield = true
    if (kind === 'bomb') this.blast(tuning.crates.bombBlast)
    if (kind === 'hourglass') this.echoTravel = tuning.echo.travel
    this.events.push({ type: kind })
  }

  private breakShield() {
    const { shieldBlast, shieldSafeTravel } = tuning.crates
    this.shield = false
    this.shave = 1
    this.safeTravel = shieldSafeTravel
    this.blast(shieldBlast)
    this.heat = 0
    this.events.push({ type: 'shieldBreak' })
  }

  /** Clears shots and enemies around the player. Bosses only lose a share of their hits. */
  private blast(radius: number) {
    this.events.push({ type: 'blast', ...this.player, radius })
    this.shots.filter((shot) => !this.within(shot, radius))
    for (let i = this.enemies.count - 1; i >= 0; i--) {
      const enemy = this.enemies.items[i]
      if (!this.within(enemy, radius)) continue
      const push = { x: enemy.x - this.player.x, z: enemy.z - this.player.z }
      this.damage(enemy, isBoss(enemy.kind) ? enemy.fullHits * tuning.crates.bossShare : enemy.hits, push)
    }
  }

  get boss(): Enemy | undefined {
    return this.enemies.find((enemy) => isBoss(enemy.kind))
  }

  arm(weapon: WeaponKind, { x, z }: Point = this.player) {
    this.arsenal.add(weapon, this.player)
    this.events.push({ type: 'weapon', weapon, x, z })
    formCombos(this)
  }

  /** A twist takes the place of the one before, unless the two make a combo. */
  gain(twist: TwistKind, { x, z }: Point = this.player) {
    this.twists = new Set([...this.twists].filter((held) => pairs(held, twist))).add(twist)
    if (!this.twists.has('pup')) this.pup = null
    if (!this.twists.has('moon')) this.moon = null
    this.trail = []
    this.shave = 1
    this.aim = this.rested = 0
    this.events.push({ type: 'twist', twist, x, z })
    formCombos(this)
  }

  private landBullets() {
    this.bullets.filter((bullet) => {
      const stats = tuning.bullets[bullet.kind]
      if (stats.lob || stats.pull) return true
      const size = bulletSize(bullet)
      // Not by its box, which may lie on its side.
      const damage = stats.damage * (stats.swell ? size.length / stats.length : 1) * bullet.power * bullet.bore
      // One that flies on may strike more than one body in the same step.
      for (;;) {
        const target =
          this.enemies.find(
            (enemy) => !enemy.slide && overlaps(bullet, size, enemy, enemyStats[enemy.kind]) && !bullet.struck.includes(enemy),
          ) ?? this.obstacleAt(bullet, size)
        if (!target) return true
        this.events.push({ type: 'spark', x: bullet.x, z: bullet.z, from: bullet.kind })
        if ('frozen' in target && stats.freeze) this.freeze(target, stats.freeze)
        const push = { x: bullet.dx * stats.push, z: bullet.dz * stats.push }
        if (stats.splash) this.explode(bullet, stats.splash, damage, stats.push)
        else this.damage(target, damage * shotShare(target, bullet), push, stats.freeze > 0)
        if (bullet.mate && 'frozen' in target) enlist(this, target)
        if (stats.splash || !('frozen' in target)) return false
        // A Windbag's volley goes through them all, to come back.
        if (bullet.again) {
          bullet.struck.push(target)
          continue
        }
        if (stats.bounces) return ricochet(this, bullet, target)
        const light = !isBoss(target.kind) && tuning.enemies[target.kind].mass < stats.through
        if (!stats.pierce && !light) return false
        bullet.struck.push(target)
      }
    })
  }

  freeze(enemy: Enemy, travel: number) {
    if (isBoss(enemy.kind) && enemy.frozen > -tuning.boss.thawTravel) return
    enemy.frozen = travel
  }

  explode(at: Point, radius: number, damage: number, push: number) {
    const reach = { width: radius * 2, length: radius * 2 }
    const point = { x: at.x, z: at.z }
    this.events.push({ type: 'blast', ...point, radius })
    for (let i = this.enemies.count - 1; i >= 0; i--) {
      const enemy = this.enemies.items[i]
      if (!overlaps(point, reach, enemy, enemyStats[enemy.kind])) continue
      const away = Math.atan2(enemy.x - point.x, enemy.z - point.z)
      this.damage(enemy, damage, { x: Math.sin(away) * push, z: Math.cos(away) * push })
    }
    for (let i = this.obstacles.count - 1; i >= 0; i--) {
      const obstacle = this.obstacles.items[i]
      if (overlaps(point, reach, obstacle, tuning.obstacles[obstacle.kind])) this.damage(obstacle, damage)
    }
    shove(this, point, radius * tuning.collide.blastReach, push)
  }

  /** The push is a direction and a strength. Heavier enemies move less. A cold blow leaves a frozen one where it is. */
  damage(target: Enemy | Obstacle, amount: number, push: Point = { x: 0, z: 0 }, cold = false) {
    if ('pushX' in target) {
      // A pin is past harming: it breaks where it stops.
      if (target.slide) return
      if (this.combos.has('pins') && !cold && target.frozen > 0 && !isBoss(target.kind)) return bowl(this, target, push)
    }
    target.hits -= 'pushX' in target && this.led(target) ? amount * tuning.captain.share : amount
    target.tint = tuning.hitTintTravel
    if (target.hits > 0) {
      this.events.push({ type: 'hit' })
      if (!('pushX' in target)) {
        target.vx += push.x / target.mass
        target.vz += push.z / target.mass
      } else if (!isBoss(target.kind)) {
        const { mass } = tuning.enemies[target.kind]
        target.pushX += push.x / mass
        target.pushZ += push.z / mass
      }
      return
    }
    if (!('pushX' in target)) return this.shatter(target, push)
    const enemy = target
    this.enemies.remove(enemy)
    const points = this.earn(enemyStats[enemy.kind].points)
    if (this.moon) this.moon.kills++
    this.events.push({ type: 'kill', x: enemy.x, z: enemy.z, kind: enemy.kind, points, chain: this.heat })
    this.warm()
    this.break(enemy, enemy.kind, enemy.dx, enemy.dz, push)
    if (this.twists.has('mutiny') && ++this.sinceMutiny === tuning.twists.mutiny.every) {
      this.sinceMutiny = 0
      recruit(this, enemy)
    }
    if (enemy.captain) this.broken.push(enemy.pack)
    if (enemy.bounty) this.events.push({ type: 'revenge', x: enemy.x, z: enemy.z, coins: enemy.bounty })
    // A courier come back as the rival carries a power like any captain.
    if (enemy.kind === 'courier' && !enemy.captain) this.take(enemy.loot as WeaponKind | null, enemy)
    else if (enemy.loot) this.gain(enemy.loot as TwistKind, enemy)
    if (isBoss(enemy.kind)) {
      this.borders.push(this.player.z - tuning.region.nextAhead)
      openFork(this)
    }
    for (let i = 0; i < enemy.coins; i++) this.drop('coin', enemy, 0.45)
    const { wreckMass, wreckShove } = tuning.collide
    if (isBoss(enemy.kind) || tuning.enemies[enemy.kind].mass >= wreckMass) shove(this, enemy, wreckShove.reach, wreckShove.strength)
  }

  /** Whether a captain other than itself looks after it. */
  private led({ pack, captain }: Enemy) {
    return !captain && this.enemies.some((enemy) => enemy.captain && enemy.pack === pack)
  }

  private breakPacks() {
    for (const pack of this.broken) {
      this.events.push({ type: 'rout' })
      for (let i = this.enemies.count - 1; i >= 0; i--) {
        const enemy = this.enemies.items[i]
        if (enemy.pack !== pack) continue
        this.damage(enemy, enemy.hits)
      }
    }
    this.broken.length = 0
  }

  /** The last word: the player's shots fly on while everything else waits. */
  private flyOn(seconds: number) {
    if (!this.twists.has('lastWord') || this.lastWord <= 0 || this.stopTravel > 0) return
    const flown = Math.min(seconds, this.lastWord) * tuning.twists.lastWord.speed
    this.lastWord -= seconds
    const steps = Math.ceil(flown / tuning.maxStepTravel)
    for (let i = 0; i < steps; i++) {
      // A well would drag things along, so it hangs.
      this.bullets.filter((bullet) => tuning.bullets[bullet.kind].pull > 0 || flyBullet(this, bullet, flown / steps))
      this.landBullets()
      this.breakPacks()
    }
  }

  /** An asteroid splits into fragments that fly on the way it was hit. The rest just breaks. */
  private shatter(rock: Obstacle, push: Point) {
    const { x, z, kind, vx, vz, angle } = rock
    this.obstacles.remove(rock)
    this.break(rock, kind, Math.sin(angle), Math.cos(angle), push)
    if (kind !== 'asteroid') return
    const { count, speedX } = tuning.obstacles.fragments
    const away = push.x || push.z ? Math.atan2(push.x, push.z) : angle
    for (let i = 0; i < count; i++) {
      const heading = away + (i / (count - 1) - 0.5) * 2
      const [dx, dz] = [Math.sin(heading), Math.cos(heading)]
      this.addObstacle('fragment', x + dx * 0.3, z + dz * 0.3, vx + dx * speedX, vz + dz * speedX)
    }
  }

  addObstacle(kind: ObstacleKind, x: number, z: number, vx: number, vz: number) {
    const { hits, mass } = tuning.obstacles[kind]
    const spin = (this.random() * 2 - 1) * (kind === 'hulk' ? 0 : 1.6)
    Object.assign(this.obstacles.spawn(), { kind, x, z, hits, tint: 0, vx, vz, mass, angle: 0, spin })
  }

  drop(kind: Pickup['kind'], at: Point, scatter = 0, weapon: WeaponKind | null = null) {
    const x = at.x + (this.random() * 2 - 1) * scatter
    const z = at.z + (this.random() * 2 - 1) * scatter
    return Object.assign(this.pickups.spawn(), { kind, x, z, weapon, vx: 0, vz: 0 })
  }

  private break({ x, z }: Point, kind: BodyKind, dx: number, dz: number, push: Point) {
    this.events.push({ type: 'break', x, z, kind, dx, dz, pushX: push.x, pushZ: push.z })
  }

  private die(cause: Death, by: EnemyKind | null = null) {
    this.death = cause
    this.rush = 0
    this.events.push({ type: 'death', cause, by })
    this.break(this.player, this.character, 0, -1, this.velocity)
  }
}
