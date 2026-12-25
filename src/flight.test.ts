import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Flight } from './flight.ts'
import { newSave, payRewind } from './save.ts'
import { tuning } from './tuning.ts'
import { twistKinds } from './twists.ts'
import type { World } from './world.ts'

const FRAME = 1 / 60

/**
 * Swings from side to side with a rest now and then, until it is lost. With `seed` it first can't be lost: it beats
 * five bosses, takes a twist after each and plays on a while with all of them. What the twists did goes into `met`.
 */
function fly(flight: Flight, seed = 0, met = new Set<string>()) {
  // Through the flight, so that the replay gets the same.
  if (seed) flight.do((world) => (world['die'] = () => {}))
  let safe = seed > 0
  let after = 0
  for (let frame = 0; !flight.world.death; frame++) {
    const { world } = flight
    const { boss, choice, borders } = world
    if (choice) flight.do((world) => world.choose((seed + borders.length) % choice.length))
    if (safe) {
      if (boss) flight.do((world) => world.boss && world.damage(world.boss, Infinity))
      if (frame % 100 === 0) {
        flight.do((world) => {
          const captain = world.enemies.find((enemy) => enemy.captain)
          if (captain) world.damage(captain, Infinity)
          world.charge = 1
        })
      }
      if (borders.length === 5 && !choice) after++
      if (after > 1500 || frame > 20_000) {
        safe = false
        flight.do((world) => Reflect.deleteProperty(world, 'die'))
      }
    }
    const resting = frame % 200 > 150
    if (!resting) flight.do((world) => world.drag(Math.sin(frame / 25) * 0.05, -0.04))
    if (frame % 90 === 0) {
      const { count } = world.shots
      flight.do((world) => world.stopTime())
      if (world.twists.has('turncoat') && world.shots.count < count) met.add('turncoat')
    }
    flight.do((world) => world.update(FRAME))
    if (world.events.some((event) => event.type === 'throwUp')) met.add('overfed')
    if (world.events.some((event) => event.type === 'breath')) met.add('breath')
    if (world.allies.count) met.add('mutiny')
    if (world.pup?.rest! > 0) met.add('pup')
    if (resting && world.twists.has('lastWord') && world['lastWord'] > 0 && world.bullets.count) met.add('lastWord')
    if (world.shave < 1) met.add('closeShave')
    world.events.length = 0
  }
}

const stateOf = ({ route, fork, player, horizonZ, travel, score, death, wreckTaken, enemies, shots, bullets, pickups, obstacles, arsenal, allies, pup, shave, twists, breath, bestBreath }: World) =>
  structuredClone({
    route, fork, player, horizonZ, travel, score, death, wreckTaken, levels: arsenal.levels, pup, shave, twists, breath, bestBreath,
    bodies: [enemies, shots, pickups, obstacles, allies].map((pool) => pool.items.slice(0, pool.count)),
    bullets: bullets.count,
  })

test('the replay ends exactly as the run did, and starts no further back than it should', () => {
  let long = 0
  const met = new Set<string>()
  let forked = 0
  for (let seed = 1; seed <= 40; seed++) {
    const flight = new Flight({ ...newSave(), wreck: { z: -12, character: 'nova', weapon: 'ice' } }, seed)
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
  assert.deepEqual([...met].sort(), [...twistKinds, 'breath'].sort())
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
