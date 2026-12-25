// Plays the score into loops and writes them to public/music. Run with: npm run music
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { worldKinds, type WorldKind } from '../src/worlds.ts'
import {
  BAR, BARS, BEAT, chords, type Drum, hits, type Instrument, LOOP, melody, PAD, type PadTone, refrain, worldScores,
} from './score.ts'
import { add, filter, fm, hz, modal, noise, pluck, RATE, samples, saw, sine, struck, swell, type Voice } from './synth.ts'

type Stereo = [Float32Array, Float32Array]
const stereo = (seconds: number): Stereo => [samples(seconds), samples(seconds)]
const STEP = BEAT / 4

// Timing and force are never quite the same twice.
const random = noise(7)
const human = (at: number) => Math.max(0, at + random() * 0.006)
const force = (gain: number) => gain * (1 + random() * 0.12)

/** Places a voice between the speakers, from -1 on the left to 1 on the right. */
function place(out: Stereo, at: number, seconds: number, gain: number, pan: number, voice: Voice) {
  const angle = ((pan + 1) * Math.PI) / 4
  const mono = samples(seconds)
  add(mono, 0, seconds, gain, voice)
  const start = Math.round(at * RATE)
  const [left, right] = [Math.cos(angle), Math.sin(angle)]
  for (let i = 0; i < mono.length; i++) {
    const to = (start + i) % out[0].length
    out[0][to] += mono[i] * left
    out[1][to] += mono[i] * right
  }
}

/** Each gives how long the note rings, and its voice. */
const instruments: Record<Instrument, (note: number, seconds: number) => [ring: number, voice: Voice]> = {
  // A steel comb: a pure tine, its high clang gone in an instant, and the pluck of the pin.
  musicBox: (note) => {
    const tine = modal(hz(note), [[1, 1, 1.8], [2, 0.12, 0.5], [5.43, 0.24, 0.12], [1.003, 0.3, 1.4]])
    const pin = noise(note)
    return [1.8, (t) => tine(t) + pin() * struck(t, 0.012, 0.0005) * 0.12]
  },
  feltPiano: (note, seconds) => {
    const strings = modal(hz(note), [[1, 1, 2.2], [2.001, 0.38, 1.2], [3.004, 0.14, 0.7], [4.01, 0.06, 0.4]])
    const felt = noise(note + 1)
    const soft = filter('low')
    const length = seconds + 0.5
    return [length, (t) => soft(strings(t) + felt() * struck(t, 0.03) * 0.5, 1400) * swell(t, length, 0.008, 0.4)]
  },
  // A spoon on a row of glasses.
  glasses: (note) => [1.6, modal(hz(note), [[1, 1, 1.3], [2.32, 0.3, 0.5], [4.25, 0.14, 0.22], [6.63, 0.06, 0.1], [1.005, 0.35, 1.1]])],
  marimba: (note) => [1.1, modal(hz(note), [[1, 1, 0.8], [3.99, 0.28, 0.16], [9.2, 0.07, 0.05]])],
  celesta: (note) => [1.5, modal(hz(note), [[1, 1, 1.4], [4, 0.24, 0.5], [10, 0.05, 0.12]])],
  whistle: (note, seconds) => {
    const [tone, shake] = [sine(), sine()]
    const breath = filter('band', 12)
    const air = noise(note)
    const length = seconds + 0.08
    return [length, (t) => {
      // Vibrato arrives only once the note has settled, and each note is scooped into.
      const pitch = hz(note) * (1 + 0.008 * Math.min(1, t * 2.5) * shake(5.5)) * (1 - 0.04 * struck(t, 0.1))
      return (tone(pitch) * 0.8 + breath(air(), pitch) * 1.2) * swell(t, length, 0.04, 0.1)
    }]
  },
  ukulele: (note) => [1, pluck(hz(note), 0.9, 0.55, note)],
  // A singing saw: one pure tone that slides up to its note and wavers.
  bowedSaw: (note, seconds) => {
    const [tone, octave, shake] = [sine(), sine(), sine()]
    const bow = filter('band', 8)
    const hair = noise(note)
    const length = seconds + 0.25
    return [length, (t) => {
      const wide = 0.015 * Math.min(1, t * 1.6) * shake(5)
      const pitch = hz(note) * (1 - 0.06 * struck(t, 0.35)) * (1 + wide)
      return (tone(pitch) + octave(pitch * 2) * 0.12 + bow(hair(), pitch) * 0.2) * swell(t, length, 0.12, 0.25)
    }]
  },
  keys: (note, seconds) => {
    const body = fm(hz(note), 1, 1.3, 0.8)
    const tine = modal(hz(note), [[7, 0.06, 0.15]])
    const length = seconds + 0.25
    return [length, (t) => (body(t) * struck(t, 2.4) + tine(t)) * swell(t, length, 0.004, 0.25)]
  },
}

