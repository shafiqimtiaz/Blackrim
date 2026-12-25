import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tuning } from './tuning.ts'
import { twistKinds } from './twists.ts'
import { World } from './world.ts'
import { worldKinds } from './worlds.ts'

const FRAME = 1 / 60

function run(world: World, seconds: number, x = 0, z = 0) {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    if (x || z) world.drag(x * FRAME, z * FRAME)
    world.update(FRAME)
  }
}

/** A world with nothing in it but what a test puts there, already under way. */
function emptyWorld(...twists: (typeof twistKinds)[number][]) {
  const world = new World(() => 0.5)
  world.waves.update = () => {}
  world.arsenal.update = () => {}
  for (const twist of twists) world.twists.add(twist)
  run(world, 0.1, 0, -0.1)
  return world
}

const count = (world: World, type: string) => world.events.filter((event) => event.type === type).length
const beatBoss = (world: World) => world.damage(world.addEnemy('maul', 5, world.player.z - 3, 0), Infinity)

test('a beaten boss opens a pick of three, and time stands still until one is taken', () => {
  const world = emptyWorld()
  beatBoss(world)
  run(world, 0.5, 0, -1)
  assert.equal(world.choice, null)
  run(world, 1, 0, -1)
  assert.equal(new Set(world.choice).size, 3)

  const enemy = world.addEnemy('hauler', 0, world.player.z - 3, 1)
  const { travel, horizonZ, player } = world
  const at = { ...player, enemy: enemy.z }
  world.charge = 1
  world.stopTime()
  run(world, 2, 0, -1)
  assert.deepEqual([world.travel, world.horizonZ, world.stopTravel], [travel, horizonZ, 0])
  assert.deepEqual({ ...world.player, enemy: enemy.z }, at)

  const [first] = world.choice!
  world.choose(3)
  assert.equal(world.twists.size, 0)
  world.choose(0)
  assert.deepEqual([...world.twists], [first])
  assert.equal(world.choice, null)
  assert.equal(world.safeTravel, tuning.twist.safeTravel)
  assert.equal(count(world, 'twist'), 1)
})

test('five picks a run, none twice, and none after the last boss', () => {
  const world = emptyWorld()
  for (let i = 1; i <= worldKinds.length; i++) {
    beatBoss(world)
    run(world, 1.5, 0, -1)
    if (i < worldKinds.length) {
      assert.ok(world.choice!.every((twist) => !world.twists.has(twist)))
      world.choose(0)
    } else assert.equal(world.choice, null)
  }
  assert.equal(world.twists.size, 5)
})

test('overfed: the tenth thing swallowed brings rocks up from the rim, clear of the player', () => {
  const world = emptyWorld('overfed')
  const feed = () => world.addEnemy('shard', 0, world.rimZ + 1, 0)
  for (let i = 0; i < 9; i++) feed()
  run(world, 0.1, 0, -1)
  assert.equal(world.obstacles.count, 0)
  feed()
  run(world, 0.1, 0, -1)
  assert.equal(count(world, 'throwUp'), 1)
  assert.equal(world.obstacles.count, tuning.twists.overfed.count)
  world.obstacles.each((rock) => {
    assert.ok(rock.vz < 0 && Math.abs(rock.x - world.player.x) > 0.6)
    assert.equal(Math.sign(rock.vx), Math.sign(rock.x - world.player.x))
  })
  // Far enough on they are let go, or they would fill the pool.
  world['die'] = () => {}
  run(world, 10, 1.5)
  assert.equal(world.obstacles.count, 0)
  assert.equal(count(world, 'throwUp'), 1)
})

test('mutiny: a captain falls, its pack changes sides, hurts enemies and breaks in the end', () => {
  const world = emptyWorld('mutiny')
  world['die'] = () => {}
  const [captain] = [0, 2].map((x) => Object.assign(world.addEnemy('shard', x, -3, 0), { pack: 1 }))
  world.promote(captain)
  world.damage(captain, Infinity)
  run(world, 0.1, 0, -1)
  assert.equal(count(world, 'rout'), 1)
  assert.equal(world.enemies.count, 0)
  assert.equal(world.allies.count, 1)

  const foe = world.addEnemy('monolith', 1.5, world.player.z - 2.5, 0)
  run(world, 3, 0.3)
  assert.ok(foe.hits <= foe.fullHits - tuning.twists.mutiny.damage)
  const score = world.score
  world.enemies.remove(foe)
  run(world, tuning.twists.mutiny.travel + 1, 1)
  assert.equal(world.allies.count, 0)
  assert.equal(world.score, score)
})

