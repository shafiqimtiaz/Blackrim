// Every sound effect, made of tin, springs, cogs and a music box, in the key of the music (D minor).
import { add, filter, fm, hz, modal, noise, pluck, RATE, samples, saw, sine, struck, swell } from './synth.ts'

type Out = Float32Array
type Recipe = [seconds: number, build: (out: Out) => void]

/** A note of the music box. */
const box = (out: Out, at: number, note: number, gain = 0.5) =>
  add(out, at, 0.8, gain, modal(hz(note), [[1, 1, 0.7], [2, 0.15, 0.25], [5.43, 0.3, 0.07]]))

/** A knock on thin tin: partials that don't line up. */
const tin = (out: Out, at: number, pitch: number, gain: number, ring = 0.12) =>
  add(out, at, ring * 1.5, gain, modal(pitch, [[1, 1, ring], [1.53, 0.7, ring * 0.7], [2.31, 0.5, ring * 0.5], [3.89, 0.3, ring * 0.3]]))

/** A coil spring set going: a tone whose pitch wobbles ever faster as it settles. */
function boing(out: Out, at: number, note: number, seconds: number, gain: number, fall = 0) {
  const [tone, twice, wobble] = [sine(), sine(), sine()]
  add(out, at, seconds, gain, (t) => {
    const pitch = hz(note) * (1 - (fall * t) / seconds) * (1 + 0.22 * struck(t, seconds) * wobble(14 + t * 30))
    return (tone(pitch) + twice(pitch * 2.76) * 0.25) * struck(t, seconds)
  })
}

/** Noise through a filter that sweeps from one pitch to another. */
function sweep(out: Out, at: number, seconds: number, from: number, to: number, gain: number, q = 2, seed = 1) {
  const band = filter('band', q)
  const grain = noise(seed)
  add(out, at, seconds, gain, (t) => band(grain(), from * (to / from) ** (t / seconds)) * Math.sin((Math.PI * t) / seconds) ** 2)
}

/** A sine that drops (or climbs) in pitch: thumps, pops and blips. */
function drop(out: Out, at: number, seconds: number, from: number, to: number, gain: number) {
  const tone = sine()
  add(out, at, seconds, gain, (t) => tone(to + (from - to) * struck(t, seconds * 0.6)) * struck(t, seconds))
}

/** Cogs and bits of tin scattering: smaller, fainter and further apart as they settle. */
function scatter(out: Out, seed: number, count: number, over: number, low: number, gain: number) {
  const random = noise(seed)
  for (let i = 0; i < count; i++) {
    const late = (i / count) ** 1.5 * over
    tin(out, late + Math.abs(random()) * 0.03, low * (1 + Math.abs(random()) * 3), gain * (1 - (i / count) * 0.8), 0.05 + Math.abs(random()) * 0.1)
  }
}

/** A key turning a ratchet, the teeth getting quicker or slower. */
function ratchet(out: Out, at: number, teeth: number, gap: number, faster: number, gain: number) {
  for (let i = 0; i < teeth; i++, gap *= faster) {
    tin(out, at, 1500 + i * 40, gain, 0.025)
    at += gap
  }
}

const brass = (out: Out, at: number, note: number, seconds: number, gain: number) => {
  const [one, two] = [saw(hz(note - 0.08)), saw(hz(note + 0.08))]
  const bell = filter('low', 1.5)
  add(out, at, seconds, gain, (t) => Math.tanh(bell(one() + two(), 300 + 2000 * swell(t, seconds, 0.12, 0.4)) * 1.5) * swell(t, seconds, 0.04, 0.2))
}

const backwards = (seconds: number, build: (out: Out) => void): Recipe => [seconds, (out) => {
  build(out)
  out.reverse()
}]

