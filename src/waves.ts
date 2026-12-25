import { type BossKind, bossKinds } from './bosses.ts'
import { type CrowdKind, crowdKinds, type Enemy, isBoss } from './enemies.ts'
import { byWins } from './save.ts'
import { ball, type Place, ranks, vee } from './steer.ts'
import { tuning } from './tuning.ts'
import { deal, twistPool } from './twists.ts'
import type { World } from './world.ts'

export function lineBonus(wave: number) {
  const { bonusFromWave, bonusStep } = tuning.waves
  return Math.max(0, wave - bonusFromWave + 1) * bonusStep
}

/** Loose ranks of three, every other rank stepped across. */
const loose = (slot: number, spacing: number): Place => {
  const row = Math.floor(slot / 3)
  return { x: ((slot % 3) - 1 + (row % 2) / 2) * spacing, back: row * spacing }
}

/** Where each member of a pack stands as it comes in, for the kinds that keep a shape. */
const formations: Partial<Record<CrowdKind, (slot: number, spacing: number, count: number) => Place>> = {
  // A loose wedge that trails behind the first.
  shard: (slot, spacing) => vee(slot, spacing * 0.45, spacing * 0.9),
  // A broad front, ragged.
  dart: (slot, spacing) => ({ x: ranks(slot, 4, spacing, 0).x, back: Math.floor(slot / 4) * 0.9 + (slot % 2) * 0.3 }),
  // A wall with one gap wide enough to run through.
  monolith: (slot, spacing, count) => ({ x: (count === 2 ? [-0.75, 0.75] : [-1.3, -0.3, 1.3])[slot] * spacing, back: 0 }),
  arrowhead: (slot, spacing) => {
    const [x, back] = [[0, 0], [-1, 1], [1, 1], [0, 2], [0, 1]][slot]
    return { x: x * spacing * 0.8, back: back * spacing * 0.7 }
  },
  vane: (slot, spacing) => vee(slot, spacing, spacing * 0.75),
  mote: ball,
  // Shoulder to shoulder, three at a time.
  ram: (slot, spacing) => ranks(slot, 3, spacing, 0.9),
  // A convoy, nose to tail.
  hauler: (slot, spacing) => ({ x: 0, back: slot * spacing }),
  orbiter: (slot, spacing) => vee(slot, spacing, 0.6),
}

/** Of the straight runners, those that also cross the screen from the side. */
const crossers: CrowdKind[] = ['shard', 'dart', 'arrowhead']

/** Whether hunters of this kind go easy, see `startHunters`. */
const eased = ({ borders, route }: World, kind: CrowdKind) =>
  !borders.length && tuning.waves.startHunters.where.includes(route[0]) && tuning.enemies[kind].behaviour === 'hunts'

/** Starts a wave at each line and fills the space between lines. */
export class Waves {
  wave = 0
  lineZ = -tuning.waves.firstLineAhead
  private nextSpawnZ = -Infinity
  private lastWeaponWave = -1
  private carriers: { kind: 'geode' | 'courier'; coins: number }[] = []

  private packs = 0
  /** How far the player has to be for the next captain. */
  private captainZ = -tuning.captain.first
  private bosses = 0
  coming: { boss: BossKind; travel: number } | null = null
  /** The forward cells at which a crowd rival comes in, drawn once there is one. */
  private rivalAt: number | null = null

  update(world: World, travel: number) {
    const { waves } = tuning
    this.updateBoss(world, travel)
    this.updateRival(world)
    if (world.player.z <= this.lineZ) {
      this.wave++
      this.nextSpawnZ = this.lineZ
      this.lineZ -= waves.minLength + world.random() * (waves.maxLength - waves.minLength)
      const bonus = lineBonus(this.wave)
      world.score += bonus
      world.events.push({ type: 'wave', wave: this.wave, bonus })
      this.planCarriers(world)
    }
    if (world.player.z > this.nextSpawnZ) return
    this.nextSpawnZ = world.player.z - Math.max(waves.minGap, waves.startGap - this.wave * waves.gapStep)
    const { obstacles } = tuning
    if (this.wave >= obstacles.fromWave && world.random() < obstacles.chance) this.spawnObstacle(world)
    // A boss gets the space mostly to itself.
    const packs = this.wave < waves.pairsFromWave || this.coming || world.boss ? 1 : 2
    for (let i = 0; i < packs; i++) this.spawnPack(world, this.pickKind(world))
    const carrier = this.carriers.pop()
    if (carrier) this.spawnPack(world, carrier.kind, carrier.coins)
  }

  private updateBoss(world: World, travel: number) {
    const { arrivesAfterTravel, returnsBeyond, coins } = tuning.boss
    const { borders, player } = world
    if (this.coming) {
      this.coming.travel -= travel
      if (this.coming.travel > 0) return
      const { boss } = this.coming
      const { x, z } = player
      const enemy = world.addEnemy(boss, x, z - returnsBeyond + 0.2, tuning.bosses[boss].speedX)
      enemy.coins = coins
      const { rival } = world
      if (rival?.kind === boss && !borders.length) {
        enemy.hits = enemy.fullHits = enemy.hits * tuning.rival.bossHits
        enemy.bounty = byWins(tuning.rival.bounty, rival.wins)
        enemy.coins += enemy.bounty
      }
      this.coming = null
    } else if (this.bosses === borders.length && player.z <= (borders.at(-1) ?? 0) - tuning.region.bossAfter &&
      !world.collapsing && !world.rush) {
      const here = world.regionAt(player.z)
      // A boss that got you is the next run's first, wherever it starts.
      const rival = !this.bosses && world.rival && isBoss(world.rival.kind) ? world.rival.kind : null
      const boss = rival ?? bossKinds.find((kind) => tuning.bosses[kind].world === here)!
      this.bosses++
      this.coming = { boss, travel: arrivesAfterTravel }
      world.events.push({ type: 'boss', boss })
    }
  }

