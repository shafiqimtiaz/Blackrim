import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bossKinds } from './bosses.ts'
import { crowdKinds } from './enemies.ts'
import { startRegion } from './journey.ts'
import { Lobby } from './lobby.ts'
import { seeded } from './random.ts'
import { newSave, read } from './save.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'
import { type WorldKind, worldKinds } from './worlds.ts'

const FRAME = 1 / 60

function emptyWorld(seed = 1) {
  const world = new World(seeded(seed))
  world.waves.update = () => {}
  world.arsenal.update = () => {}
  world['die'] = () => {}
  return world
}

function drive(world: World, z: number, cells: number) {
  for (let i = 0; i < cells * 20; i++) {
    world.drag(0, z / 20)
    world.update(FRAME)
  }
}

const beatBoss = (world: World) => {
  const boss = bossKinds.find((kind) => tuning.bosses[kind].world === world.regionAt(world.player.z))!
  world.damage(world.addEnemy(boss, world.player.x + 6, world.player.z - 3, 0), Infinity)
}

/** Beats the boss, then crosses the border on the side given, -1 or 1, and returns the way taken. */
function onward(world: World, side: number) {
  beatBoss(world)
  const fork = world.fork!
  world.choice = null
  world.pickups.count = 0
  world.player.x = fork.mid + side * 0.5
  world.player.z = world.borders.at(-1)! + 0.1
  drive(world, -1, 0.3)
  return fork.ways[side > 0 && fork.ways.length > 1 ? 1 : 0]
}

test('a run flies six different regions, the way crossed each time, then collapses', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const world = emptyWorld(seed)
    for (let i = 1; i < worldKinds.length; i++) {
      const side = (seed >> (i % 3)) & 1 ? 1 : -1
      const way = onward(world, side)
      assert.equal(world.route[i], way.region)
      assert.equal(world.regionAt(world.player.z), way.region)
      assert.equal(world.fork, null)
      assert.ok(world.events.some((event) => event.type === 'region' && event.kind === way.region))
      world.choice = null
    }
    assert.equal(new Set(world.route).size, worldKinds.length)
    beatBoss(world)
    assert.equal(world.fork, null)
    world.player.z = world.borders.at(-1)! - 1
    assert.ok(world.collapsing)
  }
})

test('two ways, one either side, to regions not yet flown, and one in the middle when one is left', () => {
  const world = emptyWorld()
  beatBoss(world)
  const [left, right] = world.fork!.ways
  assert.deepEqual([left.x, right.x], [-tuning.fork.aside, tuning.fork.aside])
  assert.notEqual(left.region, right.region)
  assert.notEqual(left.prize, right.prize)
  assert.ok(![left.region, right.region].includes('drift'))

  const last = emptyWorld()
  last.route = worldKinds.slice(0, 5)
  last.borders = [30, 24, 18, 12]
  beatBoss(last)
  assert.deepEqual(last.fork!.ways.map(({ x, region }) => [x, region]), [[0, 'rim']])
})

test('a way pays its prize once, and no shield is offered to a ship that has one', () => {
  const seen = new Set<string>()
  for (let seed = 1; seed <= 60; seed++) {
    const world = emptyWorld(seed)
    world.shield = seed % 2 === 0
    beatBoss(world)
    const fork = world.fork!
    for (const { prize, weapon } of fork.ways) {
      assert.ok(!(world.shield && prize === 'shield'))
      assert.equal(prize === 'weapon', weapon !== null)
    }
    const { prize } = fork.ways[0]
    seen.add(prize)
    world.choice = null
    // The boss's own pick, and the score's, are not what is looked at here.
    world.picks = 0
    world.marks = 100
    world['pickWait'] = 0
    world.pickups.count = 0
    const dropped: string[] = []
    const drop = world.drop.bind(world)
    world.drop = (kind, ...rest) => {
      dropped.push(kind)
      drop(kind, ...rest)
    }
    world.player = { x: fork.mid - 0.5, z: world.borders[0] + 0.1 }
    drive(world, -1, 0.5)
    assert.equal(world.choice !== null, prize === 'pick')
    world.choice = null
    drive(world, -1, 1)
    const expected = prize === 'coins' ? Array(tuning.fork.coins).fill('coin') : prize === 'pick' ? [] : [prize]
    assert.deepEqual(dropped, expected)
  }
  assert.deepEqual([...seen].sort(), ['coins', 'hourglass', 'pick', 'shield', 'weapon'])
})

test('bosses take their hits from their place in the run, whoever they are', () => {
  const world = emptyWorld()
  const hits = tuning.boss.hits.map((_, i) => {
    world.borders = Array(i).fill(100)
    return world.addEnemy('metronome', 0, -3, 0).hits
  })
  assert.deepEqual(hits, [30, 46, 62, 84, 96, 115])
})

test('a first run starts in the drift, later ones anywhere open but where the last one did', () => {
  const starts = (changes: object) =>
    new Set(Array.from({ length: 60 }, (_, i) => startRegion({ ...newSave(), ...changes }, seeded(i))))
  assert.deepEqual([...starts({})], ['drift'])
  assert.deepEqual([...starts({ best: 5 })].sort(), ['belt', 'drift', 'nebula'])
  assert.deepEqual([...starts({ best: 5, lastStart: 'belt', regions: ['hive'] })].sort(), ['drift', 'hive', 'nebula'])
})

test('the start area lies in the region of the run, and crossing the line says so', () => {
  const save = { ...newSave(), best: 5, lastStart: 'drift' as WorldKind }
  const world = new World(() => 0, new Lobby(save, () => 0.99))
  assert.equal(world.regionAt(world.player.z), 'nebula')
  drive(world, -1, 3)
  assert.deepEqual(world.events.filter((event) => event.type === 'region'), [{ type: 'region', kind: 'nebula' }])
  assert.equal(save.lastStart, 'nebula')
})

test('an old save loads with no regions of its own, and unknown ones are dropped', () => {
  assert.deepEqual(read(JSON.stringify({ best: 5 })).regions, [])
  assert.deepEqual(read(JSON.stringify({ regions: ['hive', 'attic'] })).regions, ['hive'])
})

test('every region has three kinds or more from the first wave', () => {
  for (const room of worldKinds) {
    const kinds = crowdKinds.filter((kind) =>
      tuning.enemies[kind].fromWave === 1 && (tuning.enemies[kind].worlds as string[]).includes(room))
    assert.ok(kinds.length >= 3, room)
  }
})

test('in a first region that is not the drift, hunters come one at a time', () => {
  for (const [route, most] of [['rim', 1], ['drift', 2]] as const) {
    const world = new World(seeded(1))
    world.route = [route]
    const kind = route === 'rim' ? 'flanker' : 'stalker'
    let seen = 0
    for (let i = 0; i < 40; i++) {
      world.enemies.count = 0
      world.waves['spawnPack'](world, kind, 0)
      seen = Math.max(seen, world.enemies.count)
    }
    assert.equal(seen, most)
  }
})
