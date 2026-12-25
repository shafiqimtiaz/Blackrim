// Plays the score into loops and writes them to public/music. Run with: npm run music
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { worldKinds, type WorldKind } from '../src/worlds.ts'
import {
  BAR, BARS, BEAT, type BassTone, chords, type Drum, hits, type Instrument, LOOP, melody, PAD, type PadTone, worldScores,
} from './score.ts'
import { add, filter, fm, hz, modal, noise, RATE, samples, saw, sine, square, struck, swell, type Voice } from './synth.ts'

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

/** Detuned saws, the thick of an analogue synth. */
function stack(pitch: number, detunes: number[]): () => number {
  const waves = detunes.map((detune, i) => saw(pitch * 2 ** (detune / 12), i * 0.37))
  return () => waves.reduce((sum, wave) => sum + wave(), 0) / Math.sqrt(waves.length)
}

/** Each gives how long the note rings, and its voice. */
const instruments: Record<Instrument, (note: number, seconds: number) => [ring: number, voice: Voice]> = {
  // Cold FM glass, alone in the distance.
  glass: (note) => {
    const [body, edge] = [fm(hz(note), 3.5, 1.6, 0.5), sine()]
    return [1.8, (t) => body(t) * struck(t, 1.8, 0.004) + edge(hz(note) * 2.003) * struck(t, 0.7) * 0.2]
  },
  // A pulse wave driven into the red, biting on each note.
  grit: (note, seconds) => {
    const [one, two] = [square(hz(note), 0.3), square(hz(note - 12.07))]
    const bite = filter('low', 2.5)
    const length = seconds + 0.08
    return [length, (t) => Math.tanh(bite(one() + two() * 0.7, 700 + 3200 * struck(t, 0.3)) * 2.5) * 0.6 * swell(t, length, 0.004, 0.08)]
  },
  // Wide soft saws that open as the note is held.
  halo: (note, seconds) => {
    const [low, high, shake] = [stack(hz(note), [-0.11, 0, 0.12]), stack(hz(note + 12), [-0.07, 0.08]), sine()]
    const soft = filter('low')
    const length = seconds + 0.6
    return [length, (t) => soft(low() + high() * 0.45, 900 + 2600 * swell(t, length, 0.4, 0.5) + 250 * shake(3)) * swell(t, length, 0.07, 0.55)]
  },
  // A hollow square through a narrow resonance, like a voice in a dead hull.
  hollow: (note, seconds) => {
    const [wave, under, shake] = [square(hz(note)), sine(), sine()]
    const body = filter('band', 3)
    const length = seconds + 0.3
    return [length, (t) => (body(wave(), hz(note) * (3 + 0.3 * shake(4.5))) * 0.8 + under(hz(note)) * 0.7) * swell(t, length, 0.03, 0.3)]
  },
  // Two pulses that rub, chopped fast: a wing beating.
  swarm: (note, seconds) => {
    const [one, two, wing] = [square(hz(note - 0.18), 0.2), square(hz(note + 0.18), 0.27), sine()]
    const buzz = filter('low', 1.8)
    const length = seconds + 0.1
    return [length, (t) => buzz(one() + two(), 3000) * 0.6 * (0.65 + 0.35 * wing(17)) * swell(t, length, 0.01, 0.1)]
  },
  // Every saw at once, with the octave above and the fifth.
  blaze: (note, seconds) => {
    const wide = stack(hz(note), [-0.19, -0.08, 0, 0.09, 0.2])
    const top = stack(hz(note + 12), [-0.1, 0.11])
    const fifth = stack(hz(note + 7), [0.05])
    const soft = filter('low')
    const length = seconds + 0.2
    return [length, (t) => Math.tanh(soft(wide() + top() * 0.6 + fifth() * 0.3, 2600 + 4000 * struck(t, 0.8)) * 0.9) * swell(t, length, 0.012, 0.2)]
  },
  // The short plucked saw of a sequencer.
  seq: (note) => {
    const wave = stack(hz(note), [-0.06, 0.07])
    const close = filter('low', 3)
    return [0.35, (t) => close(wave(), 500 + 4200 * struck(t, 0.14)) * struck(t, 0.35)]
  },
  // Struck wreckage.
  chime: (note) => [2.2, modal(hz(note), [[1, 1, 2], [1.41, 0.6, 1.4], [2.76, 0.5, 0.9], [4.07, 0.25, 0.5], [1.007, 0.6, 1.8]])],
}

