import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Flight } from './flight.ts'
import { seeded } from './random.ts'
import { newSave, read } from './save.ts'
import { tuning } from './tuning.ts'
import { twistKinds, twistPool } from './twists.ts'
import { moonSize } from './paths.ts'
import { World } from './world.ts'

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

/** Breaks a captain that carries this. */
function steal(world: World, loot: (typeof twistKinds)[number]) {
  const captain = world.addEnemy('shard', world.player.x + 3, world.player.z - 3, 0)
  world.promote(captain, loot)
  world.damage(captain, Infinity)
}

test('breaking a captain steals its power, and the next one takes its place', () => {
  const world = emptyWorld()
  steal(world, 'pup')
  assert.deepEqual([...world.twists], ['pup'])
  const [event] = world.events.filter(({ type }) => type === 'twist')
  assert.deepEqual(event, { type: 'twist', twist: 'pup', x: world.player.x + 3, z: world.player.z - 3 })
  run(world, 0.2, 0, -1)
  assert.ok(world.pup)
  steal(world, 'lastWord')
  assert.deepEqual([...world.twists], ['lastWord'])
  assert.equal(world.pup, null)
})

test('two powers that make a combo fuse, and a third that fits neither undoes it', () => {
  const world = emptyWorld()
  steal(world, 'bait')
  steal(world, 'mutiny')
  assert.deepEqual([...world.twists], ['bait', 'mutiny'])
  assert.ok(world.combos.has('spatBack'))
  // Lasso goes with Bait, and not with Mutiny.
  steal(world, 'lasso')
  assert.deepEqual([...world.twists], ['bait', 'lasso'])
  assert.deepEqual([...world.combos], ['fishery'])
  steal(world, 'tailgater')
  assert.deepEqual([[...world.twists], world.combos.size], [['tailgater'], 0])
})

test('captains come now and then, one power each and no more than two about', () => {
  const { first, apart: [least], most } = tuning.captain
  for (let seed = 1; seed <= 8; seed++) {
    const world = new World(seeded(seed))
    world['die'] = () => {}
    world.arsenal.update = () => {}
    const seen: number[] = []
    while (world.player.z > -38) {
      run(world, 0.1, 0, -2)
      const led = world.enemies.items.slice(0, world.enemies.count).filter(({ captain }) => captain)
      assert.ok(led.length <= most)
      assert.ok(led.every(({ loot }) => twistKinds.includes(loot as 'pup')))
      if (count(world, 'captain') > seen.length) seen.push(-world.player.z)
    }
    assert.ok(seen.length >= 1, `${seed}`)
    assert.ok(seen[0] >= first)
    assert.ok(seen.slice(1).every((z, i) => z - seen[i] > least - 0.5), `${seen}`)
  }
})

test('mutiny: every third enemy broken changes sides, hurts enemies and breaks in the end', () => {
  const { every, most, damage, travel } = tuning.twists.mutiny
  const world = emptyWorld('mutiny')
  world['die'] = () => {}
  const kill = () => world.damage(world.addEnemy('shard', 2, -3, 0), Infinity)
  for (let i = 1; i < every; i++) kill()
  assert.equal(world.allies.count, 0)
  kill()
  assert.equal(world.allies.count, 1)
  for (let i = 0; i < every * most * 2; i++) kill()
  assert.equal(world.allies.count, most)
  world.allies.count = 1

  const foe = world.addEnemy('monolith', 1.5, world.player.z - 2.5, 0)
  run(world, 3, 0.3)
  assert.ok(foe.hits <= foe.fullHits - damage)
  const score = world.score
  world.enemies.remove(foe)
  run(world, travel + 1, 1)
  assert.equal(world.allies.count, 0)
  assert.equal(world.score, score)
})

