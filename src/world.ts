import { Pool } from './pool.ts'
import { tuning } from './tuning.ts'

// Forward, up the screen, is -z.
export type Point = { x: number; z: number }
type Size = { width: number; length: number }

export type EnemyKind = 'chaser' | 'flanker' | 'tank' | 'shooter' | 'boss'
export type WeaponKind = 'normal' | 'spread' | 'rapid' | 'pierce'
export type CrateKind = 'spread' | 'rapid' | 'pierce' | 'shield' | 'bomb'

export type Bullet = Point & {
  vx: number
  vz: number
  speedX: number
  width: number
  length: number
  damage: number
  hitsLeft: number
  pierce: boolean
  hit0: number
  hit1: number
  hit2: number
  hit3: number
}

export type EnemyBullet = Point & {
  vx: number
  vz: number
  age: number
}

export type Enemy = Point & {
  id: number
  kind: EnemyKind
  speedX: number
  hp: number
  maxHp: number
  points: number
  width: number
  length: number
  baseX: number
  phase: number
  untilShot: number
  telegraph: number
  flash: number
}

export type Crate = Point & {
  kind: CrateKind
  bob: number
}

export type PieceFrom =
  | 'player'
  | 'chaser'
  | 'flanker'
  | 'tank'
  | 'shooter'
  | 'boss'
  | 'bullet'
  | 'crate'
  | 'shield'
  | 'bomb'

export type Piece = Point & {
  y: number
  vx: number
  vy: number
  vz: number
  life: number
  maxLife: number
  size: number
  from: PieceFrom
}

export type SimEvent =
  | { type: 'shoot'; weapon: WeaponKind }
  | { type: 'hit'; x: number; z: number; heavy: boolean }
  | { type: 'kill'; x: number; z: number; kind: EnemyKind; combo: number; points: number }
  | { type: 'pickup'; x: number; z: number; kind: CrateKind }
  | { type: 'enemyShoot'; x: number; z: number }
  | { type: 'shieldBreak'; x: number; z: number }
  | { type: 'bomb'; x: number; z: number }
  | { type: 'bossSpawn'; x: number; z: number }
  | { type: 'death'; cause: 'enemy' | 'darkness'; x: number; z: number }

export function overlaps(a: Point, aSize: Size, b: Point, bSize: Size): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < aSize.width + bSize.width &&
    Math.abs(a.z - b.z) * 2 < aSize.length + bSize.length
  )
}

function enemySize(enemy: Enemy): Size {
  return { width: enemy.width, length: enemy.length }
}

function pieceFromEnemy(kind: EnemyKind): PieceFrom {
  return kind
}

function hasHit(bullet: Bullet, id: number): boolean {
  return bullet.hit0 === id || bullet.hit1 === id || bullet.hit2 === id || bullet.hit3 === id
}

function recordHit(bullet: Bullet, id: number) {
  if (bullet.hit0 === -1) bullet.hit0 = id
  else if (bullet.hit1 === -1) bullet.hit1 = id
  else if (bullet.hit2 === -1) bullet.hit2 = id
  else bullet.hit3 = id
}

export class World {
  player: Point = { x: 0, z: 0 }
  playerVx = 0
  playerVz = 0
  playerSpeed = 0