const pads: Record<PadTone, { wave: 'saw' | 'sine'; cutoff: number; wobble: number; attack: number; air: number }> = {
  felt: { wave: 'saw', cutoff: 520, wobble: 0.12, attack: 0.7, air: 0 },
  tin: { wave: 'saw', cutoff: 1100, wobble: 0.1, attack: 0.25, air: 0 },
  water: { wave: 'sine', cutoff: 1800, wobble: 0.9, attack: 0.8, air: 0 },
  breeze: { wave: 'saw', cutoff: 1300, wobble: 0.3, attack: 0.6, air: 0.2 },
  dust: { wave: 'sine', cutoff: 2200, wobble: 0.35, attack: 1.1, air: 0.3 },
  oil: { wave: 'saw', cutoff: 760, wobble: 0.1, attack: 0.2, air: 0 },
}

/** One chord held for a bar, three slightly detuned voices a note, spread across the speakers. */
function pad(out: Stereo, tone: PadTone, bar: number) {
  const { wave, cutoff, wobble, attack, air } = pads[tone]
  const seconds = BAR + attack
  chords[bar].notes.forEach((note, n) => {
    for (const [detune, pan] of [[-0.07, -0.8], [0.02, 0], [0.09, 0.8]]) {
      const pitch = hz(note + detune)
      const edge = saw(pitch, Math.abs(random()))
      const [pure, octave, slow] = [sine(Math.abs(random())), sine(), sine(n * 0.3 + detune)]
      const soft = filter('low')
      const breeze = filter('band', 6)
      const wind = noise(bar * 40 + n * 3 + Math.round(pan) + 2)
      place(out, bar * BAR, seconds, 0.05, pan, (t) => {
        const shimmer = 1 + wobble * 0.5 * slow(0.37 + detune)
        const source = wave === 'saw' ? soft(edge(), cutoff * shimmer) : (pure(pitch) + octave(pitch * 2.001) * 0.16) * shimmer * 0.7
        const hiss = air ? breeze(wind(), pitch * 4) * air : 0
        return (source + hiss) * swell(t, seconds, attack, attack)
      })
    }
  })
}

/**
 * A phone's speaker gives up below 400 Hz, so these rooms also carry their chords an octave up: a soft held tone and a
 * comb of plucks. Neither draws on `random`, which would shift the timing of every stem after it.
 */
function shine(out: Stereo, instrument: Instrument, bar: number) {
  const { notes } = chords[bar]
  notes.forEach((note, n) => {
    const [tone, octave, slow] = [sine(), sine(), sine(n / 4)]
    const pitch = hz(note + 12)
    const seconds = BAR + 0.5
    place(out, bar * BAR, seconds, 0.043, n % 2 ? 0.6 : -0.6,
      (t) => (tone(pitch) + octave(pitch * 2) * 0.35) * (1 + 0.25 * slow(0.5)) * swell(t, seconds, 0.5, 0.5))
  })
  for (let step = 0; step < 16; step += 2) {
    const [ring, voice] = instruments[instrument](notes[[0, 2, 1, 3, 2, 3, 1, 2][step / 2]] + 12, STEP * 2)
    place(out, bar * BAR + step * STEP, ring, step % 8 === 0 ? 0.11 : 0.08, step % 4 ? 0.4 : -0.4, voice)
  }
}

