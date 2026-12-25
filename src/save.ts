import { type WeaponKind, weaponKinds } from './arsenal.ts'
import type { ComboKind } from './combos.ts'
import type { EnemyKind } from './enemies.ts'
import type { CharacterKind } from './lobby.ts'
import { tuning } from './tuning.ts'
import type { TwistKind } from './twists.ts'
import type { Death, World } from './world.ts'
import { type WorldKind, worldKinds } from './worlds.ts'

const KEY = 'time-sprint'

/** Where the last ship died, what it flew and one weapon it still holds. */
export type Wreck = { z: number; character: CharacterKind; weapon: WeaponKind }

/** Whatever got the player: how often running, and the power the ship held the last time. */
export type Rival = { kind: EnemyKind; wins: number; twist: TwistKind | null }

/** One run as it went, for the player to copy and hand on. It never leaves the phone by itself. */
export type Run = {
  /** Seconds lived. */
  at: number
  region: WorldKind
  cause: Death
  score: number
  /** Seconds until "Fly again", or null if it was never tapped. */
  again: number | null
}

/** What outlives a run. */
export type Save = {
  coins: number
  best: number
  muted: boolean
  character: CharacterKind
  /** Ships won by their dares, for good. */
  won: CharacterKind[]
  /** When the next free coins are ready. */
  giftAt: number
  /** Hard mode opens once the best score is high enough, and keeps its own best. */
  hard: boolean
  bestHard: number
  /** Times the hint on how to stop time has been shown. */
  stopHints: number
  /** Powers stolen, up to where the label on a captain need not say how any more. */
  steals: number
  wreck: Wreck | null
  rival: Rival | null
  /** Regions flown into, which runs can then start in, and where the last run started. */
  regions: WorldKind[]
  lastStart: WorldKind | null
  log: Run[]
  /** Combos ever made. */
  found: ComboKind[]
}

export const newSave = (): Save => ({
  coins: 0, best: 0, muted: false, character: 'needle', won: ['needle'], giftAt: 0, hard: false, bestHard: 0, stopHints: 0, steals: 0,
  wreck: null, rival: null, regions: [], lastStart: null, log: [], found: [],
})

/** Characters from older builds, and who took their place. */
const heirs: Record<string, CharacterKind> = {
  sprocket: 'needle', dart: 'seeker', kettle: 'mortar', lantern: 'lance',
  robot: 'needle', top: 'halo', globe: 'frost', alarm: 'pulsar', dealer: 'fantail', knight: 'scythe', marbler: 'nova',
  torch: 'lance', magnet: 'seeker', grabber: 'caliper', yoyo: 'tether', galleon: 'corsair', submarine: 'helix',
  drummer: 'breaker', biplane: 'mortar', starship: 'trident',
}

export function read(stored: string | null): Save {
  // Older builds rented ships by the run, and had goals.
  const { runs = {}, goals: _, ...kept } = JSON.parse(stored ?? '{}')
  const save: Save = { ...newSave(), ...kept }
  // A ship that no build knows any more would break the start area, so it gives way to the starter.
  const known = (kind: string): kind is CharacterKind => Object.hasOwn(tuning.characters, kind)
  const current = (kind: string) => {
    const heir = heirs[kind] ?? kind
    return known(heir) ? heir : 'needle'
  }
  save.character = current(save.character)
  save.regions = save.regions.filter((kind) => worldKinds.includes(kind))
  save.found = save.found.filter((kind) => Object.hasOwn(tuning.combos, kind))
  const { wreck } = save
  if (wreck) {
    save.wreck = Object.hasOwn(tuning.weapons, wreck.weapon) ? { ...wreck, character: current(wreck.character) } : null
  }
  const { rival } = save
  if (rival) {
    const { kind, wins, twist } = rival
    const enemy = Object.hasOwn(tuning.enemies, kind) || Object.hasOwn(tuning.bosses, kind)
    save.rival = enemy
      ? { kind, wins: Math.floor(wins) || 1, twist: Object.hasOwn(tuning.twists, twist ?? '') ? twist : null }
      : null
  }
  // A ship still rented, or last flown, is kept.
  const rented = Object.keys(runs).filter((kind) => runs[kind] > 0)
  save.won = [...new Set(['needle', ...save.won, ...rented, save.character].map(current))]
  return save
}

export const hardOpen = (save: Save) => save.best >= tuning.hard.atBest

export const bestOf = (save: Save, hard: boolean) => (hard ? save.bestHard : save.best)

/** Hard runs keep their own best. Returns whether this score beat it. */
export function record(save: Save, score: number, hard: boolean): boolean {
  if (score <= bestOf(save, hard)) return false
  save[hard ? 'bestHard' : 'best'] = score
  return true
}

/** A new one takes the old one's place. It holds a weapon the ship carried, or any if it had none. */
export function leaveWreck(save: Save, { player, character, arsenal }: World, random: () => number) {
  const carried = weaponKinds.filter((kind) => arsenal.levels[kind])
  const from = carried.length ? carried : weaponKinds
  save.wreck = { z: player.z, character, weapon: from[Math.floor(random() * from.length)] }
}

/** What got the player waits for the next run. The same kind again has won once more. */
export function noteKiller(save: Save, kind: EnemyKind, { twists }: World) {
  const wins = save.rival?.kind === kind ? save.rival.wins + 1 : 1
  save.rival = { kind, wins, twist: [...twists].at(-1) ?? null }
}

/** The step of `tuning.rival` for so many wins. */
export const byWins = (steps: number[], wins: number) => steps[Math.max(0, Math.min(wins, steps.length) - 1)]

export const logRun = (save: Save, run: Run) => (save.log = [...save.log, run].slice(-tuning.runLog.kept))

export const runLines = (log: Run[]) =>
  log.map(({ at, region, cause, score, again }) =>
    `${Math.round(at)} s, ${region}, ${cause}, score ${score}, again ${again === null ? '-' : `${again.toFixed(1)} s`}`,
  ).join('\n')

export const collectCoin = (save: Save, hard: boolean) => (save.coins += hard ? tuning.hard.coins : 1)

/** Why the lost run can't be rewound, or nothing if it can. */
export function rewindRefusal(save: Save, world: World): string {
  if (world.revived) return 'Only once a run'
  if (world.collapsing) return 'Not from the collapse'
  const { price } = tuning.revive
  return save.coins < price ? `Needs ${price} coins, you have ${save.coins}` : ''
}

/** Pays for a rewind. False if there can't be one. */
export function payRewind(save: Save, world: World) {
  if (!world.death || rewindRefusal(save, world)) return false
  save.coins -= tuning.revive.price
  return true
}

export const load = () => read(localStorage.getItem(KEY))

export const store = (save: Save) => localStorage.setItem(KEY, JSON.stringify(save))
