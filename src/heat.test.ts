import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

const FRAME = 1 / 60

/** A run under way with nothing in it, where nothing new comes. */
function running() {
  const world = new World(() => 0.5)
  world.waves.lineZ = -1e9
  world.safeTravel = Infinity
  world['die'] = () => {}
  world['moveHole'] = () => {}
  return world
}

/** Flies this many cells. */
function move(world: World, cells: number) {
  for (const { travel } = world; world.travel < travel + cells;) {
    world.drag(0, -0.02)
    world.update(FRAME)
  }
}

const kill = (world: World, count: number) => {
  for (let i = 0; i < count; i++) {
    world.damage(world.addEnemy('shard', world.player.x + 3, world.player.z - 3, 0), Infinity)
  }
}

const { at, lasts, faster } = tuning.heat

test('kills and near misses in a row heat the ship up, a level at a time', () => {
  const world = running()
  kill(world, at[0] - 1)
  assert.equal(world.heatLevel, 0)
  world['nearMiss'](world.player)
  assert.equal(world.heatLevel, 1)
  kill(world, at[2] - at[0])
  assert.equal(world.heatLevel, 3)
  assert.deepEqual(world.events.flatMap((event) => (event.type === 'heat' ? [event.level] : [])), [1, 2, 3])
  assert.equal(world.bestHeat, at[2])
  assert.deepEqual(world.events.flatMap((event) => (event.type === 'kill' ? [event.chain] : [])).slice(0, 3), [0, 1, 2])
})

test('it cools a level at a time, by cells flown and never by standing still', () => {
  const world = running()
  kill(world, at[2])
  for (let i = 0; i < 1200; i++) world.update(FRAME)
  assert.equal(world.heat, at[2])
  move(world, lasts - 0.3)
  assert.equal(world.heatLevel, 3)
  for (const level of [2, 1, 0, 0]) {
    move(world, level === 2 ? 0.4 : lasts)
    assert.equal(world.heatLevel, level)
  }
  assert.equal(world.heat, 0)
})

test('flying through stopped time does not cool it, and one hit puts it out', () => {
  const world = running()
  world.shield = true
  kill(world, at[1])
  world.charge = 1
  world.stopTime()
  for (let i = 0; i < 60; i++) {
    world.drag(0, -0.05)
    world.update(FRAME)
  }
  assert.ok(world.stopTravel > 0)
  assert.equal(world.heatLevel, 2)
  world.addEnemy('shard', world.player.x + 0.8, world.player.z, 0)
  world['breakShield']()
  assert.equal(world.heat, 0)
})

test('the hotter the ship, the faster it fires', () => {
  const volleys = (heat: number) => {
    const world = running()
    world.heat = heat
    let count = 0
    world.arsenal.volley = () => count++
    move(world, lasts - 0.1)
    return count
  }
  assert.ok(Math.abs(volleys(at[2]) / volleys(0) - (1 + 3 * faster)) < 0.15)
})