function bass(out: Stereo, pattern: string, plucked: boolean, level: number, bar: number) {
  const struckAt = hits(pattern)
  struckAt.forEach(([step, strength], i) => {
    const seconds = ((struckAt[i + 1]?.[0] ?? 16) - step) * STEP + 0.08
    // The last strike of a busy bar walks up to the fifth.
    const note = chords[bar].bass + (i > 0 && i === struckAt.length - 1 ? 7 : 0)
    const [root, second] = [sine(), sine()]
    const string = pluck(hz(note), 1.4, 0.3, note + step)
    const voice: Voice = plucked
      ? (t) => string(t) * 1.2 + root(hz(note)) * 0.4 * struck(t, 0.9)
      : (t) => (root(hz(note)) + second(hz(note) * 2) * 0.25) * (0.6 + 0.4 * struck(t, 1.2))
    place(out, human(bar * BAR + step * STEP), seconds, force(level * strength), 0, (t) => voice(t) * swell(t, seconds, 0.008, 0.1))
  })
}

/** Tin, bubbles, wood, old floorboards and gears. */
const kits: Record<Drum, (out: Stereo, at: number, step: number, strength: number, seed: number) => void> = {
  // Cutlery on the loud beats' neighbours, the bottom of a pan on the beat.
  pans: (out, at, step, strength, seed) => {
    if (step % 6 === 0) {
      place(out, at, 0.6, force(0.12 * strength), -0.3, modal(233, [[1, 1, 0.35], [1.59, 0.7, 0.25], [2.14, 0.5, 0.18], [2.65, 0.35, 0.12]]))
    } else {
      const pitch = 2600 + (seed % 3) * 420
      place(out, at, 0.15, force(0.045 * strength), 0.55, modal(pitch, [[1, 1, 0.09], [1.47, 0.7, 0.06], [2.09, 0.5, 0.04]]))
    }
  },
  bubbles: (out, at, step, strength, seed) => {
    const bubble = sine()
    const pitch = 320 + ((seed * 7) % 11) * 55
    place(out, at, 0.12, force(0.16 * strength), ((step % 5) - 2) * 0.35, (t) => bubble(pitch * (1 + t * 9)) * struck(t, 0.09, 0.006))
  },
  blocks: (out, at, step, strength) => {
    const pitch = step % 8 === 2 ? 880 : 1175
    place(out, at, 0.15, force(0.12 * strength), pitch > 900 ? 0.45 : -0.45, modal(pitch, [[1, 1, 0.07], [2.57, 0.35, 0.03], [4.6, 0.12, 0.015]]))
  },
  // A floorboard gives: noise through a resonance that slides, in a stutter.
  creaks: (out, at, step, strength, seed) => {
    const wood = filter('band', 18)
    const grain = noise(seed * 31 + step)
    place(out, at, 0.7, force(0.5 * strength), seed % 2 ? 0.6 : -0.6,
      (t) => wood(grain(), 380 + 300 * t) * swell(t, 0.7, 0.2, 0.3) * (Math.sin(t * 190 * (1 + t)) > 0.3 ? 1 : 0.1))
  },
  clockwork: (out, at, step, strength) => {
    const pitch = step % 4 === 0 ? 2300 : 1750
    place(out, at, 0.08, force(0.05 * strength), step % 2 ? 0.5 : -0.5, modal(pitch, [[1, 1, 0.04], [2.4, 0.5, 0.02]]))
    // A brass part clicks into place.
    if (step % 8 === 4) place(out, at, 0.2, 0.06, 0, modal(640, [[1, 1, 0.1], [2.8, 0.6, 0.06], [5.2, 0.3, 0.03]]))
  },
}

