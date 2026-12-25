// Every sound effect, made of energy, glass, metal and deep space, in the key of the music (D minor).
import { add, filter, fm, hz, modal, noise, RATE, samples, saw, sine, square, struck, swell } from './synth.ts'

type Out = Float32Array
type Recipe = [seconds: number, build: (out: Out) => void]

/** A sine that drops (or climbs) in pitch: ticks, thumps and subs. */
function drop(out: Out, at: number, seconds: number, from: number, to: number, gain: number) {
  const tone = sine()
  add(out, at, seconds, gain, (t) => tone(to + (from - to) * struck(t, seconds * 0.6)) * struck(t, seconds, 0.002))
}

/** Noise through a filter that sweeps from one pitch to another, loudest at `peak` of the way. */
function sweep(out: Out, at: number, seconds: number, from: number, to: number, gain: number, q = 2, peak = 0.5, seed = 1) {
  const band = filter('band', q)
  const grain = noise(seed)
  add(out, at, seconds, gain, (t) =>
    band(grain(), from * (to / from) ** (t / seconds)) * Math.min(t / (seconds * peak), (seconds - t) / (seconds * (1 - peak))) ** 2)
}

/** A synth note whose filter and pitch move from start to end. */
function synth(out: Out, at: number, seconds: number, from: number, to: number, gain: number, open = 4000) {
  const [one, two, root] = [sine(), sine(), filter('low', 3)]
  add(out, at, seconds, gain, (t) => {
    const pitch = from * (to / from) ** (t / seconds)
    // Folded sines give an edge that follows the glide.
    return root(Math.tanh((one(pitch) + two(pitch * 1.008)) * 3), 200 + open * struck(t, seconds)) * struck(t, seconds, 0.004)
  })
}

/** Clean glass: a note and its high, thin partials. */
const glass = (out: Out, at: number, note: number, gain: number, ring = 0.4) =>
  add(out, at, ring, gain, modal(hz(note), [[1, 1, ring], [2.76, 0.3, ring * 0.5], [5.4, 0.15, ring * 0.25]]))

/** Struck hull plate: partials that don't line up. */
const metal = (out: Out, at: number, pitch: number, gain: number, ring = 0.12) =>
  add(out, at, ring * 1.3, gain, modal(pitch, [[1, 1, ring], [1.53, 0.7, ring * 0.7], [2.31, 0.5, ring * 0.5], [3.89, 0.3, ring * 0.3]]))

/** Splinters and sparks: tiny cracks, thinner and further apart as they settle. */
function crackle(out: Out, seed: number, count: number, over: number, low: number, gain: number) {
  const random = noise(seed)
  for (let i = 0; i < count; i++) {
    const at = (i / count) ** 1.5 * over + Math.abs(random()) * 0.025
    const loud = gain * (1 - (i / count) * 0.8)
    sweep(out, at, 0.012 + Math.abs(random()) * 0.03, low * (1 + Math.abs(random()) * 3), low, loud * 3, 1.5, 0.1, seed + i)
  }
}

/** A hard chord of detuned saws that swells and dies: horns, alarms and triumphs. */
function chord(out: Out, at: number, seconds: number, notes: number[], gain: number, attack = 0.03) {
  for (const note of notes) {
    const [one, two] = [saw(hz(note - 0.09)), saw(hz(note + 0.09))]
    const bell = filter('low', 1.5)
    add(out, at, seconds, gain, (t) => Math.tanh(bell(one() + two(), 300 + 2800 * swell(t, seconds, 0.15, 0.5)) * 1.5) * swell(t, seconds, attack, seconds * 0.5))
  }
}

/** A wreck of a given weight: a blow, a crack and what flies off. */
function wreck(out: Out, weight: number, seed: number) {
  drop(out, 0, 0.15 + weight * 0.25, 220 - weight * 60, 45, 0.8 * weight + 0.2)
  sweep(out, 0, 0.1 + weight * 0.2, 3500 - weight * 1500, 250, 1.4, 0.8, 0.05, seed)
  metal(out, 0, 620 - weight * 250, 0.3, 0.1 + weight * 0.2)
  crackle(out, seed, 5 + Math.round(weight * 14), 0.2 + weight * 0.5, 2200 - weight * 1200, 0.3)
}

const backwards = (seconds: number, build: (out: Out) => void): Recipe => [seconds, (out) => {
  build(out)
  out.reverse()
}]

