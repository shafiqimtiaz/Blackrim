import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dares, Tally } from './dares.ts'
import { characterKinds, type CharacterKind } from './lobby.ts'
import { newSave, read } from './save.ts'
import { twistKinds } from './twists.ts'
import { type GameEvent, World } from './world.ts'

const FRAME = 1 / 60

/** A run under way, its tally and a save that has only the Needle. */
function run() {
  const world = new World(() => 0.5)
  world.started = true
  const save = newSave()
  const tally = new Tally()
  const won: CharacterKind[] = []
  const see = (events: GameEvent[] = [], seconds = FRAME) => won.push(...tally.update(save, world, events, seconds))
  return { world, save, tally, won, see }
}

const times = (count: number, event: GameEvent) => Array<GameEvent>(count).fill(event)
const at = { x: 0, z: 0 }
const kill = (kind: 'shard' | 'maul'): GameEvent => ({ type: 'kill', ...at, kind, points: 1, chain: 0 })

test('every ship but the Needle has a dare', () => {
  assert.deepEqual(Object.keys(dares).sort(), characterKinds.filter((kind) => kind !== 'needle').sort())
})

/** Each dare that events alone meet: what falls one short, and what then does it. */
const byEvents: [CharacterKind, GameEvent[], GameEvent[]][] = [
  ['halo', times(11, { type: 'close', ...at, points: 10 }), [{ type: 'close', ...at, points: 10 }]],
  ['pulsar', [], [{ type: 'prize' }]],
  ['fantail', times(3, { type: 'wave', wave: 3, bonus: 0 }), [{ type: 'wave', wave: 4, bonus: 0 }]],
  ['scythe', [{ type: 'breath', ...at, count: 7, points: 0 }, { type: 'breath', ...at, count: 7, points: 0 }], [{ type: 'breath', ...at, count: 8, points: 0 }]],
  ['nova', [{ type: 'death', cause: 'enemy' }], [{ type: 'death', cause: 'hole' }]],
  ['seeker', times(2, { type: 'rout' }), [{ type: 'rout' }]],
  ['corsair', times(39, { type: 'coin' }), [{ type: 'coin' }]],
  ['breaker', [...times(4, { type: 'knock', ...at, rock: true }), ...times(9, { type: 'knock', ...at })], [{ type: 'knock', ...at, rock: true }]],
  ['mortar', times(2, { type: 'stop' }), [{ type: 'stop' }]],
  ['graviton', [kill('maul'), kill('shard'), kill('shard')], [kill('maul')]],
]

test('each dare is met by the last thing it asks for, and won once', () => {
  for (const [kind, short, last] of byEvents) {
    const { save, won, see } = run()
    see(short)
    assert.ok(!won.includes(kind), `${kind} too soon`)
    see(last)
    see(last)
    assert.equal(won.filter((ship) => ship === kind).length, 1, kind)
    assert.equal(save.won.filter((ship) => ship === kind).length, 1, kind)
  }
})

test('a coin picked up ends the way to the Fantail', () => {
  const { won, see, tally } = run()
  const wave: GameEvent = { type: 'wave', wave: 1, bonus: 0 }
  see([wave, wave])
  see([{ type: 'coin' }])
  see([wave, wave, wave])
  assert.ok(!won.includes('fantail'))
  assert.equal(tally.best.fantail, 2)
})

test('a boss beaten behind a shield is no Trident', () => {
  const { world, won, see } = run()
  world.shield = true
  see([kill('maul')])
  assert.ok(!won.includes('trident'))
  world.shield = false
  see([kill('maul')])
  assert.ok(won.includes('trident'))
})

test('the Frostbite wants five still seconds at a stretch', () => {
  const { world, won, see, tally } = run()
  see([], 3)
  world.velocity = { x: 0.1, z: 0 }
  see([], 1)
  world.velocity = { x: 0, z: 0 }
  see([], 4)
  assert.ok(!won.includes('frost'))
  assert.equal(tally.best.frost, 4)
  see([], 1.1)
  assert.ok(won.includes('frost'))
})

