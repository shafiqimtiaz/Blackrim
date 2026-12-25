import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cut, reach, Shards } from './shards.ts'

/** A closed box as a triangle soup, standing on the floor. */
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

const burst = (kept = false, yaw = 0) => {
  const shards = new Shards(32)
  shards.burst(cuts, 2, 0, -3, yaw, 0, -1, 1, random, kept)
  return shards
}
const live = (shards: Shards) => shards.pieces.filter((piece) => piece.age < piece.life)
const pose = (shards: Shards) =>
  JSON.stringify(live(shards).map(({ x, y, z, qx, qw }) => [x, y, z, qx, qw].map((value) => Math.round(value * 100) / 100)))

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
  shards.step(0.3)
  const before = pose(shards)
  shards.step(0)
  assert.equal(pose(shards), before)
})

test('each bounce is lower than the last, nothing sinks, and it all comes to rest', () => {
  const shards = burst()
  const pieces = live(shards)
  const apexes = pieces.map(() => [] as number[])
  const rising = pieces.map((piece) => piece.vy > 0)
  for (let i = 0; i < 400; i++) {
    shards.step(0.01)
    pieces.forEach((piece, p) => {
      assert.ok(piece.y >= reach(piece) - 1e-9, 'sank into the floor')
      if (rising[p] && piece.vy <= 0 && piece.y > reach(piece) + 0.02) apexes[p].push(piece.y)
      rising[p] = piece.vy > 0
    })
  }
  for (const heights of apexes) heights.slice(1).forEach((height, i) => assert.ok(height < heights[i]))
  for (const piece of pieces) {
    assert.ok(piece.asleep)
    assert.ok(Math.abs(piece.y - Math.min(piece.hx, piece.hy, piece.hz)) < 0.02, 'does not lie flat')
  }
})

test('pieces are gone after some travel, but the player keeps theirs', () => {
  const gone = burst()
  gone.step(10)
  assert.equal(live(gone).length, 0)
  const kept = burst(true)
  kept.step(10)
  assert.equal(live(kept).length, chunks.length)
})

test('rewinding puts the body back together', () => {
  const shards = burst(true)
  const whole = live(shards).map(({ x, y, z }) => [x, y, z])
  for (let i = 0; i < 100; i++) shards.step(0.02)
  const fallen = pose(shards)
  shards.rewind(0)
  assert.equal(pose(shards), fallen)
  shards.rewind(1)
  live(shards).forEach(({ x, y, z }, i) => {
    ;[x, y, z].forEach((value, axis) => assert.ok(Math.abs(value - whole[i][axis]) < 1e-6))
  })
  shards.release()
  assert.equal(live(shards).length, 0)
})