export const recipes = {
  // Shots. The gun is heard all run long, so it is only a soft short tick of energy.
  gun: [0.07, (out) => {
    drop(out, 0, 0.06, 1500, 330, 1)
    sweep(out, 0, 0.02, 3000, 1800, 0.25, 1.5, 0.2)
  }],
  bolt: [0.12, (out) => {
    synth(out, 0, 0.1, 2400, 900, 0.7)
    sweep(out, 0, 0.08, 3000, 6000, 0.4)
  }],
  beam: [0.22, (out) => {
    const tone = fm(hz(86), 0.5, 4, 0.2)
    add(out, 0, 0.2, 1, (t) => tone(t) * swell(t, 0.2, 0.004, 0.14))
    synth(out, 0, 0.18, 1800, 300, 0.5)
  }],
  ice: [0.22, (out) => {
    glass(out, 0, 98, 0.5, 0.18)
    glass(out, 0.012, 105, 0.3, 0.12)
    crackle(out, 3, 4, 0.08, 4000, 0.15)
  }],
  ring: [0.22, (out) => {
    const [tone, shimmer] = [sine(), sine()]
    add(out, 0, 0.2, 1, (t) => tone(880 + 90 * shimmer(38)) * struck(t, 0.2, 0.008))
  }],
  arc: [0.16, (out) => {
    const [wave, jitter] = [square(hz(62), 0.1), noise(17)]
    const band = filter('band', 1.5)
    add(out, 0, 0.14, 1, (t) => band(wave() * (0.5 + jitter()), 2600 - 9000 * t) * struck(t, 0.14))
  }],
  slash: [0.25, (out) => sweep(out, 0, 0.23, 900, 4200, 1, 3, 0.3)],
  launch: [0.3, (out) => {
    drop(out, 0, 0.14, 180, 60, 0.7)
    sweep(out, 0, 0.28, 500, 2600, 0.9, 1.5, 0.25)
  }],
  heavy: [0.3, (out) => {
    drop(out, 0, 0.26, 260, 48, 1)
    synth(out, 0, 0.16, 500, 90, 0.5, 2500)
    sweep(out, 0, 0.05, 1800, 500, 0.6, 1, 0.1)
  }],
  // A well is thrown: space falls away into it.
  well: [0.7, (out) => {
    synth(out, 0, 0.65, 1300, 55, 0.8, 3000)
    sweep(out, 0, 0.65, 3500, 120, 1.2, 4, 0.7)
  }],
  enemyShot: [0.14, (out) => synth(out, 0, 0.12, 520, 210, 0.9, 1600)],

  // Hits.
  hit: [0.09, (out) => {
    metal(out, 0, 430, 0.7, 0.05)
    sweep(out, 0, 0.02, 2800, 1400, 0.8, 1.5, 0.1)
  }],
  tick: [0.04, (out) => metal(out, 0, 2900, 0.7, 0.02)],
  // Two rocks: a dry clack and its weight.
  knock: [0.18, (out) => {
    sweep(out, 0, 0.03, 1400, 700, 1.5, 2, 0.1)
    sweep(out, 0.045, 0.04, 900, 500, 1, 2, 0.1, 4)
    drop(out, 0, 0.12, 230, 110, 0.6)
  }],
  // Played at other speeds to climb the scale: it is a D.
  kill: [0.35, (out) => {
    glass(out, 0, 86, 0.55, 0.3)
    glass(out, 0, 74, 0.4, 0.22)
    drop(out, 0, 0.12, hz(62), hz(38), 0.6)
    sweep(out, 0, 0.07, 5000, 1500, 0.7, 1, 0.1)
  }],
  // Gone over the rim: a short gulp, downwards.
  swallow: [0.32, (out) => {
    drop(out, 0, 0.3, 320, 38, 1)
    sweep(out, 0, 0.26, 1600, 110, 1.2, 4, 0.7)
  }],

  // Bodies coming apart, by make and size.
  crystal: [0.45, (out) => {
    for (const [at, note] of [[0, 93], [0.025, 100], [0.06, 89], [0.11, 96]]) glass(out, at, note, 0.3, 0.2)
    crackle(out, 7, 6, 0.2, 3500, 0.25)
  }],
  rock: [0.45, (out) => {
    sweep(out, 0, 0.14, 900, 200, 2, 0.8, 0.05, 6)
    drop(out, 0, 0.18, 170, 60, 0.7)
    crackle(out, 19, 8, 0.3, 500, 0.3)
  }],
  small: [0.4, (out) => wreck(out, 0.15, 11)],
  mid: [0.65, (out) => wreck(out, 0.45, 23)],
  big: [1, (out) => wreck(out, 1, 37)],
  huge: [2.4, (out) => {
    wreck(out, 1.2, 41)
    drop(out, 0, 1.8, 130, 28, 1)
    sweep(out, 0, 1.4, 2000, 80, 1.6, 0.7, 0.05, 43)
    crackle(out, 47, 50, 1.9, 500, 0.35)
  }],
  burst: [0.35, (out) => {
    drop(out, 0, 0.25, 180, 45, 0.9)
    sweep(out, 0, 0.22, 2400, 300, 1.4, 0.8, 0.08)
  }],
  boom: [1.2, (out) => {
    drop(out, 0, 1, 150, 30, 1)
    sweep(out, 0, 0.8, 3000, 120, 1.8, 0.7, 0.04, 3)
    crackle(out, 53, 16, 0.8, 700, 0.2)
  }],
  bomb: [1, (out) => {
    sweep(out, 0, 0.14, 300, 6000, 0.7, 2, 0.9)
    drop(out, 0.14, 0.85, 240, 30, 1)
    sweep(out, 0.14, 0.6, 5000, 200, 1.4, 0.7, 0.04, 8)
  }],

  // What happens to the ship.
  close: [0.24, (out) => sweep(out, 0, 0.23, 4500, 700, 1.3, 4, 0.6)],
  coin: [0.28, (out) => {
    glass(out, 0, 93, 0.5, 0.18)
    glass(out, 0.05, 98, 0.6, 0.23)
  }],
  poor: [0.35, (out) => {
    synth(out, 0, 0.13, hz(53), hz(52), 0.8, 900)
    synth(out, 0.15, 0.18, hz(50), hz(48), 0.8, 900)
  }],
  charged: [0.9, (out) => {
    sweep(out, 0, 0.4, 600, 5000, 0.4, 5, 0.9)
    ;[86, 93, 98].forEach((note, i) => glass(out, 0.3 + i * 0.05, note, 0.4, 0.5))
  }],
  wave: [0.9, (out) => {
    drop(out, 0, 0.3, 140, 55, 0.6)
    chord(out, 0, 0.8, [62, 69], 0.2)
    glass(out, 0.12, 86, 0.3, 0.5)
  }],
  weapon: [0.8, (out) => {
    // Two clamps lock on, and the thing powers up.
    metal(out, 0, 900, 0.5, 0.04)
    metal(out, 0.09, 640, 0.7, 0.07)
    synth(out, 0.12, 0.6, 140, 880, 0.5)
    ;[74, 81, 86].forEach((note, i) => glass(out, 0.3 + i * 0.05, note, 0.3))
  }],
  gift: [1, (out) => [81, 86, 89, 93, 98].forEach((note, i) => glass(out, i * 0.07, note, 0.35, 0.5))],
  fanfare: [1.8, (out) => {
    drop(out, 0, 0.6, 120, 37, 0.8)
    chord(out, 0, 0.4, [50, 57, 62], 0.22)
    chord(out, 0.3, 1.5, [50, 62, 65, 69, 76], 0.18, 0.08)
    ;[86, 89, 93, 98].forEach((note, i) => glass(out, 0.4 + i * 0.09, note, 0.2, 0.6))
  }],
  start: [1.2, (out) => {
    synth(out, 0, 0.7, 60, 440, 0.4)
    sweep(out, 0, 0.8, 200, 5000, 0.9, 2, 0.85)
    drop(out, 0.7, 0.45, 160, 40, 1)
  }],
  shield: [0.9, (out) => {
    for (const [note, at] of [[62, 0], [69, 0.05], [76, 0.1]]) {
      const [tone, shimmer] = [sine(), sine()]
      add(out, at, 0.75, 0.35, (t) => tone(hz(note + 12) * (1 + 0.006 * shimmer(23))) * swell(t, 0.75, 0.12, 0.5))
    }
    sweep(out, 0, 0.5, 500, 3000, 0.3, 6)
  }],
  shieldBreak: [0.9, (out) => {
    drop(out, 0, 0.4, 220, 40, 0.9)
    synth(out, 0, 0.5, 1200, 150, 0.4)
    ;[88, 94, 99].forEach((note, i) => glass(out, i * 0.02, note, 0.25, 0.3))
    crackle(out, 67, 18, 0.6, 2500, 0.25)
  }],
  // A moment run backwards: the echo of the past is coming.
  hourglass: backwards(1, (out) => [86, 81, 77, 74, 69].forEach((note, i) => glass(out, i * 0.1, note, 0.4, 0.45))),
  // Time stretches down to nothing: a tone that slows and sinks, and its beat with it.
  stop: [1.8, (out) => {
    const [one, two, beat] = [sine(), sine(), sine()]
    add(out, 0, 1.75, 0.8, (t) => {
      const speed = (1 - t / 1.8) ** 2.5
      const pitch = 30 + 800 * speed
      return Math.tanh((one(pitch) + two(pitch * 1.5) * 0.5) * 2) * (0.6 + 0.4 * beat(1 + 26 * speed)) * swell(t, 1.75, 0.005, 0.9)
    })
    sweep(out, 0, 1.2, 5000, 80, 0.7, 3, 0.05)
    drop(out, 0, 0.4, 200, 36, 0.8)
  }],
  resume: [0.8, (out) => {
    const [tone, beat] = [sine(), sine()]
    add(out, 0, 0.6, 0.6, (t) => Math.tanh(tone(40 * 20 ** (t / 0.6)) * 2) * (0.6 + 0.4 * beat(4 + 40 * t)) * swell(t, 0.6, 0.3, 0.05))
    sweep(out, 0, 0.62, 150, 5000, 0.9, 3, 0.95)
    drop(out, 0.58, 0.2, 200, 50, 0.9)
  }],
  // The rewind: the wreck played backwards into the ship, which locks and hums.
  revive: [1.7, (out) => {
    const flight = samples(1.1)
    wreck(flight, 1, 37)
    crackle(flight, 71, 24, 0.9, 1200, 0.25)
    flight.reverse()
    add(out, 0, 1.1, 1, (t) => flight[Math.round(t * RATE)] ?? 0)
    synth(out, 0.1, 1, 55, 600, 0.3)
    metal(out, 1.1, 520, 0.6, 0.2)
    chord(out, 1.1, 0.55, [62, 69, 74], 0.14)
  }],
  // Death by an enemy: the hull breaks and the power runs down.
  wrecked: [1.6, (out) => {
    wreck(out, 1.1, 73)
    synth(out, 0.05, 1.4, 700, 35, 0.6, 3000)
    crackle(out, 79, 22, 1.2, 1800, 0.25)
  }],
  // Death by the hole: stretched thin, dragged down, and shut.
  devoured: [2.2, (out) => {
    const [wave, under, tear] = [saw(hz(38)), sine(), sine()]
    const mouth = filter('low', 4)
    add(out, 0, 2, 0.8, (t) => {
      const fall = (1 - t / 2.1) ** 2
      return (Math.tanh(mouth(wave(), 350 + 3000 * fall) * 5) * 0.7 + under(32 + 60 * fall) * (0.3 + 0.15 * tear(9))) * swell(t, 2, 0.02, 0.35)
    })
    sweep(out, 0, 1.9, 6000, 200, 2.5, 5, 0.7)
    drop(out, 1.85, 0.3, 160, 40, 0.7)
  }],
  horn: [1.8, (out) => {
    // The one clash that is meant: two blasts a half step apart.
    chord(out, 0, 0.7, [38, 50, 57], 0.3, 0.06)
    chord(out, 0.75, 1, [39, 51, 58], 0.3, 0.06)
    drop(out, 0, 0.5, 100, 36, 0.6)
  }],
  // Looped while time stands still: a slow deep beat and a thin held tone.
  stasis: [1, (out) => {
    drop(out, 0, 0.3, 90, 45, 0.9)
    drop(out, 0.22, 0.25, 80, 42, 0.5)
    const [tone, other] = [sine(), sine()]
    add(out, 0, 1, 0.08, (t) => (tone(1175) + other(1177)) * Math.sin(Math.PI * t) ** 2)
  }],
} satisfies Record<string, Recipe>

export type SoundName = keyof typeof recipes

/** The samples of one sound, as loud as they can be. */
export function renderSound(name: SoundName): Float32Array<ArrayBuffer> {
  const [seconds, build] = recipes[name]
  const out = samples(seconds)
  build(out)
  let peak = 0
  for (const value of out) peak = Math.max(peak, Math.abs(value))
  // The very end fades, so nothing that was still ringing clicks.
  const fade = RATE / 200
  for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - i) / fade) / (peak || 1)
  return out
}