function play(out: Stereo, instrument: Instrument, at: number, note: number, seconds: number, gain: number, pan: number) {
  const [ring, voice] = instruments[instrument](note, seconds)
  place(out, human(at), ring, force(gain), pan, voice)
}

function bed(world: WorldKind): Stereo {
  const { pad: tone, bass: line, plucked = false, comb, figure, drum } = worldScores[world]
  const out = stereo(LOOP)
  for (let bar = 0; bar < BARS; bar++) {
    pad(out, tone, bar)
    bass(out, line, plucked, comb ? 0.2 : 0.34, bar)
    if (comb) shine(out, comb, bar)
    if (drum) {
      for (const [step, strength] of hits(drum.pattern)) {
        kits[drum.sound](out, human(bar * BAR + step * STEP), step, strength, bar * 16 + step)
      }
    }
    if (!figure) continue
    const { notes } = chords[bar]
    hits(figure.pattern).forEach(([step, strength], i) => {
      const note = notes[(i * 3 + bar) % notes.length] + 12 * figure.octave
      play(out, figure.with, bar * BAR + step * STEP, note, STEP * 3, 0.09 * strength, i % 2 ? 0.55 : -0.55)
    })
  }
  return out
}

function lead(world: WorldKind): Stereo {
  const instrument = worldScores[world].lead
  const out = stereo(LOOP)
  // Small bright things sing an octave up.
  const octave = instrument === 'celesta' || instrument === 'musicBox' || instrument === 'glasses' ? 12 : 0
  for (const [beat, note, beats] of melody) {
    play(out, instrument, beat * BEAT, note + octave, beats * BEAT, 0.3, ((note % 5) - 2) * 0.12)
  }
  // Wherever the toys are, the music box can still be heard under the tune.
  if (instrument !== 'musicBox') {
    for (const [beat, note, beats] of refrain) play(out, 'musicBox', beat * BEAT, note + 12, beats * BEAT, 0.08, 0.5)
  }
  return out
}

/** The clock: a soft kick, a tick and a tock, shared by every world. Four bars long. */
function pulse(): Stereo {
  const out = stereo(BAR * 4)
  for (let bar = 0; bar < 4; bar++) {
    const at = (step: number) => bar * BAR + step * STEP
    for (const [step, strength] of hits('x.......x.o.....')) {
      const body = sine()
      place(out, at(step), 0.4, 0.32 * strength, 0, (t) => body(48 + 90 * struck(t, 0.09)) * struck(t, 0.3))
    }
    for (const [step, strength] of hits('x...o...x...o...')) {
      const tock = step % 8 === 4
      place(out, at(step), 0.12, 0.17 * strength + 0.05, tock ? 0.35 : -0.35, modal(tock ? 1175 : 1760, [[1, 1, 0.07], [2.71, 0.4, 0.03], [4.8, 0.2, 0.015]]))
    }
    for (const [step, strength] of hits('..o...o...o...ox')) {
      const thin = filter('high')
      const grain = noise(bar * 16 + step)
      place(out, human(at(step)), 0.09, force(0.11 * strength), 0.25, (t) => thin(grain(), 7000) * struck(t, 0.07, 0.012))
    }
    // A wooden tick on every beat, where a small speaker can carry the clock.
    for (const step of [0, 4, 8, 12]) {
      place(out, at(step), 0.25, step % 8 ? 0.22 : 0.3, step % 8 ? 0.15 : -0.15,
        modal(step % 8 ? 660 : 880, [[1, 1, 0.14], [2.57, 0.4, 0.06], [4.6, 0.15, 0.02]]))
    }
    for (const step of [4, 12]) {
      const rim = filter('band', 4)
      const grain = noise(bar + step)
      const wood = modal(420, [[1, 0.6, 0.06], [1.9, 0.4, 0.04]])
      place(out, human(at(step)), 0.2, force(0.11), -0.15, (t) => rim(grain(), 1900) * struck(t, 0.09) + wood(t))
    }
  }
  return out
}

