import { type WeaponKind, weaponKinds } from './arsenal.ts'
import { type Enemy, enemyStats } from './enemies.ts'
import { tuning } from './tuning.ts'
import type { TwistKind } from './twists.ts'
import { overlaps, type Point, type World } from './world.ts'

export type ComboKind = keyof typeof tuning.combos
export const comboKinds = Object.keys(tuning.combos) as ComboKind[]

const holds = ({ twists, arsenal }: World, half: string) =>
  (weaponKinds as string[]).includes(half) ? arsenal.levels[half as WeaponKind] > 0 : twists.has(half as TwistKind)

/** The combo that gaining this twist or weapon would make, if it would make one. */
export const completes = (world: World, half: string) =>
  comboKinds.find((kind) => {
    const { halves } = tuning.combos[kind]
    return halves.includes(half) && !holds(world, half) && halves.every((other) => other === half || holds(world, other))
  })

/** Whether two twists make a combo between them. */
export const pairs = (a: string, b: string) =>
  comboKinds.some((kind) => a !== b && tuning.combos[kind].halves.includes(a) && tuning.combos[kind].halves.includes(b))

/** Called whenever a twist or a weapon is gained. One that has lost a half comes apart. */
export function formCombos(world: World) {
  for (const combo of comboKinds) {
    if (!tuning.combos[combo].halves.every((half) => holds(world, half))) world.combos.delete(combo)
    else if (!world.combos.has(combo)) {
      world.combos.add(combo)
      world.events.push({ type: 'combo', combo })
    }
  }
}

/** Ninepins: the frozen one goes off the way it was struck, and counts as no enemy's threat any more. */
export function bowl(world: World, pin: Enemy, push: Point) {
  const { speedX, travel } = tuning.combos.pins
  // A blow with no way to it sends it from the player.
  const by = push.x || push.z ? push : { x: pin.x - world.player.x, z: pin.z - world.player.z }
  const length = Math.hypot(by.x, by.z) || 1
  pin.pushX = (by.x / length) * speedX
  pin.pushZ = (by.z / length) * speedX
  pin.slide = travel
  // Still cased in ice for as long as it slides.
  pin.frozen = travel * 2
  world.events.push({ type: 'hit' })
}

/** Pins break what they run into, and themselves where they stop. */
export function strikePins(world: World) {
  const { damage } = tuning.combos.pins
  for (const pin of world.enemies.items.slice(0, world.enemies.count).filter((enemy) => enemy.slide)) {
    const size = enemyStats[pin.kind]
    const push = { x: pin.pushX / 4, z: pin.pushZ / 4 }
    const hit =
      world.enemies.find((other) => !other.slide && overlaps(pin, size, other, enemyStats[other.kind])) ??
      world.obstacles.find((rock) => overlaps(pin, size, rock, tuning.obstacles[rock.kind]))
    if (hit) {
      world.events.push({ type: 'knock', x: (pin.x + hit.x) / 2, z: (pin.z + hit.z) / 2 })
      world.damage(hit, damage, push)
      // What stands up to it stops it. A frozen one goes off as a pin instead.
      if (hit.hits > 0 && !('slide' in hit && hit.slide)) pin.slide = -1
    }
    if (pin.slide > 0) continue
    pin.slide = pin.frozen = 0
    world.damage(pin, Infinity)
  }
}
