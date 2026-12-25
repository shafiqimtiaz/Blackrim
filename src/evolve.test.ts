import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seeded } from './random.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

const { blades, guns } = tuning.evolve

/** A world past its start, with nothing coming and no volleys of its own. */
function quiet() {
  const world = new World(seeded(1))
  world.started = true
  world.waves.update = () => {}
  world.arsenal.update = () => {}
  return world
}

/** A tiny stroke, so that the world moves. */
function step(world: World) {
  world.drag(0, -0.01)
  world.update(1 / 60)
}

/** Something that just misses the ship. */
function miss(world: World) {
  const { x, z } = world.player
  const enemy = world.addEnemy('shard', x + (world.size.width + tuning.enemies.shard.width) / 2 + 0.05, z - 0.02, 0)
  enemy.hits = 10
  step(world)
  return enemy
}

test('blades come with near misses, and cut what is missed', () => {
  const world = quiet()
  for (let i = 1; i < blades.at[0]; i++) assert.equal(miss(world).hits, 10)
  assert.equal(world.blades, 0)
  assert.equal(miss(world).hits, 10 - blades.cut[0])
  assert.equal(world.blades, 1)
  while (world.blades < 2) miss(world)
  assert.equal(world.misses, blades.at[1])
  assert.equal(miss(world).hits, 10 - blades.cut[1])
  assert.deepEqual(world.events.flatMap((event) => event.type === 'evolve' ? [event.level] : []), [1, 2])
})

test('a near miss with a shot counts, and cuts nothing', () => {
  const world = quiet()
  world.blades = 2
  world.shoot({ x: world.player.x + (world.size.width + tuning.shot.width) / 2 + 0.05, z: world.player.z }, 0, 0)
  step(world)
  assert.equal(world.misses, 1)
  assert.equal(world.shots.count, 1)
})

test('a cut that kills two at once removes both', () => {
  const world = quiet()
  world.blades = 1
  const beside = (world.size.width + tuning.enemies.shard.width) / 2 + 0.05
  for (const side of [-1, 1]) world.addEnemy('shard', side * beside, world.player.z - 0.02, 0).hits = 1
  step(world)
  assert.equal(world.enemies.count, 0)
})

test('guns come with cells flown forward near the hole, and harden only the ship\'s own shots', () => {
  const world = quiet()
  world['moveHole'] = () => {}
  const fly = (behind: number, cells: number) => {
    for (let i = 0; i < cells * 100; i++) {
      world.horizonZ = world.player.z + behind
      step(world)
    }
  }
  fly(4, guns.at[0])
  assert.equal(world.guns, 0)
  fly(1, guns.at[1] * 2)
  assert.equal(world.guns, 2)

  world.arm('extraLine')
  world.bullets.filter(() => false)
  world.arsenal.volley(world, world.player)
  const bores = world.bullets.items.slice(0, world.bullets.count).map((bullet) => bullet.bore)
  assert.deepEqual(bores, [1 + 2 * guns.harder, 1, 1])
})