export const recipes = {
  // Shots. The gun is a cork leaving a pop-gun.
  pop: [0.12, (out) => {
    drop(out, 0, 0.09, 620, 190, 1)
    sweep(out, 0, 0.03, 2600, 900, 0.8)
  }],
  zip: [0.1, (out) => {
    sweep(out, 0, 0.07, 2400, 6000, 0.7)
    tin(out, 0, hz(93), 0.35, 0.05)
  }],
  zap: [0.16, (out) => {
    const tone = fm(hz(81), 0.5, 3, 0.12)
    add(out, 0, 0.14, 1, (t) => tone(t) * struck(t, 0.14))
  }],
  glint: [0.3, (out) => {
    box(out, 0, 93, 0.6)
    box(out, 0.025, 98, 0.35)
  }],
  twang: [0.25, (out) => {
    add(out, 0, 0.22, 1, pluck(hz(62), 0.25, 0.9, 5))
    sweep(out, 0, 0.1, 800, 2000, 0.4)
  }],
  whoosh: [0.3, (out) => sweep(out, 0, 0.28, 400, 2400, 1, 3)],
  thump: [0.22, (out) => {
    drop(out, 0, 0.2, 190, 55, 1)
    sweep(out, 0, 0.06, 900, 300, 0.7, 1)
  }],
  enemyShot: [0.14, (out) => drop(out, 0, 0.12, 330, 220, 0.8)],

  // Knocks.
  hit: [0.12, (out) => {
    tin(out, 0, hz(69), 0.7, 0.06)
    sweep(out, 0, 0.02, 3000, 1500, 0.5)
  }],
  tick: [0.04, (out) => tin(out, 0, 2900, 0.7, 0.02)],
  // Played at other speeds to climb the scale: it is a D.
  kill: [0.45, (out) => {
    tin(out, 0, hz(74), 0.7, 0.14)
    box(out, 0, 86, 0.45)
    boing(out, 0.015, 62, 0.2, 0.3)
    sweep(out, 0, 0.04, 5000, 2000, 0.4)
  }],

  // Bodies coming apart, by size.
  small: [0.45, (out) => scatter(out, 11, 6, 0.3, 1400, 0.6)],
  mid: [0.7, (out) => {
    scatter(out, 23, 10, 0.5, 900, 0.6)
    boing(out, 0.02, 57, 0.3, 0.3)
  }],
  big: [1, (out) => {
    drop(out, 0, 0.3, 160, 50, 0.8)
    scatter(out, 37, 18, 0.75, 520, 0.6)
    boing(out, 0.04, 50, 0.5, 0.4)
  }],
  huge: [2.2, (out) => {
    drop(out, 0, 0.9, 120, 30, 1)
    sweep(out, 0, 0.6, 1800, 200, 0.9, 0.8)
    scatter(out, 41, 46, 1.8, 300, 0.55)
    for (const [at, note] of [[0.05, 50], [0.3, 57], [0.65, 45]]) boing(out, at, note, 0.9, 0.35)
  }],
  // Toy blocks tumbling.
  wood: [0.6, (out) => {
    for (const [at, note, gain] of [[0, 62, 1], [0.07, 69, 0.6], [0.16, 57, 0.7], [0.27, 65, 0.35], [0.4, 60, 0.2]]) {
      add(out, at, 0.15, gain, modal(hz(note), [[1, 1, 0.09], [2.57, 0.4, 0.04], [4.6, 0.2, 0.02]]))
    }
  }],
  thud: [0.35, (out) => {
    drop(out, 0, 0.25, 150, 45, 0.9)
    sweep(out, 0, 0.2, 1500, 300, 0.7, 0.8)
  }],
  boom: [1.1, (out) => {
    drop(out, 0, 0.9, 130, 32, 1)
    sweep(out, 0, 0.7, 2500, 150, 1, 0.7, 3)
    scatter(out, 53, 14, 0.8, 700, 0.25)
  }],
  bomb: [0.6, (out) => {
    drop(out, 0, 0.5, 300, 40, 1)
    tin(out, 0, 190, 0.6, 0.4)
  }],

  // What happens to the player.
  close: [0.18, (out) => sweep(out, 0, 0.16, 1200, 5200, 1, 5)],
  coin: [0.3, (out) => {
    box(out, 0, 86, 0.5)
    box(out, 0.055, 93, 0.6)
  }],
  poor: [0.35, (out) => {
    boing(out, 0, 53, 0.16, 0.7)
    boing(out, 0.13, 52, 0.2, 0.7, 0.1)
  }],
  charged: [0.8, (out) => [74, 81, 86].forEach((note, i) => box(out, i * 0.07, note + 12, 0.5))],
  wave: [0.7, (out) => [81, 86].forEach((note, i) => box(out, i * 0.11, note, 0.6))],
  weapon: [0.9, (out) => {
    ratchet(out, 0, 6, 0.028, 0.95, 0.25)
    ;[74, 77, 81, 86].forEach((note, i) => box(out, 0.1 + i * 0.06, note, 0.5))
  }],
  gift: [1, (out) => [81, 86, 89, 93, 98, 93].forEach((note, i) => box(out, i * 0.07, note, 0.45))],
  fanfare: [1.4, (out) => {
    ;[74, 77, 81, 86].forEach((note, i) => box(out, i * 0.09, note, 0.45))
    ;[74, 77, 81, 88].forEach((note) => box(out, 0.42, note, 0.3))
    brass(out, 0.42, 62, 0.7, 0.12)
    scatter(out, 61, 8, 0.9, 2400, 0.08)
  }],
  start: [1, (out) => {
    ratchet(out, 0, 10, 0.07, 0.88, 0.35)
    ;[74, 81, 86].forEach((note, i) => box(out, 0.45 + i * 0.05, note, 0.45))
  }],
  shield: [0.9, (out) => {
    for (const [note, at] of [[74, 0], [81, 0.04], [88, 0.08]]) {
      const tone = sine()
      const shimmer = sine()
      add(out, at, 0.8, 0.3, (t) => tone(hz(note) * (1 + 0.004 * shimmer(11))) * swell(t, 0.8, 0.15, 0.5))
    }
  }],
  shieldBreak: [0.8, (out) => {
    drop(out, 0, 0.3, 200, 50, 0.9)
    scatter(out, 67, 16, 0.55, 1900, 0.5)
    boing(out, 0, 69, 0.4, 0.4, 0.5)
  }],
  // A music box run backwards: the past is coming back.
  hourglass: backwards(1, (out) => [86, 81, 77, 74, 69].forEach((note, i) => box(out, i * 0.09, note, 0.5))),
  // The spring catches, and a deep bell holds.
  stop: [2, (out) => {
    tin(out, 0, 320, 0.8, 0.15)
    drop(out, 0, 0.25, 250, 40, 0.8)
    add(out, 0.02, 1.9, 0.5, modal(hz(50), [[1, 1, 2], [2.01, 0.5, 1.4], [2.99, 0.3, 1], [4.2, 0.2, 0.6]]))
    box(out, 0.02, 86, 0.3)
  }],
  resume: [0.7, (out) => {
    sweep(out, 0, 0.4, 250, 4000, 0.9, 3)
    ratchet(out, 0.02, 9, 0.09, 0.78, 0.3)
    box(out, 0.4, 86, 0.4)
  }],
  revive: [1.6, (out) => {
    ratchet(out, 0, 18, 0.11, 0.91, 0.35)
    const tone = sine()
    add(out, 0.1, 1.1, 0.35, (t) => tone(hz(50) * 4 ** (t / 1.1)) * swell(t, 1.1, 0.5, 0.15))
    ;[74, 77, 81, 86, 93].forEach((note, i) => box(out, 1 + i * 0.04, note, 0.4))
  }],
  // The spring lets go.
  unwind: [1.3, (out) => {
    boing(out, 0, 62, 1.2, 0.8, 0.65)
    ratchet(out, 0.05, 12, 0.03, 1.18, 0.3)
    scatter(out, 71, 9, 0.7, 800, 0.3)
  }],
  lightsOut: [1.6, (out) => {
    tin(out, 0, 2600, 0.8, 0.08)
    sweep(out, 0, 0.12, 5000, 500, 0.6)
    const hum = saw(hz(38))
    const soft = filter('low')
    add(out, 0.05, 1.5, 0.8, (t) => soft(hum(), 900 * (1 - t / 1.6) ** 2 + 60) * swell(t, 1.5, 0.02, 0.9))
  }],
  horn: [1.7, (out) => {
    ratchet(out, 0, 8, 0.075, 1, 0.3)
    // The one clash that is meant: a toy trumpet a half step off.
    for (const note of [50, 56, 62]) brass(out, 0.6, note, 0.45, 0.2)
    for (const note of [49, 57, 61]) brass(out, 1.1, note, 0.55, 0.2)
  }],
  // Tick and tock, looped while time stands still.
  ticking: [1, (out) => {
    tin(out, 0, 2100, 0.8, 0.04)
    tin(out, 0.5, 1570, 0.55, 0.04)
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
