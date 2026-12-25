import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bulletSize, type BulletKind } from './arsenal.ts'
import { characterKinds, type CharacterKind } from './lobby.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

const FRAME = 1 / 60

function arena(character: CharacterKind = 'robot') {
  const world = new World(() => 0.5)
  world.character = character
  world.waves.update = () => {}
  world['die'] = () => {}
  world['moveDarkness'] = () => {}
  return world
}

function run(world: World, seconds: number, x = 0, z = 1) {
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    world.drag(x * FRAME, z * FRAME)
    world.update(FRAME)
  }
}

/** One volley and nothing after it, so a single attack can be watched. */
function volley(character: CharacterKind) {
  const world = arena(character)
  world.arsenal['fireVolley'](world, world.player)
  world.arsenal.update = () => {}
  return world
}

const truck = (world: World, x: number, z: number) => Object.assign(world.addEnemy('truck', x, z, 0), { hits: 1000 })
const hurt = (enemy: { hits: number }) => 1000 - enemy.hits
const kinds = (world: World) => world.bullets.items.slice(0, world.bullets.count).map((bullet) => bullet.kind)

/** The trucks of the weapon test in world.test.ts, held where they stand so a shove costs nothing. */
function damageDone(character: CharacterKind, weapons: ('twin' | 'extraLine')[] = []) {
  const world = arena(character)
  weapons.forEach((weapon) => world.arm(weapon))
  const places = [[-1, -2], [-0.36, -2], [0, -2], [0.36, -2], [1, -2], [-1.3, 0.05], [1.3, 0.05]]
  const trucks = places.map(([x, z]) => truck(world, x, z))
  for (let seconds = 0; seconds < 8; seconds += FRAME) {
    run(world, FRAME, Math.sin(seconds * 3) * 0.5, Math.cos(seconds * 3))
    trucks.forEach((enemy, i) => Object.assign(enemy, { x: places[i][0], z: places[i][1], pushX: 0, pushZ: 0 }))
  }
  return trucks.reduce((sum, enemy) => sum + hurt(enemy), 0)
}

test('every character does between 0.8 and 1.7 times the damage of the robot', () => {
  const robot = damageDone('robot')
  for (const character of characterKinds) {
    const share = damageDone(character) / robot
    assert.ok(share >= 0.8 && share <= 1.7, `${character} ${share.toFixed(2)}`)
  }
})

test('stacked gun barrels add to every attack', () => {
  for (const character of characterKinds) {
    const alone = damageDone(character)
    for (const weapon of ['twin', 'extraLine'] as const) {
      assert.ok(damageDone(character, [weapon]) > alone, `${character} ${weapon}`)
    }
  }
})

test('each volley is heard once, and the echo fires from where it is', () => {
  for (const character of characterKinds) {
    const world = volley(character)
    assert.equal(world.events.filter((event) => event.type === 'shoot').length, 1, character)
    const count = world.bullets.count
    world.arsenal['fireVolley'](world, { x: 5, z: 3 })
    for (const bullet of world.bullets.items.slice(count, world.bullets.count)) {
      const near = Math.abs(bullet.x - 5) <= 0.5 && bullet.z <= 3.01 && bullet.z > 1
      assert.ok(near, `${character} ${bullet.x} ${bullet.z}`)
    }
  }
})

test('the robot fires one plain shot', () => {
  assert.deepEqual(kinds(volley('robot')), ['gun'] satisfies BulletKind[])
})

test('a disc flies on to three more enemies, then is spent', () => {
  const world = volley('top')
  const trucks = [[0, -1], [1.2, -1.4], [-1.2, -1.8], [1.2, -3], [-1.2, -3.6]].map(([x, z]) => truck(world, x, z))
  run(world, 4)
  assert.equal(trucks.filter((enemy) => hurt(enemy) > 0).length, 1 + tuning.bullets.disc.bounces)
  assert.equal(world.bullets.count, 0)
})

test('a marble grows, hits harder, and only goes through light enemies', () => {
  const world = volley('marbler')
  const light = world.addEnemy('marble', 0, -0.8, 0)
  const near = truck(world, 0, -2.5)
  const behind = truck(world, 0, -3.5)
  run(world, 0.4)
  assert.ok(bulletSize(world.bullets.items[0]).width > tuning.bullets.marble.width)
  run(world, 2)
  assert.ok(!world.enemies.items.slice(0, world.enemies.count).includes(light))
  assert.ok(hurt(near) > tuning.bullets.marble.damage * 1.3)
  assert.equal(hurt(behind), 0)
})

test('pincers start wide and close ahead', () => {
  const world = volley('grabber')
  const [a, b] = world.bullets.items
  const apart = () => Math.abs(a.x - b.x)
  const start = apart()
  let widest = start
  let narrowest = start
  while (world.bullets.count) {
    run(world, FRAME)
    widest = Math.max(widest, apart())
    narrowest = Math.min(narrowest, apart())
  }
  assert.ok(widest > start && narrowest < 0.1, `${start} ${widest} ${narrowest}`)
})

test('the string hits everything on its line at once, then is gone', () => {
  const world = volley('yoyo')
  const line = [-0.8, -1.5, -2.2].map((z) => world.addEnemy('popgun', 0, z, 0))
  const beside = truck(world, 1, -1)
  run(world, FRAME)
  assert.deepEqual(line.map((enemy) => enemy.hits < enemy.fullHits), [true, true, true])
  assert.equal(hurt(beside), 0)
  run(world, 0.5)
  assert.equal(world.bullets.count, 0)
})

test('a lobbed bomb passes over what is in the way and bursts where it lands', () => {
  const world = volley('biplane')
  const bomb = world.bullets.items[1]
  const { speedX, life } = tuning.bullets.bomb
  const spot = { x: bomb.x + bomb.dx * speedX * life, z: bomb.z + bomb.dz * speedX * life }
  Object.assign(world.obstacles.spawn(), { kind: 'wall', x: 0, z: -1.2, hits: 100, tint: 0 })
  const under = truck(world, spot.x, spot.z)
  run(world, life - 0.1)
  assert.equal(hurt(under), 0)
  run(world, 0.3)
  assert.ok(hurt(under) > 0)
})

test('a drum wave widens, and hurts and shoves what is in its cone', () => {
  const world = volley('drummer')
  const inside = truck(world, 0.9, -2)
  const outside = truck(world, 2.5, -2)
  run(world, 1.2)
  assert.ok(hurt(inside) > 0)
  assert.ok(inside.z < -2)
  assert.equal(hurt(outside), 0)
})
