import assert from 'node:assert/strict'
import { test } from 'node:test'
import { logRun, read, type Run, runLines } from './save.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

const FRAME = 1 / 60

/** A run under way with nothing in it, where nothing new comes. */
function running() {
  const world = new World(() => 0.5)
  world.waves.lineZ = -1e9
  world.safeTravel = Infinity
  return world
}

function move(world: World, seconds = 0.2) {
  for (let t = 0; t < seconds; t += FRAME) {
    world.drag(0, -0.02)
    world.update(FRAME)
  }
}

function wait(world: World, seconds: number) {
  for (let frame = 0; frame < Math.round(seconds / FRAME); frame++) world.update(FRAME)
}

const kill = (world: World, count: number) => {
  for (let i = 0; i < count; i++) {
    world.damage(world.addEnemy('shard', world.player.x + 3, world.player.z - 3, 0), Infinity)
  }
}

const breaths = (world: World) => world.events.filter((event) => event.type === 'breath')
const square = (count: number) => Math.round(Math.min(count, tuning.breath.most) ** 2 * tuning.breath.pays)

test('a breath lives through a short lift and not a long one, and pays once', () => {
  const world = running()
  move(world)
  kill(world, 2)
  wait(world, 0.3)
  move(world)
  kill(world, 1)
  assert.equal(world.breath, 3)
  const before = world.score
  wait(world, 0.5)
  assert.deepEqual(breaths(world).map(({ count, points }) => [count, points]), [[3, square(3)]])
  assert.equal(world.score, before + square(3))
  wait(world, 2)
  move(world)
  wait(world, 2)
  assert.equal(breaths(world).length, 1)
  assert.equal(world.bestBreath, 3)
})

test('fewer than three pay nothing, and a long breath pays no more than the cap', () => {
  const world = running()
  move(world)
  kill(world, 2)
  wait(world, 0.5)
  assert.equal(breaths(world).length, 0)
  move(world)
  kill(world, tuning.breath.most + 5)
  wait(world, 0.5)
  assert.equal(breaths(world)[0].points, square(tuning.breath.most))
  assert.equal(world.bestBreath, tuning.breath.most + 5)
})

test('near misses count, and the multiplier counts for the pay', () => {
  const world = running()
  move(world)
  for (let i = 0; i < 3; i++) world['nearMiss'](world.player)
  world.horizonZ = world.player.z + 1
  const before = world.score
  world['endBreath']()
  assert.equal(world.multiplier, 5)
  assert.equal(world.score, before + square(3) * 5)
})

test('kills climb within a breath and start over with the next, and one let out counts no more', () => {
  const world = running()
  const chains = () => world.events.flatMap((event) => (event.type === 'kill' ? [event.chain] : []))
  move(world)
  kill(world, 2)
  wait(world, 0.5)
  kill(world, 1)
  assert.equal(world.breath, 0)
  move(world)
  kill(world, 2)
  assert.deepEqual(chains(), [0, 1, 0, 0, 1])
})

test('a pick holds the breath, and leaves time to put the finger down again', () => {
  const world = running()
  move(world)
  kill(world, 3)
  world.choice = ['pup']
  wait(world, 2)
  world.choose(0)
  wait(world, 0.3)
  assert.equal(world.breath, 3)
  wait(world, 0.2)
  assert.equal(breaths(world)[0].count, 3)
})

test('a full stop holds the breath, and death lets it out', () => {
  const world = running()
  move(world)
  kill(world, 2)
  world.charge = 1
  world.stopTime()
  wait(world, 3)
  assert.equal(world.breath, 2)
  move(world, 2)
  kill(world, 1)
  world['die']('enemy')
  assert.equal(breaths(world)[0].count, 3)
  assert.ok(world.events.findIndex((event) => event.type === 'breath') < world.events.findIndex((event) => event.type === 'death'))
  // Three shards at a point each, and the breath.
  assert.equal(world.score, 3 + square(3))
})

test('the run log keeps the last runs only, reads as plain lines, and old saves start an empty one', () => {
  const save = read('{"coins":5,"best":90}')
  assert.deepEqual([save.coins, save.best, save.log], [5, 90, []])
  const run: Run = { at: 74.4, region: 'drift', cause: 'enemy', picks: 1, score: 1234, again: null }
  for (let score = 0; score <= tuning.runLog.kept; score++) logRun(save, { ...run, score })
  assert.deepEqual([save.log.length, save.log[0].score], [tuning.runLog.kept, 1])
  assert.deepEqual(read(JSON.stringify(save)).log, save.log)
  assert.equal(runLines([run, { ...run, cause: 'hole', again: 2.26 }]),
    '74 s, drift, enemy, picks 1, score 1234, again -\n74 s, drift, hole, picks 1, score 1234, again 2.3 s')
})
