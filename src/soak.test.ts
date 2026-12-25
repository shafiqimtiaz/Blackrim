import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bulletKinds, type WeaponKind, weaponKinds } from './arsenal.ts'
import { bossKinds } from './bosses.ts'
import { comboKinds, formCombos } from './combos.ts'
import { Tally } from './dares.ts'
import { crowdKinds } from './enemies.ts'
import { characterKinds, type CharacterKind } from './lobby.ts'
import { seeded } from './random.ts'
import { newSave } from './save.ts'
import { tuning } from './tuning.ts'
import type { TwistKind } from './twists.ts'
import { type Point, World } from './world.ts'
import { worldKinds } from './worlds.ts'

// A long run with no picture: a seeded random source, a bot that dodges and runs, and the death check stubbed out.
const FRAMES_PER_SECOND = 30
const FRAME = 1 / FRAMES_PER_SECOND
const SPEED = 2.5 // cells per second, forward
const DODGE = 3.5 // cells per second, sideways
const NEAR = 1.4 // cells: anything this close is dodged
const CRATE_REACH = 3 // cells: how far the bot will go for a crate
const CRATES = ['shield', 'bomb', 'hourglass'] as const
const SECONDS_FULL_LIMIT = 5
const FRAME_LIMIT = 40_000 // about 1,500 cells: longer than any run needs, so a stuck run fails here

const coverage = {
  enemies: new Set<string>(),
  worlds: new Set<string>(),
  events: new Set<string>(),
  dares: new Set<string>(),
  bullets: new Set<string>(),
  combos: new Set<string>(),
}

function nearestThreat(world: World): Point | undefined {
  const { player } = world
  let threat: Point | undefined
  let best = NEAR
  const consider = (at: Point) => {
    const distance = Math.hypot(at.x - player.x, at.z - player.z)
    if (distance < best) {
      best = distance
      threat = at
    }
  }
  for (let i = 0; i < world.enemies.count; i++) consider(world.enemies.items[i])
  for (let i = 0; i < world.shots.count; i++) consider(world.shots.items[i])
  return threat
}

function nearestCrate(world: World): Point | undefined {
  const { player } = world
  let crate: Point | undefined
  let best = CRATE_REACH
  for (let i = 0; i < world.pickups.count; i++) {
    const pickup = world.pickups.items[i]
    if (!(CRATES as readonly string[]).includes(pickup.kind)) continue
    const distance = Math.hypot(pickup.x - player.x, pickup.z - player.z)
    if (distance < best) {
      best = distance
      crate = pickup
    }
  }
  return crate
}

/** Dodges the nearest enemy or shot, else goes for a crate, else drifts to the middle. */
function steer(world: World, random: () => number) {
  const { player } = world
  const threat = nearestThreat(world)
  let sideways: number
  if (threat) {
    const away = Math.sign(player.x - threat.x) || (random() < 0.5 ? -1 : 1)
    sideways = away * DODGE
  } else {
    const crate = world.gate ?? nearestCrate(world)
    sideways = crate ? Math.max(-DODGE, Math.min(DODGE, (crate.x - player.x) * 4)) : -player.x * 0.8
  }
  if (!threat && Math.abs(player.x) > 2) sideways = -Math.sign(player.x) * DODGE
  // A circle now and then, for the lasso.
  if (!threat && world.stride % 12 < 4) {
    return { x: Math.cos(world.stride * 1.6) * DODGE, z: Math.sin(world.stride * 1.6) * DODGE }
  }
  return { x: sideways, z: -SPEED }
}

type Pooled = { count: number; items: object[] }

function assertFinite(label: string, item: object) {
  for (const [key, value] of Object.entries(item)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value), `${label}.${key} is ${value}`)
  }
}

/** Checked after every simulated second of a run. */
function checkSecond(world: World, state: { score: number; fullFor: Record<string, number> }, label: string) {
  const { player, horizonZ, score, charge } = world
  assertFinite(`${label} player`, player)

  const pools: Record<string, Pooled> = {
    bullets: world.bullets,
    pickups: world.pickups,
    enemies: world.enemies,
    shots: world.shots,
    obstacles: world.obstacles,
    allies: world.allies,
  }
  for (const [name, pool] of Object.entries(pools)) {
    assert.ok(pool.count <= pool.items.length, `${label} ${name} over capacity`)
    const full = pool.count === pool.items.length
    state.fullFor[name] = full ? (state.fullFor[name] ?? 0) + 1 : 0
    assert.ok(state.fullFor[name] < SECONDS_FULL_LIMIT, `${label} ${name} full for ${SECONDS_FULL_LIMIT} seconds`)
    for (let i = 0; i < pool.count; i++) assertFinite(`${label} ${name}[${i}]`, pool.items[i])
  }
  for (let i = 0; i < world.enemies.count; i++) {
    assert.ok(!Number.isNaN(world.enemies.items[i].hits), `${label} enemy hits are NaN`)
  }
  for (let i = 0; i < world.obstacles.count; i++) {
    assert.ok(!Number.isNaN(world.obstacles.items[i].hits), `${label} obstacle hits are NaN`)
  }

  assert.ok(score >= state.score, `${label} score fell from ${state.score} to ${score}`)
  state.score = score
  assert.ok(charge >= 0 && charge <= 1, `${label} charge is ${charge}`)
  // Full Stop freezes the black hole while the player runs on, so it may fall behind by the stop's travel.
  const limit = tuning.hole.maxBehind[0] + (world.stopTravel > 0 ? tuning.stop.travel : 0)
  const behind = horizonZ - player.z
  assert.ok(behind <= limit + 1e-9, `${label} darkness ${behind} cells behind`)
}

