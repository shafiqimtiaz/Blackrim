import { Arsenal, type Bullet, type BulletKind, moveBullet, type WeaponKind, weaponKinds } from './arsenal.ts'
import { type BossKind, type Enemy, type EnemyKind, enemyStats, isBoss, moveEnemy } from './enemies.ts'
import type { CharacterKind, Lobby } from './lobby.ts'
import { Pool } from './pool.ts'
import { tuning } from './tuning.ts'
import { Waves } from './waves.ts'

// Forward, up the screen, is -z.
export type Point = { x: number; z: number }
type Size = { width: number; length: number }
export type Shot = Point & { vx: number; vz: number; life: number }
export type Obstacle = Point & { kind: 'rock' | 'wall'; hits: number; tint: number }
export type Pickup = Point & { kind: 'coin' | 'weapon' | 'shield' | 'bomb' }
export type Death = 'enemy' | 'darkness'
export type GameEvent =
  | { type: 'wave'; wave: number; bonus: number }
  | { type: 'boss'; boss: BossKind }
  | { type: 'shoot'; bullet: BulletKind }
  | { type: 'enemyShoot' }
  | { type: 'hit' }
  | { type: 'kill'; x: number; z: number; kind: EnemyKind; points: number }
  | { type: 'coin' }
  | { type: 'shield' }
  | { type: 'shieldBreak' }
  | { type: 'bomb' }
  | { type: 'weapon'; weapon: WeaponKind }
  | { type: 'death'; cause: Death }
  | { type: 'start' }
  | { type: 'poor'; price: number }
  | { type: 'gift' }
  | { type: 'character'; character: CharacterKind }
export type Piece = Point & {
  y: number
  vx: number
  vy: number
  vz: number
  life: number
  size: number
  from: 'player' | BulletKind | 'shot' | 'obstacle' | EnemyKind
}

export function overlaps(a: Point, aSize: Size, b: Point, bSize: Size): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < aSize.width + bSize.width &&
    Math.abs(a.z - b.z) * 2 < aSize.length + bSize.length
  )
}

