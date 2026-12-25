import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Fingers } from './fingers.ts'

test('steering passes to the finger still down', () => {
  const fingers = new Fingers()
  fingers.press(1, 100, 100, 0)
  fingers.move(1, 90, 100)
  assert.deepEqual(fingers.slide(), { x: -10, y: 0 })
  fingers.press(2, 300, 300, 50)
  fingers.move(1, 80, 100)
  assert.deepEqual(fingers.slide(), { x: -10, y: 0 })
  fingers.lift(1, 500)
  fingers.move(2, 300, 280)
  assert.deepEqual(fingers.slide(), { x: 0, y: -20 })
})

test('a finger that rests does not hold back one that moves, and two are no faster than one', () => {
  const fingers = new Fingers()
  fingers.press(1, 0, 0, 0)
  fingers.press(2, 0, 0, 0)
  fingers.move(2, 0, -12)
  assert.deepEqual(fingers.slide(), { x: 0, y: -12 })
  fingers.move(1, 0, -10)
  fingers.move(2, 0, -24)
  assert.deepEqual(fingers.slide(), { x: 0, y: -12 })
  assert.deepEqual(fingers.slide(), { x: 0, y: 0 })
})

test('a short still press is a tap, also with another finger steering', () => {
  const fingers = new Fingers()
  fingers.press(1, 0, 0, 0)
  fingers.move(1, 50, 0)
  fingers.press(2, 200, 200, 1000)
  assert.ok(fingers.lift(2, 1100))
  assert.ok(!fingers.lift(1, 1100))
  fingers.press(3, 0, 0, 2000)
  assert.ok(!fingers.lift(3, 3000))
  assert.ok(!fingers.lift(9, 3000))
})
