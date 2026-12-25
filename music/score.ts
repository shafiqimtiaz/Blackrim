// The music as data. D minor, 120 beats a minute, sixteen bars, so every layer of every world lines up.
import type { WorldKind } from '../src/worlds.ts'

export const BEAT = 0.5
export const BAR = BEAT * 4
export const BARS = 16
/** The loop every stem divides: sixteen bars. */
export const LOOP = BAR * BARS
/** Each file repeats this much of its loop at both ends, so the codec's edges are never played. */
export const PAD = 0.5

type Chord = { bass: number; notes: number[] }
const chord = (bass: number, ...notes: number[]): Chord => ({ bass, notes })
const Dm9 = chord(38, 57, 60, 64, 65)
const Bb = chord(34, 58, 62, 65, 69)
const F = chord(41, 57, 60, 64, 65)
const C = chord(36, 55, 60, 62, 64)
const Gm9 = chord(43, 58, 62, 65, 69)
const Asus = chord(33, 57, 62, 64, 67)
const A7 = chord(33, 57, 61, 64, 67)
const Am7 = chord(45, 57, 60, 64, 67)
const Dm = chord(38, 57, 62, 65, 69)

/** One chord a bar: a first half that leaves home, and a second that comes back to it. */
export const chords: Chord[] = [Dm9, Bb, F, C, Dm9, Bb, Gm9, Asus, Bb, C, Am7, Dm, Gm9, Bb, Asus, A7]

/** A note of a melody: the beat it starts on, its MIDI number, and its length in beats. */
type Note = [beat: number, note: number, beats: number]

// The motif that every world shares: a hop up a fourth, a step on, and a long fall home.
const motif: Note[] = [[0, 69, 0.75], [0.75, 74, 0.75], [1.5, 76, 0.5], [2, 77, 1.5], [3.5, 76, 0.5], [4, 74, 1], [5, 69, 2]]
const scale = [0, 2, 3, 5, 7, 8, 10]
/** Moves a note by steps of D minor, so the motif stays in key wherever it starts. */
export function inKey(note: number, steps: number) {
  const from = note - 62
  const degree = Math.floor(from / 12) * 7 + scale.findIndex((s) => s >= ((from % 12) + 12) % 12)
  const to = degree + steps
  return 62 + Math.floor(to / 7) * 12 + scale[((to % 7) + 7) % 7]
}
const phrase = (bar: number, notes: Note[], steps = 0): Note[] =>
  notes.map(([beat, note, beats]) => [bar * 4 + beat, inKey(note, steps), beats])

/** Where the motif is heard unchanged: the music box doubles it there in every world. */
export const refrain: Note[] = [...phrase(0, motif), ...phrase(4, motif)]

/** The high melody: the motif, an answer, the motif again, and a climb that leads back to the top. */
export const melody: Note[] = [
  ...phrase(0, motif),
  ...phrase(2, [[0, 72, 1], [1, 77, 1], [2, 76, 1], [3, 72, 1], [4, 74, 1.5], [5.5, 72, 0.5], [6, 67, 2]]),
  ...phrase(4, motif),
  ...phrase(6, [[0, 70, 0.75], [0.75, 74, 0.75], [1.5, 77, 0.5], [2, 81, 2], [4, 74, 1.5], [5.5, 76, 0.5], [6, 76, 2]]),
  ...phrase(8, motif, 2),
  ...phrase(10, [[0, 76, 0.75], [0.75, 72, 0.75], [1.5, 69, 0.5], [2, 72, 2], [4, 74, 3], [7, 76, 1]]),
  ...phrase(12, motif, -1),
  ...phrase(14, [[0, 69, 0.5], [0.5, 74, 0.5], [1, 76, 1], [2, 74, 0.5], [2.5, 76, 0.5], [3, 81, 1], [4, 73, 2], [6, 76, 1], [7, 73, 1]]),
]

/** Sixteen steps to a bar: x strikes, o strikes softly. */
export type Pattern = string
export const hits = (pattern: Pattern): [step: number, force: number][] =>
  [...pattern].flatMap((mark, i) => (mark === '.' ? [] : [[i, mark === 'x' ? 1 : 0.55]] as [number, number][]))

export type Instrument =
  | 'musicBox' | 'feltPiano' | 'glasses' | 'marimba' | 'whistle' | 'ukulele' | 'celesta' | 'bowedSaw' | 'keys'
export type PadTone = 'felt' | 'tin' | 'water' | 'breeze' | 'dust' | 'oil'
export type Drum = 'pans' | 'bubbles' | 'blocks' | 'creaks' | 'clockwork'

type World = {
  pad: PadTone
  lead: Instrument
  /** How the bass moves through a bar, and what plays it. */
  bass: Pattern
  plucked?: boolean
  /** Steady plucks above the pad, for rooms whose bed would be lost on a phone's speaker. */
  comb?: Instrument
  /** A figure on the chord's own notes that gives the bed its colour, and how high it sits. */
  figure?: { with: Instrument; pattern: Pattern; octave: number }
  /** Quiet percussion that belongs to the place. */
  drum?: { sound: Drum; pattern: Pattern }
}

export const worldScores: Record<WorldKind, World> = {
  bedroom: {
    pad: 'felt', lead: 'musicBox', comb: 'musicBox', bass: 'x.......o.......',
    figure: { with: 'feltPiano', pattern: 'o...o...o...o...', octave: 0 },
  },
  kitchen: {
    pad: 'tin', lead: 'glasses', bass: 'x.....o...x.o...', plucked: true,
    drum: { sound: 'pans', pattern: 'x.o.o.x.o.o.x.oo' },
  },
  bathroom: {
    pad: 'water', lead: 'marimba', comb: 'marimba', bass: 'x...........o...',
    figure: { with: 'marimba', pattern: 'o..o..o...o..o..', octave: 0 },
    drum: { sound: 'bubbles', pattern: '..o....x.....o.o' },
  },
  garden: {
    pad: 'breeze', lead: 'whistle', bass: 'x.....x.x.......', plucked: true,
    figure: { with: 'ukulele', pattern: 'x..ox.o.x..ox.o.', octave: 0 },
    drum: { sound: 'blocks', pattern: '..x...o...x..o.o' },
  },
  attic: {
    pad: 'dust', lead: 'bowedSaw', comb: 'celesta', bass: 'x...............',
    figure: { with: 'celesta', pattern: '....o.......o.o.', octave: 2 },
    drum: { sound: 'creaks', pattern: '......o.........' },
  },
  workshop: {
    pad: 'oil', lead: 'keys', comb: 'keys', bass: 'x..x..x...x.x...',
    figure: { with: 'keys', pattern: '..x...x...x...x.', octave: 0 },
    drum: { sound: 'clockwork', pattern: 'x.o.x.o.x.o.x.oo' },
  },
}