type Pad = { width: number; cutoff: number; wobble: number; attack: number; air: number; top: number }
// `width` 0 is a saw, else the pulse's; `top` is the same chord an octave up, which a phone's speaker needs.
const pads: Record<PadTone, Pad> = {
  void: { width: 0, cutoff: 1300, wobble: 0.6, attack: 0.9, air: 0.4, top: 1.2 },
  rust: { width: 0.18, cutoff: 800, wobble: 0.15, attack: 0.15, air: 0, top: 0.2 },
  aurora: { width: 0, cutoff: 1900, wobble: 0.7, attack: 0.7, air: 0.15, top: 0.65 },
  hull: { width: 0.5, cutoff: 1500, wobble: 0.3, attack: 0.5, air: 0.6, top: 0.3 },
  static: { width: 0.08, cutoff: 1500, wobble: 0.6, attack: 0.4, air: 0.1, top: 0.25 },
  corona: { width: 0, cutoff: 3000, wobble: 0.2, attack: 0.15, air: 0.1, top: 0.6 },
}

/** One chord held for a bar, three detuned voices a note, spread across the speakers. */
function pad(out: Stereo, tone: PadTone, bar: number) {
  const { width, cutoff, wobble, attack, air, top } = pads[tone]
  const seconds = BAR + attack
  chords[bar].notes.forEach((note, n) => {
    for (const [detune, pan] of [[-0.09, -0.9], [0.01, 0], [0.1, 0.9]]) {
      const wave = (pitch: number) => (width ? square(pitch, width, Math.abs(random())) : saw(pitch, Math.abs(random())))
      const [main, high] = [wave(hz(note + detune)), wave(hz(note + 12 - detune))]
      const slow = sine(n * 0.3 + detune)
      const soft = filter('low')
      const wind = filter('band', 9)
      const grain = noise(bar * 40 + n * 3 + Math.round(pan) + 2)
      place(out, bar * BAR, seconds, 0.05, pan, (t) =>
        (soft(main() + high() * top, cutoff * (1 + wobble * 0.5 * slow(0.25 + detune))) + wind(grain(), hz(note + 24)) * air) *
        swell(t, seconds, attack, attack))
    }
  })
}

/** Deep, and dirtied with harmonics so a phone's speaker still tells the note. */
const basses: Record<BassTone, (note: number) => Voice> = {
  sub: (note) => {
    const root = sine()
    return (t) => Math.tanh(root(hz(note)) * (1.6 + 2 * struck(t, 0.8))) * 0.9
  },
  grind: (note) => {
    const [wave, root] = [stack(hz(note), [-0.14, 0.15, 12]), sine()]
    const jaw = filter('low', 3)
    return (t) => Math.tanh(jaw(wave(), 220 + 1500 * struck(t, 0.25)) * 3) * 0.55 + root(hz(note)) * 0.6
  },
  pulse: (note) => {
    const [wave, other, root] = [square(hz(note), 0.15), square(hz(note + 12.1), 0.4), sine()]
    const jaw = filter('low', 4)
    return (t) => jaw(wave() + other() * 0.4, 250 + 2200 * struck(t, 0.14)) * 0.5 + root(hz(note)) * 0.6
  },
}

function bass(out: Stereo, tone: BassTone, pattern: string, bar: number) {
  const struckAt = hits(pattern)
  struckAt.forEach(([step, strength], i) => {
    const seconds = ((struckAt[i + 1]?.[0] ?? 16) - step) * STEP + 0.03
    const voice = basses[tone](chords[bar].bass)
    place(out, bar * BAR + step * STEP, seconds, 0.2 * strength, 0, (t) => voice(t) * swell(t, seconds, 0.006, 0.05))
  })
}

