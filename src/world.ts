import { Pool } from './pool.ts'
import { tuning } from './tuning.ts'

// Forward, up the screen, is -z.
export type Point = { x: number; z: number }
type Size = { width: number; length: number }
export type Enemy = Point & { speedX: number }
export type Piece = Point & {
  y: number
  vx: number
  vy: number
  vz: number
  life: number
  size: number
  from: 'player' | 'enemy' | 'bullet'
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
  enemies = new Pool<Enemy>(64, () => ({ x: 0, z: 0, speedX: 0 }))
  debris = new Pool<Piece>(1200, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0, from: 'enemy',
  }))
  darknessZ = tuning.darkness.startBehind
  /** Total distance moved in any direction. This is the world's clock. */
  travel = 0
  score = 0
  started = false
  death: 'enemy' | 'darkness' | null = null

  private pending: Point = { x: 0, z: 0 }
  private untilShot = 0
  private nextPackZ = 0
  private random: () => number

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
      this.player.x += moveX / steps
      this.player.z += moveZ / steps
      this.runWorld(travel / steps)
    }
    if (!this.death) this.moveDarkness(seconds, travel / seconds)
  }

  private runWorld(travel: number) {
    this.travel += travel
    this.spawnPack()
    this.fire(travel)
    this.bullets.filter((bullet) => {
      bullet.z -= tuning.bullet.speedX * travel
      return bullet.z > this.player.z - tuning.bullet.range
    })
    this.enemies.filter((enemy) => {
      enemy.z += enemy.speedX * travel
      return enemy.z < this.darknessZ
    })
    this.moveDebris(travel)
    this.shootEnemies()
    if (this.enemies.some((enemy) => overlaps(this.player, tuning.player, enemy, tuning.enemy))) {
      this.die('enemy')
    }
  }

  private moveDarkness(seconds: number, playerSpeed: number) {
    const { creepSpeed, chaseSpeed, chaseAtPlayerSpeed, maxBehind } = tuning.darkness
    const chase = Math.min(1, playerSpeed / chaseAtPlayerSpeed)
    this.darknessZ -= (creepSpeed + (chaseSpeed - creepSpeed) * chase) * seconds
    this.darknessZ = Math.min(this.darknessZ, this.player.z + maxBehind)
    if (this.darknessZ < this.player.z + tuning.player.length / 2) this.die('darkness')
  }

  private spawnPack() {
    if (this.player.z > this.nextPackZ) return
    const { pack } = tuning
    this.nextPackZ = this.player.z - pack.everyForward
    const count = pack.minCount + Math.floor(this.random() * (pack.maxCount - pack.minCount + 1))
    const speedX = pack.minSpeedX + this.random() * (pack.maxSpeedX - pack.minSpeedX)
    const centre = this.player.x + (this.random() * 2 - 1) * pack.sideSpread
    for (let i = 0; i < count; i++) {
      const enemy = this.enemies.spawn()
      const row = Math.floor(i / 3)
      enemy.x = centre + ((i % 3) - 1 + (row % 2) / 2) * pack.spacing
      enemy.z = this.player.z - pack.spawnAhead - row * pack.spacing
      enemy.speedX = speedX
    }
  }

  private fire(travel: number) {
    this.untilShot -= travel
    if (this.untilShot > 0) return
    this.untilShot += tuning.bullet.everyTravel
    const bullet = this.bullets.spawn()
    bullet.x = this.player.x
    bullet.z = this.player.z - tuning.player.length / 2
  }

  private shootEnemies() {
    const { debris } = tuning
    this.bullets.filter((bullet) => {
      let hit = false
      this.enemies.filter((enemy) => {
        if (hit || !overlaps(bullet, tuning.bullet, enemy, tuning.enemy)) return true
        hit = true
        this.score += tuning.enemy.points
        this.burst(enemy, 'enemy', this.enemyPieces())
        this.burst(bullet, 'bullet', debris.bulletPieces)
        return false
      })
      return !hit
    })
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
