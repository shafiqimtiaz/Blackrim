// Plays the score into loops and writes them to public/music. Run with: npm run music
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { worldKinds, type WorldKind } from '../src/worlds.ts'
import {
  BAR, BARS, BEAT, chords, hits, type Instrument, LOOP, melody, PAD, type Texture, worldScores,
} from './score.ts'
import { add, filter, fm, hz, modal, noise, RATE, samples, saw, sine, square, struck, swell, type Voice } from './synth.ts'

type Stereo = [Float32Array, Float32Array]
const stereo = (seconds: number): Stereo => [samples(seconds), samples(seconds)]
const STEP = BEAT / 4

// Timing and force are never quite the same twice.
const random = noise(7)
const human = (at: number) => Math.max(0, at + random() * 0.02)
const force = (gain: number) => gain * (1 + random() * 0.15)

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

/** Rises and falls without a corner. */
const wave = (t: number, seconds: number, attack: number, release: number) =>
  Math.sin((Math.PI / 2) * swell(t, seconds, attack, release)) ** 2

/** Each gives how long the note rings, and its voice. */
const instruments: Record<Instrument, (note: number, seconds: number) => [ring: number, voice: Voice]> = {
  // Cold glass, alone in the distance.
  glass: (note) => {
    const [body, edge] = [fm(hz(note), 2, 0.9, 1.6), sine()]
    return [5, (t) => (body(t) + edge(hz(note) * 3.003) * struck(t, 1.2) * 0.15) * struck(t, 5, 0.012)]
  },
  // A great slow call that slides up into its note.
  whale: (note, seconds) => {
    const [low, high, shake] = [sine(), sine(), sine()]
    const length = seconds + 1.5
    return [length, (t) => {
      const pitch = hz(note) * 2 ** ((-5 * Math.max(0, 1 - t / 1.1) ** 2 + 0.12 * shake(4.2) * Math.min(1, t / 2)) / 12)
      return Math.tanh(low(pitch) * 1.6 + high(pitch * 2) * 0.6) * wave(t, length, 0.7, 1.6)
    }]
  },
  // Voices on one open vowel.
  choir: (note, seconds) => {
    const [voices, shake] = [stack(hz(note), [-0.14, -0.05, 0.06, 0.13]), sine()]
    const vowel = ([[650, 1], [1080, 0.6], [2650, 0.25]] as const).map(([at, gain]) => ({ at, gain, body: filter('band', 5) }))
    const length = seconds + 1.8
    return [length, (t) => {
      const breath = voices()
      return vowel.reduce((sum, { at, gain, body }) => sum + body(breath, at * (1 + 0.04 * shake(0.3))) * gain, 0) * wave(t, length, 0.9, 1.8)
    }]
  },
  // One clean ping, and whatever answers it.
  sonar: (note) => {
    const [tone, under] = [sine(), sine()]
    return [4, (t) => tone(hz(note) * (1 + 0.004 * struck(t, 0.3))) * struck(t, 4, 0.006) + under(hz(note - 12)) * struck(t, 2.5, 0.05) * 0.4]
  },
  // Two thin tones that rub, bent like a voice through a wall.
  ghost: (note, seconds) => {
    const [one, two, third, shake] = [sine(), sine(), sine(), sine()]
    const length = seconds + 1.2
    return [length, (t) => {
      const bend = 2 ** ((0.25 * shake(5.1) * Math.min(1, t / 1.5)) / 12)
      return (one(hz(note - 0.09) * bend) + two(hz(note + 0.09) * bend) + third(hz(note) * 3 * bend) * 0.12) * wave(t, length, 0.5, 1.2)
    }]
  },
  // Wide and slow, opening as they are held.
  horns: (note, seconds) => {
    const [wide, under] = [stack(hz(note), [-0.13, 0, 0.12]), stack(hz(note - 12), [-0.08, 0.09])]
    const bell = filter('low')
    const length = seconds + 1.5
    return [length, (t) => bell(wide() + under() * 0.8, 350 + 2100 * wave(t, length, 1.4, 1.8)) * wave(t, length, 0.6, 1.6)]
  },
  // A far point of light.
  star: (note) => {
    const [tone, over] = [sine(), sine()]
    return [2.2, (t) => (tone(hz(note)) + over(hz(note + 12)) * 0.3 * struck(t, 0.6)) * struck(t, 2.2, 0.008)]
  },
}

