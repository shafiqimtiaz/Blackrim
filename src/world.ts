import { type Enemy, type EnemyKind, moveEnemy } from './enemies.ts'
import { Pool } from './pool.ts'
import { tuning } from './tuning.ts'
import { Waves } from './waves.ts'

// Forward, up the screen, is -z.
export type Point = { x: number; z: number }
type Size = { width: number; length: number }
export type Shot = Point & { vx: number; vz: number; life: number }
export type Obstacle = Point & { kind: 'rock' | 'wall'; hits: number; tint: number }
export type GameEvent = { type: 'wave'; wave: number; bonus: number }
export type Piece = Point & {
  y: number
  vx: number
  vy: number
  vz: number
  life: number
  size: number
  from: 'player' | 'bullet' | 'shot' | 'obstacle' | EnemyKind
}

export function overlaps(a: Point, aSize: Size, b: Point, bSize: Size): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < aSize.width + bSize.width &&
    Math.abs(a.z - b.z) * 2 < aSize.length + bSize.length
  )
}

export class World {
  player: Point = { x: 0, z: 0 }
  bullets = new Pool<Point>(64, () => ({ x: 0, z: 0 }))
  enemies = new Pool<Enemy>(128, () => ({
    kind: 'basic', x: 0, z: 0, dx: 0, dz: 1, speedX: 0, hits: 0, age: 0, untilShot: 0, tint: 0,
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
  death: 'enemy' | 'darkness' | null = null

  private pending: Point = { x: 0, z: 0 }
  private untilShot = 0
  readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  drag(x: number, z: number) {
    if (this.death) return
    this.started = true
    this.pending.x += x * tuning.player.dragGain
    this.pending.z += z * tuning.player.dragGain
  }

  update(seconds: number) {
    if (this.death) {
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

    const travel = Math.hypot(moveX, moveZ)
    const steps = Math.ceil(travel / tuning.maxStepTravel)
    for (let i = 0; i < steps && !this.death; i++) {
      this.movePlayer(moveX / steps, moveZ / steps)
      this.runWorld(travel / steps)
    }
    if (!this.death) this.moveDarkness(seconds, travel / seconds)
  }

  addEnemy(kind: EnemyKind, x: number, z: number, speedX: number, dx = 0, dz = 1) {
    const { toughFromWave, toughStep } = tuning.waves
    const { hits } = tuning.enemies[kind]
    const extra = Math.max(0, this.waves.wave - toughFromWave + 1) * toughStep
    Object.assign(this.enemies.spawn(), {
      kind, x, z, dx, dz, speedX, age: 0, untilShot: 0.5, tint: 0,
      hits: hits === 1 ? 1 : Math.round(hits * (1 + extra)),
    })
  }

  shoot(from: Point, vx: number, vz: number) {
    Object.assign(this.shots.spawn(), { x: from.x, z: from.z, vx, vz, life: tuning.shot.lifeTravel })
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
    this.waves.update(this)
    this.fire(travel)
    this.bullets.filter((bullet) => {
      bullet.z -= tuning.bullet.speedX * travel
      return bullet.z > this.player.z - tuning.bullet.range
    })
    this.enemies.filter((enemy) => {
      moveEnemy(this, enemy, travel)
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
    this.landBullets()
    const hit =
      this.enemies.some((enemy) => overlaps(this.player, tuning.player, enemy, tuning.enemies[enemy.kind])) ||
      this.shots.some((shot) => overlaps(this.player, tuning.player, shot, tuning.shot))
    if (hit) this.die('enemy')
  }

  private moveDarkness(seconds: number, playerSpeed: number) {
    const { creepSpeed, chaseSpeed, chaseAtPlayerSpeed, maxBehind } = tuning.darkness
    const chase = Math.min(1, playerSpeed / chaseAtPlayerSpeed)
    this.darknessZ -= (creepSpeed + (chaseSpeed - creepSpeed) * chase) * seconds
    this.darknessZ = Math.min(this.darknessZ, this.player.z + maxBehind)
    if (this.darknessZ < this.player.z + tuning.player.length / 2) this.die('darkness')
  }

  private fire(travel: number) {
    this.untilShot -= travel
    if (this.untilShot > 0) return
    this.untilShot += tuning.bullet.everyTravel
    const bullet = this.bullets.spawn()
    bullet.x = this.player.x
    bullet.z = this.player.z - tuning.player.length / 2
  }

  private landBullets() {
    this.bullets.filter((bullet) => {
      const target =
        this.enemies.find((enemy) => overlaps(bullet, tuning.bullet, enemy, tuning.enemies[enemy.kind])) ??
        this.obstacleAt(bullet, tuning.bullet)
      if (!target) return true
      this.burst(bullet, 'bullet', tuning.debris.bulletPieces)
      this.damage(target)
      return false
    })
  }

  private damage(target: Enemy | Obstacle) {
    target.hits--
    target.tint = tuning.hitTintTravel
    if (target.hits > 0) return
    if (target.kind === 'rock' || target.kind === 'wall') {
      this.obstacles.remove(target as Obstacle)
      this.burst(target, 'obstacle', this.enemyPieces())
    } else {
      this.enemies.remove(target as Enemy)
      this.score += tuning.enemies[target.kind].points
      this.burst(target, target.kind, this.enemyPieces())
    }
  }

  private enemyPieces() {
    const { enemyMinPieces, enemyMaxPieces } = tuning.debris
    return enemyMinPieces + Math.floor(this.random() * (enemyMaxPieces - enemyMinPieces + 1))
  }

  private burst(at: Point, from: Piece['from'], count: number) {
    const { speedX, lifeTravel } = tuning.debris
    for (let i = 0; i < count; i++) {
      const piece = this.debris.spawn()
      const angle = this.random() * Math.PI * 2
      const speed = speedX * (0.2 + this.random())
      piece.x = at.x + Math.cos(angle) * 0.1
      piece.y = 0.1 + this.random() * 0.25
      piece.z = at.z + Math.sin(angle) * 0.1
      piece.vx = Math.cos(angle) * speed
      piece.vy = this.random() * 1.5
      piece.vz = Math.sin(angle) * speed
      piece.life = lifeTravel * (0.5 + this.random() / 2)
      piece.size = 0.05 + this.random() * 0.09
      piece.from = from
    }
  }

  private moveDebris(travel: number) {
    this.debris.filter((piece) => {
      piece.life -= travel
      piece.x += piece.vx * travel
      piece.y = Math.max(0.02, piece.y + piece.vy * travel)
      piece.z += piece.vz * travel
      piece.vy -= 3 * travel
      return piece.life > 0
    })
  }

  private die(cause: 'enemy' | 'darkness') {
    this.death = cause
    this.burst(this.player, 'player', tuning.debris.enemyMaxPieces)
  }
}
