import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bossKinds } from './bosses.ts'
import { read } from './save.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'
import { worldKinds } from './worlds.ts'

const FRAME = 1 / 60

function run(world: World, seconds: number, x = 0, z = 0) {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    if (x || z) world.drag(x * FRAME, z * FRAME)
    world.update(FRAME)
  }
}

function emptyWorld() {
  const world = new World(() => 0.5)
  world.waves.update = () => {}
  return world
}

const count = (world: World, type: string) => world.events.filter((event) => event.type === type).length

test('a near miss fills the clock once per enemy, a hit or a wide miss does not', () => {
  const world = emptyWorld()
  const beside = (tuning.characters.needle.width + tuning.enemies.shard.width) / 2
  world.arsenal.update = () => {}
  world.addEnemy('shard', beside + tuning.close.gap / 2, -1, 0)
  world.addEnemy('shard', -beside - tuning.close.gap * 2, -1, 0)
  run(world, 2, 0, -1)
  assert.equal(world.death, null)
  assert.equal(count(world, 'close'), 1)
  assert.equal(world.charge, tuning.close.charge)
  assert.equal(world.score, tuning.close.points)
})

test('time only stops with a full clock, and only once per fill', () => {
  const world = emptyWorld()
  world.charge = 0.9
  world.stopTime()
  assert.equal(world.stopTravel, 0)
  world.charge = 1
  world.stopTime()
  assert.equal(world.stopTravel, tuning.stop.travel)
  assert.equal(world.charge, 0)
})

test('while time is stopped the player moves and fires, and nothing else moves, not even the black hole', () => {
  const world = emptyWorld()
  run(world, 0.2, 0, -1)
  world.addEnemy('hauler', 0, -2, 1)
  world.shoot({ x: 1, z: -1 }, 0, 1)
  world.charge = 1
  world.stopTime()
  const { travel, horizonZ } = world
  const bullets = world.bullets.count
  const first = { ...world.bullets.items[0] }
  run(world, 2, 0, -1.5)
  assert.ok(world.player.z < -2.5)
  assert.equal(world.death, null)
  assert.equal(world.travel, travel)
  assert.equal(world.horizonZ, horizonZ)
  assert.equal(world.enemies.items[0].z, -2)
  assert.equal(world.shots.items[0].z, -1)
  assert.equal(world.bullets.items[0].z, first.z)
  assert.ok(world.bullets.count > bullets + 5)
  world['die'] = () => {}
  run(world, 1.5, 0, -1.5)
  assert.equal(count(world, 'resume'), 1)
  assert.ok(world.travel > travel)
})

test('an hourglass brings back the past self, which fires along and then fades', () => {
  const world = emptyWorld()
  run(world, 2, 0, -1)
  const alone = count(world, 'shoot')
  world.drop('hourglass', world.player)
  run(world, 2, 0, -1)
  assert.ok(world.echo)
  assert.ok(Math.abs(world.echo.z - world.player.z - tuning.echo.behind) < 0.1)
  assert.ok(count(world, 'shoot') - alone > alone * 1.5)
  run(world, tuning.echo.travel, 0, -1)
  assert.equal(world.echo, null)
})

test('a revive waits for the player, then gives 3 seconds of safety on the move', () => {
  const world = emptyWorld()
  world.arsenal.update = () => {}
  world.addEnemy('shard', 0, -0.6, 1)
  run(world, 1, 0, -1)
  assert.equal(world.death, 'enemy')
  world.revive()
  const { horizonZ } = world
  assert.equal(world.enemies.count, 0)
  run(world, 5)
  assert.equal(world.horizonZ, horizonZ)
  world.addEnemy('monolith', world.player.x, world.player.z, 0)
  world.drag(0.0001, 0)
  run(world, 5)
  run(world, tuning.revive.safeSeconds - 0.1, 0.01)
  assert.equal(world.death, null)
  run(world, 0.3, 0.01)
  assert.equal(world.death, 'enemy')
})

test('hard mode brings faster, tougher enemies', () => {
  const world = emptyWorld()
  world.hard = true
  const steamroller = world.addEnemy('monolith', 0, -3, 1)
  assert.equal(steamroller.speedX, tuning.hard.speed)
  assert.equal(steamroller.hits, Math.round(tuning.enemies.monolith.hits * tuning.hard.hits))
})

test('a shove moves a light enemy further than a heavy one, and fades', () => {
  const world = emptyWorld()
  world.arsenal.update = () => {}
  const light = world.addEnemy('ram', -2, -2, 0)
  const heavy = world.addEnemy('monolith', 2, -2, 0)
  for (const enemy of [light, heavy]) world.damage(enemy, 1, { x: 0, z: -2 })
  run(world, 3, 1)
  assert.ok(light.z < heavy.z - 0.05 && heavy.z < -2)
  assert.ok(Math.abs(light.pushZ) < 0.01)
})

test('a run goes through every world in turn', () => {
  const world = emptyWorld()
  const seen = worldKinds.map((kind) => {
    const here = world.regionAt(world.player.z)
    const boss = bossKinds.find((boss) => tuning.bosses[boss].world === kind)!
    world.damage(world.addEnemy(boss, 5, world.player.z, 0), Infinity)
    world.player.z -= tuning.region.nextAhead
    return here
  })
  assert.deepEqual(seen, [...worldKinds])
  assert.ok(world.collapsing)
})

test('the hole catches everyone in the collapse, at any speed', () => {
  for (const speed of [0.3, 1.5, 3, tuning.player.maxSpeed]) {
    const world = emptyWorld()
    world.borders = worldKinds.map(() => 1)
    world.horizonZ = tuning.hole.maxBehind[1]
    let seconds = 0
    for (; !world.death && seconds < 60; seconds += 1) run(world, 1, 0, -speed)
    assert.ok(seconds > 3 && seconds < 35, `${speed} cells a second lasts ${seconds} s`)
  }
})

test('a save from an older build keeps its coins, and its ships pass to new characters', () => {
  const save = read(JSON.stringify({ coins: 321, best: 900, character: 'kettle', runs: { kettle: 2, dart: 1, globe: 3 } }))
  assert.equal(save.coins, 321)
  assert.equal(save.best, 900)
  assert.equal(save.character, 'mortar')
  assert.deepEqual(save.won, ['needle', 'mortar', 'seeker', 'frost'])
  assert.equal(read(null).character, 'needle')
})