test('little one: eats a shot or a light enemy, one a cell, and leaves the heavy', () => {
  const world = emptyWorld('pup')
  run(world, 1, 0, -1)
  const beside = () => ({ x: world.pup!.x, z: world.pup!.z })
  const heavy = world.addEnemy('monolith', beside().x, beside().z, 0)
  world.shoot(beside(), 0, 0)
  run(world, 0.05, 0, -1)
  assert.equal(world.shots.count, 0)
  world.enemies.remove(heavy)
  const meal = () => world.addEnemy('shard', beside().x, beside().z, 0)
  meal()
  run(world, 0.05, 0, -1)
  assert.equal(world.enemies.count, 1)
  world.enemies.remove(world.enemies.items[0])
  run(world, tuning.twists.pup.every, 0, -1)
  const score = world.score
  meal()
  run(world, 0.05, 0, -1)
  assert.equal(world.enemies.count, 0)
  assert.ok(world.score > score)
})

test('turncoats: a Full Stop turns the hanging shots into the player\'s', () => {
  const world = emptyWorld('turncoat')
  world.shoot({ x: 0.5, z: -2 }, 0, 1)
  world.shoot({ x: 9, z: -2 }, 0, 1)
  world.addEnemy('shard', 1.5, -2, 0)
  world.charge = 1
  world.stopTime()
  assert.equal(world.shots.count, 1)
  assert.equal(world.bullets.count, 1)
  const [bullet] = world.bullets.items
  assert.equal(bullet.kind, 'homing')
  assert.deepEqual([bullet.x, bullet.z], [0.5, -2])
  assert.ok(bullet.dx > 0.99)
})

test('last word: shots fly on for a second after the player stops, and nothing else moves', () => {
  for (const twist of [true, false]) {
    const world = emptyWorld(...(twist ? ['lastWord' as const] : []))
    run(world, 0.5, 0, -1)
    run(world, 0.4)
    world.bullets.filter(() => false)
    const enemy = world.addEnemy('hauler', 2, world.player.z - 3, 1)
    const bullet = world.launch('gun', 0, world.player.z, 0)
    const { z } = bullet
    const { travel } = world
    const enemyZ = enemy.z
    run(world, 0.3)
    assert.equal(bullet.z < z - 0.5, twist)
    run(world, 1)
    const stopped = bullet.z
    run(world, 0.5)
    assert.equal(bullet.z, stopped)
    assert.deepEqual([world.travel, enemy.z], [travel, enemyZ])
  }
})

test('close shave: near misses shrink the ship, down to a floor, until a shield breaks', () => {
  const world = emptyWorld('closeShave')
  const { width } = tuning.characters.needle
  const miss = () => {
    world.addEnemy('shard', world.player.x + (world.size.width + tuning.enemies.shard.width) / 2 + 0.05, world.player.z, 0)
    run(world, 0.05, 0, -0.05)
    world.enemies.filter(() => false)
  }
  miss()
  assert.equal(world.size.width, width * (1 - tuning.twists.closeShave.step))
  for (let i = 0; i < 20; i++) miss()
  assert.equal(world.size.width, width * tuning.twists.closeShave.least)
  world.shield = true
  world.addEnemy('shard', world.player.x, world.player.z, 0)
  run(world, 0.05, 0, -0.05)
  assert.equal(world.size.width, width)
})

test('neither the little one nor an ally touches the wreck', () => {
  const world = emptyWorld('pup', 'mutiny')
  world.drop('wreck', { x: 2, z: world.player.z - 2 }, 0, 'ice')
  const [wreck] = world.pickups.items
  const at = { x: wreck.x, z: wreck.z }
  world.pup = { ...at, rest: 0 }
  Object.assign(world.allies.spawn(), { kind: 'shard', ...at, dx: 0, dz: -1, life: 5, untilHit: 0 })
  run(world, 0.2, 0, -1)
  assert.deepEqual([world.pickups.count, wreck.x, wreck.z], [1, at.x, at.z])
})