  bullets = new Pool<Bullet>(128, () => ({
    x: 0, z: 0, vx: 0, vz: -1, speedX: 4, width: 0.09, length: 0.26,
    damage: 1, hitsLeft: 1, pierce: false, hit0: -1, hit1: -1, hit2: -1, hit3: -1,
  }))
  enemyBullets = new Pool<EnemyBullet>(96, () => ({ x: 0, z: 0, vx: 0, vz: 1, age: 0 }))
  enemies = new Pool<Enemy>(80, () => ({
    id: 0, kind: 'chaser', x: 0, z: 0, speedX: 0, hp: 1, maxHp: 1, points: 1,
    width: 0.4, length: 0.4, baseX: 0, phase: 0, untilShot: 1, telegraph: 0, flash: 0,
  }))
  crates = new Pool<Crate>(16, () => ({ x: 0, z: 0, kind: 'spread', bob: 0 }))
  debris = new Pool<Piece>(1600, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 0, from: 'chaser',
  }))

  events: SimEvent[] = []
  darknessZ = tuning.darkness.startBehind
  /** Total distance moved in any direction. This is the world's clock. */
  travel = 0
  score = 0
  kills = 0
  combo = 0
  maxCombo = 0
  comboTimer = 0 // travel remaining before combo expires

  weapon: WeaponKind = 'normal'
  weaponTier = 1
  weaponFuel = 0 // travel remaining for temporary weapons
  shield = false
  recoil = 0 // visual kick decaying in real time

  started = false
  death: 'enemy' | 'darkness' | null = null

  private pending: Point = { x: 0, z: 0 }
  private untilShot = 0
  private nextPackZ = 0
  private nextCrateZ = -tuning.crate.firstAhead
  private nextBossZ = -tuning.boss.firstAtDistance
  private bossCount = 0
  private nextEnemyId = 1
  private waveIndex = 0
  private random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  get distance(): number {
    return Math.max(0, Math.floor(-this.player.z))
  }

  get comboMultiplier(): number {
    if (this.combo <= 0) return 1
    return Math.min(tuning.combo.maxMultiplier, 1 + Math.floor(this.combo / tuning.combo.killsPerTier))
  }

  get darknessBehind(): number {
    return this.darknessZ - this.player.z
  }

  get darknessDanger(): number {
    const gap = this.darknessBehind
    if (gap >= tuning.darkness.dangerDistance) return 0
    return Math.max(0, Math.min(1, 1 - (gap - tuning.player.length / 2) / (tuning.darkness.dangerDistance - tuning.player.length / 2)))
  }

  drag(x: number, z: number) {
    if (this.death) return
    this.started = true
    this.pending.x += x * tuning.player.dragGain
    this.pending.z += z * tuning.player.dragGain
  }

  drainEvents(): SimEvent[] {
    if (this.events.length === 0) return []
    const out = this.events
    this.events = []
    return out
  }

  update(seconds: number) {
    if (seconds <= 0) return
    this.recoil = Math.max(0, this.recoil - seconds * 7)
    for (let i = 0; i < this.enemies.count; i++) {
      const enemy = this.enemies.items[i]
      if (enemy.flash > 0) enemy.flash = Math.max(0, enemy.flash - seconds * 7)
    }

    if (this.death) {
      this.playerSpeed = 0
      this.playerVx = 0
      this.playerVz = 0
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
    this.playerVx = moveX / seconds
    this.playerVz = moveZ / seconds
    this.playerSpeed = travel / seconds

    const steps = Math.ceil(travel / tuning.maxStepTravel)
    for (let i = 0; i < steps && !this.death; i++) {
      this.player.x += moveX / steps
      this.player.z += moveZ / steps
      this.runWorld(travel / steps)
    }
    if (!this.death) this.moveDarkness(seconds, this.playerSpeed)
  }

  private runWorld(travel: number) {
    this.travel += travel

    if (this.combo > 0) {
      this.comboTimer -= travel
      if (this.comboTimer <= 0) {
        this.combo = 0
        this.comboTimer = 0
      }
    }

    if (this.weapon !== 'normal') {
      this.weaponFuel -= travel
      if (this.weaponFuel <= 0) {
        this.weapon = 'normal'
        this.weaponTier = 1
        this.weaponFuel = 0
      }
    }

    this.spawnDirector()
    this.fire(travel)

    this.bullets.filter((bullet) => {
      bullet.x += bullet.vx * bullet.speedX * travel
      bullet.z += bullet.vz * bullet.speedX * travel
      return (
        bullet.hitsLeft > 0 &&
        bullet.z > this.player.z - tuning.bullet.range &&
        bullet.z < this.darknessZ + 1
      )
    })

    this.enemyBullets.filter((eb) => {
      eb.age += travel
      eb.x += eb.vx * tuning.enemyBullet.speedX * travel
      eb.z += eb.vz * tuning.enemyBullet.speedX * travel
      return (
        eb.age < tuning.enemyBullet.range &&
        eb.z < this.darknessZ + 0.5 &&
        eb.z > this.player.z - 8 &&
        Math.abs(eb.x - this.player.x) < 6
      )
    })

    this.updateEnemies(travel)
    this.crates.filter((crate) => crate.z < this.darknessZ + 0.4)
    this.moveDebris(travel)

    this.shootEnemies()
    this.checkCratePickups()
    this.checkPlayerHazards()
  }

  private updateEnemies(travel: number) {
    this.enemies.filter((enemy) => {
      if (enemy.kind === 'flanker') {
        enemy.z += enemy.speedX * travel
        enemy.x = enemy.baseX + Math.sin(enemy.z * tuning.enemy.flanker.freq + enemy.phase) * tuning.enemy.flanker.amp
      } else if (enemy.kind === 'boss') {
        const targetDist = 3.2
        const desiredZ = this.player.z - targetDist
        if (enemy.z < desiredZ) {
          enemy.z += enemy.speedX * travel * 1.4
        } else {
          // Gently keep pace with the player so the boss battle plays out dramatically!
          enemy.z += Math.min(enemy.speedX * travel * 0.4, (desiredZ - enemy.z) * 0.25)
        }
        enemy.phase += travel * 0.72
        enemy.x = enemy.baseX + Math.sin(enemy.phase) * 1.1
        enemy.untilShot -= travel
        enemy.telegraph = enemy.untilShot < 0.55 ? 1 - Math.max(0, enemy.untilShot / 0.55) : 0
        if (enemy.untilShot <= 0) {
          enemy.untilShot += tuning.boss.fireEveryTravel
          this.fireBossSpread(enemy)
        }
      } else if (enemy.kind === 'shooter') {
        enemy.untilShot -= travel
        const tele = tuning.enemy.shooter.telegraphTravel
        if (enemy.untilShot <= tele) {
          enemy.telegraph = 1 - Math.max(0, enemy.untilShot / tele)
          // Slow down while telegraphing so the shot reads clearly in bullet-time.
          enemy.z += enemy.speedX * travel * 0.25
        } else {
          enemy.telegraph = 0
          enemy.z += enemy.speedX * travel
        }
        if (enemy.untilShot <= 0) {
          enemy.untilShot += tuning.enemy.shooter.fireEveryTravel
          enemy.telegraph = 0
          this.fireEnemyBullet(enemy)
        }
      } else {
        enemy.z += enemy.speedX * travel
      }
      return enemy.z < this.darknessZ + 0.3
    })
  }

  private fireEnemyBullet(enemy: Enemy) {
    const dx = this.player.x - enemy.x
    const dz = this.player.z - enemy.z
    const dist = Math.hypot(dx, dz)
    // Gentle aim clamp so shots always travel forward toward the player lane.
    const rawAngle = dist > 0.01 ? Math.atan2(dx, Math.max(0.5, dz)) : 0
    const angle = Math.max(-0.45, Math.min(0.45, rawAngle))
    const eb = this.enemyBullets.spawn()
    eb.x = enemy.x
    eb.z = enemy.z + enemy.length * 0.5
    eb.vx = Math.sin(angle)
    eb.vz = Math.cos(angle)
    eb.age = 0
    this.events.push({ type: 'enemyShoot', x: enemy.x, z: enemy.z })
  }

  private fireBossSpread(boss: Enemy) {
    const spread = tuning.boss.bulletSpread
    for (const angle of [-spread, 0, spread]) {
      const eb = this.enemyBullets.spawn()
      eb.x = boss.x + Math.sin(angle) * 0.28
      eb.z = boss.z + boss.length * 0.5
      eb.vx = Math.sin(angle) * (tuning.boss.bulletSpeedX / tuning.enemyBullet.speedX)
      eb.vz = Math.cos(angle) * (tuning.boss.bulletSpeedX / tuning.enemyBullet.speedX)
      eb.age = 0
    }
    this.events.push({ type: 'enemyShoot', x: boss.x, z: boss.z })
  }

  private moveDarkness(seconds: number, playerSpeed: number) {
    const { creepSpeed, chaseSpeed, chaseAtPlayerSpeed, maxBehind } = tuning.darkness
    const chase = Math.min(1, playerSpeed / chaseAtPlayerSpeed)
    this.darknessZ -= (creepSpeed + (chaseSpeed - creepSpeed) * chase) * seconds
    this.darknessZ = Math.min(this.darknessZ, this.player.z + maxBehind)
    if (this.darknessZ < this.player.z + tuning.player.length / 2) this.die('darkness')
  }

  private spawnDirector() {
    this.spawnPack()
    this.spawnCrate()
    this.spawnBossIfDue()
  }

  private spawnPack() {
    if (this.player.z > this.nextPackZ) return
    const dist = Math.max(0, -this.player.z)
    const { pack } = tuning
    // Gentle pace ramp as you travel further into the diorama.
    const cadence = Math.max(4.0, pack.everyForward - Math.min(1.0, dist / 95))
    this.nextPackZ = this.player.z - cadence

    const hasActiveBoss = this.enemies.some((e) => e.kind === 'boss')
    const baseZ = this.player.z - pack.spawnAhead
    const centre = this.player.x + (this.random() * 2 - 1) * pack.sideSpread
    const wave = this.waveIndex++

    if (hasActiveBoss) {
      // Lighter escort during boss fights.
      const side = this.random() < 0.5 ? -1 : 1
      this.spawnEnemy('chaser', this.player.x + side * 1.15, baseZ - 1.5)
      this.spawnEnemy('flanker', this.player.x - side * 1.15, baseZ - 1.2)
      return
    }

    if (dist < 11) {
      this.spawnChaserPack(centre, baseZ, 3 + Math.floor(this.random() * 3))
      return
    }

    if (dist < 26) {
      const pattern = wave % 3
      if (pattern === 0) {
        this.spawnChaserPack(centre, baseZ, 4 + Math.floor(this.random() * 3))
      } else if (pattern === 1) {
        this.spawnFlankerV(centre, baseZ)
      } else {
        this.spawnShooterEscort(centre, baseZ)
      }
      return
    }

    const pattern = wave % 5
    if (pattern === 0) {
      this.spawnChaserPack(centre, baseZ, 4 + Math.floor(this.random() * 3))
    } else if (pattern === 1) {
      this.spawnFlankerV(centre, baseZ)
    } else if (pattern === 2) {
      this.spawnTankWall(centre, baseZ)
    } else if (pattern === 3) {
      this.spawnShooterEscort(centre, baseZ)
    } else {
      this.spawnEnemy('tank', centre, baseZ)
      this.spawnEnemy('flanker', centre - 0.85, baseZ - 0.4)
      this.spawnEnemy('flanker', centre + 0.85, baseZ - 0.4)
      this.spawnEnemy('shooter', centre, baseZ - 1.1)
    }
  }

  private spawnChaserPack(centre: number, baseZ: number, count: number) {
    const { spacing } = tuning.pack
    const rows = Math.ceil(count / 3)
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 3)
      const inRow = Math.min(3, count - row * 3)
      const col = i % 3
      const x = centre + (col - (inRow - 1) / 2) * spacing
      const z = baseZ - (rows - 1 - row) * spacing
      this.spawnEnemy('chaser', x, z)
    }
  }

  private spawnFlankerV(centre: number, baseZ: number) {
    const count = 3 + (this.random() > 0.5 ? 2 : 0)
    for (let i = 0; i < count; i++) {
      const offset = i - (count - 1) / 2
      this.spawnEnemy('flanker', centre + offset * 0.45, baseZ - Math.abs(offset) * 0.55, offset * 0.9)
    }
  }

  private spawnTankWall(centre: number, baseZ: number) {
    this.spawnEnemy('tank', centre - 0.52, baseZ)
    this.spawnEnemy('tank', centre + 0.52, baseZ)
    this.spawnEnemy('shooter', centre, baseZ - 0.95)
    this.spawnEnemy('chaser', centre - 1.1, baseZ - 0.4)
    this.spawnEnemy('chaser', centre + 1.1, baseZ - 0.4)
  }

  private spawnShooterEscort(centre: number, baseZ: number) {
    this.spawnEnemy('shooter', centre, baseZ - 0.25)
    this.spawnEnemy('chaser', centre - 0.65, baseZ + 0.2)
    this.spawnEnemy('chaser', centre + 0.65, baseZ + 0.2)
  }

  private spawnEnemy(kind: EnemyKind, x: number, z: number, phase?: number) {
    const e = this.enemies.spawn()
    e.id = this.nextEnemyId++
    e.kind = kind
    e.x = x
    e.z = z
    e.baseX = x
    e.phase = phase ?? this.random() * Math.PI * 2
    e.telegraph = 0
    e.flash = 0
    if (kind === 'chaser') {
      const cfg = tuning.enemy.chaser
      e.width = cfg.width
      e.length = cfg.length
      e.hp = cfg.hp
      e.maxHp = cfg.hp
      e.points = cfg.points
      e.speedX = cfg.speedMin + this.random() * (cfg.speedMax - cfg.speedMin)
      e.untilShot = 99
    } else if (kind === 'flanker') {
      const cfg = tuning.enemy.flanker
      e.width = cfg.width
      e.length = cfg.length
      e.hp = cfg.hp
      e.maxHp = cfg.hp
      e.points = cfg.points
      e.speedX = cfg.speedMin + this.random() * (cfg.speedMax - cfg.speedMin)
      e.untilShot = 99
    } else if (kind === 'tank') {
      const cfg = tuning.enemy.tank
      e.width = cfg.width
      e.length = cfg.length
      e.hp = cfg.hp
      e.maxHp = cfg.hp
      e.points = cfg.points
      e.speedX = cfg.speedMin + this.random() * (cfg.speedMax - cfg.speedMin)
      e.untilShot = 99
    } else if (kind === 'shooter') {
      const cfg = tuning.enemy.shooter
      e.width = cfg.width
      e.length = cfg.length
      e.hp = cfg.hp
      e.maxHp = cfg.hp
      e.points = cfg.points
      e.speedX = cfg.speedMin + this.random() * (cfg.speedMax - cfg.speedMin)
      e.untilShot = cfg.firstShotTravel + this.random() * 0.4
    } else {
      const cfg = tuning.boss
      const hp = cfg.baseHp + this.bossCount * cfg.hpPerBoss
      e.width = cfg.width
      e.length = cfg.length
      e.hp = hp
      e.maxHp = hp
      e.points = cfg.points
      e.speedX = cfg.speedX
      e.untilShot = cfg.fireEveryTravel * 0.9
      e.baseX = this.player.x
      e.phase = 0
    }
  }

  private spawnCrate() {
    if (this.player.z > this.nextCrateZ) return
    const { crate } = tuning
    const span = crate.minEveryForward + this.random() * (crate.maxEveryForward - crate.minEveryForward)
    this.nextCrateZ = this.player.z - span
    const roll = this.random()
    let kind: CrateKind
    if (this.crates.count === 0 && -this.player.z < 12) {
      // First crate is always an exciting weapon!
      kind = roll < 0.5 ? 'spread' : 'rapid'
    } else if (roll < 0.27) {
      kind = 'spread'
    } else if (roll < 0.52) {
      kind = 'rapid'
    } else if (roll < 0.72) {
      kind = 'pierce'
    } else if (roll < 0.87 && !this.shield) {
      kind = 'shield'
    } else {
      kind = 'bomb'
    }
    this.placeCrate(kind, this.player.x + (this.random() * 2 - 1) * crate.sideSpread, this.player.z - tuning.pack.spawnAhead)
  }

  private placeCrate(kind: CrateKind, x: number, z: number) {
    const c = this.crates.spawn()
    c.kind = kind
    c.x = x
    c.z = z
    c.bob = this.random() * Math.PI * 2
  }

  private spawnBossIfDue() {
    if (this.player.z > this.nextBossZ) return
    this.nextBossZ = this.player.z - tuning.boss.everyForward
    this.spawnEnemy('boss', this.player.x, this.player.z - tuning.pack.spawnAhead - 0.8)
    this.bossCount++
    this.events.push({ type: 'bossSpawn', x: this.player.x, z: this.player.z - tuning.pack.spawnAhead })
  }

  private fire(travel: number) {
    this.untilShot -= travel
    if (this.untilShot > 0) return

    const cfg = tuning.bullet
    const noseZ = this.player.z - tuning.player.length / 2
    if (this.weapon === 'spread') {
      this.untilShot += cfg.spreadEveryTravel
      const angles =
        this.weaponTier >= 2
          ? [-cfg.spreadAngle * 1.4, -cfg.spreadAngle * 0.7, 0, cfg.spreadAngle * 0.7, cfg.spreadAngle * 1.4]
          : [-cfg.spreadAngle, 0, cfg.spreadAngle]
      for (const a of angles) {
        this.spawnBullet(this.player.x, noseZ, Math.sin(a), -Math.cos(a), cfg.speedX, cfg.width, cfg.length, 1, 1, false)
      }
    } else if (this.weapon === 'rapid') {
      this.untilShot += this.weaponTier >= 2 ? cfg.rapidEveryTravel * 0.74 : cfg.rapidEveryTravel
      const off = cfg.rapidSideOffset
      this.spawnBullet(this.player.x - off, noseZ, 0, -1, cfg.speedX * 1.08, cfg.width * 0.9, cfg.length, 1, 1, false)
      this.spawnBullet(this.player.x + off, noseZ, 0, -1, cfg.speedX * 1.08, cfg.width * 0.9, cfg.length, 1, 1, false)
    } else if (this.weapon === 'pierce') {
      this.untilShot += cfg.pierceEveryTravel
      if (this.weaponTier >= 2) {
        const off = 0.14
        this.spawnBullet(this.player.x - off, noseZ, 0, -1, cfg.pierceSpeedX, cfg.pierceWidth, cfg.pierceLength, cfg.pierceDamage, cfg.pierceHits, true)
        this.spawnBullet(this.player.x + off, noseZ, 0, -1, cfg.pierceSpeedX, cfg.pierceWidth, cfg.pierceLength, cfg.pierceDamage, cfg.pierceHits, true)
      } else {
        this.spawnBullet(this.player.x, noseZ, 0, -1, cfg.pierceSpeedX, cfg.pierceWidth, cfg.pierceLength, cfg.pierceDamage, cfg.pierceHits, true)
      }
    } else {
      this.untilShot += cfg.everyTravel
      this.spawnBullet(this.player.x, noseZ, 0, -1, cfg.speedX, cfg.width, cfg.length, 1, 1, false)
    }
    this.recoil = 1
    this.events.push({ type: 'shoot', weapon: this.weapon })
  }

  private spawnBullet(
    x: number,
    z: number,
    vx: number,
    vz: number,
    speedX: number,
    width: number,
    length: number,
    damage: number,
    hitsLeft: number,
    pierce: boolean,
  ) {
    const b = this.bullets.spawn()
    b.x = x
    b.z = z
    b.vx = vx
    b.vz = vz
    b.speedX = speedX
    b.width = width
    b.length = length
    b.damage = damage
    b.hitsLeft = hitsLeft
    b.pierce = pierce
    b.hit0 = -1
    b.hit1 = -1
    b.hit2 = -1
    b.hit3 = -1
  }

  private shootEnemies() {
    this.bullets.filter((bullet) => {
      const bSize: Size = { width: bullet.width, length: bullet.length }
      this.enemies.filter((enemy) => {
        if (bullet.hitsLeft <= 0) return true
        if (bullet.pierce && hasHit(bullet, enemy.id)) return true
        if (!overlaps(bullet, bSize, enemy, enemySize(enemy))) return true

        bullet.hitsLeft--
        if (bullet.pierce) recordHit(bullet, enemy.id)
        enemy.hp -= bullet.damage
        enemy.flash = 1
        this.burst(bullet, 'bullet', tuning.debris.bulletPieces, 0.7)

        if (enemy.hp <= 0) {
          this.killEnemy(enemy)
          return false
        }
        this.burst(enemy, pieceFromEnemy(enemy.kind), tuning.debris.hitPieces, 0.9)
        this.events.push({ type: 'hit', x: enemy.x, z: enemy.z, heavy: enemy.kind === 'tank' || enemy.kind === 'boss' })
        return true
      })
      return bullet.hitsLeft > 0
    })
  }

  private killEnemy(enemy: Enemy) {
    this.kills++
    this.combo++
    this.maxCombo = Math.max(this.maxCombo, this.combo)
    this.comboTimer = tuning.combo.windowTravel
    const earned = enemy.points * this.comboMultiplier
    this.score += earned

    const count =
      enemy.kind === 'boss' ? tuning.debris.bossPieces :
      enemy.kind === 'tank' ? tuning.debris.tankPieces :
      tuning.debris.enemyMinPieces +
        Math.floor(this.random() * (tuning.debris.enemyMaxPieces - tuning.debris.enemyMinPieces + 1))

    this.burst(enemy, pieceFromEnemy(enemy.kind), count, enemy.kind === 'boss' ? 1.85 : enemy.kind === 'tank' ? 1.3 : 1)
    if (enemy.kind === 'boss') {
      // Boss drops a shiny crate right where it fell!
      const dropKind: CrateKind = this.shield ? 'spread' : 'shield'
      this.placeCrate(dropKind, enemy.x, enemy.z)
      this.enemyBullets.count = 0
    }
    this.events.push({ type: 'kill', x: enemy.x, z: enemy.z, kind: enemy.kind, combo: this.combo, points: earned })
  }

  private checkCratePickups() {
    this.crates.filter((crate) => {
      if (!overlaps(this.player, tuning.player, crate, tuning.crate)) return true
      this.applyCrate(crate)
      return false
    })
  }

  private applyCrate(crate: Crate) {
    this.burst(crate, 'crate', 14, 1.0)
    if (crate.kind === 'shield') {
      this.shield = true
      this.burst(this.player, 'shield', 12, 0.9)
    } else if (crate.kind === 'bomb') {
      this.detonateBomb(crate)
    } else {
      if (this.weapon === crate.kind) {
        this.weaponTier = Math.min(2, this.weaponTier + 1)
      } else {
        this.weapon = crate.kind
        this.weaponTier = 1
      }
      this.weaponFuel = tuning.crate.weaponFuelTravel
    }
    this.events.push({ type: 'pickup', x: crate.x, z: crate.z, kind: crate.kind })
  }

  private detonateBomb(at: Point) {
    const r = tuning.crate.bombRadius
    this.burst(at, 'bomb', 42, 1.7)
    this.enemyBullets.filter((eb) => Math.hypot(eb.x - at.x, eb.z - at.z) > r)
    this.enemies.filter((enemy) => {
      if (Math.hypot(enemy.x - at.x, enemy.z - at.z) > r) return true
      if (enemy.kind === 'boss') {
        enemy.hp -= 8
        enemy.flash = 1
        if (enemy.hp <= 0) {
          this.killEnemy(enemy)
          return false
        }
        return true
      }
      this.killEnemy(enemy)
      return false
    })
    this.events.push({ type: 'bomb', x: at.x, z: at.z })
  }

  private checkPlayerHazards() {
    const hitEnemy = this.enemies.some((enemy) => overlaps(this.player, tuning.player, enemy, enemySize(enemy)))
    const ebSize: Size = { width: tuning.enemyBullet.size * 0.8, length: tuning.enemyBullet.size * 0.8 }
    const hitBullet = this.enemyBullets.some((eb) => overlaps(this.player, tuning.player, eb, ebSize))
    if (!hitEnemy && !hitBullet) return

    if (this.shield) {
      this.breakShield()
      return
    }
    this.die('enemy')
  }

  private breakShield() {
    this.shield = false
    const r = tuning.player.shieldBlastRadius
    this.burst(this.player, 'shield', 34, 1.45)
    this.enemyBullets.filter((eb) => Math.hypot(eb.x - this.player.x, eb.z - this.player.z) > r + 1.5)
    this.enemies.filter((enemy) => {
      if (Math.hypot(enemy.x - this.player.x, enemy.z - this.player.z) > r) return true
      if (enemy.kind === 'boss') {
        enemy.hp -= 3
        enemy.flash = 1
        if (enemy.hp <= 0) {
          this.killEnemy(enemy)
          return false
        }
        enemy.z -= 1.2
        return true
      }
      this.killEnemy(enemy)
      return false
    })
    this.events.push({ type: 'shieldBreak', x: this.player.x, z: this.player.z })
  }

  private burst(at: Point, from: PieceFrom, count: number, power = 1) {
    const { speedX, lifeTravel } = tuning.debris
    for (let i = 0; i < count; i++) {
      const piece = this.debris.spawn()
      const angle = this.random() * Math.PI * 2
      const speed = speedX * power * (0.25 + this.random() * 0.95)
      const life = lifeTravel * (0.55 + this.random() * 0.45)
      piece.x = at.x + Math.cos(angle) * 0.1
      piece.y = 0.12 + this.random() * 0.25
      piece.z = at.z + Math.sin(angle) * 0.1
      piece.vx = Math.cos(angle) * speed
      piece.vy = (0.7 + this.random() * 1.4) * Math.min(1.5, power)
      piece.vz = Math.sin(angle) * speed
      piece.life = life
      piece.maxLife = life
      piece.size = (0.055 + this.random() * 0.085) * (from === 'boss' ? 1.35 : 1)
      piece.from = from
    }
  }

  private moveDebris(travel: number) {
    const { gravity, bounce, floorFriction } = tuning.debris
    this.debris.filter((piece) => {
      piece.life -= travel
      piece.x += piece.vx * travel
      piece.z += piece.vz * travel
      piece.y += piece.vy * travel
      piece.vy -= gravity * travel
      if (piece.y <= 0.03) {
        piece.y = 0.03
        if (piece.vy < -0.25) {
          piece.vy = -piece.vy * bounce
          piece.vx *= floorFriction
          piece.vz *= floorFriction
        } else {
          piece.vy = 0
          piece.vx *= 0.85
          piece.vz *= 0.85
        }
      }
      return piece.life > 0
    })
  }

  private die(cause: 'enemy' | 'darkness') {
    this.death = cause
    this.burst(this.player, 'player', 44, 1.35)
    this.events.push({ type: 'death', cause, x: this.player.x, z: this.player.z })
  }
}
