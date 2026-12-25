import { type BossKind, bossKinds } from './bosses.ts'
import { type CrowdKind, crowdKinds } from './enemies.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'
import { worldAt } from './worlds.ts'

export function lineBonus(wave: number) {
  const { bonusFromWave, bonusStep } = tuning.waves
  return Math.max(0, wave - bonusFromWave + 1) * bonusStep
}

/** Starts a wave at each line and fills the floor between lines. */
export class Waves {
  wave = 0
  lineZ = -tuning.waves.firstLineAhead
  private nextSpawnZ = -Infinity
  private lastWeaponWave = -1
  private carriers: { kind: 'moneybox' | 'parcel'; coins: number }[] = []

  private packs = 0
  private bossCount = 0
  private nextBossScore = tuning.boss.firstAtScore
  private coming: { boss: BossKind; travel: number } | null = null

  update(world: World, travel: number) {
    const { waves } = tuning
    this.updateBoss(world, travel)
    if (world.player.z <= this.lineZ) {
      this.wave++
      this.nextSpawnZ = this.lineZ
      this.lineZ -= waves.minLength + world.random() * (waves.maxLength - waves.minLength)
      const bonus = lineBonus(this.wave)
      world.score += bonus
      world.events.push({ type: 'wave', wave: this.wave, bonus })
      this.planCarriers(world)
      if (world.random() < tuning.crates.chance) this.placeCrate(world)
    }
    if (world.player.z > this.nextSpawnZ) return
    this.nextSpawnZ = world.player.z - Math.max(waves.minGap, waves.startGap - this.wave * waves.gapStep)
    const { obstacles } = tuning
    if (this.wave >= obstacles.fromWave && world.random() < obstacles.chance) this.spawnObstacle(world)
    // A boss gets the floor mostly to itself.
    const packs = this.coming || world.boss ? 1 : 1 + Math.floor(this.wave / waves.extraPackEvery)
    for (let i = 0; i < packs; i++) this.spawnPack(world, this.pickKind(world))
    const carrier = this.carriers.pop()
    if (carrier) this.spawnPack(world, carrier.kind, carrier.coins)
  }

  private updateBoss(world: World, travel: number) {
    const { firstAtScore, everyScore, arrivesAfterTravel, returnsBeyond, coins } = tuning.boss
    if (this.coming) {
      this.coming.travel -= travel
      if (this.coming.travel > 0) return
      const { boss } = this.coming
      const { x, z } = world.player
      world.addEnemy(boss, x, z - returnsBeyond + 0.2, tuning.bosses[boss].speedX).coins = coins
      this.coming = null
    } else if (world.score >= this.nextBossScore && !world.boss) {
      const here = worldAt(world.player.z)
      const boss = bossKinds.find((kind) => tuning.bosses[kind].world === here)!
      this.bossCount++
      this.nextBossScore = world.score + firstAtScore + this.bossCount * everyScore
      this.coming = { boss, travel: arrivesAfterTravel }
      world.events.push({ type: 'boss', boss })
    }
  }

  private placeCrate(world: World) {
    const kinds = world.shield ? (['bomb', 'hourglass'] as const) : (['shield', 'bomb', 'hourglass'] as const)
    const kind = kinds[Math.floor(world.random() * kinds.length)]
    const x = world.player.x + (world.random() * 2 - 1) * tuning.waves.sideSpread
    world.drop(kind, { x, z: world.player.z - tuning.waves.spawnAhead })
  }

  private planCarriers(world: World) {
    const { coins, weaponChance } = tuning
    let left = coins.minPerWave + Math.floor(world.random() * (coins.maxPerWave - coins.minPerWave + 1))
    for (; left > 0; left -= coins.perCarrier) {
      this.carriers.unshift({ kind: 'moneybox', coins: Math.min(left, coins.perCarrier) })
    }
    if (this.wave - this.lastWeaponWave < 2 && world.random() >= weaponChance) return
    this.lastWeaponWave = this.wave
    this.carriers.push({ kind: 'parcel', coins: 0 })
  }

  private pickKind(world: World): CrowdKind {
    const here = worldAt(world.player.z - tuning.waves.spawnAhead)
    const open = crowdKinds.filter((kind) => {
      const { fromWave, worlds } = tuning.enemies[kind]
      return fromWave <= this.wave && (worlds as string[]).includes(here)
    })
    let roll = world.random() * open.reduce((sum, kind) => sum + tuning.enemies[kind].weight, 0)
    return open.find((kind) => (roll -= tuning.enemies[kind].weight) < 0) ?? open[0]
  }

  private spawnPack(world: World, kind: CrowdKind, coins = 0) {
    const { waves, sideStream } = tuning
    const { random, player } = world
    const { pack, speed, spacing } = tuning.enemies[kind]
    const count = pack[0] + Math.floor(random() * (pack[1] - pack[0] + 1))
    const faster = 1 + this.wave * waves.fasterStep
    const speedX = (speed[0] + random() * (speed[1] - speed[0])) * faster
    const side = random() < 0.5 ? -1 : 1
    const fromSide =
      tuning.enemies[kind].behaviour === 'straight' && this.wave >= waves.fromSideWave && random() < waves.fromSideChance
    const reach = kind === 'helicopter' ? side * sideStream.sideOffset : (random() * 2 - 1) * waves.sideSpread
    const herd = ++this.packs
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 3)
      const across = ((i % 3) - Math.min(count - 1, 2) / 2 + (row % 2) / 2) * spacing
      if (fromSide) {
        // Side packs aim to cross the player's line as the player gets there.
        const x = player.x + side * (waves.fromSideDistance + row * spacing)
        const z = player.z - waves.fromSideDistance / speedX + across
        Object.assign(world.addEnemy(kind, x, z, speedX, -side, 0), { pack: herd, slot: i })
      } else {
        const heading = kind === 'helicopter' ? -side : 0
        const z = player.z - waves.spawnAhead - row * spacing
        const enemy = world.addEnemy(kind, player.x + reach + across, z, speedX, heading, heading ? 0 : 1)
        Object.assign(enemy, { pack: herd, slot: i, coins })
      }
    }
  }

  private spawnObstacle(world: World) {
    const { waves, obstacles } = tuning
    const kind = world.random() < obstacles.rockChance ? 'rock' : 'wall'
    const obstacle = world.obstacles.spawn()
    obstacle.kind = kind
    obstacle.x = world.player.x + (world.random() * 2 - 1) * waves.sideSpread
    obstacle.z = world.player.z - waves.spawnAhead - 0.8
    obstacle.hits = obstacles[kind].hits
    obstacle.tint = 0
  }
}