test('the hole bursts with every fourth enemy it eats, and its loot lands past the player', () => {
  const { every, coins, past: [near, far], aside } = tuning.hole.burst
  const world = emptyWorld()
  const feed = () => world.addEnemy('shard', 0, world.rimZ + 1, 0)
  for (let i = 1; i < every; i++) feed()
  world.addObstacle('fragment', 0, world.rimZ + 1, 0, 0)
  run(world, 0.1, 0, -1)
  assert.deepEqual([world.eaten, count(world, 'burst')], [every - 1, 0])
  feed()
  run(world, 0.05, 0, -1)
  assert.deepEqual([world.eaten, count(world, 'burst'), world.pickups.count], [0, 1, coins + 1])
  const { x, z } = world.player
  // Aside, so that none is drawn in.
  world.player.x += 9
  for (let i = 0; i < 300; i++) world['collect'](0.02)
  world.pickups.each((pickup) => {
    assert.ok(z - pickup.z > near - 0.3 && z - pickup.z < far + 0.3, `${z - pickup.z}`)
    assert.ok(Math.abs(pickup.x - x) <= aside)
  })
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

test('a twist with a ship is drawn only once that ship is won, and the replay knows the same', () => {
  const ships = twistKinds.flatMap((kind) => {
    const { ship } = tuning.twists[kind] as { ship?: string }
    return ship ? [ship] : []
  })
  assert.equal(ships.length, 6)
  assert.ok(ships.every((ship) => ship in tuning.characters))
  const world = emptyWorld()
  assert.equal(twistPool(world).length, twistKinds.length - 6)
  world.won = ['tether']
  assert.ok(twistPool(world).includes('lasso') && !twistPool(world).includes('moon'))

  assert.deepEqual(read('{"coins":3}').won, ['needle'])
  const flight = new Flight({ ...newSave(), won: ['frost'] }, 5)
  flight.do((world) => world.drag(0, -0.05))
  while (flight.world.lobby) flight.do((world) => (world.drag(0, -0.05), world.update(FRAME)))
  flight.skip()
  assert.deepEqual([flight.world.won, flight.past.won], [['frost'], ['frost']])
})

test('held breath: resting makes the next volley hit harder, but not while time is stopped', () => {
  const world = emptyWorld('heldBreath')
  world['die'] = () => {}
  delete (world.arsenal as { update?: unknown }).update
  const next = () => {
    world.bullets.filter(() => false)
    while (!world.bullets.count) run(world, FRAME, 0, -1)
    return world.bullets.items[0].power
  }
  next()
  assert.equal(next(), 1)
  run(world, 0.3)
  const horizon = world.horizonZ
  run(world, 9)
  assert.ok(world.horizonZ < horizon)
  assert.equal(next(), tuning.twists.heldBreath.times)
  assert.equal(next(), 1)
  world.charge = 1
  world.stopTime()
  run(world, 3)
  assert.equal(world.rested, 0)
})

/** Flies straight lines from corner to corner. */
function path(world: World, ...corners: [number, number][]) {
  for (const [x, z] of corners) {
    const from = { ...world.player }
    const steps = Math.ceil(Math.hypot(x - from.x, z - from.z) / 0.04)
    for (let i = 1; i <= steps; i++) {
      world.drag((x - from.x) / steps, (z - from.z) / steps)
      world.update(FRAME)
    }
    // What is left of the drag.
    for (let i = 0; i < 20; i++) world.update(FRAME)
  }
}

test('lasso: a closed loop drops what is loose and light inside it, and nothing else', () => {
  const world = emptyWorld('lasso')
  world['die'] = () => {}
  const { x, z } = world.player
  path(world, [x, z - 1.2], [x + 1.2, z - 1.2], [x + 1.2, z])
  // Put in just before it closes, or the hole would have drifted them off.
  const at = (kind: 'shard' | 'monolith', dx: number, dz: number) => world.addEnemy(kind, x + dx, z + dz, 0)
  const inside = at('shard', 0.4, -0.5)
  const heavy = at('monolith', 0.8, -0.8)
  const outside = at('shard', 2.5, -0.5)
  world.shoot({ x: x + 0.4, z: z - 0.9 }, 0, 0)
  path(world, [x - 0.1, z])
  assert.equal(count(world, 'lasso'), 1)
  const left = world.enemies.items.slice(0, world.enemies.count)
  assert.ok(!left.includes(inside) && left.includes(heavy) && left.includes(outside))
  assert.equal(world.shots.count, 0)
})

test('lasso: flying up and straight back closes nothing', () => {
  const world = emptyWorld('lasso')
  const { x, z } = world.player
  path(world, [x, z - 1.5], [x, z], [x, z - 1.5])
  assert.equal(count(world, 'lasso'), 0)
})

test('nothing wasted: a miss comes back once, hitting twice as hard', () => {
  const world = emptyWorld('boomerang')
  const bullet = world.launch('gun', 1, world.player.z, 0)
  run(world, 1.3, 0, -1)
  assert.equal(bullet.back, true)
  assert.equal(bullet.power, 2)
  assert.ok(bullet.dz > 0.9, `${bullet.dz}`)
  run(world, 2, 0, -1)
  assert.equal(world.bullets.count, 0)
})

test('tailgater: a near miss fires a volley from that spot', () => {
  const world = emptyWorld('tailgater')
  const aside = world.player.x + (world.size.width + tuning.shot.width) / 2 + 0.05
  world.shoot({ x: aside, z: world.player.z }, 0, 0)
  run(world, 0.05, 0, -0.05)
  assert.equal(world.bullets.count, 1)
  assert.ok(Math.abs(world.bullets.items[0].x - aside) < 0.05)
})

test('wrecking moon: it swings behind, breaks what it hits, grows with kills and never hurts', () => {
  const world = emptyWorld('moon')
  run(world, 3, 0, -1)
  const moon = world.moon!
  assert.ok(moon.z > world.player.z + 0.5)
  const before = moonSize(moon)
  world.addEnemy('shard', moon.x, moon.z - 0.03, 0)
  run(world, 0.05, 0, -1)
  assert.equal(world.enemies.count, 0)
  assert.ok(moonSize(moon) > before)
  Object.assign(moon, { x: world.player.x, z: world.player.z })
  run(world, 0.05, 0, -1)
  assert.equal(world.death, null)
})

test('bait: what the hole eats pays', () => {
  const world = emptyWorld('bait')
  world.addEnemy('hauler', 0, world.rimZ + 1, 0)
  run(world, 0.1, 0, -1)
  assert.equal(world.score, tuning.enemies.hauler.points * world.multiplier)
  assert.equal(count(world, 'bait'), 1)
})

test('battering ram: fast enough, a light enemy breaks instead of the player, a heavy one does not', () => {
  for (const [kind, speed, lives] of [['shard', 5, true], ['shard', 2, false], ['monolith', 5, false]] as const) {
    const world = emptyWorld('ram')
    run(world, 0.3, 0, -speed)
    assert.equal(world.ramming, speed > tuning.twists.ram.speed)
    world.addEnemy(kind, world.player.x, world.player.z - 0.2, 0)
    run(world, 0.05, 0, -speed)
    assert.equal(world.death === null, lives, `${kind} ${speed}`)
  }
})

test('loose cannon: it fires the way it flies', () => {
  const world = emptyWorld('looseCannon')
  delete (world.arsenal as { update?: unknown }).update
  run(world, 1, 2)
  assert.ok(Math.abs(world.aim - Math.PI / 2) < 0.1)
  world.bullets.filter(() => false)
  while (!world.bullets.count) run(world, FRAME, 2)
  const [bullet] = world.bullets.items
  assert.ok(bullet.dx > 0.99 && bullet.x > world.player.x)
})

test('cold trail: what touches the ice behind the ship freezes', () => {
  const world = emptyWorld('coldTrail')
  const { x, z } = world.player
  path(world, [x, z - 1.5])
  const enemy = world.addEnemy('shard', x, z - 0.6, 0)
  const clear = world.addEnemy('shard', x + 2, z - 0.6, 0)
  run(world, FRAME, 0, -1)
  assert.ok(enemy.frozen > 0)
  assert.ok(clear.frozen <= 0)
})
