import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Bullet } from './arsenal.ts'
import { Flight } from './flight.ts'
import { characterKinds } from './lobby.ts'
import { type ComboKind, comboKinds, formCombos } from './combos.ts'
import { newSave, payRewind } from './save.ts'
import { tuning } from './tuning.ts'
import { type TwistKind, twistKinds } from './twists.ts'
import { type WeaponKind, weaponKinds } from './arsenal.ts'
import type { World } from './world.ts'

const FRAME = 1 / 60

/**
 * Swings from side to side with a rest now and then, until it is lost. With `seed` it first can't be lost: it beats
 * five bosses, steals one power after another, flies loops and plays on a while with them. What the twists did goes into `met`.
 */
function fly(flight: Flight, seed = 0, met = new Set<string>()) {
  // Through the flight, so that the replay gets the same.
  if (seed) flight.do((world) => (world['die'] = () => {}))
  let safe = seed > 0
  let after = 0
  for (let frame = 0; !flight.world.death; frame++) {
    const { world } = flight
    const { boss, borders, twists } = world
    if (safe) {
      if (boss) flight.do((world) => world.boss && world.damage(world.boss, Infinity))
      if (frame % 100 === 0) {
        flight.do((world) => {
          const captain = world.enemies.find((enemy) => enemy.captain)
          if (captain) world.damage(captain, Infinity)
          world.charge = 1
        })
      }
      const unseen = twistKinds.find((kind) => !met.has(kind))
      if (unseen && frame % 400 === 0) {
        flight.do((world) => {
          const captain = world.addEnemy('shard', world.player.x + 3, world.player.z - 3, 0)
          world.promote(captain, unseen)
          world.damage(captain, Infinity)
        })
      }
      // Near enough to the hole for the guns to grow.
      if (frame % 600 > 540) flight.do((world) => (world.horizonZ = world.player.z + 1))
      // Something for the ram to fly into, and something on the ice.
      if (world.ramming && frame % 50 === 0) {
        flight.do((world) => world.addEnemy('shard', world.player.x, world.player.z - 0.3, 0))
      }
      if (twists.has('coldTrail') && world.trail.length > 8 && frame % 150 === 0) {
        flight.do((world) => {
          const at = world.trail[world.trail.length - 8]
          world.addEnemy('shard', at.x, at.z, 0)
        })
      }
      if (borders.length === 5) after++
      if (after > 1500 || frame > 20_000) {
        safe = false
        flight.do((world) => Reflect.deleteProperty(world, 'die'))
      }
    }
    // Through any gate while it can't be lost, or they would be left to luck.
    const gate = safe ? world.gate : null
    const circling = safe && !gate && frame % 500 < 80
    const resting = !circling && !gate && frame % 200 > 150
    const turn = (frame / 60) * Math.PI * 2
    if (circling) flight.do((world) => world.drag(Math.cos(turn) * 0.08, Math.sin(turn) * 0.08))
    else if (gate) {
      const [x, z] = [gate.x - world.player.x, gate.z - world.player.z]
      const step = 0.06 / Math.max(0.06, Math.hypot(x, z))
      flight.do((world) => world.drag(x * step, z * step))
    } else if (!resting) flight.do((world) => world.drag(Math.sin(frame / 25) * 0.05, -0.04))
    if (frame % 90 === 0) {
      const { count } = world.shots
      flight.do((world) => world.stopTime())
      if (twists.has('turncoat') && world.shots.count < count) met.add('turncoat')
    }
    flight.do((world) => world.update(FRAME))
    const saw = (type: string) => world.events.some((event) => event.type === type)
    const shot = (test: (bullet: Bullet) => boolean) => world.bullets.items.slice(0, world.bullets.count).some(test)
    const worked: Partial<Record<TwistKind, boolean>> = {
      mutiny: world.allies.count > 0,
      pup: world.pup !== null && world.pup.rest > 0,
      lastWord: resting && world['lastWord'] > 0 && world.bullets.count > 0,
      closeShave: world.shave < 1,
      heldBreath: shot((bullet) => !bullet.back && bullet.power > 1),
      lasso: saw('lasso'),
      boomerang: shot((bullet) => bullet.back),
      tailgater: saw('close'),
      moon: world.moon !== null && world.moon.rest > 0,
      bait: saw('bait'),
      ram: world.ramming && saw('kill'),
      looseCannon: world.aim !== 0,
      coldTrail: world.enemies.items.slice(0, world.enemies.count).some((enemy) => enemy.frozen > 0),
    }
    for (const kind of world.twists) if (worked[kind]) met.add(kind)
    for (const type of ['heat', 'gate', 'prize', 'burst', 'revenge']) if (saw(type)) met.add(type)
    for (const event of world.events) if (event.type === 'evolve') met.add(`${event.part} ${event.level}`)
    world.events.length = 0
  }
}

