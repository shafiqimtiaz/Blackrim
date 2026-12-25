import { type Goal, newGoals } from './goals.ts'
import type { CharacterKind } from './lobby.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

const KEY = 'time-sprint'

/** What outlives a run. */
export type Save = {
  coins: number
  best: number
  muted: boolean
  character: CharacterKind
  /** Runs left with each character from a pod. */
  runs: Partial<Record<CharacterKind, number>>
  /** When the next free coins are ready. */
  giftAt: number
  /** Hard mode opens once the best score is high enough, and keeps its own best. */
  hard: boolean
  bestHard: number
  /** Times the hint on how to stop time has been shown. */
  stopHints: number
  /** And the one on what a captain is. */
  captainHints: number
  goals: Goal[]
}

export const newSave = (): Save => ({
  coins: 0, best: 0, muted: false, character: 'needle', runs: {}, giftAt: 0, hard: false, bestHard: 0, stopHints: 0, captainHints: 0,
  goals: newGoals(),
})

/** Characters from older builds, and who took over their runs. */
const heirs: Record<string, CharacterKind> = {
  sprocket: 'needle', dart: 'seeker', kettle: 'mortar', lantern: 'lance',
  robot: 'needle', top: 'halo', globe: 'frost', alarm: 'pulsar', dealer: 'fantail', knight: 'scythe', marbler: 'nova',
  torch: 'lance', magnet: 'seeker', grabber: 'caliper', yoyo: 'tether', galleon: 'corsair', submarine: 'helix',
  drummer: 'breaker', biplane: 'mortar', starship: 'trident',
}

export function read(stored: string | null): Save {
  const save: Save = { ...newSave(), ...JSON.parse(stored ?? '{}') }
  // A ship that no build knows any more would break the start area, so it gives way to the starter.
  const known = (kind: string): kind is CharacterKind => Object.hasOwn(tuning.characters, kind)
  const character = heirs[save.character] ?? save.character
  save.character = known(character) ? character : 'needle'
  save.runs = Object.fromEntries(
    Object.entries(save.runs).map(([kind, runs]) => [heirs[kind] ?? kind, runs]).filter(([kind]) => known(kind as string)),
  )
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
