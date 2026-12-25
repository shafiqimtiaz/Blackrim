import assert from 'node:assert/strict'
import { test } from 'node:test'
import { behaviourColor, palette, regions } from './palette.ts'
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

test('the dark stays dark in every region, and every threat burns far brighter', () => {
  for (const kind of worldKinds) {
    const { void: dark, gas } = regions[kind]
    assert.ok(lightness(dark) <= 0.16, `${kind} is too light`)
    for (const cloud of gas) assert.ok(lightness(cloud) <= 0.32, `${kind} has gas that is too light`)
    for (const [name, color] of Object.entries(behaviourColor)) {
      for (const ground of [dark, ...gas]) {
        assert.ok(lightness(color) - lightness(ground) >= 0.3, `${name} is lost in the ${kind}`)
      }
    }
  }
})

test('no two behaviours share a colour, and even the darkest hull shows', () => {
  const colors = Object.entries(behaviourColor)
  for (const [i, [name, color]] of colors.entries()) {
    for (const [other, against] of colors.slice(i + 1)) {
      assert.ok(distance(color, against) >= 0.09, `${name} looks like ${other}`)
    }
  }
  for (const kind of worldKinds) assert.ok(distance(palette.night, regions[kind].void) >= 0.13, `hulls vanish in the ${kind}`)
})
