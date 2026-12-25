import { type EnemyKind, enemyKinds } from './enemies.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

export function lineBonus(wave: number) {
  const { bonusFromWave, bonusStep } = tuning.waves
  return Math.max(0, wave - bonusFromWave + 1) * bonusStep
}

/** Starts a wave at each line and fills the floor between lines. */
export class Waves {
  wave = 0
  lineZ = -tuning.waves.firstLineAhead
  private nextSpawnZ = -Infinity

  update(world: World) {
    const { waves } = tuning
    if (world.player.z <= this.lineZ) {
      this.wave++
      this.nextSpawnZ = this.lineZ
      this.lineZ -= waves.minLength + world.random() * (waves.maxLength - waves.minLength)
      const bonus = lineBonus(this.wave)
      world.score += bonus
      world.events.push({ type: 'wave', wave: this.wave, bonus })
    }
    if (world.player.z > this.nextSpawnZ) return
    this.nextSpawnZ = world.player.z - Math.max(waves.minGap, waves.startGap - this.wave * waves.gapStep)
    const { obstacles } = tuning
    if (this.wave >= obstacles.fromWave && world.random() < obstacles.chance) this.spawnObstacle(world)
    this.spawnPack(world, this.pickKind(world))
  }

  private pickKind(world: World): EnemyKind {
    const open = enemyKinds.filter((kind) => tuning.enemies[kind].fromWave <= this.wave)
    let roll = world.random() * open.reduce((sum, kind) => sum + tuning.enemies[kind].weight, 0)
    return open.find((kind) => (roll -= tuning.enemies[kind].weight) < 0) ?? 'basic'
  }

  private spawnPack(world: World, kind: EnemyKind) {
    const { waves, turretShot } = tuning
    const { random, player } = world
    const { pack, speed, spacing } = tuning.enemies[kind]
    const count = pack[0] + Math.floor(random() * (pack[1] - pack[0] + 1))
    const speedX = speed[0] + random() * (speed[1] - speed[0])
    const side = random() < 0.5 ? -1 : 1
    const fromSide =
      kind === 'basic' && this.wave >= waves.fromSideWave && random() < waves.fromSideChance
    const reach = kind === 'turret' ? side * turretShot.sideOffset : (random() * 2 - 1) * waves.sideSpread
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 3)
      const across = ((i % 3) - Math.min(count - 1, 2) / 2 + (row % 2) / 2) * spacing
      if (fromSide) {
        // Side packs aim to cross the player's line as the player gets there.
        const x = player.x + side * (waves.fromSideDistance + row * spacing)
        world.addEnemy(kind, x, player.z - waves.fromSideDistance / speedX + across, speedX, -side, 0)
      } else {
        const heading = kind === 'turret' ? -side : 0
        const z = player.z - waves.spawnAhead - row * spacing
        world.addEnemy(kind, player.x + reach + across, z, speedX, heading, heading ? 0 : 1)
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