/** A plucked arpeggio that runs with the chords, with a gear's tick on every note. */
function drive(): Stereo {
  const out = stereo(LOOP)
  const order = [0, 2, 1, 3, 2, 4, 3, 1]
  for (let bar = 0; bar < BARS; bar++) {
    const { notes } = chords[bar]
    const reach = [...notes, notes[0] + 12]
    // The last bar of each half runs twice as fast.
    const run = bar % 8 === 7
    for (let step = 0; step < 16; step += run ? 1 : 2) {
      const note = reach[order[(run ? step : step / 2) % 8]] + 12
      const at = human(bar * BAR + step * STEP)
      place(out, at, 0.6, force(step % 4 === 0 ? 0.3 : 0.19), step % 4 < 2 ? -0.45 : 0.45, pluck(hz(note), 0.5, 0.45, bar * 16 + step + 1))
      place(out, at, 0.05, 0.03, step % 4 < 2 ? 0.6 : -0.6, modal(3900, [[1, 1, 0.02], [1.6, 0.6, 0.012]]))
    }
  }
  return out
}

/** A toy army on the march: drums and snare rolls, snarling brass, and a fairground organ gone wrong. */
function boss(): Stereo {
  const out = stereo(LOOP)
  for (let bar = 0; bar < BARS; bar++) {
    const root = chords[bar].bass
    for (const [step, strength] of hits('x.....x.x.......')) {
      const skin = sine()
      const thud = filter('low')
      const grain = noise(bar * 16 + step + 5)
      place(out, human(bar * BAR + step * STEP), 0.7, force(0.55 * strength), 0,
        (t) => skin(52 + 40 * struck(t, 0.12)) * struck(t, 0.55) + thud(grain(), 500) * struck(t, 0.12) * 1.4)
    }
    for (const [step, strength] of hits(bar % 4 === 3 ? '....x.ooxooooxxx' : '....x..o....x.oo')) {
      const snare = filter('band', 1.2)
      const grain = noise(bar * 16 + step + 9)
      const head = modal(190, [[1, 0.5, 0.09], [1.6, 0.3, 0.06]])
      place(out, human(bar * BAR + step * STEP), 0.2, force(0.3 * strength), 0.2, (t) => snare(grain(), 3200) * struck(t, 0.13) + head(t))
    }
    // Every other bar the brass leans a half step above the root: the one clash that is meant.
    for (const [step, length, lift] of [[0, 5, 0], [6, 3, 0], [10, 5, bar % 2]]) {
      const note = root + (root < 38 ? 12 : 0) + lift
      const seconds = length * STEP + 0.1
      for (const [interval, pan] of [[0, -0.3], [7, 0.3], [12, 0]]) {
        const [one, two] = [saw(hz(note + interval - 0.06)), saw(hz(note + interval + 0.06))]
        const bell = filter('low', 1.4)
        place(out, bar * BAR + step * STEP, seconds, 0.12, pan,
          (t) => Math.tanh(bell(one() + two(), 250 + 1700 * swell(t, seconds, 0.09, 0.25)) * 1.6) * swell(t, seconds, 0.03, 0.1))
      }
    }
    // The carousel organ, oompah on the off beats.
    for (const step of [2, 6, 10, 14]) {
      for (const [interval, pan] of [[24, -0.7], [31, 0.7], [bar % 4 === 3 ? 30 : 27, 0]]) {
        const [pipe, reed, shake] = [sine(), saw(hz(root + interval + 12)), sine()]
        const soft = filter('low')
        place(out, bar * BAR + step * STEP, 0.2, 0.06, pan, (t) =>
          (pipe(hz(root + interval + 12) * (1 + 0.008 * shake(6))) + soft(reed(), 2500) * 0.4) * swell(t, 0.2, 0.01, 0.06))
      }
    }
    // A big spring is wound, tooth by tooth.
    if (bar % 4 === 3) {
      for (let tooth = 0; tooth < 12; tooth++) {
        place(out, bar * BAR + 1 + tooth * 0.08, 0.06, 0.05 + tooth * 0.006, -0.5, modal(900 + tooth * 70, [[1, 1, 0.03], [2.9, 0.7, 0.02]]))
      }
    }
  }
  return out
}

