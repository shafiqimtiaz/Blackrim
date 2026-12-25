import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type WeaponKind, weaponKinds } from './arsenal.ts'
import { type ComboKind, comboKinds, completes } from './combos.ts'
import { Tally } from './dares.ts'
import { freezeOnTrail } from './paths.ts'
import { seeded } from './random.ts'
import { newSave, read } from './save.ts'
import { tuning } from './tuning.ts'
import { deal, type TwistKind, twistKinds, twistPool } from './twists.ts'
import { World } from './world.ts'

const FRAME = 1 / 60

function run(world: World, seconds: number, x = 0, z = -1) {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    world.drag(x * FRAME, z * FRAME)
    world.update(FRAME)
  }
}

/** A world with nothing in it but what a test puts there, already under way. */
function emptyWorld(random = () => 0.5) {
  const world = new World(random)
  world.waves.update = () => {}
  run(world, 0.1)
  return world
}

const isWeapon = (half: string): half is WeaponKind => (weaponKinds as string[]).includes(half)

/** The half as the game gives it: a twist or a weapon flown through. */
function gain(world: World, half: string) {
  if (isWeapon(half)) return world.arm(half)
  world.gain(half as TwistKind)
}

/** A world holding these, with no volleys, so that only what the test sends flies. */
function holding(...halves: string[]) {
  const world = emptyWorld()
  halves.forEach((half) => gain(world, half))
  world.arsenal.update = () => {}
  // The volley that went as it got under way.
  world.bullets.count = 0
  world.events.length = 0
  return world
}

const fuse = (kind: ComboKind) => holding(...tuning.combos[kind].halves)
const fused = (world: World) => world.events.filter((event) => event.type === 'combo').length
const ahead = (world: World, far: number, across = 0) => ({ x: world.player.x + across, z: world.player.z - far })
const enemy = (world: World, far: number, across = 0, kind: 'shard' | 'monolith' = 'shard') => {
  const at = ahead(world, far, across)
  return world.addEnemy(kind, at.x, at.z, 0)
}

test('each combo forms from its halves in either order, once, and from nothing less', () => {
  for (const kind of comboKinds) {
    const [a, b] = tuning.combos[kind].halves
    for (const half of [a, b]) assert.ok(isWeapon(half) || (twistKinds as string[]).includes(half), half)
    for (const order of [[a, b], [b, a]]) {
      const world = emptyWorld()
      gain(world, order[0])
      assert.equal(world.combos.size, 0)
      assert.equal(completes(world, order[1]), kind)
      gain(world, order[1])
      assert.ok(world.combos.has(kind), kind)
      assert.equal(completes(world, order[1]), undefined)
      assert.equal(fused(world), 1)
      if (isWeapon(order[1])) world.arm(order[1])
      assert.equal(fused(world), 1)
    }
  }
})

test('a player with no ship won can make at least three', () => {
  const open = comboKinds.filter((kind) =>
    tuning.combos[kind].halves.every((half) => isWeapon(half) || !('ship' in tuning.twists[half as TwistKind])))
  assert.ok(open.length >= 3, `${open}`)
})

test('what is on offer often makes a combo, if anything would', () => {
  const world = emptyWorld(seeded(1))
  gain(world, 'mine')
  const share = (deals: () => string | null, half: string) =>
    Array.from({ length: 200 }, deals).filter((kind) => kind === half).length / 200
  assert.ok(share(() => deal(world, twistPool(world)), 'pup') > 0.4)
  gain(world, 'mutiny')
  assert.ok(share(() => deal(world, world.arsenal.offers()), 'helper') > 0.4)
})

test('messy eater: the little one drops a mine after every meal', () => {
  const meals = (world: World) => {
    run(world, 0.3)
    world.shoot({ x: world.pup!.x, z: world.pup!.z }, 0, 0)
    run(world, 0.05)
    return world.bullets.items.slice(0, world.bullets.count).filter(({ kind }) => kind === 'mine').length
  }
  assert.equal(meals(fuse('minelayer')), 1)
  assert.equal(meals(holding('pup')), 0)
})

test('ninepins: a frozen enemy that is hit slides off and breaks what it runs into', () => {
  for (const combo of [true, false]) {
    const world = combo ? fuse('pins') : holding('ice')
    const pin = enemy(world, 2)
    const behind = enemy(world, 3.2)
    world.freeze(pin, 5)
    world.damage(pin, 1, { x: 0, z: -1 })
    run(world, 1)
    assert.equal(world.enemies.items.slice(0, world.enemies.count).includes(behind), !combo)
    assert.equal(world.enemies.count, combo ? 0 : 1)
    assert.equal(world.death, null)
  }
})

test('ninepins: the ice shot that freezes does not send it off', () => {
  const world = fuse('pins')
  const still = enemy(world, 1.5, 0, 'monolith')
  world.launch('ice', world.player.x, world.player.z - 1, 0)
  run(world, 0.2)
  assert.ok(still.frozen > 0)
  assert.equal(still.slide, 0)
})

test('sulky moon: twice the size, and it drags enemies in', () => {
  const drawn = (world: World) => {
    run(world, 0.5)
    const { moon } = world
    const near = world.addEnemy('monolith', moon!.x + 1, moon!.z, 0)
    near.speedX = 0
    const before = near.x - moon!.x
    run(world, 0.2)
    return before - (near.x - world.moon!.x)
  }
  assert.ok(drawn(fuse('darkMoon')) > drawn(holding('moon')) + 0.01)
})

