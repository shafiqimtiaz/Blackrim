import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cut, type Gravity, Shards } from './shards.ts'

/** A closed box as a triangle soup, standing on y = 0. */
function box(width: number, height: number, length: number) {
  const corner = (i: number) => [(i & 1 ? 0.5 : -0.5) * width, i & 2 ? height : 0, (i & 4 ? 0.5 : -0.5) * length]
  const quads = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]
  return quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap(corner))
}

const positions = box(0.4, 0.3, 0.8)
const chunks = cut(positions, positions.map(() => 1), 6)
const cuts = chunks.map((chunk, id) => ({ ...chunk, id }))

let seed = 1
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

/** Broken at (2, 0, -3) by a blow up the screen. */
const burst = (kept = false, yaw = 0) => {
  const shards = new Shards(32)
  shards.burst(cuts, 2, 0, -3, yaw, 0, -1, 1, random, kept)
  return shards
}
const live = (shards: Shards) => shards.pieces.filter((piece) => piece.age < piece.life)
const pose = (shards: Shards) =>
  JSON.stringify(live(shards).map(({ x, y, z, qx, qw }) => [x, y, z, qx, qw].map((value) => Math.round(value * 100) / 100)))
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const run = (shards: Shards, travel: number, gravity?: Gravity) => {
  for (let done = 0; done < travel - 1e-9; done += 0.02) shards.step(0.02, gravity)
}

test('chunks are closed solids that add up to the whole body', () => {
  assert.equal(chunks.length, 6)
  const size = chunks.reduce((sum, chunk) => sum + chunk.positions.length, 0)
  assert.ok(size > positions.length)
  assert.ok(chunks.every((chunk) => Math.max(...chunk.half) < 0.3), 'a chunk is a needle')
  for (const { positions: at } of chunks) {
    // In a closed solid every edge is met once from each side.
    const edges = new Map<string, number>()
    for (let f = 0; f < at.length; f += 9) {
      const key = (c: number) => [...at.subarray(f + (c % 3) * 3, f + (c % 3) * 3 + 3)].map((v) => v.toFixed(3)).join()
      for (let c = 0; c < 3; c++) {
        const [a, b] = [key(c), key(c + 1)]
        edges.set(`${a} ${b}`, (edges.get(`${a} ${b}`) ?? 0) + 1)
        edges.set(`${b} ${a}`, (edges.get(`${b} ${a}`) ?? 0) - 1)
      }
    }
    assert.ok([...edges.values()].every((count) => count === 0))
  }
})

test('pieces start at their place in the body, turned with it', () => {
  live(burst(false, Math.PI / 2)).forEach((piece, i) => {
    const [x, y, z] = chunks[i].centre
    assert.ok(Math.abs(piece.x - (2 + z)) < 1e-6)
    assert.ok(Math.abs(piece.y - y) < 1e-6)
    assert.ok(Math.abs(piece.z - (-3 - x)) < 1e-6)
  })
})

test('pieces hang still while time does', () => {
  const shards = burst()
  run(shards, 0.3)
  const before = pose(shards)
  shards.step(0)
  assert.equal(pose(shards), before)
})

test('pieces carry on the way of the blow and keep tumbling', () => {
  const shards = burst()
  run(shards, 1)
  const early = mean(live(shards).map((piece) => piece.z))
  const turned = live(shards).map((piece) => piece.qw)
  run(shards, 1)
  assert.ok(early < -3.3)
  assert.ok(mean(live(shards).map((piece) => piece.z)) < early - 0.2)
  assert.ok(live(shards).some((piece, i) => Math.abs(piece.qw - turned[i]) > 0.1))
  assert.ok(live(shards).every((piece) => Math.abs(piece.y) < 1))
})

test('the hole draws pieces in and takes each once', () => {
  let taken = 0
  const gravity: Gravity = { pull: () => ({ x: 0, z: 3 }), eaten: (at) => at.z > -1 && ++taken > 0 }
  const shards = burst()
  run(shards, 0.3, gravity)
  assert.ok(live(shards).every((piece) => piece.pz === 3 && piece.vz > -1))
  run(shards, 3, gravity)
  assert.equal(live(shards).length, 0)
  assert.equal(taken, chunks.length)
})

test('a shove throws pieces away from a point, and only near ones', () => {
  const shards = burst()
  const before = live(shards).map(({ vx }) => vx)
  shards.shove(9, 9, 1, 5)
  assert.deepEqual(live(shards).map(({ vx }) => vx), before)
  shards.shove(0, -3, 4, 5)
  live(shards).forEach((piece, i) => assert.ok(piece.vx > before[i]))
})

test('big pieces bounce off each other', () => {
  const shards = new Shards(4)
  const big = [{ id: 0, centre: [0, 0, 0] as [number, number, number], half: [0.1, 0.1, 0.1] as [number, number, number] }]
  for (const x of [-0.5, 0.5]) shards.burst(big, x, 0, 0, 0, 0, 0, 1, () => 0.5, false)
  const [left, right] = shards.pieces
  for (const piece of [left, right]) Object.assign(piece, { vy: 0, vz: 0, z: 0 })
  Object.assign(left, { vx: 1 })
  Object.assign(right, { vx: -1 })
  run(shards, 1)
  assert.ok(left.vx < 0 && right.vx > 0 && left.x < right.x)
})

test('pieces are gone after some travel, but the player keeps theirs', () => {
  const gone = burst()
  gone.step(10)
  assert.equal(live(gone).length, 0)
  const kept = burst(true)
  kept.step(10)
  assert.equal(live(kept).length, chunks.length)
})

test('rewinding puts the body back together, out of the hole if need be', () => {
  const shards = burst(true)
  const whole = live(shards).map(({ x, y, z }) => [x, y, z])
  run(shards, 1)
  run(shards, 1, { pull: () => ({ x: 0, z: 3 }), eaten: () => true })
  assert.equal(live(shards).length, 0)
  shards.rewind(1)
  live(shards).forEach(({ x, y, z }, i) => {
    ;[x, y, z].forEach((value, axis) => assert.ok(Math.abs(value - whole[i][axis]) < 1e-6))
  })
  assert.equal(live(shards).length, chunks.length)
  shards.release()
  assert.equal(live(shards).length, 0)
})
