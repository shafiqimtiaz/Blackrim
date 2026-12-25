import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type BossKind, bossKinds, leapHeight } from './bosses.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

const STEP = 0.02

/** A world with one boss, no waves, nothing that can die, and a player who never shoots. */
function fight(kind: BossKind, x = 0, z = -3) {
  const world = new World(() => 0.2)
  world.waves.update = () => {}
  world.arsenal.update = () => {}
  world['die'] = () => {}
  world['moveDarkness'] = () => {}
  const boss = world.addEnemy(kind, x, z, tuning.bosses[kind].speedX)
  world.drag(0, 0)
  /** Moves the world by one step of travel without moving the player. */
  const tick = () => world['runWorld'](STEP)
  const until = (done: () => boolean, most = 20) => {
    for (let travel = 0; !done(); travel += STEP) {
      assert.ok(travel < most, `${kind} never got there`)
      tick()
    }
  }
  return { world, boss, tick, until }
}

const shotAngles = (world: World) =>
  world.shots.items.slice(0, world.shots.count).map((shot) => Math.atan2(shot.vx, shot.vz))

/** The widest stretch of a circle with no shot in it, in radians. */
function widestGap(angles: number[]) {
  const sorted = [...angles].sort((a, b) => a - b)
  return Math.max(...sorted.map((angle, i) => (sorted[i + 1] ?? sorted[0] + Math.PI * 2) - angle))
}

test('every boss shows each attack for at least half a cell before it comes', () => {
  for (const kind of bossKinds) {
    for (const z of [-3, -1.5]) {
      const { world, boss, tick } = fight(kind, 0, z)
      let shown = 0
      let attacks = 0
      let was = boss.act
      for (let i = 0; i < 2000; i++) {
        tick()
        if (boss.act === 1) shown += STEP
        if (was === 1 && boss.act !== 1) {
          attacks++
          assert.ok(shown >= 0.5, `${kind} ${shown}`)
          shown = 0
        }
        // Nothing is fired while it is only showing it.
        if (boss.act === 1) assert.equal(world.shots.items.slice(0, world.shots.count).some((s) => s.life > 4.99), false)
        if (boss.act === 1) assert.ok(boss.windup >= 0 && boss.windup <= 1)
        was = boss.act
      }
      assert.ok(attacks >= 2, `${kind} ${attacks}`)
    }
  }
})

test('the jack-in-the-box leaps over you to where you were, and rings the floor with two ways through', () => {
  const { world, boss, tick, until } = fight('jackbox', 0, -2)
  until(() => leapHeight(boss) > 0.8)
  world.player.x = 1.5
  // Passing overhead, it touches nothing.
  Object.assign(world.player, { x: boss.x, z: boss.z })
  let died = false
  world['die'] = () => (died = true)
  tick()
  assert.equal(died, false)
  world.player.x = 1.5
  world.player.z = 0
  until(() => world.shots.count > 0)
  assert.ok(Math.hypot(boss.x, boss.z) < 0.15, `landed ${boss.x} ${boss.z}`)
  assert.equal(leapHeight(boss), 0)
  const angles = shotAngles(world)
  const gap = widestGap(angles)
  assert.ok(gap > 1, `${gap}`)
  const gaps = angles.sort((a, b) => a - b).filter((a, i) => (angles[i + 1] ?? angles[0] + Math.PI * 2) - a > 0.9)
  assert.equal(gaps.length, 2)
})

test('the train charges in a dead straight line past you, then spills coals and rests', () => {
  const { world, boss, until } = fight('express', 1, -2.5)
  until(() => boss.act === 2)
  const [dx, dz] = [boss.dx, boss.dz]
  const from = { x: boss.x, z: boss.z }
  world.player.x = -2
  until(() => boss.act === 3)
  assert.ok(Math.abs((boss.x - from.x) * dz - (boss.z - from.z) * dx) < 0.01)
  assert.ok((boss.x - from.x) * dx + (boss.z - from.z) * dz > 3)
  assert.equal(world.shots.count, tuning.attacks.express.coals)
  assert.ok(world.shots.items.slice(0, world.shots.count).every((shot) => Math.hypot(shot.vx, shot.vz) <= 1.001))
})

test('the steamboat breathes a spiral with room between its arms', () => {
  const { world, boss, until } = fight('steamboat')
  until(() => boss.act === 3)
  const { strike, every, arms, spin, speed } = tuning.attacks.steamboat
  assert.ok(world.shots.count >= (strike / every - 1) * arms)
  // Between one arm passing a place and the next there is this much open floor.
  assert.ok(((Math.PI * 2) / arms / spin) * speed > 1)
})

test('the carousel throws three rings with ways through, and swings its arms only at what is close', () => {
  const far = fight('carousel', 0, -3)
  far.until(() => far.boss.act === 3)
  const { ring, rings } = tuning.attacks.carousel
  assert.ok(far.world.shots.count < ring * rings && far.world.shots.count > (ring * rings) / 2)
  const near = fight('carousel', 0, -1.6)
  near.until(() => near.boss.act === 3)
  const angles = shotAngles(near.world)
  assert.ok(angles.length >= 5)
  // The arms reach your side of it only.
  assert.ok(widestGap(angles) > 3, `${widestGap(angles)}`)
})

test('the nutcracker dashes twice, then calls the chattering teeth', () => {
  const { world, boss, until } = fight('nutcracker')
  const teeth = () => world.enemies.items.slice(0, world.enemies.count).filter((e) => e.kind === 'chatterer').length
  until(() => teeth() > 0, 40)
  assert.equal(boss.slot, 3)
  assert.equal(teeth(), tuning.attacks.nutcracker.teeth)
})

test('the clock moves in ticks and strikes aimed bursts on the beat', () => {
  const { world, boss, tick, until } = fight('clock', 0, -3.4)
  let still = 0
  for (let i = 0; i < 25; i++) {
    const { x, z } = boss
    tick()
    if (boss.x === x && boss.z === z) still++
  }
  assert.ok(still > 12, `${still}`)
  until(() => boss.act === 2)
  until(() => boss.act === 3)
  const { strikes, shots, gap } = tuning.attacks.clock
  assert.equal(world.shots.count, strikes * shots)
  // At two cells off, neighbouring blades leave room for a toy and a shot.
  assert.ok(gap * 2 > tuning.characters.robot.width + tuning.shot.width)
})

test('every boss can be beaten by the robot with two weapons in under 40 seconds or so', () => {
  for (const kind of bossKinds) {
    const world = new World(() => 0.4)
    world.waves.update = () => {}
    world.waves.wave = 7
    world['die'] = () => {}
    world['moveDarkness'] = () => {}
    world.arm('twin')
    world.arm('wide')
    world.addEnemy(kind, 0, -5, tuning.bosses[kind].speedX)
    let seconds = 0
    for (; world.boss && seconds < 90; seconds += 1 / 60) {
      // A player who stays under the boss, swaying, and gives a little ground.
      const aim = world.boss.x + Math.sin(seconds * 2) * 0.6 - world.player.x
      const back = world.boss.z > world.player.z - 1.5 ? 0.8 : Math.sin(seconds * 1.3) * 0.5 - 0.2
      world.drag(Math.max(-1.2, Math.min(1.2, aim * 2)) / 60, back / 60)
      world.update(1 / 60)
    }
    console.log(kind, seconds.toFixed(1))
    assert.equal(world.boss, undefined, kind)
  }
})
