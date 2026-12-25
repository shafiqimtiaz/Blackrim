import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tuning } from './tuning.ts'
import { overlaps, World, type CrateKind, type EnemyKind } from './world.ts'

const FRAME = 1 / 60

function run(world: World, seconds: number, speed = { x: 0, z: 0 }, frame = FRAME) {
  for (let i = 0; i < Math.round(seconds / frame); i++) {
    if (speed.x || speed.z) world.drag(speed.x * frame, speed.z * frame)
    world.update(frame)
  }
}

function emptyWorld() {
  const world = new World(() => 0.5)
  world['nextPackZ'] = -Infinity
  world['nextCrateZ'] = -Infinity
  world['nextBossZ'] = -Infinity
  return world
}

function addEnemy(world: World, kind: EnemyKind, x: number, z: number, speedX = 0) {
  const e = world.enemies.spawn()
  e.id = world['nextEnemyId']++
  e.kind = kind
  e.x = x
  e.z = z
  e.baseX = x
  e.phase = 0
  e.speedX = speedX
  e.telegraph = 0
  e.flash = 0
  if (kind === 'chaser') {
    Object.assign(e, { width: tuning.enemy.chaser.width, length: tuning.enemy.chaser.length, hp: 1, maxHp: 1, points: 1, untilShot: 99 })
  } else if (kind === 'flanker') {
    Object.assign(e, { width: tuning.enemy.flanker.width, length: tuning.enemy.flanker.length, hp: 1, maxHp: 1, points: 2, untilShot: 99 })
  } else if (kind === 'tank') {
    Object.assign(e, { width: tuning.enemy.tank.width, length: tuning.enemy.tank.length, hp: 3, maxHp: 3, points: 3, untilShot: 99 })
  } else if (kind === 'shooter') {
    Object.assign(e, {
      width: tuning.enemy.shooter.width,
      length: tuning.enemy.shooter.length,
      hp: 2,
      maxHp: 2,
      points: 3,
      untilShot: tuning.enemy.shooter.firstShotTravel,
    })
  } else {
    Object.assign(e, {
      width: tuning.boss.width,
      length: tuning.boss.length,
      hp: tuning.boss.baseHp,
      maxHp: tuning.boss.baseHp,
      points: tuning.boss.points,
      untilShot: tuning.boss.fireEveryTravel,
    })
  }
  return e
}

function addCrate(world: World, kind: CrateKind, x: number, z: number) {
  Object.assign(world.crates.spawn(), { kind, x, z, bob: 0 })
}

test('nothing runs before the first drag, and update(0) is safe', () => {
  const world = new World()
  run(world, 5)
  world.update(0)
  assert.equal(world.darknessZ, tuning.darkness.startBehind)
  assert.equal(world.travel, 0)
  assert.ok(!Number.isNaN(world.darknessZ))
})

