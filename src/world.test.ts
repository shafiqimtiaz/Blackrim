import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tuning } from './tuning.ts'
import { lineBonus } from './waves.ts'
import { overlaps, World } from './world.ts'

const FRAME = 1 / 60

function run(world: World, seconds: number, speed = { x: 0, z: 0 }, frame = FRAME) {
  for (let i = 0; i < Math.round(seconds / frame); i++) {
    if (speed.x || speed.z) world.drag(speed.x * frame, speed.z * frame)
    world.update(frame)
  }
}

function withoutWaves() {
  const world = new World(() => 0.5)
  world.waves.update = () => {}
  return world
}

function addEnemy(world: World, x: number, z: number, speedX = 0) {
  world.addEnemy('basic', x, z, speedX)
}

test('nothing runs before the first drag', () => {
  const world = new World()
  run(world, 5)
  assert.equal(world.darknessZ, tuning.darkness.startBehind)
  assert.equal(world.travel, 0)
})

test('bullets and enemies move in proportion to player travel, at any finger speed', () => {
  for (const speed of [0.7, 1.6, 5]) {
    const world = withoutWaves()
    addEnemy(world, 3, -5, 0.9)
    world.drag(0, -0.001)
    world.update(FRAME)
    const before = { travel: world.travel, bullet: world.bullets.items[0].z }
    run(world, 0.7 / speed, { x: 0, z: -speed })
    const travel = world.travel - before.travel
    assert.ok(travel > 0.3)
    assert.ok(Math.abs((before.bullet - world.bullets.items[0].z) / travel - tuning.bullet.speedX) < 1e-6)
    assert.ok(Math.abs((world.enemies.items[0].z + 5) / world.travel - 0.9) < 1e-6)
  }
})

test('the world freezes within 0.25 s of the finger stopping, debris included', () => {
  const world = withoutWaves()
  addEnemy(world, 0, -1.5)
  run(world, 0.3, { x: 0, z: -4 })
  assert.equal(world.score, 1)
  const before = world.travel
  run(world, 0.25)
  const settled = world.travel
  assert.ok(settled - before < 0.3)
  const debris = structuredClone(world.debris.items.slice(0, world.debris.count))
  assert.ok(debris.length >= tuning.debris.enemyMinPieces)
  run(world, 1)
  assert.ok(world.travel - settled < 0.005)
  world.debris.items.slice(0, world.debris.count).forEach((piece, i) => {
    assert.ok(Math.abs(piece.x - debris[i].x) < 0.01 && Math.abs(piece.z - debris[i].z) < 0.01)
  })
})

test('the player covers the whole drag, and never exceeds the top speed', () => {
  const slow = withoutWaves()
  run(slow, 1, { x: 0.6, z: -0.8 })
  run(slow, 0.5)
  assert.ok(Math.abs(slow.player.x - 0.6) < 1e-6 && Math.abs(slow.player.z + 0.8) < 1e-6)
  const fast = withoutWaves()
  run(fast, 1, { x: 0, z: -100 })
  assert.ok(fast.travel <= tuning.player.maxSpeed + 1e-6)
})

test('the darkness creeps in real time while the world is frozen, and kills', () => {
  const world = withoutWaves()
  world.drag(0, 0)
  run(world, 1)
  assert.equal(world.travel, 0)
  const { startBehind, creepSpeed } = tuning.darkness
  assert.ok(Math.abs(world.darknessZ - (startBehind - creepSpeed)) < 1e-6)
  run(world, (startBehind - creepSpeed) / creepSpeed)
  assert.equal(world.death, 'darkness')
})

test('the darkness speeds up with the player and stays within reach', () => {
  const world = withoutWaves()
  run(world, 0.5, { x: 2, z: 0 })
  const before = world.darknessZ
  run(world, 1, { x: 2, z: 0 })
  assert.ok(Math.abs(before - world.darknessZ - tuning.darkness.chaseSpeed) < 1e-6)
  run(world, 5, { x: 0, z: -5 })
  assert.ok(world.darknessZ - world.player.z <= tuning.darkness.maxBehind)
})

test('overlap counts only when both axes overlap, and edges that touch do not', () => {
  const size = { width: 2, length: 4 }
  const at = { x: 0, z: 0 }
  assert.ok(overlaps(at, size, { x: 1.9, z: 3.9 }, size))
  assert.ok(!overlaps(at, size, { x: 2, z: 0 }, size))
  assert.ok(!overlaps(at, size, { x: 0, z: 4 }, size))
  assert.ok(!overlaps(at, size, { x: 1.9, z: 4.1 }, size))
})

