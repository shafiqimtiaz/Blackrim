// The music as data. D minor, 120 beats a minute, sixteen bars, so every layer of every region lines up.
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
const Dm = chord(38, 57, 62, 64, 65)
const Bb = chord(34, 58, 62, 65, 69)
const Gm = chord(43, 55, 58, 62, 65)
const F = chord(41, 57, 60, 65, 67)
const C = chord(36, 55, 60, 62, 64)
const Asus = chord(33, 57, 62, 64, 69)
const A = chord(33, 57, 61, 64, 69)

/** One chord a bar, in four lines of four. */
export const chords: Chord[] = [Dm, Bb, Gm, A, Dm, Bb, F, C, Dm, Bb, Gm, Asus, Bb, C, Dm, A]

/** A note of a melody: the beat it starts on, its MIDI number, and its length in beats. */
type Note = [beat: number, note: number, beats: number]

// The motif that every region shares: up a fifth, a half step that hurts, and a fall past home.
export const motif: Note[] = [[0, 62, 1.5], [1.5, 69, 1.5], [3, 70, 1], [4, 69, 2], [6, 65, 1], [7, 64, 1]]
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
/** An answer as written: its raised C sharp is not a step of the scale. */
const answer = (bar: number, notes: Note[]): Note[] => notes.map(([beat, note, beats]) => [bar * 4 + beat, note, beats])

/** The high melody: the motif opens every line, and each line answers it its own way. */
export const melody: Note[] = [
  ...phrase(0, motif),
  ...answer(2, [[0, 67, 1.5], [1.5, 70, 1.5], [3, 74, 1], [4, 73, 3], [7, 69, 1]]),
  ...phrase(4, motif),
  ...answer(6, [[0, 72, 1.5], [1.5, 69, 1.5], [3, 72, 1], [4, 76, 2], [6, 74, 1], [7, 72, 1]]),
  ...phrase(8, motif),
  ...answer(10, [[0, 74, 1.5], [1.5, 70, 1.5], [3, 67, 1], [4, 69, 2], [6, 74, 1], [7, 76, 1]]),
  ...phrase(12, motif, -2),
  ...answer(14, [[0, 77, 1.5], [1.5, 76, 1.5], [3, 74, 1], [4, 73, 2], [6, 69, 1], [7, 73, 1]]),
]

/** Sixteen steps to a bar: x strikes, o strikes softly. */
export type Pattern = string
export const hits = (pattern: Pattern): [step: number, force: number][] =>
  [...pattern].flatMap((mark, i) => (mark === '.' ? [] : [[i, mark === 'x' ? 1 : 0.5]] as [number, number][]))

export type Instrument = 'glass' | 'grit' | 'halo' | 'hollow' | 'swarm' | 'blaze' | 'seq' | 'chime'
export type PadTone = 'void' | 'rust' | 'aurora' | 'hull' | 'static' | 'corona'
export type BassTone = 'sub' | 'grind' | 'pulse'
export type Drum = 'kick' | 'clap' | 'hat' | 'tom' | 'clang'

type Region = {
  pad: PadTone
  lead: Instrument
  bass: { tone: BassTone; pattern: Pattern }
  /** An arpeggio on the chord's own notes, and how many octaves up. */
  figure?: { with: Instrument; pattern: Pattern; octave: number }
  drums?: Partial<Record<Drum, Pattern>>
}

export const worldScores: Record<WorldKind, Region> = {
  drift: {
    pad: 'void', lead: 'glass', bass: { tone: 'sub', pattern: 'x...............' },
    figure: { with: 'seq', pattern: 'o.........o.....', octave: 1 },
  },
  belt: {
    pad: 'rust', lead: 'grit', bass: { tone: 'grind', pattern: 'x.ox..x.o.xo..xo' },
    drums: { tom: '......x....o..xo', clang: '....x.......x...', hat: 'o.o.o.o.o.o.o.oo' },
  },
  nebula: {
    pad: 'aurora', lead: 'halo', bass: { tone: 'sub', pattern: 'x.........o.....' },
    figure: { with: 'glass', pattern: 'o.o.o.o.o.o.o.o.', octave: 1 },
    drums: { hat: '..o...o...o...o.' },
  },
  graveyard: {
    pad: 'hull', lead: 'hollow', bass: { tone: 'sub', pattern: 'x.........x.....' },
    figure: { with: 'chime', pattern: '......x......o..', octave: 1 },
    drums: { clang: 'x...............', tom: '........x.....o.' },
  },
  hive: {
    pad: 'static', lead: 'swarm', bass: { tone: 'pulse', pattern: 'x.ox.ox.ox.ox.o.' },
    figure: { with: 'seq', pattern: '..o..x.o..o.x.oo', octave: 2 },
    drums: { hat: 'oxooxooxooxooxoo' },
  },
  rim: {
    pad: 'corona', lead: 'blaze', bass: { tone: 'grind', pattern: '..xx..xx..xx..xx' },
    figure: { with: 'seq', pattern: 'xoooxoooxoooxooo', octave: 1 },
    drums: { kick: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...xx', tom: '..............oo' },
  },
}
