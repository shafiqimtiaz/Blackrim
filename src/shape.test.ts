import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { BufferGeometry } from 'three'
import { loft, plate } from './shape.ts'

/** Positive when the faces look outwards. */
function volume(geometry: BufferGeometry) {
  const at = geometry.getAttribute('position')
  let total = 0
  for (let i = 0; i < at.count; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map((k) => [at.getX(k), at.getY(k), at.getZ(k)])
    total += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  }
  return total / 6
}

test('a loft faces outwards whichever way its rings run', () => {
  const back = { at: [0, 0, 1] as [number, number, number], width: 1, height: 1 }
  const front = { at: [0, 0, -1] as [number, number, number], width: 1, height: 1 }
  assert.ok(volume(loft(6, [front, back])) > 0)
  assert.ok(volume(loft(6, [back, front])) > 0)
})

test('a plate faces outwards whichever way its outline goes', () => {
  const outline: [number, number][] = [[-1, -1], [1, -1], [0, 1]]
  assert.ok(volume(plate(outline, 0.2)) > 0)
  assert.ok(volume(plate([...outline].reverse(), 0.2)) > 0)
})
