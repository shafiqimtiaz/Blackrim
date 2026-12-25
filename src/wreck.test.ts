import assert from 'node:assert/strict'
import { test } from 'node:test'
import { weaponKinds } from './arsenal.ts'
import { Lobby } from './lobby.ts'
import { leaveWreck, newSave, read } from './save.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

const FRAME = 1 / 60

/** Flies up the screen until the player has got that far. */
function fly(world: World, to: number) {
  while (world.player.z > to) {
    world.drag(0, -4 * FRAME)
    world.update(FRAME)
  }
}

/** With `random` at 1 the wreck lies well off the player's line, so flying straight misses it. */
function withWreck(z: number, random = 0.5) {
  const world = new World(() => random)
  world['openPick'] = () => {}
  world.waves.update = () => {}
  world.wreck = { z, character: 'lance', weapon: 'rocket' }
  return world
}

const passes = (world: World) => world.events.filter((event) => event.type === 'passed').length
const wrecks = (world: World) =>
  world.pickups.items.slice(0, world.pickups.count).filter(({ kind }) => kind === 'wreck')

test('a save from before wrecks loads, and unknown ships and weapons do no harm', () => {
  assert.equal(read('{"coins":3}').wreck, null)
  const wreck = (character: string, weapon: string) => read(JSON.stringify({ wreck: { z: -9, character, weapon } })).wreck
  assert.equal(wreck('dart', 'ice')!.character, 'seeker')
  assert.equal(wreck('zeppelin', 'ice')!.character, 'needle')
  assert.equal(wreck('needle', 'bagpipe'), null)
})

test('a death leaves a weapon the ship carried, and a second death replaces the wreck', () => {
  const save = newSave()
  const world = new World()
  world['openPick'] = () => {}
  leaveWreck(save, world, () => 0)
  assert.equal(save.wreck!.weapon, weaponKinds[0])
  world.arm('ice')
  world.player.z = -30
  leaveWreck(save, world, () => 0.9)
  assert.deepEqual(save.wreck, { z: -30, character: 'needle', weapon: 'ice' })
})

test('the run takes the wreck over at the line, and leaves the save alone', () => {
  const save = { ...newSave(), wreck: { z: 0, character: 'needle' as const, weapon: 'ice' as const } }
  const world = new World(() => 0.5, new Lobby(save, () => 0.5))
  world['openPick'] = () => {}
  world.waves.update = () => {}
  fly(world, world.waves.lineZ - 0.2)
  const [wreck] = wrecks(world)
  assert.ok(wreck.z < world.player.z - 1)
  assert.equal(save.wreck.z, 0)
})

test('the wreck appears once, ahead and not before its distance', () => {
  const z = -12
  const world = withWreck(z, 1)
  fly(world, z + tuning.waves.spawnAhead + 0.1)
  assert.equal(wrecks(world).length, 0)
  fly(world, z + tuning.waves.spawnAhead - 0.1)
  assert.equal(wrecks(world).length, 1)
  assert.equal(wrecks(world)[0].z, z)
  // Passed, still in sight, and no second one.
  fly(world, z - 1)
  assert.equal(wrecks(world).length, 1)
})

test('flying past pays once, without the weapon', () => {
  const world = withWreck(-8, 1)
  fly(world, -7)
  assert.equal(passes(world), 0)
  fly(world, -12)
  assert.equal(passes(world), 1)
  assert.equal(world.arsenal.levels.rocket, 0)
})

test('reaching it gives its weapon and counts as passing, once', () => {
  const world = withWreck(-8)
  fly(world, -12)
  assert.equal(world.arsenal.levels.rocket, 1)
  assert.equal(passes(world), 1)
  assert.equal(wrecks(world).length, 0)
})

test('a full ship gets coins from it', () => {
  const world = withWreck(-8)
  for (const weapon of weaponKinds.slice(0, tuning.arms.kinds)) world.arm(weapon)
  fly(world, -12)
  assert.equal(world.arsenal.levels.rocket, 0)
  assert.equal(world.events.filter((event) => event.type === 'coin').length, tuning.arms.coins)
})

test('a carrier pair and a wreck do not take each other away', () => {
  for (const taken of ['weapon', 'wreck'] as const) {
    const world = withWreck(-8)
    world.drop('weapon', { x: -tuning.arms.apart, z: -3 }, 0, 'twin')
    world.drop('weapon', { x: tuning.arms.apart, z: -3 }, 0, 'ice')
    world.drop('wreck', { x: 0, z: -3 }, 0, 'rocket')
    const target = world.pickups.items[taken === 'weapon' ? 0 : 2]
    Object.assign(world.player, { x: target.x, z: target.z })
    world.wreck = null
    // Too short a move to draw the others in.
    world.drag(0, -0.001)
    world.update(FRAME)
    const left = world.pickups.items.slice(0, world.pickups.count).map(({ weapon }) => weapon)
    assert.deepEqual(left.sort(), taken === 'weapon' ? ['rocket'] : ['ice', 'twin'])
  }
})
