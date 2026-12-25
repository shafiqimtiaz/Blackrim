// The music as data. D minor, one beat a second, eight long bars, so every layer of every region lines up.
import type { WorldKind } from '../src/worlds.ts'

export const BEAT = 1
export const BAR = BEAT * 4
export const BARS = 8
/** The loop every stem divides. */
export const LOOP = BAR * BARS
/** Each file repeats this much of its loop at both ends, so the codec's edges are never played. */
export const PAD = 0.5

type Chord = { bass: number; notes: number[] }
const chord = (bass: number, ...notes: number[]): Chord => ({ bass, notes })

/** One chord a bar. Each keeps two or three notes of the last, so they drift into one another and none resolves. */
export const chords: Chord[] = [
  chord(38, 57, 62, 64, 65), // D minor, with its ninth
  chord(34, 57, 60, 62, 65), // B flat
  chord(41, 55, 57, 60, 64), // F
  chord(36, 55, 60, 62, 64), // C
  chord(43, 57, 58, 62, 65), // G minor
  chord(34, 57, 62, 64, 65), // B flat, its raised fourth on top
  chord(45, 55, 60, 62, 64), // A, held open
  chord(33, 57, 62, 64, 67), // A, lower
]

/** A note of a melody: the beat it starts on, its MIDI number, and its length in beats. */
type Note = [beat: number, note: number, beats: number]
/** A few long notes with room between them for their echoes: up a fourth, a step beyond, and a slow fall home. */
export const melody: Note[] = [
  [0, 69, 2.5], [3, 74, 4], [9, 76, 3], [13, 72, 2.5], [17, 70, 2], [19, 74, 3.5], [24, 69, 2], [26, 67, 1.5], [28, 64, 3],
]
/** The notes of D minor, from C. */
export const scale = [0, 2, 4, 5, 7, 9, 10]

/** Sixteen steps to a bar: x strikes, o strikes softly. */
export type Pattern = string
export const hits = (pattern: Pattern): [step: number, force: number][] =>
  [...pattern].flatMap((mark, i) => (mark === '.' ? [] : [[i, mark === 'x' ? 1 : 0.5]] as [number, number][]))

export type Instrument = 'glass' | 'whale' | 'choir' | 'sonar' | 'ghost' | 'horns' | 'star'
export type Texture = 'wind' | 'rocks' | 'shimmer' | 'groans' | 'chitter' | 'fire'

type Region = {
  /** How bright the chords are, in hertz, and how much a breath of air runs through them. */
  pad: { width: number; cutoff: number; air: number; top: number }
  lead: Instrument
  /** The bass swells this many times a bar. */
  throb: number
  /** Far lights: a few of the chord's own notes, high up. */
  figure: { with: Instrument; pattern: Pattern; octave: number }
  texture: Texture
}

export const worldScores: Record<WorldKind, Region> = {
  drift: {
    pad: { width: 0, cutoff: 1600, air: 0.5, top: 0.9 }, lead: 'glass', throb: 1, texture: 'wind',
    figure: { with: 'star', pattern: '......o.....o...', octave: 2 },
  },
  belt: {
    pad: { width: 0.25, cutoff: 1300, air: 0.15, top: 0.5 }, lead: 'whale', throb: 2, texture: 'rocks',
    figure: { with: 'sonar', pattern: '..o.......o.....', octave: 1 },
  },
  nebula: {
    pad: { width: 0, cutoff: 2700, air: 0.3, top: 0.9 }, lead: 'choir', throb: 1, texture: 'shimmer',
    figure: { with: 'glass', pattern: 'o.....o.....o...', octave: 1 },
  },
  graveyard: {
    pad: { width: 0.5, cutoff: 1400, air: 0.8, top: 0.4 }, lead: 'sonar', throb: 1, texture: 'groans',
    figure: { with: 'star', pattern: '..........o.....', octave: 1 },
  },
  hive: {
    pad: { width: 0.12, cutoff: 2000, air: 0.2, top: 0.6 }, lead: 'ghost', throb: 4, texture: 'chitter',
    figure: { with: 'star', pattern: 'o.........o.....', octave: 2 },
  },
  rim: {
    pad: { width: 0, cutoff: 4000, air: 0.2, top: 0.8 }, lead: 'horns', throb: 4, texture: 'fire',
    figure: { with: 'star', pattern: 'o.....o...o.....', octave: 1 },
  },
}
