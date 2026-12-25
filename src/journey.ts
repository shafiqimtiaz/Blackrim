import type { WeaponKind } from './arsenal.ts'
import type { Save } from './save.ts'
import { tuning } from './tuning.ts'
import { deal, draw, twistPool, type TwistKind } from './twists.ts'
import type { World } from './world.ts'
import { type WorldKind, worldKinds } from './worlds.ts'

const prizeKinds = ['shield', 'weapon', 'hourglass', 'coins'] as const
export type PrizeKind = (typeof prizeKinds)[number] | 'twist'
/** One way on: where its marker stands, where it leads and what it brings. */
export type Way = { x: number; region: WorldKind; prize: PrizeKind; weapon: WeaponKind | null; twist: TwistKind | null }
/** The way crossed is told by which side of `mid` the player is on at the border. */
export type Fork = { mid: number; ways: Way[] }

/** Where a run starts: the drift for a first run, else any region open to the player but the last run's. */
export function startRegion({ best, regions, lastStart }: Save, random: () => number): WorldKind {
  if (!best) return 'drift'
  const open = worldKinds.filter((kind) => tuning.fork.open.includes(kind) || regions.includes(kind))
  const pool = open.filter((kind) => kind !== lastStart)
  return pool[Math.floor(random() * pool.length)]
}

/** Up to two ways to regions not yet flown. One brings a twist, the other something else that is any use now. */
export function openFork(world: World) {
  const regions = draw(world, worldKinds.filter((kind) => !world.route.includes(kind)), 2)
  if (!regions.length) return
  const weapons = world.arsenal.offers()
  const [other] = draw(world, prizeKinds.filter((kind) =>
    kind === 'shield' ? !world.shield : kind === 'weapon' ? weapons.length : true), 1)
  const [twist] = deal(world, twistPool(world), 1)
  const twisted = twist ? Math.floor(world.random() * regions.length) : -1
  const mid = world.player.x
  const ways = regions.map((region, i): Way => {
    const x = mid + (regions.length > 1 ? (i * 2 - 1) * tuning.fork.aside : 0)
    if (i === twisted) return { x, region, prize: 'twist', weapon: null, twist }
    return { x, region, prize: other, weapon: other === 'weapon' ? draw(world, weapons, 1)[0] : null, twist: null }
  })
  world.fork = { mid, ways }
}

/** The way the player is headed, and would take if it crossed now. */
export const wayOf = ({ mid, ways }: Fork, x: number) => (ways.length > 1 && x >= mid ? 1 : 0)

/** At the border the side the player is on decides. A twist is had at once, other prizes come in just ahead. */
export function crossFork(world: World) {
  const { fork, player, borders } = world
  if (!fork || player.z > borders[borders.length - 1]) return
  const { region, prize, weapon, twist } = fork.ways[wayOf(fork, player.x)]
  world.fork = null
  world.route.push(region)
  world.events.push({ type: 'region', kind: region })
  const at = { x: player.x, z: player.z - tuning.fork.prizeAhead }
  world.offeredAt = player.z
  if (twist) world.gain(twist)
  else if (prize === 'shield' || prize === 'hourglass') world.drop(prize, at)
  // Weapons may have filled the ship since the way was offered. Then it pays coins.
  else if (weapon && world.arsenal.offers().includes(weapon)) world.drop('weapon', at, 0, { weapon })
  else for (let i = 0; i < tuning.fork.coins; i++) world.drop('coin', at, 0.45)
}
