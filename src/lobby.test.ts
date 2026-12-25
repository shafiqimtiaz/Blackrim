import assert from 'node:assert/strict'
import { test } from 'node:test'
import { characterKinds, Lobby } from './lobby.ts'
import { collectCoin, logRun, newSave, payRewind, read, record, rewindRefusal, type Run, runLines, type Save } from './save.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

const FRAME = 1 / 60

function inLobby(changes: Partial<Save> = {}) {
  const save = { ...newSave(), ...changes }
  return { save, world: new World(() => 0, new Lobby(save, () => 0)) }
}

function drive(world: World, x: number, z: number, seconds = 1) {
  for (let i = 0; i < seconds / FRAME; i++) {
    world.drag(x * FRAME, z * FRAME)
    world.update(FRAME)
  }
}

const characterPads = (world: World) =>
  characterKinds.map((kind) => world.lobby!.pads.find((pad) => pad.kind === kind)!)

test('each ship has a pad of its own in rows behind the others, all within reach', () => {
  const { world } = inLobby({ won: [...characterKinds] })
  const pads = characterPads(world)
  assert.equal(new Set(pads).size, characterKinds.length)
  const { characterSpacing, characterZ, reachX } = tuning.lobby
  for (const [i, a] of pads.entries()) {
    assert.ok(a.z >= characterZ && Math.abs(a.x) <= reachX)
    for (const b of pads.slice(i + 1)) {
      assert.ok(Math.abs(a.x - b.x) > characterSpacing - 0.01 || Math.abs(a.z - b.z) > 0.6)
    }
  }
  const last = pads[pads.length - 1]
  Object.assign(world.player, { x: last.x, z: last.z - 0.2 })
  drive(world, 0, 1)
  assert.ok(world.player.z >= last.z)
})

test('flying back onto a ship picks it, and heading for the line passes through the rows', () => {
  const { world } = inLobby({ won: [...characterKinds] })
  const [, second] = characterPads(world)
  Object.assign(world.player, { x: second.x, z: second.z - 1 })
  drive(world, 0, 1, 2.2)
  assert.equal(world.character, characterKinds[1 + tuning.lobby.perRow])
  Object.assign(world.player, { x: second.x, z: second.z + 0.7 })
  const before = world.character
  drive(world, 0, -1.5, 5)
  assert.equal(world.character, before)
  assert.equal(world.lobby, null)
})

test('the hard pad stays locked until the best score is high enough, then switches hard mode', () => {
  const press = (world: World) => {
    const pad = world.lobby!.pads.find((pad) => pad.kind === 'hard')!
    Object.assign(world.player, { x: pad.x, z: pad.z + 0.7 })
    drive(world, 0, -0.6)
  }
  const locked = inLobby({ best: tuning.hard.atBest - 1 })
  press(locked.world)
  assert.equal(locked.save.hard, false)
  assert.ok(locked.world.events.some((event) => event.type === 'hard' && event.locked))

  const open = inLobby({ best: tuning.hard.atBest })
  press(open.world)
  assert.equal(open.save.hard, true)
  drive(open.world, 0, -2)
  assert.equal(open.world.lobby, null)
  assert.ok(open.world.hard)
})

test('hard runs keep their own best and pay double coins', () => {
  const save = { ...newSave(), best: 500 }
  assert.ok(record(save, 200, true))
  assert.deepEqual([save.best, save.bestHard], [500, 200])
  assert.ok(!record(save, 400, false))
  assert.ok(record(save, 600, false))
  assert.deepEqual([save.best, save.bestHard], [600, 200])
  collectCoin(save, false)
  collectCoin(save, true)
  assert.equal(save.coins, 1 + tuning.hard.coins)
})

test('a lost run can be rewound once, for those who can pay', () => {
  const { price } = tuning.revive
  const save = { ...newSave(), coins: price - 1 }
  const world = new World()
  world.death = 'enemy'
  assert.ok(rewindRefusal(save, world))
  assert.equal(payRewind(save, world), false)

  save.coins = price * 3
  assert.ok(payRewind(save, world))
  world.revive()
  assert.equal(world.death, null)
  assert.equal(save.coins, price * 2)
  world.death = 'hole'
  assert.equal(payRewind(save, world), false)
  assert.equal(save.coins, price * 2)
})

test('a save from an earlier build keeps what it had and gains the new fields', () => {
  const save = read(JSON.stringify({ coins: 40, best: 12_000, muted: true, character: 'needle', runs: {}, giftAt: 5 }))
  assert.deepEqual([save.coins, save.best, save.muted], [40, 12_000, true])
  assert.deepEqual([save.hard, save.bestHard, save.stopHints], [false, 0, 0])
})

test('a ship that no longer exists gives way to the starter instead of breaking the start area', () => {
  const save = read(JSON.stringify({ character: 'gone', won: ['gone', 'halo'] }))
  assert.equal(save.character, 'needle')
  assert.deepEqual(save.won, ['needle', 'halo'])
  assert.equal(new Lobby(save).pads.count, new Lobby(newSave()).pads.count)
})

test('ships won stand in front, and flying onto one not yet won changes nothing', () => {
  const { world } = inLobby({ won: ['needle', 'graviton'] })
  const [needle, ...rest] = characterPads(world)
  const graviton = rest.at(-1)!
  assert.equal(graviton.z, needle.z)
  const locked = rest[0]
  Object.assign(world.player, { x: locked.x, z: locked.z - 0.7 })
  drive(world, 0, 0.7)
  assert.equal(world.character, 'needle')
  Object.assign(world.player, { x: graviton.x, z: graviton.z - 0.7 })
  drive(world, 0, 0.7)
  assert.equal(world.character, 'graviton')
  assert.ok(!world.events.some((event) => event.type === 'character' && event.character === locked.kind))
})

test('the run log keeps the last runs only, reads as plain lines, and old saves start an empty one', () => {
  const save = read('{"coins":5,"best":90}')
  assert.deepEqual([save.coins, save.best, save.log], [5, 90, []])
  const run: Run = { at: 74.4, region: 'drift', cause: 'enemy', score: 1234, again: null }
  for (let score = 0; score <= tuning.runLog.kept; score++) logRun(save, { ...run, score })
  assert.deepEqual([save.log.length, save.log[0].score], [tuning.runLog.kept, 1])
  assert.deepEqual(read(JSON.stringify(save)).log, save.log)
  assert.equal(runLines([run, { ...run, cause: 'hole', again: 2.26 }]),
    '74 s, drift, enemy, score 1234, again -\n74 s, drift, hole, score 1234, again 2.3 s')
})
