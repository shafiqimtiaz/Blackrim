import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fall, shove, swallowed } from './physics.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

/** No waves and no guns: only what a test puts there. */
function empty() {
  const world = new World(() => 0.5)
  world.waves.update = () => {}
  world.arsenal.update = () => {}
  return world
}
/** Lets time run by sliding the player back and forth on the spot, with the hole held where it is. */
function run(world: World, travel: number) {
  const until = world.travel + travel
  for (let i = 0; world.travel < until && !world.death; i++) {
    const { horizonZ } = world
    world.drag(i % 2 ? 0.03 : -0.03, 0)
    world.update(1 / 60)
    world.horizonZ = horizonZ
  }
}

test('the hole pulls towards its middle, harder the closer it is, and not at all far off', () => {
  const world = empty()
  world.horizonZ = 1
  const [near, off, far] = [0.8, -0.5, -5].map((z) => fall(world, { x: 0.5, z }))
  assert.ok(near.z > off.z && off.z > 0)
  assert.ok(near.x < 0)
  assert.deepEqual(far, { x: 0, z: 0 })
})

test('light enemies are dragged in and swallowed, for no points, and heavy ones hold out longer', () => {
  const world = empty()
  world.horizonZ = 1.5
  const light = world.addEnemy('mote', -1, 1, 0)
  const heavy = world.addEnemy('monolith', 1, 1, 0)
  run(world, 1)
  assert.ok(world.events.some((event) => event.type === 'swallow' && event.kind === 'mote'))
  assert.ok(!world.enemies.items.slice(0, world.enemies.count).includes(light))
  assert.ok(world.enemies.items.slice(0, world.enemies.count).includes(heavy))
  assert.equal(world.score, 0)
})

test('a shot that passes close to the hole bends towards it', () => {
  const world = empty()
  world.horizonZ = 1
  world.shoot({ x: -2.5, z: 0.4 }, 1.5, 0)
  run(world, 0.6)
  assert.ok(world.shots.items[0].z > 0.45 || !world.shots.count)
})

test('nothing moves while the finger rests', () => {
  const world = empty()
  world.horizonZ = 1.5
  world.addObstacle('asteroid', 1, -1, 0.3, 0.3)
  world.addEnemy('mote', -1, 0.5, 1)
  run(world, 0.1)
  const at = () => [world.obstacles.items[0], world.enemies.items[0]].map(({ x, z }) => [x, z])
  for (let i = 0; i < 60; i++) world.update(1 / 60)
  const before = at()
  for (let i = 0; i < 60; i++) world.update(1 / 60)
  assert.deepEqual(at(), before)
})

test('an asteroid splits into fragments that fly on the way it was hit', () => {
  const world = empty()
  world.addObstacle('asteroid', 0, -3, 0, 0)
  world.damage(world.obstacles.items[0], 99, { x: 0, z: -1 })
  assert.equal(world.obstacles.count, tuning.obstacles.fragments.count)
  for (const { kind, vz } of world.obstacles.items.slice(0, world.obstacles.count)) {
    assert.equal(kind, 'fragment')
    assert.ok(vz < 0)
  }
})

test('a thrown rock kills what it hits, a drifting one only nudges it', () => {
  for (const [speed, left] of [[2, 0], [0.2, 1]]) {
    const world = empty()
    world.addEnemy('shard', 0, -3, 0)
    world.addObstacle('asteroid', -0.9, -3, speed, 0)
    run(world, 0.9)
    assert.equal(world.enemies.count, left, `at speed ${speed}`)
  }
})

test('an enemy shoved into the next one hurts both', () => {
  const world = empty()
  const [first, second] = [-0.6, 0].map((x) => world.addEnemy('hauler', x, -3, 0))
  first.pushX = 3
  const before = second.hits
  run(world, 0.4)
  assert.ok(first.hits < before && second.hits < before)
  assert.ok(second.x > 0)
})

test('a blast throws rocks, shots and light enemies outwards', () => {
  const world = empty()
  world.addObstacle('asteroid', 1, -3, 0, 0)
  world.shoot({ x: -1, z: -3 }, 0, 0)
  const enemy = world.addEnemy('mote', 0, -4, 0)
  shove(world, { x: 0, z: -3 }, 2, 2)
  assert.ok(world.obstacles.items[0].vx > 0)
  assert.ok(world.shots.items[0].vx < 0)
  assert.ok(enemy.pushZ < 0)
})

test('a gravity well flies out, stops, drags in what is near and bursts', () => {
  const world = empty()
  const enemy = world.addEnemy('hauler', 0.9, -2.8, 0)
  const well = world.launch('well', 0, 0, 0)
  run(world, 1.5)
  const { fly, speedX } = tuning.bullets.well
  assert.ok(Math.abs(well.z + fly * speedX) < 0.15)
  assert.ok(enemy.x < 0.8, 'it drags')
  run(world, 0.5)
  assert.ok(world.events.some((event) => event.type === 'blast'))
  assert.ok(enemy.hits < enemy.fullHits)
})

test('what slips past the side of the hole is gone too', () => {
  const world = empty()
  assert.ok(!swallowed(world, { x: 0, z: 0 }))
  assert.ok(swallowed(world, { x: 9, z: world.rimZ + tuning.hole.radius + 0.1 }))
})