/** Tight, dry, and punchy. */
const kit: Record<Drum, (out: Stereo, at: number, strength: number, step: number) => void> = {
  kick: (out, at, strength) => {
    const body = sine()
    const click = noise(3)
    place(out, at, 0.35, 0.55 * strength, 0, (t) => Math.tanh(body(48 + 190 * struck(t, 0.09)) * 3.5) * struck(t, 0.28) + click() * struck(t, 0.015) * 0.6)
  },
  clap: (out, at, strength, step) => {
    const room = filter('band', 1.3)
    const grain = noise(step + 11)
    // Three hands a hair apart, then the room.
    place(out, at, 0.3, 0.55 * strength, 0.1, (t) => room(grain(), 1700) * (t < 0.03 ? struck(t % 0.01, 0.012, 0.001) : struck(t - 0.03, 0.2)) * 2)
  },
  hat: (out, at, strength, step) => {
    const thin = filter('high')
    const grain = noise(step + 23)
    place(out, at, 0.08, force(0.19 * strength), step % 4 < 2 ? 0.3 : -0.3, (t) => thin(grain(), 7500) * struck(t, 0.05, 0.001))
  },
  tom: (out, at, strength, step) => {
    const skin = sine()
    const grain = noise(step + 31)
    const note = step % 8 < 4 ? 150 : 110
    place(out, at, 0.4, 0.32 * strength, step % 2 ? 0.45 : -0.45, (t) => Math.tanh(skin(note * (1 + 0.6 * struck(t, 0.1))) * 2.2) * struck(t, 0.3) + grain() * struck(t, 0.03) * 0.3)
  },
  clang: (out, at, strength, step) => {
    place(out, at, 0.7, force(0.15 * strength), step % 8 ? 0.55 : -0.55, modal(387, [[1, 1, 0.5], [1.48, 0.8, 0.4], [2.36, 0.6, 0.3], [3.91, 0.5, 0.2], [6.17, 0.3, 0.1]]))
  },
}

function drum(out: Stereo, name: Drum, pattern: string, bar: number) {
  for (const [step, strength] of hits(pattern)) kit[name](out, bar * BAR + step * STEP, strength, step)
}

function play(out: Stereo, instrument: Instrument, at: number, note: number, seconds: number, gain: number, pan: number) {
  const [ring, voice] = instruments[instrument](note, seconds)
  place(out, human(at), ring, force(gain), pan, voice)
}

/** Repeats that fade and cross from side to side, wrapping round the loop. */
function echo(dry: Stereo, time: number, keep: number): Stereo {
  const delay = Math.round(time * RATE)
  return dry.map((own, side) => {
    const result = own.slice()
    for (let tap = 1; tap <= 4; tap++) {
      const from = dry[(side + tap) % 2]
      for (let i = 0; i < own.length; i++) result[(i + delay * tap) % own.length] += from[i] * keep ** tap
    }
    return result
  }) as Stereo
}

function bed(world: WorldKind): Stereo {
  const { pad: tone, bass: line, figure, drums = {} } = worldScores[world]
  const out = stereo(LOOP)
  const arp = stereo(LOOP)
  for (let bar = 0; bar < BARS; bar++) {
    pad(out, tone, bar)
    bass(out, line.tone, line.pattern, bar)
    for (const [name, pattern] of Object.entries(drums) as [Drum, string][]) drum(out, name, pattern, bar)
    if (!figure) continue
    const { notes } = chords[bar]
    hits(figure.pattern).forEach(([step, strength], i) => {
      const note = notes[(i * 3 + bar) % notes.length] + 12 * figure.octave
      play(arp, figure.with, bar * BAR + step * STEP, note, STEP * 2, 0.09 * strength, i % 2 ? 0.7 : -0.7)
    })
  }
  const tail = echo(arp, STEP * 3, 0.45)
  return out.map((side, s) => side.map((value, i) => value + tail[s][i])) as Stereo
}

/** How far each lead echoes, how strongly, and how much room it has. */
const spaces: Record<WorldKind, [steps: number, keep: number, wet: number]> = {
  drift: [6, 0.5, 1.1], belt: [2, 0.25, 0.4], nebula: [3, 0.45, 1], graveyard: [5, 0.55, 0.9], hive: [1, 0.3, 0.4], rim: [3, 0.35, 0.7],
}

function lead(world: WorldKind): Stereo {
  const instrument = worldScores[world].lead
  const [steps, keep, wet] = spaces[world]
  const out = stereo(LOOP)
  // Glass and the swarm sing an octave up.
  const octave = instrument === 'glass' || instrument === 'swarm' ? 12 : 0
  for (const [beat, note, beats] of melody) {
    play(out, instrument, beat * BEAT, note + octave, beats * BEAT, 0.3, ((note % 5) - 2) * 0.12)
  }
  return reverb(echo(out, STEP * steps, keep), wet, 2.4)
}

