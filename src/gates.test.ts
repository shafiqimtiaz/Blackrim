import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seeded } from './random.ts'
import { tuning } from './tuning.ts'
import { offerTwists } from './twists.ts'
import { World } from './world.ts'

const FRAME = 1 / 60
const { seconds, pace } = tuning.gate

/** A run under way with nothing in it but gates, where nothing new comes. */
function running(seed = 1) {
  const world = new World(seeded(seed))
  world.waves.update = () => {}
  world.arsenal.update = () => {}
  world.started = true
  return world
}

function wait(world: World, time: number) {
  for (let frame = 0; frame < Math.round(time / FRAME); frame++) world.update(FRAME)
}

function drive(world: World, x: number, z: number, cells: number) {
  for (let i = 0; i < cells * 20; i++) {
    world.drag(x / 20, z / 20)
    world.update(FRAME)
  }
}

/** A gate straight ahead, flown into. */
function enter(world: World) {
  world.gate = { x: world.player.x, z: world.player.z - 0.5 }
  drive(world, 0, -1, 0.6)
  // What is left of the drag is let run out.
  world['pending'] = { x: 0, z: 0 }
}

const count = (world: World, type: string) => world.events.filter((event) => event.type === type).length

test('a lifted finger stops the world outside a gate, and not inside one', () => {
  const world = running()
  drive(world, 0, -1, 1)
  wait(world, 1)
  const [travel, stride] = [world.travel, world.stride]
  wait(world, 1)
  assert.equal(world.travel, travel)
  enter(world)
  assert.equal(count(world, 'gate'), 1)
  const from = { travel: world.travel, stride: world.stride, z: world.player.z }
  wait(world, 2)
  assert.ok(Math.abs(world.travel - from.travel - 2 * pace) < 0.01)
  // The replay is cut by the stride, so it has to count it too.
  assert.ok(Math.abs(world.stride - from.stride - 2 * pace) < 0.01)
  assert.equal(world.player.z, from.z)
  assert.ok(stride < world.stride)
})

test('coming out alive brings one pair of twists, at once and only once', () => {
  const world = running()
  enter(world)
  wait(world, seconds - 0.5)
  assert.equal(count(world, 'prize'), 0)
  assert.equal(world.pickups.count, 0)
  wait(world, 1)
  assert.equal(count(world, 'prize'), 1)
  assert.equal(world.pickups.count, 2)
  assert.equal(world.rush, 0)
  const { travel } = world
  wait(world, 2)
  assert.equal(world.travel, travel)
  assert.equal(count(world, 'prize'), 1)
  assert.equal(world.pickups.count, 2)
})

test('dying inside loses the prize, and a rewind does not go on with it', () => {
  const world = running()
  enter(world)
  world.addEnemy('shard', world.player.x, world.player.z, 0)
  wait(world, 0.1)
  assert.equal(world.death, 'enemy')
  world.revive()
  drive(world, 0, -1, 1)
  wait(world, seconds + 1)
  assert.equal(count(world, 'prize'), 0)
  assert.equal(world.pickups.count, 0)
})

test('a Full Stop holds the clock, no other twists come and no breath ends inside', () => {
  const world = running()
  world.safeTravel = Infinity
  enter(world)
  world.owed = true
  drive(world, 0.3, 0, 1)
  assert.equal(world.pickups.count, 0)
  world.damage(world.addEnemy('shard', world.player.x + 3, world.player.z - 3, 0), Infinity)
  wait(world, 1)
  assert.equal(world.breath, 1)
  world.charge = 1
  world.stopTime()
  const { rush, travel } = world
  wait(world, 2)
  assert.equal(world.rush, rush)
  assert.equal(world.travel, travel)
})

test('a gate comes off to one side, not early, never by a boss or a fork, and costs nothing to pass', () => {
  const { first, aside, beforeBoss, pastBorder } = tuning.gate
  const seen: number[] = []
  for (let seed = 1; seed <= 30; seed++) {
    const world = running(seed)
    world.safeTravel = Infinity
    while (!world.gate && world.player.z > -38) drive(world, 0, -1, 0.5)
    assert.ok(world.gate, `seed ${seed}`)
    seen.push(-world.player.z)
    assert.ok(Math.abs(Math.abs(world.gate.x - world.player.x) - aside) < 1e-9)
    assert.ok(world.gate.z >= -tuning.region.bossAfter + beforeBoss)
    drive(world, 0, -1, 8)
    assert.equal(world.rush, 0)
    assert.equal(world.gate, null)
  }
  assert.ok(Math.min(...seen) >= first[0])

  const world = running()
  world.gateDue = 0
  const none = () => {
    drive(world, 0, -1, 0.1)
    assert.equal(world.gate, null)
  }
  const boss = world.addEnemy('maul', 6, world.player.z - 3, 0)
  none()
  world.enemies.remove(boss)
  world.waves.coming = { boss: 'maul', travel: 9 }
  none()
  world.waves.coming = null
  // A border still ahead, with its ways on.
  world.borders = [world.player.z - 6]
  world.fork = { mid: 0, ways: [{ x: 0, region: 'belt', prize: 'shield', weapon: null, twist: null }] }
  none()
  world.fork = null
  world.borders = []
  offerTwists(world)
  none()
  world.pickups.count = 0
  none()
  world.offeredAt = Infinity
  world.borders.push(world.player.z + pastBorder - 1)
  none()
  world.borders = Array(6).fill(world.player.z + 20)
  none()
})

test('no boss is called while a gate is being ridden out', () => {
  const world = new World(seeded(1))
  world.started = true
  world.safeTravel = Infinity
  world.player.z = -tuning.region.bossAfter - 1
  world.rush = seconds
  wait(world, 1)
  assert.equal(world.waves.coming, null)
  world.rush = 0
  drive(world, 0, -1, 0.1)
  assert.ok(world.waves.coming)
})
