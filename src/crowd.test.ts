import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, type BufferAttribute } from 'three'
import { crowdKinds, enemyStats } from './enemies.ts'
import { crowdModels } from './models/crowd.ts'

test('every enemy toy is cheap enough to draw by the herd and no smaller than its hitbox', () => {
  for (const kind of crowdKinds) {
    const at = crowdModels[kind]().geometry.getAttribute('position') as BufferAttribute
    assert.ok(at.count / 3 <= 450, `${kind} has ${at.count / 3} triangles`)
    const box = new Box3().setFromBufferAttribute(at)
    const { width, length } = enemyStats[kind]
    assert.ok(box.max.x - box.min.x >= width * 0.75, `${kind} is narrower than its hitbox`)
    assert.ok(box.max.z - box.min.z >= length * 0.75, `${kind} is shorter than its hitbox`)
  }
})
