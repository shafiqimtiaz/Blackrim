import { isBoss } from './enemies.ts'
import { characterKinds, type CharacterKind } from './lobby.ts'
import type { Save } from './save.ts'
import { tuning } from './tuning.ts'
import type { GameEvent, World } from './world.ts'

/** One frame of a run, and what only a look back over it can tell. */
type Frame = {
  world: World
  events: GameEvent[]
  seconds: number
  /** Under way: past the line, moving or not, but not lost and not waiting on the player. */
  live: boolean
  /** Cells flown back towards the hole since the ship last rested. */
  back: number
  /** Whether any coin has been picked up this run. */
  paid: boolean
  /** Combos ever made, this run's and all before. */
  found: number
}

type Dare = {
  say: string
  goal: number
  /** How far along it is now, from how far it was a frame ago. */
  count(had: number, frame: Frame): number
}

/** So many of something in one run. */
const tally = (say: string, goal: number, is: (event: GameEvent, world: World) => boolean): Dare =>
  ({ say, goal, count: (had, { events, world }) => had + events.filter((event) => is(event, world)).length })

/** Seconds that something holds at a stretch. */
const hold = (say: string, goal: number, holds: (world: World) => boolean): Dare =>
  ({ say, goal, count: (had, { world, seconds, live }) => (live && holds(world) ? had + seconds : 0) })

const bossFalls = (event: GameEvent) => event.type === 'kill' && isBoss(event.kind)

/** Every ship but the Needle is won with one of these, within one run, and stays won. */
export const dares: Record<Exclude<CharacterKind, 'needle'>, Dare> = {
  halo: tally('Nearly get hit 12 times', 12, ({ type }) => type === 'close'),
  frost: hold('Freeze! Not a twitch for 5 seconds', 5, ({ velocity, stopTravel }) =>
    !velocity.x && !velocity.z && stopTravel <= 0),
  pulsar: tally('Dive through a gate and live', 1, ({ type }) => type === 'prize'),
  // Waves are counted as they come: a hard run starts further on.
  fantail: {
    say: 'Reach a 4th wave and snub every coin', goal: 4,
    count: (had, { events, paid }) => (paid ? had : had + events.filter(({ type }) => type === 'wave').length),
  },
  scythe: {
    say: 'Mow down 8 in one breath', goal: 8,
    count: (had, { events }) => Math.max(had, ...events.map((event) => (event.type === 'breath' ? event.count : 0))),
  },
  nova: tally('Feed yourself to the black hole', 1, (event) => event.type === 'death' && event.cause === 'hole'),
  lance: hold('Stare down the hole at ×5 for 5 seconds', 5, (world) => world.multiplier === 5),
  seeker: tally('Topple 3 captains', 3, ({ type }) => type === 'rout'),
  caliper: { say: "Rob your own wreck's weapon", goal: 1, count: (_, { world }) => +world.wreckTaken },
  tether: { say: 'Charge a long way back at the hole in one go', goal: 3, count: (_, { live, back }) => (live ? back : 0) },
  corsair: tally('Hoard 40 coins', 40, ({ type }) => type === 'coin'),
  helix: { say: 'Juggle 5 twists at once', goal: 5, count: (_, { world }) => world.twists.size },
  breaker: tally('Bonk 5 enemies with rocks', 5, (event) => event.type === 'knock' && event.rock === true),
  mortar: tally('Stop time 3 times', 3, ({ type }) => type === 'stop'),
  trident: { say: 'Find 2 combos', goal: 2, count: (_, { found }) => found },
  graviton: tally('Beat 2 bosses', 2, bossFalls),
}
const dareKinds = Object.keys(dares) as (keyof typeof dares)[]

/** The twist a ship brings into the picks, if it brings one. */
export function joins(kind: CharacterKind): string {
  const twist = Object.values(tuning.twists).find((twist) => 'ship' in twist && twist.ship === kind)
  return twist ? `the ${twist.name} joins the picks` : ''
}

/** How one run is doing on every dare. It only ever looks at the real world, never at the replay's. */
export class Tally {
  /** The furthest along each got. */
  best: Partial<Record<CharacterKind, number>> = {}
  won: CharacterKind[] = []
  private now: Partial<Record<CharacterKind, number>> = {}
  private from = Infinity
  private paid = false

  /** Returns the ships this frame has won, already put in the save. */
  update(save: Save, world: World, events: GameEvent[], seconds: number): CharacterKind[] {
    if (world.lobby) return []
    const { player, velocity, started, choice, death } = world
    // A ship at rest starts the next go from where it is.
    this.from = velocity.x || velocity.z ? Math.min(this.from, player.z) : player.z
    this.paid ||= events.some(({ type }) => type === 'coin')
    const live = started && !choice && !death
    const frame = { world, events, seconds, live, back: player.z - this.from, paid: this.paid, found: save.found.length }
    const fresh = dareKinds.filter((kind) => {
      const { count, goal } = dares[kind]
      const now = (this.now[kind] = count(this.now[kind] ?? 0, frame))
      this.best[kind] = Math.max(this.best[kind] ?? 0, now)
      return now >= goal && !save.won.includes(kind)
    })
    save.won.push(...fresh)
    this.won.push(...fresh)
    return fresh
  }

  /** The ship to show at the end: one won in this run, else the locked one it came nearest to. */
  nearest(save: Save): keyof typeof dares | undefined {
    const won = this.won.at(-1) as keyof typeof dares | undefined
    if (won) return won
    const share = (kind: keyof typeof dares) => (this.best[kind] ?? 0) / dares[kind].goal
    return characterKinds
      .filter((kind): kind is keyof typeof dares => !save.won.includes(kind))
      .sort((a, b) => share(b) - share(a))[0]
  }
}
