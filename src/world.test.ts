import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type WeaponKind, weaponKinds } from './arsenal.ts'
import { bossKinds } from './bosses.ts'
import { isBoss } from './enemies.ts'
import { Lobby, type Pad } from './lobby.ts'
import { newSave, type Save } from './save.ts'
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
  world['openPick'] = () => {}
  world.waves.update = () => {}
  world['openPick'] = () => {}
  return world
}

function addEnemy(world: World, x: number, z: number, speedX = 0) {
  world.addEnemy('shard', x, z, speedX)
}

test('nothing runs before the first drag', () => {
  const world = new World()
  world['openPick'] = () => {}
  run(world, 5)
  assert.equal(world.horizonZ, tuning.hole.startBehind)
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
    assert.ok(Math.abs((before.bullet - world.bullets.items[0].z) / travel - tuning.bullets.gun.speedX) < 1e-6)
    assert.ok(Math.abs((world.enemies.items[0].z + 5) / world.travel - 0.9) < 1e-6)
  }
})

test('the world freezes within 0.25 s of the finger stopping', () => {
  const world = withoutWaves()
  addEnemy(world, 0, -1.5)
  run(world, 0.3, { x: 0, z: -4 })
  assert.equal(world.score, 1)
  const before = world.travel
  run(world, 0.25)
  const settled = world.travel
  assert.ok(settled - before < 0.3)
  run(world, 1)
  assert.ok(world.travel - settled < 0.005)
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

test('the black hole creeps in real time while the world is frozen, and kills', () => {
  const world = withoutWaves()
  world.drag(0, 0)
  run(world, 1)
  assert.equal(world.travel, 0)
  const { startBehind, creepSpeed: [creepSpeed] } = tuning.hole
  assert.ok(Math.abs(world.horizonZ - (startBehind - creepSpeed)) < 1e-6)
  run(world, (startBehind - creepSpeed) / creepSpeed)
  assert.equal(world.death, 'hole')
})

test('the black hole speeds up with the player and stays within reach', () => {
  const world = withoutWaves()
  run(world, 0.5, { x: 2, z: 0 })
  const before = world.horizonZ
  run(world, 1, { x: 2, z: 0 })
  assert.ok(Math.abs(before - world.horizonZ - tuning.hole.chaseSpeed[0]) < 1e-6)
  run(world, 5, { x: 0, z: -5 })
  assert.ok(world.horizonZ - world.player.z <= tuning.hole.maxBehind[0])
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
  for (let i = 0; i < 10; i++) addEnemy(world, 0, -4 - i * 3, tuning.enemies.hauler.speed[1])
  run(world, 4, { x: 0, z: -100 }, tuning.maxFrameSeconds)
  assert.equal(world.events.filter((event) => event.type === 'kill').length, 10)
  assert.equal(world.death, null)
})

test('one touch from an enemy ends the run and freezes everything', () => {
  const world = withoutWaves()
  addEnemy(world, 0.6, 0)
  run(world, 1, { x: 1, z: 0 })
  assert.equal(world.death, 'enemy')
  const { travel, horizonZ } = world
  assert.ok(world.events.some((event) => event.type === 'break' && event.kind === 'needle'))
  run(world, 3, { x: 1, z: 0 })
  assert.equal(world.travel, travel)
  assert.equal(world.horizonZ, horizonZ)
})

test('a hulk stops the player but not time, so pushing at it shoots it down', () => {
  const world = withoutWaves()
  world.addObstacle('hulk', 0, -1, 0, 0)
  run(world, 0.8, { x: 0, z: -1.5 })
  assert.ok(world.travel > 1)
  const [hulk] = world.obstacles.items
  assert.ok(world.player.z > hulk.z + tuning.obstacles.hulk.length / 2 + world.size.length / 2 - 0.05)
  assert.ok(hulk.z < -1, 'and leaning on it gets it moving')
  run(world, 3, { x: 0, z: -1.5 })
  assert.equal(world.obstacles.count, 0)
})

test('the player slides along a hulk', () => {
  const world = withoutWaves()
  world.addObstacle('hulk', 0, -0.5, 0, 0)
  run(world, 0.5, { x: 1, z: -1 })
  assert.ok(world.player.x > 0.4)
})

test('shots stop at an asteroid', () => {
  const world = withoutWaves()
  world.addObstacle('asteroid', 2, -1, 0, 0)
  world.shoot({ x: 2, z: -2.5 }, 0, 1)
  run(world, 2, { x: 0, z: 1 })
  assert.equal(world.shots.count, 0)
})

test('tough enemies take several hits and are worth more', () => {
  const world = withoutWaves()
  world.addEnemy('hauler', 0, -1.5, 0)
  run(world, 0.8, { x: 0, z: 1 })
  assert.equal(world.score, 0)
  assert.ok(world.enemies.items[0].hits < tuning.enemies.hauler.hits)
  run(world, 1.6, { x: 0, z: 1 })
  assert.ok(world.score >= tuning.enemies.hauler.points)
})

test('homing enemies steer to the player, a shot ends the run', () => {
  const hunted = withoutWaves()
  hunted.addEnemy('stalker', 2, -2, 0.8)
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
  world['openPick'] = () => {}
  world['die'] = () => {}
  world.waves['updateBoss'] = () => {}
  const lines: number[] = []
  while (world.waves.wave < 8) {
    const { wave } = world.waves
    run(world, FRAME, { x: 0, z: -3 })
    if (world.waves.wave > wave) lines.push(world.player.z)
    world.enemies.some((enemy) => {
      assert.ok(!isBoss(enemy.kind) && tuning.enemies[enemy.kind].fromWave <= world.waves.wave)
      return false
    })
    if (world.waves.wave < tuning.obstacles.fromWave) assert.equal(world.obstacles.count, 0)
  }
  lines.slice(1).forEach((z, i) => {
    const length = lines[i] - z
    assert.ok(length > tuning.waves.minLength - 0.2 && length < tuning.waves.maxLength + 0.2, `${length}`)
  })
})

test('every weapon does more damage than the gun alone', () => {
  const hitsLanded = (weapons: WeaponKind[]) => {
    const world = withoutWaves()
    world['die'] = () => {}
    world['moveHole'] = () => {}
    weapons.forEach((weapon) => world.arm(weapon))
    for (const x of [-1, -0.36, 0, 0.36, 1]) world.addEnemy('hauler', x, -2, 0).hits = 1000
    for (const x of [-1.3, 1.3]) world.addEnemy('hauler', x, 0.05, 0).hits = 1000
    for (let seconds = 0; seconds < 8; seconds += FRAME) {
      run(world, FRAME, { x: Math.sin(seconds * 3) * 0.5, z: Math.cos(seconds * 3) })
    }
    return 7000 - world.enemies.items.slice(0, 7).reduce((sum, enemy) => sum + enemy.hits, 0)
  }
  const gunOnly = hitsLanded([])
  for (const weapon of weaponKinds) assert.ok(hitsLanded([weapon]) > gunOnly, weapon)
})

test('a carrier offers two different weapons, and taking one takes the other away', () => {
  const world = withoutWaves()
  world.damage(world.addEnemy('courier', 0, -2.5, 0), 99)
  const pair = world.pickups.items.slice(0, world.pickups.count).map(({ weapon }) => weapon!)
  assert.equal(new Set(pair).size, 2)
  run(world, 1.2, { x: tuning.arms.apart / 1.2, z: -2.5 / 1.2 })
  const carried = weaponKinds.filter((kind) => world.arsenal.levels[kind])
  assert.equal(carried.length, 1)
  assert.ok(pair.includes(carried[0]))
  assert.equal(world.pickups.count, 0)
})

test('a full ship is offered only more of what it carries, then coins', () => {
  const world = withoutWaves()
  const { kinds, levels, coins } = tuning.arms
  const carried = weaponKinds.slice(0, kinds)
  carried.forEach((weapon) => world.arm(weapon))
  assert.deepEqual(world.arsenal.offers(), carried)
  for (let i = 1; i < levels; i++) carried.forEach((weapon) => world.arm(weapon))
  assert.deepEqual(world.arsenal.offers(), [])
  world.damage(world.addEnemy('courier', 0, -2.5, 0), 99)
  assert.equal(world.pickups.count, coins)
})

test('a captain shields its pack, and the pack goes with it', () => {
  const world = withoutWaves()
  world['die'] = () => {}
  const [captain, one, two] = [0, 1, 2].map((x) => Object.assign(world.addEnemy('hauler', x - 1, -4, 0), { pack: 7 }))
  const other = Object.assign(world.addEnemy('hauler', 0, -6, 0), { pack: 8 })
  world.promote(captain)
  assert.equal(captain.hits, tuning.enemies.hauler.hits * tuning.captain.hits)
  world.damage(one, 1)
  assert.equal(one.fullHits - one.hits, tuning.captain.share)
  world.damage(other, 1)
  assert.equal(other.fullHits - other.hits, 1)
  world.damage(captain, 99)
  run(world, 0.1, { x: 0, z: 1 })
  assert.equal(world.enemies.count, 1)
  assert.ok(two.hits <= 0)
})

test('shots are aimed at where the player is going', () => {
  const world = withoutWaves()
  world['die'] = () => {}
  run(world, 1.5, { x: 1, z: 0 })
  const from = { x: world.player.x, z: world.player.z - 3 }
  assert.ok(world.foresee(from, 1.5).x > world.player.x + 0.5)
  assert.ok(Math.abs(world.foresee(from, 1.5).z - world.player.z) < 0.1)
})

test('weapons bought or found stack', () => {
  const world = withoutWaves()
  for (let i = 0; i < 30; i++) for (const weapon of weaponKinds) world.arm(weapon)
  run(world, 3, { x: 0, z: -1 })
  assert.equal(world.arsenal.levels.twin, 30)
  assert.ok(world.bullets.count <= world.bullets.items.length)
})

test('ice holds an enemy still for its freeze time', () => {
  const world = withoutWaves()
  world.addEnemy('hauler', 0, -1.5, 0.5)
  world.arsenal.update = () => {}
  world.launch('ice', 0, -0.5, 0)
  while (world.enemies.items[0].frozen <= 0) run(world, FRAME, { x: 0, z: 1 })
  run(world, 0.9, { x: 0, z: 1 })
  const { z } = world.enemies.items[0]
  run(world, 0.5, { x: 0, z: 1 })
  assert.ok(Math.abs(world.enemies.items[0].z - z) < 0.001)
})

test('a beam hits a new enemy that the pool made out of one it already went through', () => {
  const world = withoutWaves()
  const first = world.addEnemy('monolith', 0, -3, 0)
  const beam = world.launch('beam', 0, -0.3, 0)
  beam.struck.push(first)
  world.enemies.remove(first)
  const next = world.addEnemy('monolith', 0, -3, 0)
  assert.equal(next, first)
  assert.ok(!beam.struck.includes(next))
})

test('a beam passes through and hits each enemy once', () => {
  const world = withoutWaves()
  world.arsenal.update = () => {}
  for (const z of [-1, -1.6]) world.addEnemy('hauler', 0, z, 0)
  world.launch('beam', 0, -0.3, 0)
  run(world, 0.6, { x: 0, z: 1 })
  const { hits } = tuning.enemies.hauler
  assert.deepEqual(world.enemies.items.slice(0, 2).map((e) => e.hits), [hits - 2, hits - 2])
})

test('a rocket hurts everything near where it lands', () => {
  const world = withoutWaves()
  world.arsenal.update = () => {}
  for (const x of [-0.6, 0, 0.6, 2.5]) world.addEnemy('gunner', x, -1.5, 0)
  world.launch('rocket', 0, -0.5, 0)
  run(world, 0.6, { x: 0, z: 1 })
  assert.equal(world.enemies.count, 1)
})

test('carriers drop coins and a weapon, which the player picks up', () => {
  const world = withoutWaves()
  world.addEnemy('geode', 0, -1.5, 0).coins = 4
  world.addEnemy('courier', 0, -2.5, 0)
  run(world, 4, { x: 0, z: -1 })
  assert.equal(world.events.filter((event) => event.type === 'coin').length, 4)
  assert.equal(world.events.filter((event) => event.type === 'weapon').length, 1)
})

test('a weapon carrier comes at least every second wave, coins every wave', () => {
  const world = new World()
  world['openPick'] = () => {}
  world['die'] = () => {}
  const seen = new Map<number, { weapons: number; coins: number }>()
  const plan = world.waves['planCarriers'].bind(world.waves)
  world.waves['planCarriers'] = (w: World) => {
    world.waves['carriers'].length = 0
    plan(w)
    const carriers = world.waves['carriers']
    seen.set(world.waves.wave, {
      weapons: carriers.filter((carrier) => carrier.kind === 'courier').length,
      coins: carriers.reduce((sum, carrier) => sum + carrier.coins, 0),
    })
  }
  while (world.waves.wave < 12) {
    run(world, 1, { x: 0, z: -5 })
    world.choose(0)
  }
  for (let wave = 1; wave < 12; wave++) {
    const { coins } = seen.get(wave)!
    assert.ok(coins >= tuning.coins.minPerWave && coins <= tuning.coins.maxPerWave)
    assert.ok(seen.get(wave)!.weapons + seen.get(wave + 1)!.weapons >= 1)
  }
})

test('a region ends with its boss, announced about 4 cells of travel ahead', () => {
  const world = new World(() => 0.99)
  world['openPick'] = () => {}
  world['die'] = () => {}
  world.drag(0, -0.01)
  world.update(FRAME)
  world.player.z = -tuning.region.bossAfter
  world.horizonZ = world.player.z + 4
  run(world, 0.1, { x: 1, z: 0 })
  assert.ok(world.events.some((event) => event.type === 'boss'))
  assert.equal(world.boss, undefined)
  run(world, 3.5, { x: 1, z: 0 })
  assert.equal(world.boss, undefined)
  run(world, 1, { x: 1, z: 0 })
  assert.ok(world.boss)
})

test('every boss keeps after a player who runs away', () => {
  for (const kind of bossKinds) {
    const world = withoutWaves()
    world['die'] = () => {}
    world.arsenal.update = () => {}
    world.addEnemy(kind, 0, -5, tuning.bosses[kind].speedX)
    run(world, 12, { x: 0, z: -2 })
    const boss = world.boss!
    const distance = Math.hypot(boss.x - world.player.x, boss.z - world.player.z)
    assert.ok(distance <= tuning.boss.returnsBeyond + 0.1, `${kind} ${distance}`)
  }
})

test('a beaten boss drops a weapon and coins', () => {
  const world = withoutWaves()
  world.addEnemy('matriarch', 0, -3, 0).coins = tuning.boss.coins
  world.damage(world.boss!, 9999)
  assert.equal(world.boss, undefined)
  // Two weapons to choose from.
  assert.equal(world.pickups.count, tuning.boss.coins + 2)
  assert.equal(world.score, tuning.bosses.matriarch.points)
})

test('ice cannot hold a boss for good', () => {
  const world = withoutWaves()
  world['die'] = () => {}
  for (let i = 0; i < 10; i++) world.arm('ice')
  world.addEnemy('ringkeeper', 0, -4, 0.45).hits = 1e6
  let frozen = 0
  for (let i = 0; i < 600; i++) {
    run(world, FRAME, { x: 0, z: 0.8 })
    if (world.boss!.frozen > 0) frozen++
  }
  assert.ok(frozen < 300, `${frozen}`)
})

test('a shield takes one hit, clears what is close, and is gone', () => {
  const world = withoutWaves()
  world.drop('shield', { x: 0.5, z: 0 })
  addEnemy(world, 1.6, 0)
  addEnemy(world, 1.6, 1.5)
  addEnemy(world, 5, 0)
  run(world, 1.5, { x: 1, z: 0 })
  assert.equal(world.death, null)
  assert.equal(world.shield, false)
  assert.equal(world.enemies.count, 1)
  run(world, 4, { x: 1, z: 0 })
  assert.equal(world.death, 'enemy')
})

test('a bomb clears enemies and shots in reach, and only dents a boss', () => {
  const world = withoutWaves()
  addEnemy(world, 3, 0)
  addEnemy(world, 0, -tuning.crates.bombBlast - 2)
  world.shoot({ x: 2, z: 2 }, 0, 0)
  const boss = world.addEnemy('eye', -4, 0, 0)
  world.drop('bomb', { x: 0, z: 0 })
  run(world, 0.1, { x: 1, z: 0 })
  assert.equal(world.enemies.count, 2)
  assert.equal(world.shots.count, 0)
  assert.equal(boss.hits, boss.fullHits * (1 - tuning.crates.bossShare))
})

test('the nearer the hole, the more kills and near misses pay', () => {
  const world = withoutWaves()
  const paid = [6, 3, 2, 1].map((behind) => {
    const before = world.score
    world.horizonZ = world.player.z + behind
    world.damage(world.addEnemy('shard', 5, 0, 0), 1)
    return world.score - before
  })
  assert.deepEqual(paid, [1, 2, 3, 5])
  assert.equal(world.bestMultiplier, 5)
  world.shoot({ x: tuning.player.width / 2 + tuning.shot.width / 2 + 0.05, z: 0 }, 0, 0)
  const before = world.score
  run(world, 0.1, { x: 0, z: -0.01 })
  assert.equal(world.score - before, tuning.close.points * 5)
})

function inLobby(changes: Partial<Save> = {}) {
  const save = { ...newSave(), ...changes }
  return { save, world: new World(() => 0, new Lobby(save, () => 0)) }
}

function driveOnto(world: World, kind: Pad['kind']) {
  const pad = world.lobby!.pads.find((pad) => pad.kind === kind)!
  Object.assign(world.player, { x: pad.x, z: pad.z + 1 })
  run(world, 1, { x: 0, z: -1 })
}

test('the start area has no darkness or enemies until the line is crossed', () => {
  const { world } = inLobby()
  run(world, 1, { x: 0, z: -1 })
  run(world, 30)
  assert.equal(world.death, null)
  assert.equal(world.enemies.count + world.bullets.count, 0)
  assert.equal(world.waves.wave, 0)
  run(world, 2, { x: 0, z: -1 })
  assert.equal(world.lobby, null)
  // A pick opens at the line, before the first enemy.
  assert.equal(world.choice!.length, 3)
  assert.equal(world.enemies.count + world.waves.wave, 0)
  while (world.choice) world.choose(0)
  run(world, 1, { x: 0, z: -1 })
  assert.equal(world.waves.wave, 1)
  assert.ok(world.horizonZ - world.player.z > 3)
})

test('a weapon pad sells once, and only to those who can pay', () => {
  const { price } = tuning.weapons[weaponKinds[0]]
  const poor = inLobby({ coins: price - 1 })
  driveOnto(poor.world, 'weapon')
  assert.equal(poor.save.coins, price - 1)
  assert.equal(poor.world.arsenal.levels[weaponKinds[0]], 0)

  const { save, world } = inLobby({ coins: price })
  const pads = world.lobby!.pads.count
  driveOnto(world, 'weapon')
  assert.equal(save.coins, 0)
  assert.equal(world.arsenal.levels[weaponKinds[0]], 1)
  assert.equal(world.lobby!.pads.count, pads - 1)
})

test('a pod gives a character for three runs', () => {
  const { save, world } = inLobby({ coins: 250, giftAt: Infinity })
  driveOnto(world, 'pod')
  assert.equal(save.coins, 150)
  assert.equal(world.character, 'halo')
  assert.equal(save.runs.halo, 3)
  for (let left = 2; left >= 0; left--) {
    const next = new World(() => 0, new Lobby(save, () => 0))
    assert.equal(next.character, 'halo')
    run(next, 4, { x: 0, z: -1 })
      assert.equal(save.runs.halo, left)
  }
  assert.equal(save.character, 'needle')
  assert.equal(new Lobby(save).pads.find((pad) => pad.kind === 'halo'), undefined)
})

test('the gift pays once, then waits', () => {
  const { save, world } = inLobby()
  driveOnto(world, 'gift')
  assert.equal(save.coins, tuning.gift.coins)
  assert.equal(new Lobby(save).pads.find((pad) => pad.kind === 'gift'), undefined)
})
