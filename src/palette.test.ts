import assert from 'node:assert/strict'
import { test } from 'node:test'
import { behaviourColor, palette, rooms } from './palette.ts'
import { worldKinds } from './worlds.ts'

/** A colour in OKLab, where equal steps look equally different. */
function oklab(color: number) {
  const [r, g, b] = [16, 8, 0].map((bit) => {
    const c = ((color >> bit) & 255) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
const distance = (a: number, b: number) => Math.hypot(...oklab(a).map((value, i) => value - oklab(b)[i]))
const lightness = (color: number) => oklab(color)[0]
const hex = (color: number) => `#${color.toString(16)}`

const threats = { ...behaviourColor, player: palette.player, ink: palette.ink }

function standsOut(ground: number, least: number, where: string) {
  for (const [name, color] of Object.entries(threats)) {
    const apart = distance(ground, color)
    assert.ok(apart >= least, `${name} on ${where} ${hex(ground)}: ${apart.toFixed(3)} is under ${least}`)
  }
}

test('every toy colour stands out on every floor, and on what lies on it', () => {
  for (const kind of worldKinds) {
    const { floor, second, seam, light, props } = rooms[kind]
    for (const ground of [floor, second, seam, light]) standsOut(ground, 0.13, kind)
    for (const prop of props) standsOut(prop, 0.085, kind)
    for (const wood of [palette.wood, palette.woodPale]) assert.ok(distance(floor, wood) >= 0.08, `${kind} obstacles`)
  }
})

test('floors are calm, pale to mid, and far lighter than the dark', () => {
  for (const kind of worldKinds) {
    const { floor, second, seam } = rooms[kind]
    assert.ok(lightness(floor) >= 0.68, `${kind} floor is too dim`)
    for (const mark of [second, seam]) {
      assert.ok(Math.abs(lightness(mark) - lightness(floor)) <= 0.07, `${kind} pattern ${hex(mark)} is too strong`)
    }
    assert.ok(lightness(floor) - lightness(palette.darknessBack) >= 0.35, `${kind} hides the dark`)
  }
})

test('the six rooms have floors you can tell apart', () => {
  for (const [i, a] of worldKinds.entries()) {
    for (const b of worldKinds.slice(i + 1)) {
      assert.ok(distance(rooms[a].floor, rooms[b].floor) >= 0.035, `${a} and ${b} share a floor`)
    }
  }
})