test('press gang: what the helper or an ally breaks joins them, up to a number', () => {
  const { most } = tuning.twists.mutiny
  const world = fuse('pressGang')
  for (let i = 0; i < most + 3; i++) {
    const at = enemy(world, 2, 2)
    Object.assign(world.launch('gun', at.x, at.z, 0), { mate: true })
    run(world, 1 / 60)
  }
  assert.equal(world.allies.count, most)
  const plain = holding('mutiny')
  const at = enemy(plain, 2, 2)
  Object.assign(plain.launch('gun', at.x, at.z, 0), { mate: true })
  run(plain, 1 / 60)
  assert.equal(plain.allies.count, 0)

  const ally = fuse('pressGang')
  const prey = enemy(ally, 2, 2)
  Object.assign(ally.allies.spawn(), { kind: 'shard', x: prey.x, z: prey.z, dx: 0, dz: -1, life: 5, untilHit: 0 })
  run(ally, 1 / 60)
  assert.equal(ally.allies.count, 2)
})

test('snowball: at full speed only a boss stops you, and the ice lasts longer', () => {
  for (const combo of [true, false]) {
    const world = combo ? fuse('comet') : holding('ram')
    run(world, 0.3, 0, -5)
    const heavy = enemy(world, 0.3, 0, 'monolith')
    heavy.speedX = 0
    world.addObstacle('hulk', world.player.x, world.player.z - 1.2, 0, 0)
    run(world, 0.6, 0, -5)
    assert.equal(world.death === null, combo)
    if (combo) assert.equal(world.obstacles.count, 0)
  }
  const boss = fuse('comet')
  run(boss, 0.3, 0, -5)
  boss.addEnemy('maul', boss.player.x, boss.player.z - 0.3, 0)
  run(boss, 0.3, 0, -5)
  assert.equal(boss.death, 'enemy')

  // A spot on the path further back than the cold trail reaches by itself.
  const frozen = (world: World) => {
    world.trail = Array.from({ length: 40 }, (_, i) => ({ x: (39 - i) * 0.1, z: -5 }))
    const late = world.addEnemy('shard', 3, -5, 0)
    freezeOnTrail(world)
    return late.frozen > 0
  }
  assert.ok(frozen(fuse('comet')))
  assert.ok(!frozen(holding('coldTrail')))
})

test('indigestion: the hole spits up what it ate, on your side', () => {
  for (const combo of [true, false]) {
    const world = combo ? fuse('spatBack') : holding('bait')
    for (let i = 0; i < tuning.hole.burst.every; i++) world.addEnemy('shard', 0, world.rimZ + 1, 0)
    run(world, 0.1)
    assert.equal(world.allies.count, combo ? tuning.combos.spatBack.most : 0)
  }
})

test('big catch: a loop pays double, and a big one throws up coins', () => {
  const { big, coins, times } = tuning.combos.fishery
  const catches = (world: World, fish: number) => {
    run(world, 0.1)
    // Too hungry to burst, which would bring coins of its own.
    world.eaten = -big
    // And no blades to cut one out of it.
    world.misses = -big
    const { x, z } = world.player
    const turn = (i: number) => (i / 90) * Math.PI * 2
    for (let i = 1; i <= 100 && !world.events.some(({ type }) => type === 'lasso'); i++) {
      // Put in just before it closes, or the hole would have drifted them off.
      if (i === 80) {
        for (let n = 0; n < fish; n++) world.addEnemy('shard', x - 0.8 + (n % 3) * 0.1, z + n * 0.05, 0).speedX = 0
      }
      world.drag((Math.cos(turn(i)) - Math.cos(turn(i - 1))) * 0.8, (Math.sin(turn(i)) - Math.sin(turn(i - 1))) * 0.8)
      world.update(FRAME)
    }
    const paid = world.events.flatMap((event) => (event.type === 'bait' ? [event.points / world.multiplier] : []))
    return { paid, coins: world.pickups.count }
  }
  const one = tuning.enemies.shard.points
  const full = catches(fuse('fishery'), big)
  assert.equal(full.paid.length, big)
  assert.ok(full.paid.every((points) => points >= one * times))
  assert.equal(full.coins, coins)
  assert.equal(catches(fuse('fishery'), big - 1).coins, 0)
  const plain = catches(holding('lasso', 'bait'), 0)
  assert.equal(plain.coins, 0)
})

test('windbag: a full held breath comes back bigger, a few times over, and no other volley does', () => {
  const flights = (world: World, rest: number) => {
    world.arsenal.update = Object.getPrototypeOf(world.arsenal).update
    for (let i = 0; i < rest * 60; i++) world.update(FRAME)
    world.bullets.count = 0
    while (!world.bullets.count) run(world, FRAME)
    const shot = world.bullets.items[0]
    world.arsenal.update = () => {}
    let turns = 0
    let back = false
    for (let i = 0; i < 1200 && world.bullets.count; i++) {
      run(world, FRAME)
      if (shot.back && !back) turns++
      back = shot.back
    }
    assert.equal(world.bullets.count, 0)
    return { turns, grown: shot.grown }
  }
  const { times, grow } = tuning.combos.bigBreath
  const full = flights(fuse('bigBreath'), tuning.twists.heldBreath.seconds + 0.5)
  assert.equal(full.turns, times)
  assert.ok(full.grown > grow)
  assert.equal(flights(fuse('bigBreath'), 0).turns, 1)
  assert.equal(flights(holding('heldBreath', 'boomerang'), 0).grown, 1)
})

test('two combos found, over any runs, win the trident', () => {
  const save = newSave()
  const won = () => new Tally().update(save, emptyWorld(), [], FRAME)
  save.found = ['pins']
  assert.ok(!won().includes('trident'))
  save.found = ['pins', 'comet']
  assert.ok(won().includes('trident'))
})

test('an old save has found nothing, and unknown combos are dropped', () => {
  assert.deepEqual(read('{"coins":3}').found, [])
  assert.deepEqual(read(JSON.stringify({ found: ['pins', 'gone'] })).found, ['pins'])
})
