import type { WeaponKind } from './arsenal.ts'
import type { Save } from './save.ts'
import { tuning } from './tuning.ts'
import { offerTwists, twistKinds } from './twists.ts'
import type { World } from './world.ts'
import { type WorldKind, worldKinds } from './worlds.ts'

export type PrizeKind = 'shield' | 'weapon' | 'hourglass' | 'coins' | 'pick'
const prizeKinds: PrizeKind[] = ['shield', 'weapon', 'hourglass', 'coins', 'pick']
/** One way on: where its marker stands, where it leads and what lies just past it. */
export type Way = { x: number; region: WorldKind; prize: PrizeKind; weapon: WeaponKind | null }
/** The way crossed is told by which side of `mid` the player is on at the border. */
export type Fork = { mid: number; ways: Way[] }

/** Where a run starts: the drift for a first run, else any region open to the player but the last run's. */
export function startRegion({ best, regions, lastStart }: Save, random: () => number): WorldKind {
  if (!best) return 'drift'
  const open = worldKinds.filter((kind) => tuning.fork.open.includes(kind) || regions.includes(kind))
  const pool = open.filter((kind) => kind !== lastStart)
  return pool[Math.floor(random() * pool.length)]
}

const draw = <T>(world: World, from: T[], count: number) =>
  Array.from({ length: Math.min(count, from.length) }, () => from.splice(Math.floor(world.random() * from.length), 1)[0])

/** Up to two ways to regions not yet flown, each with a prize of its own that is any use now. */
export function openFork(world: World) {
  const regions = draw(world, worldKinds.filter((kind) => !world.route.includes(kind)), 2)
  if (!regions.length) return
  const weapons = world.arsenal.offers()
  const useful: Partial<Record<PrizeKind, boolean>> = {
    shield: !world.shield,
    weapon: weapons.length > 0,
    pick: twistKinds.some((kind) => !world.twists.has(kind)),
  }
  const prizes = draw(world, prizeKinds.filter((kind) => useful[kind] ?? true), regions.length)
  const mid = world.player.x
  const ways = regions.map((region, i) => {
    const x = mid + (regions.length > 1 ? (i * 2 - 1) * tuning.fork.aside : 0)
    const weapon = prizes[i] === 'weapon' ? draw(world, [...weapons], 1)[0] : null
    return { x, region, prize: prizes[i], weapon }
  })
  world.fork = { mid, ways }
}

/** The way the player is headed, and would take if it crossed now. */
export const wayOf = ({ mid, ways }: Fork, x: number) => (ways.length > 1 && x >= mid ? 1 : 0)

/** At the border the side the player is on decides, and that way's prize comes in just ahead. */
export function crossFork(world: World) {
  const { fork, player, borders } = world
  if (!fork || player.z > borders[borders.length - 1]) return
  const { region, prize, weapon } = fork.ways[wayOf(fork, player.x)]
  world.fork = null
  world.route.push(region)
  world.events.push({ type: 'region', kind: region })
  const at = { x: player.x, z: player.z - tuning.fork.prizeAhead }
  if (prize === 'pick') offerTwists(world)
  else if (prize === 'shield' || prize === 'hourglass') world.drop(prize, at)
  // The boss's own weapons may have filled the ship since the way was offered. Then it pays coins.
  else if (weapon && world.arsenal.offers().includes(weapon)) world.drop('weapon', at, 0, weapon)
  else for (let i = 0; i < tuning.fork.coins; i++) world.drop('coin', at, 0.45)
}
