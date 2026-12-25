import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countTowards, detailsOf, newGoals, OPEN } from './goals.ts'
import { newSave, read } from './save.ts'
import type { GameEvent } from './world.ts'

const kill: GameEvent = { type: 'kill', x: 0, z: 0, kind: 'shard', points: 1, chain: 0 }

test('a goal that is reached pays once, makes room for another, and comes back harder', () => {
  const save = newSave()
  const { amount, reward } = detailsOf(save.goals[0])
  for (let i = 1; i < amount; i++) assert.deepEqual(countTowards(save, kill), [])
  assert.equal(countTowards(save, kill).length, 1)
  assert.equal(save.coins, reward)
  assert.ok(!save.goals.slice(0, OPEN).some(({ kind }) => kind === 'kills'))
  const again = save.goals.at(-1)!
  assert.deepEqual(again, { kind: 'kills', count: 0, level: 1 })
  assert.ok(detailsOf(again).amount > amount && detailsOf(again).reward > reward)
  assert.equal(save.goals.length, newGoals().length)
})

test('waves count by the best run, not added up', () => {
  const save = newSave()
  countTowards(save, { type: 'wave', wave: 3, bonus: 0 })
  countTowards(save, { type: 'wave', wave: 1, bonus: 0 })
  assert.equal(save.goals.find(({ kind }) => kind === 'waves')!.count, 3)
})

test('a goal keeps its last step for good', () => {
  const [goal] = newGoals()
  assert.deepEqual(detailsOf({ ...goal, level: 2 }), detailsOf({ ...goal, level: 9 }))
})

test('a save from before there were goals gets them', () => {
  assert.deepEqual(read('{"coins":7}').goals, newGoals())
})
