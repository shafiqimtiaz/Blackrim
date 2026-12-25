import type { CharacterKind } from './lobby.ts'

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
}

export const newSave = (): Save => ({
  coins: 0, best: 0, muted: false, character: 'hare', runs: {}, giftAt: 0, hard: false, bestHard: 0,
})

/** Characters from builds before the animals, and who took over their runs. */
const heirs: Record<string, CharacterKind> = {
  sprocket: 'hare', dart: 'octopus', kettle: 'pteranodon', globe: 'penguin', top: 'stegosaur', lantern: 'narwhal',
}

export function read(stored: string | null): Save {
  const save: Save = { ...newSave(), ...JSON.parse(stored ?? '{}') }
  save.character = heirs[save.character] ?? save.character
  save.runs = Object.fromEntries(Object.entries(save.runs).map(([kind, runs]) => [heirs[kind] ?? kind, runs]))
  return save
}

export const load = () => read(localStorage.getItem(KEY))

export const store = (save: Save) => localStorage.setItem(KEY, JSON.stringify(save))