/** The lights going out: a mains hum that beats against itself, a failing tube, and the lamp ticking as it cools. */
function dark(): Stereo {
  const seconds = BAR * 4
  const out = stereo(seconds)
  // Whole cycles in the loop, so the hum never steps at the seam.
  const whole = (frequency: number) => Math.round(frequency * seconds) / seconds
  for (const [frequency, pan, gain] of [[36.71, -0.5, 0.14], [37.21, 0.5, 0.14], [73.42, 0, 0.09], [77.78, 0.2, 0.035]]) {
    const [tone, rough] = [sine(), sine()]
    place(out, 0, seconds, gain, pan, () => tone(whole(frequency), rough(whole(frequency) * 2) * 0.8))
  }
  // The buzz of a tube that can't stay lit.
  const buzz = saw(whole(146.83))
  const [edge, stutter] = [filter('band', 2), sine()]
  place(out, 0, seconds, 0.09, -0.2, (t) => edge(buzz(), 1500) * (stutter(whole(1.75)) + stutter(0) > 0.3 ? 1 : 0.35) * swell(t, seconds, 0.3, 0.3))
  for (const [at, pitch, gain] of [[0.4, 2800, 0.5], [1.9, 3500, 0.25], [2.1, 3100, 0.15], [3.6, 2500, 0.4], [5.3, 3800, 0.3], [6.1, 2900, 0.5], [6.25, 2700, 0.2], [7.4, 3300, 0.2]]) {
    place(out, at, 0.25, gain * 0.3, Math.sin(at * 5), modal(pitch, [[1, 1, 0.12], [1.73, 0.4, 0.06], [0.31, 0.3, 0.02]]))
  }
  // Something drags across the boards, and breathes.
  for (const [at, from, to, pan] of [[0.6, 700, 1500, -0.5], [4.4, 1700, 800, 0.5]]) {
    const band = filter('band', 5)
    const grain = noise(at * 10)
    place(out, at, 3, 0.5, pan, (t) => band(grain(), from + (to - from) * (t / 3)) * swell(t, 3, 1.2, 1.4) * (0.7 + 0.3 * Math.sin(t * 23)))
  }
  // A music box somewhere, run down and out of tune.
  for (const [at, note] of [[0, 74], [1.5, 69.6], [3, 75.3], [5, 73.7], [6.5, 68.8]]) {
    place(out, at, 1.8, 0.3, Math.sin(at * 2), modal(hz(note), [[1, 1, 1.6], [1.012, 0.7, 1.4], [2, 0.15, 0.5], [5.43, 0.15, 0.1]]))
  }
  // And under it all, a slow knock like a heart.
  for (let beat = 0; beat < 16; beat += 2) {
    for (const [late, gain] of [[0, 0.7], [0.22, 0.45]]) {
      const body = sine()
      place(out, beat * BEAT + late, 0.3, gain, 0, (t) => body(42 + 45 * struck(t, 0.07)) * struck(t, 0.22, 0.008))
    }
  }
  return out
}

