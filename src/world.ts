import {
  Arsenal, type Bullet, type BulletKind, bulletSize, moveBullet, ricochet, type WeaponKind, weaponKinds,
} from './arsenal.ts'
import { type BossKind, leapHeight } from './bosses.ts'
import { type Enemy, type EnemyKind, enemyStats, isBoss, moveEnemy, shotShare } from './enemies.ts'
import type { CharacterKind, Lobby } from './lobby.ts'
import { Pool } from './pool.ts'
import { tuning } from './tuning.ts'
import { Waves } from './waves.ts'

// Forward, up the screen, is -z.
export type Point = { x: number; z: number }
type Size = { width: number; length: number }
export type Shot = Point & { vx: number; vz: number; life: number; close: boolean }
export type Obstacle = Point & { kind: 'rock' | 'wall'; hits: number; tint: number }
export type Pickup = Point & { kind: 'coin' | 'weapon' | 'shield' | 'bomb' | 'hourglass' }
export type Death = 'enemy' | 'darkness'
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
  | { type: 'blast'; x: number; z: number; radius: number }
  | { type: 'kill'; x: number; z: number; kind: EnemyKind; points: number }
  | { type: 'coin' }
  | { type: 'shield' }
  | { type: 'shieldBreak' }
  | { type: 'bomb' }
  | { type: 'hourglass' }
  /** A near miss. */
  | { type: 'close'; x: number; z: number }
  /** The clock is full, and a tap can stop time. */
  | { type: 'charged' }
  | { type: 'stop' }
  | { type: 'resume' }
  | { type: 'revive' }
  | { type: 'weapon'; weapon: WeaponKind }
  | { type: 'death'; cause: Death }
  | { type: 'start' }
  | { type: 'poor'; price: number }
  | { type: 'gift' }
  /** The hard mode pad was touched. */
  | { type: 'hard'; locked: boolean }
  | { type: 'character'; character: CharacterKind }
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
  bullets = new Pool<Bullet>(600, () => ({ kind: 'gun', x: 0, z: 0, dx: 0, dz: -1, life: 0, side: 0, struck: [] }))
  pickups = new Pool<Pickup>(64, () => ({ kind: 'coin', x: 0, z: 0 }))
  enemies = new Pool<Enemy>(128, () => ({
    kind: 'soldier', x: 0, z: 0, dx: 0, dz: 1, speedX: 0, hits: 0, fullHits: 0, age: 0, untilShot: 0, tint: 0,
    frozen: 0, coins: 0, pack: 0, slot: 0, act: 0, timer: 0, windup: 0, pushX: 0, pushZ: 0, close: false,
  }))
  shots = new Pool<Shot>(256, () => ({ x: 0, z: 0, vx: 0, vz: 0, life: 0, close: false }))
  obstacles = new Pool<Obstacle>(24, () => ({ kind: 'rock', x: 0, z: 0, hits: 0, tint: 0 }))
  darknessZ = tuning.darkness.startBehind
  /** Total distance moved in any direction while time ran. This is the world's clock. */
  travel = 0
  /** Total distance the player moved, also while time stood still. */
  stride = 0
  waves = new Waves()
  /** What happened since the page last looked. The page empties it. */
  events: GameEvent[] = []
  score = 0
  started = false
  death: Death | null = null
  /** Cells per second, for show only. */
  velocity: Point = { x: 0, z: 0 }
  shield = false
  /** Travel left during which nothing but the darkness can end the run. */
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
  bestMultiplier = 1
  character: CharacterKind
  /** The start area, until the player crosses the first line. */
  lobby: Lobby | null
  private combo = 0
  private comboTravel = 0

  private pending: Point = { x: 0, z: 0 }
  readonly random: () => number

  constructor(random: () => number = Math.random, lobby: Lobby | null = null) {
    this.random = random
    this.lobby = lobby
    this.character = lobby?.save.character ?? 'robot'
  }

  get size(): Size {
    return tuning.characters[this.character]
  }

  get multiplier() {
    const { killsPerTier, maxMultiplier } = tuning.combo
    return Math.min(maxMultiplier, 1 + Math.floor(this.combo / killsPerTier))
  }

  /** 0 while the darkness is off screen, 1 when it touches the player. */
  get danger() {
    const touching = tuning.player.length / 2
    const gap = (this.darknessZ - this.player.z - touching) / (tuning.darkness.dangerBehind - touching)
    return this.death ? 0 : Math.max(0, Math.min(1, 1 - gap))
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
    if (wanted) this.safeSeconds -= seconds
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
    const steps = Math.ceil(travel / tuning.maxStepTravel)
    for (let i = 0; i < steps && !this.death; i++) {
      this.movePlayer(moveX / steps, moveZ / steps)
      this.runWorld(travel / steps)
    }
    if (!this.death && !this.lobby && this.stopTravel <= 0) this.moveDarkness(seconds, travel / seconds)
  }

  addEnemy(kind: EnemyKind, x: number, z: number, speedX: number, dx = 0, dz = 1) {
    const { toughFromWave, toughStep } = tuning.waves
    const { hits } = enemyStats[kind]
    const extra = Math.max(0, this.waves.wave - toughFromWave + 1) * toughStep
    const { hard } = tuning
    const toughened = hits === 1 ? 1 : Math.round(hits * (1 + extra) * (this.hard ? hard.hits : 1))
    return Object.assign(this.enemies.spawn(), {
      kind, x, z, dx, dz, speedX: speedX * (this.hard ? hard.speed : 1), age: 0, untilShot: 0.5, tint: 0, frozen: 0,
      coins: 0, hits: toughened, fullHits: toughened, pack: 0, slot: 0, act: 0, timer: 0, windup: 0, pushX: 0, pushZ: 0,
      close: false,
    })
  }

  shoot(from: Point, vx: number, vz: number) {
    Object.assign(this.shots.spawn(), { x: from.x, z: from.z, vx, vz, life: tuning.shot.lifeTravel, close: false })
    this.events.push({ type: 'enemyShoot' })
  }

  /** Angle 0 is up the screen, positive is right. */
  launch(kind: BulletKind, x: number, z: number, angle: number) {
    const bullet = this.bullets.spawn()
    const { life } = tuning.bullets[kind]
    Object.assign(bullet, { kind, x, z, dx: Math.sin(angle), dz: -Math.cos(angle), life, side: 0 })
    bullet.struck.length = 0
    return bullet
  }

  /** Spends a full clock: for a few cells the player moves and fires while everything else stands still. */
  stopTime() {
    if (this.charge < 1 || this.death || this.lobby) return
    this.charge = 0
    this.stopTravel = tuning.stop.travel
    this.events.push({ type: 'stop' })
  }

  /** Winds a lost run back, once. Nothing moves until the player does. */
  revive() {
    const { safeSeconds, clears } = tuning.revive
    this.death = null
    this.revived = true
    this.started = false
    this.safeSeconds = safeSeconds
    this.pending = { x: 0, z: 0 }
    this.darknessZ = this.player.z + tuning.darkness.startBehind
    const near = (at: Point) => Math.hypot(at.x - this.player.x, at.z - this.player.z) < clears
    this.shots.filter((shot) => !near(shot))
    this.enemies.filter((enemy) => isBoss(enemy.kind) || !near(enemy))
    this.events.push({ type: 'revive' })
  }

  /** Slides along whatever is in the way. Time still runs while pushing, so walls can be shot down. */
  private movePlayer(x: number, z: number) {
    const from = { ...this.player }
    this.player.x += x
    if (this.obstacleAt(this.player, this.size)) this.player.x = from.x
    this.player.z += z
    if (this.obstacleAt(this.player, this.size)) this.player.z = from.z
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
    if (this.stopTravel > 0) return this.runStopped(travel)
    this.travel += travel
    this.safeTravel -= travel
    this.comboTravel -= travel
    if (this.comboTravel <= 0) this.combo = 0
    this.waves.update(this, travel)
    this.arsenal.update(this, travel)
    this.bullets.filter((bullet) => moveBullet(this, bullet, travel))
    this.enemies.filter((enemy) => {
      moveEnemy(this, enemy, travel)
      if (isBoss(enemy.kind)) return true
      return enemy.z < this.darknessZ && Math.abs(enemy.x - this.player.x) < tuning.waves.leaveSideways
    })
    this.obstacles.filter((obstacle) => {
      obstacle.tint -= travel
      return obstacle.z < this.darknessZ
    })
    this.shots.filter((shot) => {
      shot.x += shot.vx * travel
      shot.z += shot.vz * travel
      shot.life -= travel
      if (!this.obstacleAt(shot, tuning.shot)) return shot.life > 0
      this.events.push({ type: 'spark', x: shot.x, z: shot.z, from: 'shot' })
      return false
    })
    this.collect(travel)
    this.landBullets()
    if (this.safeTravel > 0 || this.safeSeconds > 0) return
    if (!this.touched()) return
    if (this.shield) this.breakShield()
    else this.die('enemy')
  }

  /** Time stands still, but the player's own weapons still fire. Their bullets hang where they left the barrel. */
  private runStopped(travel: number) {
    this.arsenal.update(this, travel)
    this.collect(travel)
    this.stopTravel -= travel
    if (this.stopTravel > 0) return
    this.safeTravel = Math.max(this.safeTravel, tuning.stop.safeTravel)
    this.events.push({ type: 'resume' })
  }

  /** Whether anything touches the player. Whatever only just misses fills the clock, once each. */
  private touched() {
    const nears = (at: Point & { close: boolean }, size: Size) => {
      const gap = gapBetween(this.player, this.size, at, size)
      if (gap >= 0 && gap < tuning.close.gap && !at.close) {
        at.close = true
        this.nearMiss(at)
      }
      return gap < 0
    }
    return (
      this.enemies.some((enemy) => leapHeight(enemy) < 0.3 && nears(enemy, enemyStats[enemy.kind])) ||
      this.shots.some((shot) => nears(shot, tuning.shot))
    )
  }

  private nearMiss({ x, z }: Point) {
    const { charge, points } = tuning.close
    this.score += points
    this.events.push({ type: 'close', x, z })
    if (this.charge >= 1) return
    this.charge = Math.min(1, this.charge + charge)
    if (this.charge === 1) this.events.push({ type: 'charged' })
  }

  private moveEcho(travel: number) {
    this.path.push({ ...this.player, stride: this.stride })
    while (this.path[0].stride < this.stride - tuning.echo.behind) this.path.shift()
    this.echoTravel -= travel
    this.echo = this.echoTravel > 0 ? this.path[0] : null
  }

  private moveDarkness(seconds: number, playerSpeed: number) {
    const { creepSpeed, chaseSpeed, chaseAtPlayerSpeed, maxBehind } = tuning.darkness
    const chase = Math.min(1, playerSpeed / chaseAtPlayerSpeed)
    this.darknessZ -= (creepSpeed + (chaseSpeed - creepSpeed) * chase) * seconds
    this.darknessZ = Math.min(this.darknessZ, this.player.z + maxBehind)
    if (this.darknessZ < this.player.z + tuning.player.length / 2) this.die('darkness')
  }

  private collect(travel: number) {
    const { magnet, magnetSpeedX } = tuning.pickup
    this.pickups.filter((pickup) => {
      const x = this.player.x - pickup.x
      const z = this.player.z - pickup.z
      const distance = Math.hypot(x, z)
      if (distance < magnet && distance > 0) {
        const pull = Math.min(1, (magnetSpeedX * travel) / distance)
        pickup.x += x * pull
        pickup.z += z * pull
      }
      if (!overlaps(this.player, this.size, pickup, tuning.pickup)) return pickup.z < this.darknessZ
      this.take(pickup.kind)
      return false
    })
  }

  private take(kind: Pickup['kind']) {
    if (kind === 'weapon') return this.arm(weaponKinds[Math.floor(this.random() * weaponKinds.length)])
    if (kind === 'shield') this.shield = true
    if (kind === 'bomb') this.blast(tuning.crates.bombBlast)
    if (kind === 'hourglass') this.echoTravel = tuning.echo.travel
    this.events.push({ type: kind })
  }

  private breakShield() {
    const { shieldBlast, shieldSafeTravel } = tuning.crates
    this.shield = false
    this.safeTravel = shieldSafeTravel
    this.blast(shieldBlast)
    this.events.push({ type: 'shieldBreak' })
  }

  /** Clears shots and enemies around the player. Bosses only lose a share of their hits. */
  private blast(radius: number) {
    const reached = (at: Point) => Math.hypot(at.x - this.player.x, at.z - this.player.z) < radius
    this.events.push({ type: 'blast', ...this.player, radius })
    this.shots.filter((shot) => !reached(shot))
    for (let i = this.enemies.count - 1; i >= 0; i--) {
      const enemy = this.enemies.items[i]
      if (!reached(enemy)) continue
      const push = { x: enemy.x - this.player.x, z: enemy.z - this.player.z }
      this.damage(enemy, isBoss(enemy.kind) ? enemy.fullHits * tuning.crates.bossShare : enemy.hits, push)
    }
  }

  get boss(): Enemy | undefined {
    return this.enemies.find((enemy) => isBoss(enemy.kind))
  }

  arm(weapon: WeaponKind) {
    this.arsenal.add(weapon, this.player)
    this.events.push({ type: 'weapon', weapon })
  }

  private landBullets() {
    this.bullets.filter((bullet) => {
      const stats = tuning.bullets[bullet.kind]
      if (stats.lob) return true
      const size = bulletSize(bullet)
      const damage = stats.damage * (size.length / stats.length)
      // One that flies on may strike more than one body in the same step.
      for (;;) {
        const target =
          this.enemies.find(
            (enemy) => overlaps(bullet, size, enemy, enemyStats[enemy.kind]) && !bullet.struck.includes(enemy),
          ) ?? this.obstacleAt(bullet, size)
        if (!target) return true
        this.events.push({ type: 'spark', x: bullet.x, z: bullet.z, from: bullet.kind })
        if ('frozen' in target && stats.freeze) this.freeze(target, stats.freeze)
        const push = { x: bullet.dx * stats.push, z: bullet.dz * stats.push }
        if (stats.splash) this.explode(bullet, stats.splash, damage, stats.push)
        else this.damage(target, damage * shotShare(target, bullet), push)
        if (stats.splash || !('frozen' in target)) return false
        if (stats.bounces) return ricochet(this, bullet, target)
        const light = !isBoss(target.kind) && tuning.enemies[target.kind].mass < stats.through
        if (!stats.pierce && !light) return false
        bullet.struck.push(target)
      }
    })
  }

  private freeze(enemy: Enemy, travel: number) {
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
  }

  /** The push is a direction and a strength. Heavier enemies move less. */
  damage(target: Enemy | Obstacle, amount: number, push: Point = { x: 0, z: 0 }) {
    target.hits -= amount
    target.tint = tuning.hitTintTravel
    if (target.hits > 0) {
      this.events.push({ type: 'hit' })
      if ('pushX' in target && !isBoss(target.kind)) {
        const { mass } = tuning.enemies[target.kind]
        target.pushX += push.x / mass
        target.pushZ += push.z / mass
      }
      return
    }
    if (target.kind === 'rock' || target.kind === 'wall') {
      this.obstacles.remove(target as Obstacle)
      this.break(target, target.kind, 0, 1, push)
      return
    }
    const enemy = target as Enemy
    this.enemies.remove(enemy)
    this.combo++
    this.comboTravel = tuning.combo.windowTravel
    this.bestMultiplier = Math.max(this.bestMultiplier, this.multiplier)
    const points = enemyStats[enemy.kind].points * this.multiplier
    this.score += points
    this.events.push({ type: 'kill', x: enemy.x, z: enemy.z, kind: enemy.kind, points })
    this.break(enemy, enemy.kind, enemy.dx, enemy.dz, push)
    if (enemy.kind === 'parcel' || isBoss(enemy.kind)) this.drop('weapon', enemy)
    for (let i = 0; i < enemy.coins; i++) this.drop('coin', enemy, 0.45)
  }

  drop(kind: Pickup['kind'], at: Point, scatter = 0) {
    const x = at.x + (this.random() * 2 - 1) * scatter
    const z = at.z + (this.random() * 2 - 1) * scatter
    Object.assign(this.pickups.spawn(), { kind, x, z })
  }

  private break({ x, z }: Point, kind: BodyKind, dx: number, dz: number, push: Point) {
    this.events.push({ type: 'break', x, z, kind, dx, dz, pushX: push.x, pushZ: push.z })
  }

  private die(cause: Death) {
    this.death = cause
    this.events.push({ type: 'death', cause })
    this.break(this.player, this.character, 0, -1, this.velocity)
  }
}
