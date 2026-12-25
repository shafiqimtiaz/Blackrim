import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crowdKinds, isBoss } from './enemies.ts'
import { Lobby } from './lobby.ts'
import { seeded } from './random.ts'
import { newSave, noteKiller, read, type Rival } from './save.ts'
import { tuning } from './tuning.ts'
import { type GameEvent, World } from './world.ts'

const FRAME = 1 / 30

/** Flies up the screen, swinging from side to side, calling `look` after every frame. */
function fly(world: World, to: number, look = () => {}) {
  for (let frame = 0; world.player.z > to && !world.death; frame++) {
    world.drag(Math.sin(frame / 12) * 0.08, -4 * FRAME)
    world.update(FRAME)
    look()
  }
}

/** A run with no lines, so nothing comes in but the rival and bosses. It can't be lost. */
function empty(rival: Rival | null = null) {
  const world = new World(seeded(1))
  world['die'] = () => {}
  world.rival = rival
  world.waves.lineZ = -1e9
  world.gateDue = 1e9
  return world
}

const marked = (world: World) => world.enemies.find((enemy) => enemy.bounty > 0)
const of = <T extends GameEvent['type']>(world: World, type: T) =>
  world.events.filter((event) => event.type === type) as Extract<GameEvent, { type: T }>[]

test('a broken or old save loads with no rival, or a sound one', () => {
  assert.equal(read('{"coins":3}').rival, null)
  const rival = (value: unknown) => read(JSON.stringify({ rival: value })).rival
  assert.equal(rival({ kind: 'bagpipe', wins: 2, twist: null }), null)
  assert.equal(rival('shard'), null)
  assert.deepEqual(rival({ kind: 'maul', twist: 'nonsense' }), { kind: 'maul', wins: 1, twist: null })
  assert.deepEqual(rival({ kind: 'ram', wins: 7, twist: 'pup' }), { kind: 'ram', wins: 7, twist: 'pup' })
})

test('the same kind again has won once more, another starts over, and the held power goes along', () => {
  const save = newSave()
  const world = new World()
  noteKiller(save, 'dart', world)
  noteKiller(save, 'dart', world)
  assert.deepEqual(save.rival, { kind: 'dart', wins: 2, twist: null })
  world.gain('pup')
  noteKiller(save, 'maul', world)
  assert.deepEqual(save.rival, { kind: 'maul', wins: 1, twist: 'pup' })
})

test('a death by a crash or a shot knows its killer, the hole does not', () => {
  const by = (setup: (world: World) => void) => {
    const world = new World(seeded(1))
    world.waves.lineZ = -1e9
    setup(world)
    fly(world, -0.2)
    return of(world, 'death')[0].by
  }
  assert.equal(by((world) => world.addEnemy('ram', 0, -0.1, 0)), 'ram')
  assert.equal(by((world) => world.shoot({ x: 0, z: -0.1, kind: 'eye' }, 0, 0)), 'eye')
  assert.equal(by((world) => (world.horizonZ = 0)), null)
})

test('it comes back crowned, with more hits and a bigger bounty by its wins, and a power', () => {
  const [least, most] = tuning.rival.after
  for (const [wins, hits, bounty] of [[1, 1.5, 15], [2, 2, 25], [3, 2.5, 35], [9, 2.5, 35]]) {
    const world = empty({ kind: 'monolith', wins, twist: 'pup' })
    fly(world, -least + 0.5)
    assert.equal(marked(world), undefined)
    fly(world, -most - 0.2)
    const enemy = marked(world)!
    assert.deepEqual([enemy.kind, enemy.captain, enemy.loot, enemy.bounty, enemy.coins], ['monolith', true, 'pup', bounty, bounty])
    assert.equal(enemy.fullHits, tuning.enemies.monolith.hits * hits)
  }
})

test('the hole swallowing it is no revenge, breaking it is and pays', () => {
  const world = empty({ kind: 'courier', wins: 1, twist: 'pup' })
  fly(world, -tuning.rival.after[1] - 0.2)
  const enemy = marked(world)!
  enemy.z = world.rimZ + 1
  world.events.length = 0
  fly(world, world.player.z - 0.3)
  assert.equal(marked(world), undefined)
  assert.equal(of(world, 'revenge').length, 0)

  const again = world.addEnemy('courier', 3, world.player.z - 3, 0)
  world.promote(again, 'pup')
  again.bounty = again.coins = 15
  world.damage(again, Infinity)
  assert.equal(of(world, 'revenge')[0].coins, 15)
  assert.ok(world.twists.has('pup'))
  assert.equal(world.pickups.items.slice(0, world.pickups.count).filter(({ kind }) => kind === 'coin').length, 15)
})

test('a boss that got you is the first of the next run, tougher and with a bounty', () => {
  const world = empty({ kind: 'metronome', wins: 2, twist: null })
  fly(world, -tuning.region.bossAfter - tuning.boss.arrivesAfterTravel - 2)
  const boss = world.boss!
  assert.equal(boss.kind, 'metronome')
  assert.equal(boss.fullHits, tuning.boss.hits[0] * tuning.rival.bossHits)
  assert.deepEqual([boss.bounty, boss.coins], [25, tuning.boss.coins + 25])
})

test('over 200 runs a crowd rival comes exactly once, and never with a boss', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const save = newSave()
    save.rival = { kind: crowdKinds[seed % crowdKinds.length], wins: 1 + (seed % 3), twist: null }
    const random = seeded(seed)
    const world = new World(random, new Lobby(save, random))
    world['die'] = () => {}
    let came = 0
    let here = false
    // Past where the first boss is called.
    fly(world, -50, () => {
      const rival = marked(world)
      if (rival && !here) {
        came++
        assert.ok(!world.boss && !world.waves.coming && !isBoss(rival.kind), `seed ${seed}`)
      }
      here = !!rival
      world.events.length = 0
    })
    assert.equal(came, 1, `seed ${seed}`)
  }
})
