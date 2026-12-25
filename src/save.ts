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
}

export const newSave = (): Save => ({
  coins: 0, best: 0, muted: false, character: 'sprocket', runs: {}, giftAt: 0,
})

export const load = (): Save => ({ ...newSave(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') })

export const store = (save: Save) => localStorage.setItem(KEY, JSON.stringify(save))