/** A small plate-like reverb. The loop is run through twice and the second pass kept, so the tail meets the start. */
function reverb(dry: Stereo, wet: number, ring: number): Stereo {
  const length = dry[0].length
  const sides = [[1557, 1617, 1491, 1422, 1277, 1356], [1580, 1640, 1514, 1445, 1300, 1379]]
  return dry.map((own, side) => {
    const combs = sides[side].map((size) => ({ line: new Float32Array(size), at: 0, last: 0, keep: 10 ** ((-3 * size) / (ring * 44100)) }))
    const passes = [556, 441, 341].map((size) => ({ line: new Float32Array(size + side * 23), at: 0 }))
    const result = new Float32Array(length)
    for (let i = 0; i < length * 2; i++) {
      // A little of the other side goes in too, for width.
      const input = (own[i % length] + dry[1 - side][i % length] * 0.3) * 0.12
      let sum = 0
      for (const comb of combs) {
        const value = comb.line[comb.at]
        comb.last = value * 0.7 + comb.last * 0.3
        comb.line[comb.at] = input + comb.last * comb.keep
        comb.at = (comb.at + 1) % comb.line.length
        sum += value
      }
      for (const pass of passes) {
        const held = pass.line[pass.at]
        pass.line[pass.at] = sum + held * 0.5
        pass.at = (pass.at + 1) % pass.line.length
        sum = held - sum
      }
      if (i >= length) result[i - length] = own[i - length] + sum * wet
    }
    return result
  }) as Stereo
}

/** Takes out the rumble, then brings the stem to its loudness, rounding off any peaks above the ceiling. */
function master(stem: Stereo, level: number): Stereo {
  for (const side of stem) {
    const rumble = filter('high')
    for (let i = 0; i < side.length; i++) rumble(side[i], 28)
    for (let i = 0; i < side.length; i++) side[i] = rumble(side[i], 28)
  }
  let sum = 0
  for (const side of stem) for (const value of side) sum += value * value
  const gain = 10 ** (level / 20) / Math.sqrt(sum / (stem[0].length * 2))
  const knee = 0.25
  const ceiling = 0.42
  for (const side of stem) {
    for (let i = 0; i < side.length; i++) {
      const value = side[i] * gain
      const over = Math.abs(value) - knee
      side[i] = over <= 0 ? value : Math.sign(value) * (knee + (ceiling - knee) * Math.tanh(over / (ceiling - knee)))
    }
  }
  return stem
}

const folder = fileURLToPath(new URL('../public/music/', import.meta.url))
mkdirSync(folder, { recursive: true })

/** Writes a loop with a little of itself at both ends, as Opus. */
function write(name: string, [left, right]: Stereo, kilobits = 80) {
  const pad = PAD * RATE
  const length = left.length
  const data = new Float32Array((length + pad * 2) * 2)
  for (let i = 0; i < length + pad * 2; i++) {
    const from = (i - pad + length) % length
    data[i * 2] = left[from]
    data[i * 2 + 1] = right[from]
  }
  const { status } = spawnSync(
    'ffmpeg',
    ['-y', '-v', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-',
      '-c:a', 'libopus', '-b:a', `${kilobits}k`, `${folder}${name}.ogg`],
    { input: new Uint8Array(data.buffer), stdio: ['pipe', 'inherit', 'inherit'] },
  )
  if (status !== 0) throw new Error(`ffmpeg failed on ${name}`)
  console.log(name)
}

// Levels are RMS in dBFS.
for (const world of worldKinds) {
  // Plucked strings and tin measure louder than they read in RMS, so those beds sit a little lower.
  const trim = world === 'belt' || world === 'graveyard' ? -2 : -1.2
  write(`bed-${world}`, master(reverb(bed(world), 0.5, 1.8), -20 + trim), 72)
  write(`lead-${world}`, master(reverb(lead(world), 0.8, 2.2), -23), 72)
}
write('pulse', master(reverb(pulse(), 0.2, 0.7), -23))
write('drive', master(reverb(drive(), 0.4, 1.2), -25))
write('boss', master(reverb(boss(), 0.4, 1.6), -20), 88)
write('dark', master(reverb(dark(), 0.3, 2), -23.6), 64)