/** One chord, three detuned voices a note, spread across the speakers. It melts into the chords on both sides. */
function pad(out: Stereo, world: WorldKind, bar: number) {
  const { width, cutoff, air, top } = worldScores[world].pad
  const seconds = BAR + 2.4
  chords[bar].notes.forEach((note, n) => {
    for (const [detune, pan] of [[-0.09, -0.9], [0.01, 0], [0.1, 0.9]]) {
      const tone = (pitch: number) => (width ? square(pitch, width, Math.abs(random())) : saw(pitch, Math.abs(random())))
      const [main, high] = [tone(hz(note + detune)), tone(hz(note + 12 - detune))]
      const slow = sine(n * 0.3 + detune)
      const soft = filter('low')
      const wind = filter('band', 12)
      const grain = noise(bar * 40 + n * 3 + Math.round(pan) + 2)
      place(out, bar * BAR, seconds, 0.05, pan, (t) =>
        (soft(main() + high() * top, cutoff * (1 + 0.5 * slow(0.16 + detune))) + wind(grain(), hz(note + 24)) * air) *
        wave(t, seconds, 2.4, 2.4))
    }
  })
}

/** The floor: one deep note a bar, dirtied with harmonics so a phone's speaker still tells it. */
function bass(out: Stereo, throb: number, bar: number) {
  const seconds = BAR + 1.2
  const [root, octave] = [sine(), sine()]
  const { bass: note } = chords[bar]
  place(out, bar * BAR, seconds, 0.1, 0, (t) =>
    Math.tanh(root(hz(note)) * 1.6 + octave(hz(note + 12)) * 1.4) * wave(t, seconds, 1.2, 1.2) *
    (0.75 - 0.25 * Math.cos((2 * Math.PI * throb * t) / BAR)))
}

function play(out: Stereo, instrument: Instrument, at: number, note: number, seconds: number, gain: number, pan: number) {
  const [ring, voice] = instruments[instrument](note, seconds)
  place(out, human(at), ring, force(gain), pan, voice)
}

/** A gust of filtered noise in every bar, each fading into the next. */
function gusts(out: Stereo, gain: number, q: number, pitch: (t: number, bar: number) => number, shape: Voice = () => 1) {
  const seconds = BAR + 2
  for (let bar = 0; bar < BARS; bar++) {
    for (const pan of [-0.8, 0.8]) {
      const grain = noise(bar * 2 + (pan > 0 ? 301 : 300))
      const mouth = filter('band', q)
      place(out, bar * BAR, seconds, gain, pan, (t) => mouth(grain(), pitch(bar * BAR + t, bar)) * shape(t) * wave(t, seconds, 2, 2))
    }
  }
}
/** Goes from 0 to 1 and back this many times a loop. */
const tide = (t: number, times: number, late = 0) => 0.5 - 0.5 * Math.cos(2 * Math.PI * ((t / LOOP) * times + late))