test('time does not count in the start area, at a pick, stopped or lost', () => {
  for (const change of [
    (world: World) => (world.lobby = {} as World['lobby']),
    (world: World) => (world.choice = ['pup']),
    (world: World) => (world.stopTravel = 1),
    (world: World) => (world.death = 'enemy'),
    (world: World) => (world.started = false),
  ]) {
    const { world, won, see } = run()
    change(world)
    see([], 10)
    assert.deepEqual(won, [])
  }
})

test('the Lance wants five seconds at x5 at a stretch', () => {
  const { world, won, see } = run()
  world.velocity = { x: 1, z: 0 }
  world.horizonZ = 1
  see([], 4)
  world.horizonZ = 3
  see([], 1)
  world.horizonZ = 1
  see([], 4)
  assert.ok(!won.includes('lance'))
  see([], 1.1)
  assert.ok(won.includes('lance'))
})

test('the Tether wants three cells back in one go', () => {
  const { world, won, see } = run()
  const fly = (z: number) => {
    world.velocity = { x: 0, z: z - world.player.z }
    world.player.z = z
    see()
  }
  const rest = () => {
    world.velocity = { x: 0, z: 0 }
    see()
  }
  fly(-5)
  fly(-3)
  rest()
  fly(-1)
  assert.ok(!won.includes('tether'))
  // Forward again, and it counts from there.
  fly(-6)
  fly(-3.1)
  assert.ok(!won.includes('tether'))
  fly(-3)
  assert.ok(won.includes('tether'))
})

test('the Caliper wants the old weapon, not just a pass', () => {
  for (const [x, taken] of [[3, false], [0, true]] as const) {
    const { world, won, see } = run()
    world.waves.update = () => {}
    world.wreck = { z: -4, character: 'needle', weapon: 'ice' }
    world.player.x = 0
    for (let i = 0; i < 200; i++) {
      // The wreck comes up on the line flown, then the ship keeps to it or gets well aside.
      if (i === 5) world.player.x = x
      world.drag(0, -0.05)
      world.update(FRAME)
      see(world.events.splice(0))
    }
    assert.equal(won.includes('caliper'), taken)
  }
})

test('five twists at once win the Helix', () => {
  const { world, won, see } = run()
  twistKinds.slice(0, 4).forEach((twist) => world.twists.add(twist))
  see()
  assert.ok(!won.includes('helix'))
  world.twists.add(twistKinds[4])
  see()
  assert.ok(won.includes('helix'))
})

test('the results name the ship won, else the locked one come nearest to', () => {
  const { save, tally, see } = run()
  see([{ type: 'stop' }, { type: 'stop' }, { type: 'rout' }])
  assert.equal(tally.nearest(save), 'mortar')
  save.won.push('mortar')
  assert.equal(tally.nearest(save), 'seeker')
  see([{ type: 'prize' }])
  assert.equal(tally.nearest(save), 'pulsar')
  save.won = [...characterKinds]
  assert.equal(new Tally().nearest(save), undefined)
})

test('old saves keep the ships they had runs left with, and the one last flown', () => {
  const won = (stored: object) => read(JSON.stringify(stored)).won.sort()
  assert.deepEqual(won({}), ['needle'])
  assert.deepEqual(won({ character: 'lance', runs: { halo: 2, frost: 0 } }), ['halo', 'lance', 'needle'])
  // Names from older builds, two of them for one ship, and names nobody knows.
  assert.deepEqual(won({ character: 'kettle', runs: { dart: 1, magnet: 3, mortar: 1, gone: 2, toString: 1 } }),
    ['mortar', 'needle', 'seeker'])
  assert.deepEqual(won({ won: ['halo', 'halo', 'top', 'gone'], character: 'halo' }), ['halo', 'needle'])
  const save = read(JSON.stringify({ coins: 12, best: 9, runs: { halo: 1 }, goals: [{}], wreck: null, captainHints: 2 }))
  assert.deepEqual([save.coins, save.best, save.captainHints], [12, 9, 2])
  assert.ok(!('runs' in save) && !('goals' in save))
  assert.deepEqual(read(JSON.stringify(save)).won, save.won)
})