test('one bullet kills one enemy', () => {
  const world = withoutWaves()
  addEnemy(world, 0, -1)
  addEnemy(world, 0, -1)
  while (world.score === 0) run(world, FRAME, { x: 0, z: -1 })
  assert.equal(world.score, 1)
  assert.equal(world.enemies.count, 1)
})

test('bullets do not pass through enemies at top speed and a low frame rate', () => {
  const world = withoutWaves()
  for (let i = 0; i < 10; i++) addEnemy(world, 0, -4 - i * 3, tuning.enemies.vehicle.speed[1])
  run(world, 4, { x: 0, z: -100 }, tuning.maxFrameSeconds)
  assert.equal(world.score, 10)
  assert.equal(world.death, null)
})

test('one touch from an enemy ends the run and freezes everything but debris', () => {
  const world = withoutWaves()
  addEnemy(world, 0.6, 0)
  run(world, 1, { x: 1, z: 0 })
  assert.equal(world.death, 'enemy')
  const { travel, darknessZ } = world
  assert.ok(world.debris.count > 0)
  run(world, 3, { x: 1, z: 0 })
  assert.equal(world.travel, travel)
  assert.equal(world.darknessZ, darknessZ)
  assert.equal(world.debris.count, 0)
})

function placeObstacle(world: World, kind: 'rock' | 'wall', x: number, z: number) {
  Object.assign(world.obstacles.spawn(), { kind, x, z, hits: tuning.obstacles[kind].hits, tint: 0 })
}

test('a wall stops the player but not time, so pushing at it shoots it down', () => {
  const world = withoutWaves()
  placeObstacle(world, 'wall', 0, -1)
  run(world, 0.8, { x: 0, z: -1.5 })
  assert.ok(world.travel > 1)
  assert.ok(world.player.z > -1 + tuning.obstacles.wall.length / 2 + tuning.player.length / 2 - 1e-9)
  run(world, 3, { x: 0, z: -1.5 })
  assert.ok(world.player.z < -1)
})

test('the player slides along a wall', () => {
  const world = withoutWaves()
  placeObstacle(world, 'wall', 0, -0.5)
  run(world, 0.5, { x: 1, z: -1 })
  assert.ok(world.player.x > 0.4)
})

test('enemies walk through obstacles, their shots do not', () => {
  const world = withoutWaves()
  placeObstacle(world, 'rock', 2, 0)
  world.addEnemy('basic', 2, -1, 1)
  world.shoot({ x: 2, z: -1.5 }, 0, 1)
  run(world, 2, { x: 0, z: 1 })
  assert.equal(world.shots.count, 0)
  assert.ok(world.enemies.items[0].z > 0.5)
})

test('tough enemies take several hits and are worth more', () => {
  const world = withoutWaves()
  world.addEnemy('vehicle', 0, -1.5, 0)
  run(world, 0.8, { x: 0, z: 1 })
  assert.equal(world.score, 0)
  assert.ok(world.enemies.items[0].hits < tuning.enemies.vehicle.hits)
  run(world, 1.6, { x: 0, z: 1 })
  assert.equal(world.score, tuning.enemies.vehicle.points)
})

test('homing enemies steer to the player, a shot ends the run', () => {
  const hunted = withoutWaves()
  hunted.addEnemy('homing', 2, -2, 0.8)
  run(hunted, 4, { x: -0.5, z: 0 })
  assert.ok(hunted.enemies.items[0].x < 1)
  const shot = withoutWaves()
  shot.shoot({ x: 0, z: -2 }, 0, 1.5)
  run(shot, 2, { x: 0, z: -1 })
  assert.equal(shot.death, 'enemy')
})

test('lines pay 10 points from wave 3, then 10 more each wave', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(lineBonus), [0, 0, 10, 20, 30])
})

test('lines come 10 to 20 cells apart, and early waves hold only early enemies', () => {
  const world = new World()
  world['die'] = () => {}
  const lines: number[] = []
  while (world.waves.wave < 8) {
    const { wave } = world.waves
    run(world, FRAME, { x: 0, z: -3 })
    if (world.waves.wave > wave) lines.push(world.player.z)
    world.enemies.some((enemy) => {
      assert.ok(tuning.enemies[enemy.kind].fromWave <= world.waves.wave)
      return false
    })
    if (world.waves.wave < tuning.obstacles.fromWave) assert.equal(world.obstacles.count, 0)
  }
  lines.slice(1).forEach((z, i) => {
    const length = lines[i] - z
    assert.ok(length > tuning.waves.minLength - 0.2 && length < tuning.waves.maxLength + 0.2, `${length}`)
  })
})
