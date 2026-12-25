import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Flight } from './flight.ts'
import { newSave, payRewind } from './save.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

const FRAME = 1 / 60

/** Swings from side to side with a rest now and then, until it is lost. */
function fly(flight: Flight) {
  for (let frame = 0; !flight.world.death; frame++) {
    const resting = frame % 200 > 150
    if (!resting) flight.do((world) => world.drag(Math.sin(frame / 25) * 0.05, -0.04))
    if (frame % 90 === 0) flight.do((world) => world.stopTime())
    flight.do((world) => world.update(FRAME))
  }
}

const stateOf = ({ player, horizonZ, travel, score, death, enemies, shots, bullets, pickups, obstacles, arsenal }: World) =>
  structuredClone({
    player, horizonZ, travel, score, death, levels: arsenal.levels,
    bodies: [enemies, shots, pickups, obstacles].map((pool) => pool.items.slice(0, pool.count)),
    bullets: bullets.count,
  })

test('the replay ends exactly as the run did, and starts no further back than it should', () => {
  let long = 0
  for (let seed = 1; seed <= 40; seed++) {
    const flight = new Flight({ ...newSave(), wreck: { z: -12, character: 'nova', weapon: 'ice' } }, seed)
    fly(flight)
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