/** What each region sounds like when nobody plays. */
const textures: Record<Texture, (out: Stereo) => void> = {
  // The wind off a star.
  wind: (out) => gusts(out, 0.12, 5, (t) => 350 * 5 ** tide(t, 2)),
  // Stones that meet, far off.
  rocks: (out) => {
    gusts(out, 0.25, 1.2, (t) => 110 + 90 * tide(t, 1))
    for (const [at, note, pan] of [[2.5, 41, -0.8], [9.25, 36, 0.7], [14, 45, 0.2], [21.75, 38, -0.5], [27.5, 43, 0.9]]) {
      place(out, at, 2.5, 0.28, pan, modal(hz(note), [[1, 1, 1.6], [2.32, 0.5, 0.9], [4.25, 0.25, 0.5], [6.63, 0.15, 0.3]]))
    }
  },
  // High threads of light that beat against each other.
  shimmer: (out) => {
    for (let bar = 0; bar < BARS; bar++) {
      chords[bar].notes.forEach((note, n) => {
        const [one, two] = [sine(), sine()]
        place(out, bar * BAR + n * 0.7, BAR, 0.022, n % 2 ? 0.8 : -0.8,
          (t) => (one(hz(note + 24)) + two(hz(note + 24) + 1.3 + n * 0.4)) * wave(t, BAR, 1.8, 1.8))
      })
    }
  },
  // Old hulls settling.
  groans: (out) => {
    gusts(out, 0.1, 6, (t) => 240 + 160 * tide(t, 3))
    for (const [at, note, fall, pan] of [[1.5, 45, -3, -0.7], [11, 50, -5, 0.6], [18.5, 43, 4, -0.3], [25, 48, -4, 0.8]]) {
      const [low, rub] = [sine(), sine()]
      place(out, at, 4, 0.1, pan, (t) => {
        const pitch = hz(note + (fall * t) / 4)
        return low(pitch, rub(pitch * 1.41) * (1 + 2 * wave(t, 4, 2, 2))) * wave(t, 4, 1.6, 1.8)
      })
    }
  },
  // Many small things, awake.
  chitter: (out) => gusts(out, 0.09, 4, (t) => 2300 + 1500 * tide(t, 5), (t) => Math.max(0, Math.sin(2 * Math.PI * 11 * t)) ** 3 * tide(t, 9)),
  // Burning gas going round.
  fire: (out) => {
    gusts(out, 0.35, 0.9, (t) => 160 + 260 * tide(t, 4))
    gusts(out, 0.05, 3, (t) => 900 * 3 ** tide(t, 3, 0.4))
  },
}

/** Repeats that fade and cross from side to side, wrapping round the loop. */
function echo(dry: Stereo, time: number, keep: number): Stereo {
  const delay = Math.round(time * RATE)
  return dry.map((own, side) => {
    const result = own.slice()
    for (let tap = 1; tap <= 6; tap++) {
      const from = dry[(side + tap) % 2]
      for (let i = 0; i < own.length; i++) result[(i + delay * tap) % own.length] += from[i] * keep ** tap
    }
    return result
  }) as Stereo
}

const mix = (...parts: Stereo[]): Stereo =>
  [0, 1].map((side) => parts[0][side].map((_, i) => parts.reduce((sum, part) => sum + part[side][i], 0))) as Stereo

function bed(world: WorldKind): Stereo {
  const { throb, figure, texture } = worldScores[world]
  const out = stereo(LOOP)
  const lights = stereo(LOOP)
  for (let bar = 0; bar < BARS; bar++) {
    pad(out, world, bar)
    bass(out, throb, bar)
    const { notes } = chords[bar]
    hits(figure.pattern).forEach(([step, strength], i) => {
      const note = notes[(i * 3 + bar) % notes.length] + 12 * figure.octave
      play(lights, figure.with, bar * BAR + step * STEP, note, STEP * 2, 0.17 * strength, i % 2 ? 0.7 : -0.7)
    })
  }
  textures[texture](out)
  return mix(out, echo(lights, STEP * 3, 0.55))
}

function lead(world: WorldKind): Stereo {
  const out = stereo(LOOP)
  for (const [beat, note, beats] of melody) {
    play(out, worldScores[world].lead, beat * BEAT, note, beats * BEAT, 0.3, ((note % 5) - 2) * 0.2)
  }
  return echo(out, STEP * 3, 0.45)
}

