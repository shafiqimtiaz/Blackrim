import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type CrowdKind, crowdKinds, type Enemy } from './enemies.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'
import { worldKinds } from './worlds.ts'

/** A field with no spawns of its own, where nothing ends the run. */
function empty(random = () => 0.5) {
  const world = new World(random)
  world.marks = 100
  world.waves.update = () => {}
  world.arsenal.update = () => {}
  world['die'] = () => {}
  world['moveHole'] = () => {}
  return world
}

/** Lets the world's clock run by sliding the player back and forth on the spot. */
function run(world: World, travel: number, each = () => {}) {
  const until = world.travel + travel
  for (let frame = 0; world.travel < until; frame++) {
    world.drag(frame % 20 < 10 ? 0.02 : -0.02, 0)
    world.update(1 / 60)
    each()
  }
}

function pack(world: World, kind: CrowdKind, places: [number, number][]) {
  const { speed } = tuning.enemies[kind]
  return places.map(([x, z], slot) => Object.assign(world.addEnemy(kind, x, z, speed[0]), { pack: 1, slot }))
}

const striking = (enemy: Enemy) => enemy.act === 1 || enemy.act === 2

test('straight kinds keep to their line', () => {
  const straight = crowdKinds.filter((kind) => tuning.enemies[kind].behaviour === 'straight')
  for (const kind of straight) {
    const world = empty()
    const members = pack(world, kind, [[-1.5, -5], [1.5, -5]])
    run(world, 3)
    // The hole tugs at them a little as they come close.
    for (const { x } of members) assert.ok(Math.abs(Math.abs(x) - 1.5) < 0.02, kind)
    assert.ok(members[0].z > -5, kind)
  }
})

test('flankers come in from both sides and close from both sides', () => {
  const world = new World(() => 0.5)
  world.waves['spawnPack'](world, 'flanker', 0)
  const flankers = world.enemies.items.slice(1, world.enemies.count)
  assert.ok(flankers.some((enemy) => enemy.x < -2) && flankers.some((enemy) => enemy.x > 2))

  const chase = empty()
  const [, left, right] = pack(chase, 'flanker', [[0, -5], [-2.4, -2.8], [2.4, -2.8]])
  run(chase, 2)
  assert.ok(left.x < -0.5 && right.x > 0.5)
  assert.ok(Math.abs(left.x) < 2 && Math.abs(right.x) < 2)
})

test('stalkers wind up in plain sight before the strike', () => {
  const world = empty()
  const [stalker] = pack(world, 'stalker', [[0, -3]])
  let wound = 0
  let last = world.travel
  run(world, 6, () => {
    if (stalker.act === 1 && stalker.windup > 0) wound += world.travel - last
    last = world.travel
    if (stalker.act === 2 && wound < 0.35) assert.fail(`struck after ${wound}`)
  })
  assert.ok(wound >= 0.35)
})

test('fangs lunge one at a time', () => {
  const world = empty()
  const fangs = pack(world, 'fang', [[-1, -2], [0, -2.2], [1, -2]])
  let most = 0
  let lunged = 0
  run(world, 8, () => {
    const now = fangs.filter(striking).length
    most = Math.max(most, now)
    lunged += now
  })
  assert.ok(lunged > 0)
  assert.equal(most, 1)
})

test('the next vane takes the lead when the first is gone', () => {
  const world = empty()
  const [lead, second, third] = pack(world, 'vane', [[0, -4], [-0.5, -4.4], [0.5, -4.4]])
  run(world, 0.5)
  world.damage(lead, 99)
  run(world, 1)
  assert.ok(second.z > third.z, 'the new leader is in front')
  const { spacing } = tuning.enemies.vane
  assert.ok(Math.abs(Math.abs(third.x - second.x) - spacing) < 0.1)
})

test('motes scatter when one is knocked out, then close again', () => {
  const world = empty()
  const places: [number, number][] = Array.from({ length: 8 }, (_, i) => [(i % 3) * 0.3, -5 + i * 0.1])
  const motes = pack(world, 'mote', places)
  const spread = () => {
    const alive = world.enemies.items.slice(0, world.enemies.count)
    const x = alive.reduce((sum, m) => sum + m.x, 0) / alive.length
    const z = alive.reduce((sum, m) => sum + m.z, 0) / alive.length
    return Math.max(...alive.map((m) => Math.hypot(m.x - x, m.z - z)))
  }
  run(world, 1)
  const tight = spread()
  world.damage(motes[3], 99)
  run(world, 0.5)
  assert.ok(spread() > tight * 1.35)
  run(world, 1)
  assert.ok(spread() < tight * 1.2)
})

test('hoppers rest and leap out of step with each other', () => {
  const world = empty()
  const hoppers = pack(world, 'skipper', [[-1, -5], [1, -5]])
  let together = 0
  let apart = 0
  let before = hoppers.map((enemy) => enemy.z)
  run(world, 4, () => {
    const [a, b] = hoppers.map((enemy, i) => enemy.z - before[i] > 1e-9)
    if (a !== b) apart++
    else if (!a) together++
    before = hoppers.map((enemy) => enemy.z)
  })
  assert.ok(apart > 0 && together > 0)
})

test('a bulldozer blade takes half of a shot from ahead, and none of one from the side', () => {
  const world = empty()
  const [dozer] = pack(world, 'aegis', [[0, -2]])
  dozer.speedX = 0
  world.launch('gun', 0, -1, 0)
  run(world, 0.5)
  assert.equal(dozer.fullHits - dozer.hits, 0.5)
  world.launch('gun', -1, -2, Math.PI / 2)
  run(world, 0.5)
  assert.equal(dozer.fullHits - dozer.hits, 1.5)
})

test('shooters wind up first, and never fire point blank', () => {
  const world = empty()
  const [popgun] = pack(world, 'gunner', [[0, -3]])
  let wound = 0
  run(world, 1, () => (wound = Math.max(wound, popgun.windup)))
  assert.ok(wound > 0.5)
  assert.ok(world.shots.count > 0)
  const close = empty()
  pack(close, 'gunner', [[0, -0.9]])[0].speedX = 0
  run(close, 3)
  assert.equal(close.shots.count, 0)
})

test('every region has four kinds or more, and every sort of behaviour', () => {
  // The wave each region is first reached at. The first region is judged by the wave before it is left.
  const reached = [3, 4, 7, 11, 15, 19]
  worldKinds.forEach((room, i) => {
    const kinds = crowdKinds.filter((kind) => {
      const { fromWave, worlds } = tuning.enemies[kind]
      return fromWave <= reached[i] && (worlds as string[]).includes(room)
    })
    assert.ok(kinds.length >= 4, room)
    const sorts = new Set(kinds.map((kind) => tuning.enemies[kind].behaviour))
    for (const sort of ['straight', 'hunts', 'weaves', 'shoots'] as const) assert.ok(sorts.has(sort), `${room} ${sort}`)
  })
})

test('nothing comes in within 2.5 cells of the player', () => {
  let seed = 1
  const world = new World(() => (seed = (seed * 48271) % 2147483647) / 2147483647)
  for (const wave of [2, 9]) {
    world.waves.wave = wave
    for (const kind of crowdKinds) {
      for (let i = 0; i < 100; i++) {
        world.enemies.count = 0
        world.waves['spawnPack'](world, kind, 0)
        for (let j = 0; j < world.enemies.count; j++) {
          const { x, z } = world.enemies.items[j]
          assert.ok(Math.hypot(x, z) >= 2.5, `${kind} ${x} ${z}`)
        }
      }
    }
  }
})