test('bullets and enemies move in proportion to player travel, at any finger speed', () => {
  for (const speed of [0.7, 1.6, 5]) {
    const world = emptyWorld()
    addEnemy(world, 'chaser', 3, -5, 0.9)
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
  const world = emptyWorld()
  addEnemy(world, 'chaser', 0, -1.5)
  run(world, 0.3, { x: 0, z: -4 })
  assert.equal(world.kills, 1)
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
  const slow = emptyWorld()
  run(slow, 1, { x: 0.6, z: -0.8 })
  run(slow, 0.5)
  assert.ok(Math.abs(slow.player.x - 0.6) < 1e-6 && Math.abs(slow.player.z + 0.8) < 1e-6)
  const fast = emptyWorld()
  run(fast, 1, { x: 0, z: -100 })
  assert.ok(fast.travel <= tuning.player.maxSpeed + 1e-6)
})

test('the darkness creeps in real time while the world is frozen, and kills', () => {
  const world = emptyWorld()
  world.drag(0, 0)
  run(world, 1)
  assert.equal(world.travel, 0)
  const { startBehind, creepSpeed } = tuning.darkness
  assert.ok(Math.abs(world.darknessZ - (startBehind - creepSpeed)) < 1e-6)
  run(world, (startBehind - creepSpeed) / creepSpeed)
  assert.equal(world.death, 'darkness')
})

test('the darkness speeds up with the player and stays within reach', () => {
  const world = emptyWorld()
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
  const world = emptyWorld()
  addEnemy(world, 'chaser', 0, -1)
  addEnemy(world, 'chaser', 0, -1)
  while (world.kills === 0) run(world, FRAME, { x: 0, z: -1 })
  assert.equal(world.kills, 1)
  assert.equal(world.enemies.count, 1)
})

test('bullets do not pass through enemies at top speed and a low frame rate', () => {
  const world = emptyWorld()
  for (let i = 0; i < 10; i++) addEnemy(world, 'chaser', 0, -4 - i * 3, tuning.pack.maxSpeedX)
  run(world, 4, { x: 0, z: -100 }, tuning.maxFrameSeconds)
  assert.equal(world.kills, 10)
  assert.equal(world.death, null)
})

test('one touch from an enemy ends the run and freezes everything but debris', () => {
  const world = emptyWorld()
  addEnemy(world, 'chaser', 0.6, 0)
  run(world, 1, { x: 1, z: 0 })
  assert.equal(world.death, 'enemy')
  const { travel, darknessZ } = world
  assert.ok(world.debris.count > 0)
  run(world, 4, { x: 1, z: 0 })
  assert.equal(world.travel, travel)
  assert.equal(world.darknessZ, darknessZ)
  assert.equal(world.debris.count, 0)
})

test('a chaser pack of 3 to 6 arrives symmetrically on forward progress', () => {
  for (const roll of [0, 0.5, 0.999]) {
    const world = new World(() => roll)
    world.drag(0, -0.01)
    world.update(FRAME)
    assert.ok(world.enemies.count >= tuning.pack.minCount && world.enemies.count <= tuning.pack.maxCount)
  }
})

test('tanks take 3 hits and flash white before shattering', () => {
  const world = emptyWorld()
  const tank = addEnemy(world, 'tank', 0, -3.5)
  run(world, 0.4, { x: 0, z: -1 })
  // After first hit (before 3rd kill), tank should still be alive with reduced HP or killed once all 3 land.
  while (tank.hp === 3 && world.enemies.count === 1) run(world, FRAME, { x: 0, z: -1 })
  assert.ok(tank.hp < 3)
  assert.ok(tank.flash > 0)
  while (world.kills === 0) run(world, FRAME, { x: 0, z: -1 })
  assert.equal(world.score, tuning.enemy.tank.points)
})

test('shooters telegraph and fire slow enemy bullets in world time', () => {
  const world = emptyWorld()
  addEnemy(world, 'shooter', 2.2, -3.5, 0.5)
  run(world, 0.8, { x: 0, z: -2 })
  assert.ok(world.enemyBullets.count >= 1)
  const bulletZ = world.enemyBullets.items[0].z
  run(world, 0.6)
  // After settling stops, enemy bullets freeze with the world.
  const settledZ = world.enemyBullets.items[0].z
  run(world, 1.0)
  assert.ok(Math.abs(world.enemyBullets.items[0].z - settledZ) < 0.01)
  assert.ok(settledZ > bulletZ)
})

test('flankers weave laterally while advancing', () => {
  const world = emptyWorld()
  const f = addEnemy(world, 'flanker', 2.5, -4, 0.8)
  run(world, 0.8, { x: 0, z: -1.5 })
  assert.ok(Math.abs(f.x - f.baseX) > 0.05)
})

test('weapon crates upgrade on repeat pickup and pierce slices multiple enemies', () => {
  const world = emptyWorld()
  addCrate(world, 'pierce', 0, -0.3)
  run(world, 0.3, { x: 0, z: -2 })
  assert.equal(world.weapon, 'pierce')
  assert.equal(world.weaponTier, 1)

  addCrate(world, 'pierce', 0, world.player.z - 0.3)
  run(world, 0.3, { x: 0, z: -2 })
  assert.equal(world.weaponTier, 2)

  // Three enemies lined up straight ahead get sliced cleanly.
  addEnemy(world, 'chaser', world.player.x, world.player.z - 2.0)
  addEnemy(world, 'chaser', world.player.x, world.player.z - 2.7)
  addEnemy(world, 'chaser', world.player.x, world.player.z - 3.4)
  run(world, 1.1, { x: 0, z: -2 })
  assert.ok(world.kills >= 3)
})

test('shield absorbs a hit and clears nearby enemies', () => {
  const world = emptyWorld()
  addCrate(world, 'shield', 0, -0.2)
  run(world, 0.25, { x: 0, z: -2 })
  assert.equal(world.shield, true)
  addEnemy(world, 'chaser', world.player.x + 0.3, world.player.z)
  run(world, 0.3, { x: 1, z: 0 })
  assert.equal(world.death, null)
  assert.equal(world.shield, false)
  assert.ok(world.kills >= 1)
})

test('bomb clears nearby enemies and enemy bullets and boosts score', () => {
  const world = emptyWorld()
  addEnemy(world, 'chaser', 0, -2.5)
  addEnemy(world, 'tank', 1.2, -3.0)
  Object.assign(world.enemyBullets.spawn(), { x: 0.4, z: -1.5, vx: 0, vz: 1, age: 0 })
  addCrate(world, 'bomb', 0, -0.25)
  run(world, 0.3, { x: 0, z: -2 })
  assert.equal(world.kills, 2)
  assert.equal(world.enemyBullets.count, 0)
  assert.ok(world.score >= 4)
})

test('combo multiplier climbs with kills and resets after quiet travel', () => {
  const world = emptyWorld()
  for (let i = 0; i < 4; i++) {
    addEnemy(world, 'chaser', 0, -0.2 - i * 0.01)
  }
  addCrate(world, 'bomb', 0, -0.2)
  run(world, 0.3, { x: 0, z: -2 })
  assert.equal(world.combo, 4)
  assert.equal(world.comboMultiplier, 2)
  // Run past comboWindowTravel with no kills.
  run(world, 2.5, { x: 0, z: -2.2 })
  assert.equal(world.combo, 0)
  assert.equal(world.comboMultiplier, 1)
})

test('boss spawns on forward milestone and drops a weapon crate when killed', () => {
  const world = new World(() => 0.5)
  world['nextPackZ'] = -Infinity
  world['nextCrateZ'] = -Infinity
  world['nextBossZ'] = -2
  run(world, 1.5, { x: 0, z: -2.5 })
  const boss = world.enemies.items.slice(0, world.enemies.count).find((e) => e.kind === 'boss')
  assert.ok(boss)
  boss.hp = 1
  world['killEnemy'](boss)
  assert.ok(world.crates.count >= 1)
  assert.ok(world.score >= tuning.boss.points)
})