/** Both halves of each, through the flight, so that the replay gets them too. */
function fuse(flight: Flight, kinds: ComboKind[]) {
  flight.do((world) => {
    for (const half of kinds.flatMap((kind) => tuning.combos[kind].halves)) {
      if ((weaponKinds as string[]).includes(half)) world.arm(half as WeaponKind)
      else world.twists.add(half as TwistKind)
    }
    formCombos(world)
  })
}

const stateOf = (world: World) => {
  const { route, fork, player, horizonZ, travel, score, death, wreckTaken, enemies, shots, bullets, pickups } = world
  const { rival, gate, gateDue, rush, obstacles, arsenal, allies, pup, shave, twists, heat, bestHeat, rested, aim, trail, moon, combos, meals, eaten, sinceMutiny } = world
  const { blades, guns, misses, boldCells } = world
  return structuredClone({
    route, fork, player, horizonZ, travel, score, death, wreckTaken, levels: arsenal.levels, pup, shave, twists, heat,
    bestHeat, rested, aim, trail, moon, rival, gate, gateDue, rush, combos, meals, eaten, sinceMutiny, blades, guns, misses, boldCells,
    bodies: [enemies, shots, pickups, obstacles, allies].map((pool) => pool.items.slice(0, pool.count)),
    bullets: bullets.count,
  })
}

const grown = ['blades 1', 'blades 2', 'guns 1', 'guns 2']

test('the replay ends exactly as the run did, and starts no further back than it should', () => {
  let long = 0
  const met = new Set<string>()
  let forked = 0
  for (let seed = 1; seed <= 40; seed++) {
    const save = newSave()
    const rival = { kind: seed % 2 ? 'shard' as const : 'spear' as const, wins: 2, twist: 'pup' as const }
    Object.assign(save, { wreck: { z: -12, character: 'nova', weapon: 'ice' }, rival, won: [...characterKinds] })
    const flight = new Flight(save, seed)
    fly(flight, seed % 4 ? 0 : seed, met)
    if (flight.world.route.length === 6) forked++
    const { seconds, pace } = tuning.replay
    const left = flight.world.stride - flight.past.stride
    assert.ok(left <= seconds * pace)
    if (left > seconds * pace - 1) long++
    let frames = 0
    for (; flight.replaying; frames++) flight.play(FRAME)
    assert.ok(frames * FRAME <= seconds + 0.1, `${frames} frames`)
    assert.deepEqual(stateOf(flight.past), stateOf(flight.world))
  }
  assert.ok(long > 5, `only ${long} long runs`)
  assert.ok(forked > 5, `only ${forked} runs took every fork`)
  assert.deepEqual([...met].sort(), [...twistKinds, ...grown, 'heat', 'gate', 'prize', 'burst', 'revenge'].sort())
})

test('the replay of runs with combos ends exactly as the run did', () => {
  const made = new Set<string>()
  for (let seed = 1; seed <= 8; seed++) {
    const save = newSave()
    save.won = [...characterKinds]
    const flight = new Flight(save, seed)
    // Two or three at once, and every one in some run.
    fuse(flight, [comboKinds[seed - 1], comboKinds[seed % comboKinds.length], comboKinds[(seed + 2) % comboKinds.length]])
    // Before a stolen power undoes it.
    flight.world.combos.forEach((kind) => made.add(kind))
    fly(flight, seed % 2 ? seed : 0)
    while (flight.replaying) flight.play(FRAME)
    assert.deepEqual(stateOf(flight.past), stateOf(flight.world))
  }
  assert.equal(made.size, comboKinds.length)
})

test('a replay costs nothing, and a rewind goes on from its end', () => {
  const save = { ...newSave(), coins: 300 }
  const flight = new Flight(save, 3)
  fly(flight)
  const { coins } = save
  flight.play(1)
  assert.equal(save.coins, coins)
  assert.ok(payRewind(save, flight.world))
  flight.revive()
  assert.equal(save.coins, coins - tuning.revive.price)
  assert.equal(flight.world.death, null)
  fly(flight)
  while (flight.replaying) flight.play(FRAME)
  assert.deepEqual(stateOf(flight.past), stateOf(flight.world))
  assert.equal(payRewind(save, flight.world), false)
})