/** A slow double heartbeat, felt more than heard, and a breath between the beats. Two bars long. */
function pulse(): Stereo {
  const seconds = BAR * 2
  const out = stereo(seconds)
  for (let beat = 0; beat < 8; beat += 2) {
    for (const [late, strength] of [[0, 1], [0.32, 0.55]]) {
      const heart = sine()
      place(out, beat * BEAT + late, 0.9, 0.5 * strength, 0, (t) => Math.tanh(heart(52 + 90 * struck(t, 0.2)) * 4) * struck(t, 0.8, 0.012))
    }
    const air = filter('band', 1.5)
    const grain = noise(beat + 51)
    place(out, beat * BEAT + 0.8, 1.2, 0.25, beat % 4 ? 0.5 : -0.5, (t) => air(grain(), 3200) * wave(t, 1.2, 0.8, 0.4))
  }
  return out
}

/** A soft run of plucked notes over the chords, brighter and duller again like a slow orbit. */
function drive(): Stereo {
  const out = stereo(LOOP)
  const order = [0, 2, 1, 3, 2, 4, 3, 1]
  for (let bar = 0; bar < BARS; bar++) {
    const { notes } = chords[bar]
    const reach = [...notes, notes[0] + 12]
    for (let step = 0; step < 16; step++) {
      const at = bar * BAR + step * STEP
      const string = stack(hz(reach[order[step % 8]] + (step < 8 ? 0 : 12)), [-0.07, 0.08])
      const close = filter('low', 1.6)
      const open = 350 + 1700 * tide(at, 2)
      place(out, at, 0.8, force(step % 4 ? 0.14 : 0.22), step % 2 ? 0.6 : -0.6, (t) => close(string(), 200 + open * struck(t, 0.5)) * struck(t, 0.8, 0.01))
    }
  }
  return echo(out, STEP * 3, 0.45)
}

/** The thing that hunts you: a bass that never lets go, far drums, and brass that leans a half step too high. */
function boss(): Stereo {
  const out = stereo(LOOP)
  for (let bar = 0; bar < BARS; bar++) {
    const root = chords[bar].bass
    for (let step = 0; step < 16; step += 2) {
      const [growl, deep] = [stack(hz(root), [-0.14, 0.15, 12]), sine()]
      const jaw = filter('low', 2.5)
      place(out, bar * BAR + step * STEP, 0.55, step % 8 ? 0.15 : 0.22, 0, (t) =>
        (Math.tanh(jaw(growl(), 180 + 900 * struck(t, 0.5)) * 2.5) * 0.5 + deep(hz(root)) * 0.6) * wave(t, 0.55, 0.03, 0.2))
    }
    hits(bar % 2 ? 'x.....x...x.o.oo' : 'x.....x...x.....').forEach(([step, strength]) => {
      const skin = sine()
      const slap = filter('low')
      const grain = noise(bar * 16 + step + 71)
      place(out, bar * BAR + step * STEP, 1.4, 0.5 * strength, step % 4 ? 0.4 : -0.2, (t) =>
        Math.tanh(skin(62 + 60 * struck(t, 0.15)) * 2.5) * struck(t, 1.2) + slap(grain(), 900) * struck(t, 0.12) * 0.5)
    })
    // The one clash that is meant: every other bar the top of the brass sits a half step above the root.
    const seconds = BAR + 0.6
    for (const [interval, pan] of [[24, -0.6], [31, 0.6], [36 + (bar % 2), 0]]) {
      const horn = stack(hz(root + interval), [-0.12, 0.12])
      const bell = filter('low', 1.5)
      place(out, bar * BAR, seconds, 0.15, pan, (t) =>
        Math.tanh(bell(horn(), 200 + 2300 * wave(t, seconds, 2.6, 1.6)) * 1.8) * wave(t, seconds, 1.6, 1.2))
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
  const seconds = BAR * 2
  const out = stereo(seconds)
  // Whole cycles in the loop, so nothing steps at the seam.
  const whole = (frequency: number) => Math.round(frequency * seconds) / seconds
  for (const [frequency, pan] of [[36.71, -0.4], [37.21, 0.4]]) {
    const [root, swayed] = [sine(), sine()]
    drone(out, 0.2, pan, () => Math.tanh(root(whole(frequency)) * (3 + 1.5 * swayed(whole(0.25)))))
  }
  const [one, two, sweeping] = [saw(whole(73.42)), saw(whole(73.92)), sine()]
  const maw = filter('low', 3)
  drone(out, 0.32, 0, () => Math.tanh(maw(one() + two(), 500 + 350 * sweeping(whole(0.125))) * 3))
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

/** An FFT in place, for a length that is a power of two. */
function transform(real: Float64Array, imaginary: Float64Array) {
  const size = real.length
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i >= j) continue
    ;[real[i], real[j]] = [real[j], real[i]]
    ;[imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]]
  }
  const [cosine, sines] = [new Float64Array(size / 2), new Float64Array(size / 2)]
  for (let i = 0; i < size / 2; i++) {
    cosine[i] = Math.cos((2 * Math.PI * i) / size)
    sines[i] = -Math.sin((2 * Math.PI * i) / size)
  }
  for (let span = 1; span < size; span *= 2) {
    const stride = size / (span * 2)
    for (let from = 0; from < size; from += span * 2) {
      for (let i = 0; i < span; i++) {
        const [a, b, c, s] = [from + i, from + i + span, cosine[i * stride], sines[i * stride]]
        const x = real[b] * c - imaginary[b] * s
        const y = real[b] * s + imaginary[b] * c
        real[b] = real[a] - x
        imaginary[b] = imaginary[a] - y
        real[a] += x
        imaginary[a] += y
      }
    }
  }
}