export class World {
  player: Point = { x: 0, z: 0 }
  arsenal = new Arsenal()
  bullets = new Pool<Bullet>(600, () => ({ kind: 'gun', x: 0, z: 0, dx: 0, dz: -1, life: 0, struck: [] }))
  pickups = new Pool<Pickup>(64, () => ({ kind: 'coin', x: 0, z: 0 }))
  enemies = new Pool<Enemy>(128, () => ({
    kind: 'basic', x: 0, z: 0, dx: 0, dz: 1, speedX: 0, hits: 0, fullHits: 0, age: 0, untilShot: 0, tint: 0,
    frozen: 0, coins: 0,
  }))
  shots = new Pool<Shot>(256, () => ({ x: 0, z: 0, vx: 0, vz: 0, life: 0 }))
  obstacles = new Pool<Obstacle>(24, () => ({ kind: 'rock', x: 0, z: 0, hits: 0, tint: 0 }))
  debris = new Pool<Piece>(1200, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0, from: 'basic',
  }))
  darknessZ = tuning.darkness.startBehind
  /** Total distance moved in any direction. This is the world's clock. */
  travel = 0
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
    this.character = lobby?.save.character ?? 'sprocket'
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
    if (this.death) {
      this.velocity = { x: 0, z: 0 }
      this.moveDebris(seconds * tuning.debris.deathPlaybackX)
      return
    }
    if (!this.started) return

    const { settleSeconds, maxSpeed } = tuning.player
    const reach = maxSpeed * settleSeconds
    const wanted = Math.hypot(this.pending.x, this.pending.z)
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
    if (!this.death && !this.lobby) this.moveDarkness(seconds, travel / seconds)
  }

  addEnemy(kind: EnemyKind, x: number, z: number, speedX: number, dx = 0, dz = 1) {
    const { toughFromWave, toughStep } = tuning.waves
    const { hits } = enemyStats[kind]
    const extra = Math.max(0, this.waves.wave - toughFromWave + 1) * toughStep
    const toughened = hits === 1 ? 1 : Math.round(hits * (1 + extra))
    return Object.assign(this.enemies.spawn(), {
      kind, x, z, dx, dz, speedX, age: 0, untilShot: 0.5, tint: 0, frozen: 0, coins: 0,
      hits: toughened, fullHits: toughened,
    })
  }

  shoot(from: Point, vx: number, vz: number) {
    Object.assign(this.shots.spawn(), { x: from.x, z: from.z, vx, vz, life: tuning.shot.lifeTravel })
    this.events.push({ type: 'enemyShoot' })
  }

  /** Angle 0 is up the screen, positive is right. */
  launch(kind: BulletKind, x: number, z: number, angle: number) {
    const bullet = this.bullets.spawn()
    Object.assign(bullet, { kind, x, z, dx: Math.sin(angle), dz: -Math.cos(angle), life: tuning.bullets[kind].life })
    bullet.struck.length = 0
  }

  /** Slides along whatever is in the way. Time still runs while pushing, so walls can be shot down. */
  private movePlayer(x: number, z: number) {
    const from = { ...this.player }
    this.player.x += x
    if (this.obstacleAt(this.player, tuning.player)) this.player.x = from.x
    this.player.z += z
    if (this.obstacleAt(this.player, tuning.player)) this.player.z = from.z
  }

  private obstacleAt(at: Point, size: Size): Obstacle | undefined {
    return this.obstacles.find((obstacle) => overlaps(at, size, obstacle, tuning.obstacles[obstacle.kind]))
  }

  private runWorld(travel: number) {
    this.travel += travel
    if (this.lobby) {
      this.arsenal.follow(this, travel)
      return this.lobby.update(this)
    }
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
      this.burst(shot, 'shot', tuning.debris.bulletPieces)
      return false
    })
    this.moveDebris(travel)
    this.collect(travel)
    this.landBullets()
    const hit =
      this.enemies.some((enemy) => overlaps(this.player, tuning.player, enemy, enemyStats[enemy.kind])) ||
      this.shots.some((shot) => overlaps(this.player, tuning.player, shot, tuning.shot))
    if (!hit || this.safeTravel > 0) return
    if (this.shield) this.breakShield()
    else this.die('enemy')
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
      if (!overlaps(this.player, tuning.player, pickup, tuning.pickup)) return pickup.z < this.darknessZ
      this.take(pickup.kind)
      return false
    })
  }

  private take(kind: Pickup['kind']) {
    if (kind === 'weapon') return this.arm(weaponKinds[Math.floor(this.random() * weaponKinds.length)])
    if (kind === 'shield') this.shield = true
    if (kind === 'bomb') this.blast(tuning.crates.bombBlast)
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
    this.burst(this.player, 'player', tuning.debris.enemyMaxPieces)
    this.shots.filter((shot) => !reached(shot))
    for (let i = this.enemies.count - 1; i >= 0; i--) {
      const enemy = this.enemies.items[i]
      if (reached(enemy)) this.damage(enemy, isBoss(enemy.kind) ? enemy.fullHits * tuning.crates.bossShare : enemy.hits)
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
      const target =
        this.enemies.find(
          (enemy) =>
            overlaps(bullet, stats, enemy, enemyStats[enemy.kind]) &&
            !(stats.pierce && bullet.struck.includes(enemy)),
        ) ?? this.obstacleAt(bullet, stats)
      if (!target) return true
      this.burst(bullet, bullet.kind, tuning.debris.bulletPieces)
      if ('frozen' in target && stats.freeze) this.freeze(target, stats.freeze)
      if (stats.splash) this.explode(bullet, stats.splash, stats.damage)
      else this.damage(target, stats.damage)
      if (!stats.pierce || !('frozen' in target)) return false
      bullet.struck.push(target)
      return true
    })
  }

  private freeze(enemy: Enemy, travel: number) {
    if (isBoss(enemy.kind) && enemy.frozen > -tuning.boss.thawTravel) return
    enemy.frozen = travel
  }

  private explode(at: Point, radius: number, damage: number) {
    const reach = { width: radius * 2, length: radius * 2 }
    const point = { x: at.x, z: at.z }
    this.burst(point, 'rocket', tuning.debris.enemyMinPieces)
    for (let i = this.enemies.count - 1; i >= 0; i--) {
      const enemy = this.enemies.items[i]
      if (overlaps(point, reach, enemy, enemyStats[enemy.kind])) this.damage(enemy, damage)
    }
    for (let i = this.obstacles.count - 1; i >= 0; i--) {
      const obstacle = this.obstacles.items[i]
      if (overlaps(point, reach, obstacle, tuning.obstacles[obstacle.kind])) this.damage(obstacle, damage)
    }
  }

  damage(target: Enemy | Obstacle, amount: number) {
    target.hits -= amount
    target.tint = tuning.hitTintTravel
    if (target.hits > 0) {
      this.events.push({ type: 'hit' })
      return
    }
    if (target.kind === 'rock' || target.kind === 'wall') {
      this.obstacles.remove(target as Obstacle)
      this.burst(target, 'obstacle', this.enemyPieces())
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
    this.burst(enemy, enemy.kind, this.enemyPieces())
    if (isBoss(enemy.kind)) this.burst(enemy, enemy.kind, tuning.debris.bossPieces, 0.6)
    if (enemy.kind === 'weaponCarrier' || isBoss(enemy.kind)) this.drop('weapon', enemy)
    for (let i = 0; i < enemy.coins; i++) this.drop('coin', enemy, 0.45)
  }

  drop(kind: Pickup['kind'], at: Point, scatter = 0) {
    const x = at.x + (this.random() * 2 - 1) * scatter
    const z = at.z + (this.random() * 2 - 1) * scatter
    Object.assign(this.pickups.spawn(), { kind, x, z })
  }

  private enemyPieces() {
    const { enemyMinPieces, enemyMaxPieces } = tuning.debris
    return enemyMinPieces + Math.floor(this.random() * (enemyMaxPieces - enemyMinPieces + 1))
  }

  burst(at: Point, from: Piece['from'], count: number, around = 0.1) {
    const { speedX, lifeTravel } = tuning.debris
    for (let i = 0; i < count; i++) {
      const piece = this.debris.spawn()
      const angle = this.random() * Math.PI * 2
      const speed = speedX * (0.2 + this.random())
      piece.x = at.x + Math.cos(angle) * around
      piece.y = 0.1 + this.random() * 0.25
      piece.z = at.z + Math.sin(angle) * around
      piece.vx = Math.cos(angle) * speed
      piece.vy = this.random() * 1.5
      piece.vz = Math.sin(angle) * speed
      piece.life = lifeTravel * (0.5 + this.random() / 2)
      piece.size = 0.05 + this.random() * 0.09
      piece.from = from
    }
  }

  private moveDebris(travel: number) {
    const { bounce, floorFriction } = tuning.debris
    this.debris.filter((piece) => {
      piece.life -= travel
      piece.x += piece.vx * travel
      piece.y += piece.vy * travel
      piece.z += piece.vz * travel
      piece.vy -= 3.6 * travel
      if (piece.y < 0.03) {
        piece.y = 0.03
        piece.vy = piece.vy < -0.25 ? -piece.vy * bounce : 0
        piece.vx *= floorFriction
        piece.vz *= floorFriction
      }
      return piece.life > 0
    })
  }

  private die(cause: Death) {
    this.death = cause
    this.events.push({ type: 'death', cause })
    this.burst(this.player, 'player', tuning.debris.enemyMaxPieces)
  }
}