/** The engine under every region: kick, clap and off-beat hats. Four bars long. */
function pulse(): Stereo {
  const out = stereo(BAR * 4)
  for (let bar = 0; bar < 4; bar++) {
    drum(out, 'kick', bar === 3 ? 'x...x...x...x.o.' : 'x...x...x...x...', bar)
    drum(out, 'clap', '....x.......x...', bar)
    drum(out, 'hat', '..x...x...x...xo', bar)
    if (bar === 3) drum(out, 'tom', '.............ooo', bar)
  }
  return out
}

/** A tense sixteenth arpeggio that runs with the chords, its filter opening over each four bars. */
function drive(): Stereo {
  const out = stereo(LOOP)
  const order = [0, 2, 1, 3, 0, 4, 1, 3]
  for (let bar = 0; bar < BARS; bar++) {
    const { notes } = chords[bar]
    const reach = [...notes, notes[0] + 12]
    for (let step = 0; step < 16; step++) {
      const note = reach[order[step % 8]] + (step < 8 ? 0 : 12)
      const wave = stack(hz(note), [-0.08, 0.09])
      const close = filter('low', 4)
      const open = 700 + (((bar % 4) * 16 + step) / 64) * 3200
      place(out, bar * BAR + step * STEP, 0.2, force(step % 4 === 0 ? 0.26 : 0.17), step % 2 ? 0.55 : -0.55,
        (t) => close(wave(), 300 + open * struck(t, 0.16)) * struck(t, 0.18))
    }
    drum(out, 'hat', 'oooooooooooooooo', bar)
  }
  return echo(out, STEP * 3, 0.25)
}

/** The thing that hunts you: a gnawing bass that leans a half step up, war toms, and a siren of brass. */
function boss(): Stereo {
  const out = stereo(LOOP)
  for (let bar = 0; bar < BARS; bar++) {
    const root = chords[bar].bass
    // The one clash that is meant: the half step above the root.
    for (let step = 0; step < 16; step++) {
      const note = root + (step % 8 === 6 ? 1 : step % 8 === 7 ? 12 : 0)
      const voice = basses.grind(note)
      place(out, bar * BAR + step * STEP, STEP + 0.01, step % 4 === 0 ? 0.24 : 0.17, 0, (t) => voice(t) * swell(t, STEP + 0.01, 0.004, 0.03))
    }
    drum(out, 'kick', 'x...x...x...x...', bar)
    drum(out, 'clap', '....x.......x...', bar)
    drum(out, 'tom', bar % 4 === 3 ? '......xx..xxxxxx' : '..o...x...o..x.x', bar)
    for (const [step, length, lift] of [[0, 6, 0], [8, 6, 1]]) {
      const seconds = length * STEP
      for (const [interval, pan] of [[24, -0.6], [31, 0.6], [36, 0]]) {
        const horn = stack(hz(root + interval + (bar % 2 ? lift : 0)), [-0.12, 0.12])
        const bell = filter('low', 2)
        place(out, bar * BAR + step * STEP, seconds, 0.1, pan,
          (t) => Math.tanh(bell(horn(), 250 + 2600 * swell(t, seconds, 0.2, 0.3)) * 2) * swell(t, seconds, 0.05, 0.12))
      }
    }
  }
  return out
}

/** A stem that runs the whole loop without a note to start or end it. Run twice, so its filters have settled. */
function drone(out: Stereo, gain: number, pan: number, voice: Voice) {
  const length = out[0].length
  const angle = ((pan + 1) * Math.PI) / 4
  for (let i = 0; i < length * 2; i++) {
    const value = voice(i / RATE) * gain
    if (i < length) continue
    out[0][i - length] += value * Math.cos(angle)
    out[1][i - length] += value * Math.sin(angle)
  }
}