/**
 * A vast smooth space: the loop convolved with a tail of noise that darkens as it dies, `ring` seconds long. The two
 * speakers get tails of their own, and what rings past the end of the loop is folded back onto its start.
 */
function reverb(dry: Stereo, wet: number, ring: number): Stereo {
  const length = dry[0].length
  const tail = Math.round(ring * RATE)
  const size = 2 ** Math.ceil(Math.log2(length + tail))
  const [space, across] = [new Float64Array(size), new Float64Array(size)]
  for (const [side, seed] of [[space, 101], [across, 202]] as const) {
    const grain = noise(seed)
    const dull = filter('low')
    let energy = 0
    for (let i = 0; i < tail; i++) {
      const t = i / RATE
      side[i] = dull(grain(), 500 + 9500 * Math.exp((-3 * t) / ring)) * struck(t, ring, 0.04) * Math.min(1, ((tail - i) / RATE) * 4)
      energy += side[i] ** 2
    }
    for (let i = 0; i < tail; i++) side[i] /= Math.sqrt(energy)
  }
  const [real, imaginary] = [new Float64Array(size), new Float64Array(size)]
  for (let i = 0; i < length; i++) real[i] = (dry[0][i] + dry[1][i]) / Math.SQRT2
  transform(real, imaginary)
  transform(space, across)
  // Turned over, the same transform undoes itself, but for the scale.
  for (let i = 0; i < size; i++) {
    const [a, b] = [real[i], imaginary[i]]
    real[i] = (a * space[i] - b * across[i]) / size
    imaginary[i] = -(a * across[i] + b * space[i]) / size
  }
  transform(real, imaginary)
  const out = dry.map((side) => side.slice()) as Stereo
  for (let i = 0; i < size; i++) {
    out[0][i % length] += real[i] * wet
    out[1][i % length] -= imaginary[i] * wet
  }
  return out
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
  write(`bed-${world}`, master(reverb(bed(world), 0.7, 6), beds[world]))
  write(`lead-${world}`, master(reverb(lead(world), 1.1, 8), -20))
}
write('pulse', master(reverb(pulse(), 0.35, 2.5), -23))
write('drive', master(reverb(drive(), 0.7, 5), -22.5))
write('boss', master(reverb(boss(), 0.6, 4), -18.5))
write('dark', master(reverb(dark(), 0.4, 4), -20))