/** Plays one run past every boss and into the collapse. */
function play(kind: CharacterKind, seed: number) {
  const random = seeded(seed)
  const world = new World(random)
  world['die'] = () => {}
  world.character = kind
  // Every twist is open, and the first pick waits as at the line.
  world.won = [...characterKinds]
  world.picks = 1
  // Arm about half the weapons, so the bullets of every kind get fired over a group of runs.
  for (const weapon of weaponKinds) if (random() < 0.5) world.arm(weapon)

  // And both halves of two combos, each in turn over the group.
  const first = characterKinds.indexOf(kind) * 2
  for (const combo of [first, first + 1]) {
    for (const half of tuning.combos[comboKinds[combo % comboKinds.length]].halves) {
      if ((weaponKinds as string[]).includes(half)) world.arm(half as WeaponKind)
      else world.twists.add(half as TwistKind)
    }
  }
  formCombos(world)

  const label = `${kind} seed ${seed}`
  const state = { score: 0, fullFor: {} as Record<string, number> }
  const save = newSave()
  const tally = new Tally()
  let frames = 0
  while (!world.collapsing) {
    const move = steer(world, random)
    // Flown in strokes, with a rest long enough to let each breath out.
    if (frames % (4 * FRAMES_PER_SECOND) < 3 * FRAMES_PER_SECOND) world.drag(move.x * FRAME, move.z * FRAME)
    if (world.charge >= 1) world.stopTime()
    if (world.choice) world.choose(Math.floor(random() * world.choice.length))
    world.update(FRAME)
    frames++

    coverage.worlds.add(world.regionAt(world.player.z))
    for (let i = 0; i < world.enemies.count; i++) coverage.enemies.add(world.enemies.items[i].kind)
    for (let i = 0; i < world.bullets.count; i++) coverage.bullets.add(world.bullets.items[i].kind)
    for (const ship of tally.update(save, world, world.events, FRAME)) coverage.dares.add(ship)
    for (const event of world.events) {
      coverage.events.add(event.type)
      if (event.type === 'boss') coverage.enemies.add(event.boss)
      if (event.type === 'kill') coverage.enemies.add(event.kind)
    }
    world.events.length = 0

    if (frames % FRAMES_PER_SECOND === 0) checkSecond(world, state, label)
    assert.ok(frames < FRAME_LIMIT, `${label} stopped before the goal`)
  }
  world.combos.forEach((combo) => coverage.combos.add(combo))
  assertFinite(`${label} dares`, tally.best)
  assert.equal(new Set(save.won).size, save.won.length, `${label} a ship won twice`)
}

// Four characters to a test: a failure names them, and all the tests together take about 5 s.
const groups: CharacterKind[][] = []
for (let i = 0; i < characterKinds.length; i += 4) groups.push(characterKinds.slice(i, i + 4))
groups.forEach((group, index) => {
  test(`${group.join(', ')} run through every world`, () => {
    group.forEach((kind, i) => play(kind, 1000 + index * 100 + i))
  })
})

test('over the whole soak every enemy, boss, world, power and bullet was met', () => {
  const missing = [
    ...[...crowdKinds, ...bossKinds].filter((kind) => !coverage.enemies.has(kind)),
    ...worldKinds.filter((kind) => !coverage.worlds.has(kind)),
    ...comboKinds.filter((kind) => !coverage.combos.has(kind)),
    ...['shield', 'bomb', 'hourglass', 'stop', 'charged', 'boss', 'twist', 'breath', 'bait', 'lasso', 'gate', 'prize'].filter((event) => !coverage.events.has(event)),
    ...bulletKinds.filter((kind) => !coverage.bullets.has(kind)),
    // What a run that never loses and never turns back still meets. Breaths come from elsewhere.
    ...['halo', 'seeker', 'corsair', 'mortar', 'graviton', 'pulsar'].filter((kind) => !coverage.dares.has(kind)),
  ]
  assert.deepEqual(missing, [])
})