/** The hole: a drone deep enough to feel, torn into harmonics a phone can play, and a rise that never arrives. */
function dark(): Stereo {
  const seconds = BAR * 4
  const out = stereo(seconds)
  // Whole cycles in the loop, so nothing steps at the seam.
  const whole = (frequency: number) => Math.round(frequency * seconds) / seconds
  for (const [frequency, pan] of [[36.71, -0.4], [37.21, 0.4]]) {
    const [root, swayed] = [sine(), sine()]
    drone(out, 0.3, pan, () => Math.tanh(root(whole(frequency)) * (3 + 1.5 * swayed(whole(0.25)))))
  }
  const [one, two, sweeping] = [saw(whole(73.42)), saw(whole(73.92)), sine()]
  const maw = filter('low', 3)
  drone(out, 0.2, 0, () => Math.tanh(maw(one() + two(), 500 + 350 * sweeping(whole(0.125))) * 3))
  // Shepard's rise: voices an octave apart, each handing its phase on to the next as the loop comes round.
  const rise = (t: number) => {
    let sum = 0
    for (let k = 0; k < 6; k++) {
      const at = k + (t % seconds) / seconds
      const cycles = ((73.42 * seconds) / Math.LN2) * 2 ** at
      sum += (Math.sin(2 * Math.PI * cycles) + 0.3 * Math.sin(4 * Math.PI * cycles)) * Math.sin((Math.PI * at) / 6) ** 2
    }
    return sum
  }
  drone(out, 0.13, 0, rise)
  // Matter going over the edge.
  for (const [pan, seed, late] of [[-0.8, 5, 0], [0.8, 9, seconds / 2]]) {
    const roar = filter('band', 2.5)
    const grain = noise(seed)
    drone(out, 0.45, pan, (t) => {
      const at = ((t + late) % seconds) / seconds
      return roar(grain(), 250 * 8 ** at) * Math.sin(Math.PI * at) ** 2 * at
    })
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

const raw = ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-']

/** The two sides as one stream of samples, with `pad` of the loop repeated before and after. */
function interleave([left, right]: Stereo, pad: number) {
  const length = left.length
  const data = new Float32Array((length + pad * 2) * 2)
  for (let i = 0; i < length + pad * 2; i++) {
    const from = (i - pad + length) % length
    data[i * 2] = left[from]
    data[i * 2 + 1] = right[from]
  }
  return new Uint8Array(data.buffer)
}

/** Loudness in LUFS, as ffmpeg's ebur128 reads it. */
function loudness(stem: Stereo): number {
  const { stderr } = spawnSync('ffmpeg', ['-nostats', ...raw, '-af', 'ebur128', '-f', 'null', '-'],
    { input: interleave(stem, 0), maxBuffer: 1 << 26, encoding: 'utf8' })
  return Number(stderr.slice(stderr.lastIndexOf('Summary:')).match(/I:\s+(-[\d.]+) LUFS/)![1])
}

/** Takes out the rumble, then brings the stem to its loudness, rounding off any peaks above the ceiling. */
function master(stem: Stereo, level: number): Stereo {
  for (const side of stem) {
    const rumble = filter('high')
    for (let i = 0; i < side.length; i++) rumble(side[i], 28)
    for (let i = 0; i < side.length; i++) side[i] = rumble(side[i], 28)
  }
  const gain = 10 ** ((level - loudness(stem)) / 20)
  const knee = 0.3
  const ceiling = 0.6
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
function write(name: string, stem: Stereo) {
  const { status } = spawnSync(
    'ffmpeg',
    ['-y', '-v', 'error', ...raw, '-c:a', 'libopus', '-b:a', '50k', `${folder}${name}.ogg`],
    { input: interleave(stem, PAD * RATE), stdio: ['pipe', 'inherit', 'inherit'] },
  )
  if (status !== 0) throw new Error(`ffmpeg failed on ${name}`)
  console.log(name)
}

// Levels are in LUFS. The far start is a little quieter than the blaze at the end.
const beds: Record<WorldKind, number> = { drift: -20.6, belt: -20, nebula: -20, graveyard: -20.2, hive: -20, rim: -19 }
for (const world of worldKinds) {
  write(`bed-${world}`, master(reverb(bed(world), 0.4, 1.8), beds[world]))
  write(`lead-${world}`, master(lead(world), -20))
}
write('pulse', master(reverb(pulse(), 0.12, 0.6), -21))
write('drive', master(reverb(drive(), 0.3, 1.2), -22))
write('boss', master(reverb(boss(), 0.3, 1.4), -18.5))
write('dark', master(reverb(dark(), 0.2, 2), -20))