  /** A crowd rival comes once, alone, led in as a captain is, and never with a boss. */
  private updateRival(world: World) {
    const { rival, player, random } = world
    if (!rival || isBoss(rival.kind)) return
    const [least, most] = tuning.rival.after
    this.rivalAt ??= least + random() * (most - least)
    if (-player.z < this.rivalAt || this.coming || world.boss) return
    this.rivalAt = Infinity
    const enemy = this.spawnPack(world, rival.kind, 0, true)
    const own = Math.max(tuning.captain.atLeast, enemy.hits)
    world.promote(enemy, rival.twist ?? deal(world, twistPool(world)))
    enemy.hits = enemy.fullHits = own * byWins(tuning.rival.hits, rival.wins)
    enemy.coins = enemy.bounty = byWins(tuning.rival.bounty, rival.wins)
  }

  private planCarriers(world: World) {
    const { coins, weaponChance } = tuning
    let left = coins.minPerWave + Math.floor(world.random() * (coins.maxPerWave - coins.minPerWave + 1))
    for (; left > 0; left -= coins.perCarrier) {
      this.carriers.unshift({ kind: 'geode', coins: Math.min(left, coins.perCarrier) })
    }
    if (this.wave - this.lastWeaponWave < 2 && world.random() >= weaponChance) return
    this.lastWeaponWave = this.wave
    this.carriers.push({ kind: 'courier', coins: 0 })
  }

  private pickKind(world: World): CrowdKind {
    const here = world.regionAt(world.player.z - tuning.waves.spawnAhead)
    const open = crowdKinds.filter((kind) => {
      const { fromWave, worlds } = tuning.enemies[kind]
      return fromWave <= this.wave && (worlds as string[]).includes(here)
    })
    const weight = (kind: CrowdKind) =>
      tuning.enemies[kind].weight * (eased(world, kind) ? tuning.waves.startHunters.share : 1)
    let roll = world.random() * open.reduce((sum, kind) => sum + weight(kind), 0)
    return open.find((kind) => (roll -= weight(kind)) < 0) ?? open[0]
  }

  /** Returns the last one in. One that comes `alone` has no company and no captain. */
  private spawnPack(world: World, kind: CrowdKind, coins = 0, alone = false): Enemy {
    const { waves, sideStream } = tuning
    const { random, player } = world
    const { pack, speed, spacing } = tuning.enemies[kind]
    const drawn = pack[0] + Math.floor(random() * (pack[1] - pack[0] + 1))
    const count = alone || eased(world, kind) ? 1 : drawn
    const faster = 1 + this.wave * waves.fasterStep
    const speedX = (speed[0] + random() * (speed[1] - speed[0])) * faster
    const side = random() < 0.5 ? -1 : 1
    const fromSide = crossers.includes(kind) && this.wave >= waves.fromSideWave && random() < waves.fromSideChance
    const reach = kind === 'strafer' ? side * sideStream.sideOffset : (random() * 2 - 1) * waves.sideSpread
    const group = ++this.packs
    const place = formations[kind] ?? loose
    const loot = kind === 'courier' ? deal(world, world.arsenal.offers()) : null
    const led = !alone && this.ledBy(world, kind)
    let enemy!: Enemy
    for (let slot = 0; slot < count; slot++) {
      const { x: across, back } = place(slot, spacing, count)
      if (fromSide) {
        // Side packs aim to cross the player's line as the player gets there.
        const x = player.x + side * (waves.fromSideDistance + back)
        const z = player.z - waves.fromSideDistance / speedX + across
        enemy = world.addEnemy(kind, x, z, speedX, -side, 0)
      } else if (kind === 'flanker' && slot > 0) {
        // Flankers come in from both edges, not down the middle.
        const flank = slot % 2 ? -1 : 1
        const z = player.z - waves.flankAhead - Math.floor((slot - 1) / 2) * spacing
        enemy = world.addEnemy(kind, player.x + flank * waves.flankAside, z, speedX, -flank, 0)
      } else {
        const heading = kind === 'strafer' ? -side : 0
        const x = player.x + reach + across * side
        enemy = world.addEnemy(kind, x, player.z - waves.spawnAhead - back, speedX, heading, heading ? 0 : 1)
      }
      Object.assign(enemy, { pack: group, slot, coins, loot })
      // The last one in, so that the rest are in the way.
      if (led && slot === count - 1) world.promote(enemy, deal(world, twistPool(world)))
    }
    return enemy
  }

  /** Whether this pack comes in behind a captain. A boss gets no such company. */
  private ledBy(world: World, kind: CrowdKind) {
    const { apart: [least, longest], most, leads } = tuning.captain
    const { hits, weight } = tuning.enemies[kind]
    const { player, enemies, random } = world
    if (player.z > this.captainZ || !weight || hits > leads || this.coming || world.boss) return false
    if (enemies.items.slice(0, enemies.count).filter(({ captain }) => captain).length >= most) return false
    this.captainZ = player.z - least - random() * (longest - least)
    return true
  }

  private spawnObstacle(world: World) {
    const { player, random } = world
    const { waves, obstacles } = tuning
    const kind = random() < obstacles.asteroidChance ? 'asteroid' : 'hulk'
    const x = player.x + (random() * 2 - 1) * waves.sideSpread
    const drift = kind === 'hulk' ? 0 : obstacles.drift
    world.addObstacle(kind, x, player.z - waves.spawnAhead - 0.8, (random() * 2 - 1) * drift, random() * drift)
  }
}
