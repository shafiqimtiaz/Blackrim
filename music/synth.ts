// Sample-by-sample instruments, shared by the music renderer and the game's sound effects.

export const RATE = 48000

/** The frequency of a MIDI note: 69 is the A at 440 Hz. */
export const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)

export const samples = (seconds: number) => new Float32Array(Math.round(seconds * RATE))

/** A voice gives one sample for each time since its start. */
export type Voice = (t: number) => number

/** Adds a voice from `at` on. It wraps round the end, so the tail of a loop's last note rings into its start. */
export function add(out: Float32Array, at: number, seconds: number, gain: number, voice: Voice) {
  const start = Math.round(at * RATE)
  const count = Math.round(seconds * RATE)
  // The last few milliseconds fade, so no voice ends in a click.
  const fade = Math.min(count, 240)
  for (let i = 0; i < count; i++) {
    out[(start + i) % out.length] += voice(i / RATE) * gain * Math.min(1, (count - i) / fade)
  }
}

/** Seeded noise from -1 to 1, so every render is the same. */
export function noise(seed: number): () => number {
  let state = (seed * 2654435761 + 1) >>> 0 || 1
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 2147483648 - 1
  }
}

/** Rises over `attack`, holds, then falls over `release` to end at `seconds`. */
export const swell = (t: number, seconds: number, attack: number, release: number) =>
  Math.max(0, Math.min(1, t / attack, (seconds - t) / release))

/** A struck envelope: a short rise, then an exponential fall that is down 60 dB after `ring` seconds. */
export const struck = (t: number, ring: number, attack = 0.003) => Math.min(1, t / attack) * Math.exp((-6.9 * t) / ring)

/** A sawtooth with its step smoothed (PolyBLEP), so high notes don't alias. */
export function saw(frequency: number, phase = 0): () => number {
  const step = frequency / RATE
  return () => {
    phase = (phase + step) % 1
    let value = 2 * phase - 1
    if (phase < step) value += (phase / step - 1) ** 2
    else if (phase > 1 - step) value -= ((phase - 1) / step + 1) ** 2
    return value
  }
}

/** A sine whose frequency may be changed from sample to sample. */
export function sine(phase = 0): (frequency: number, bend?: number) => number {
  return (frequency, bend = 0) => {
    phase = (phase + frequency / RATE) % 1
    return Math.sin(2 * Math.PI * phase + bend)
  }
}

/** Two-operator FM. The index falls over `ring`, so the bright attack turns into a plain tone. */
export function fm(frequency: number, ratio: number, index: number, ring: number): Voice {
  const carrier = sine()
  const modulator = sine()
  return (t) => carrier(frequency, modulator(frequency * ratio) * index * Math.exp((-6.9 * t) / ring))
}

/** Struck bars, tines, tin and glass: each partial is [ratio, loudness, seconds it rings]. */
export function modal(frequency: number, partials: [number, number, number][]): Voice {
  const bank = partials
    .filter(([ratio]) => frequency * ratio < RATE * 0.45)
    .map(([ratio, gain, ring]) => ({ wave: sine(), pitch: frequency * ratio, gain, ring }))
  return (t) => bank.reduce((sum, { wave, pitch, gain, ring }) => sum + wave(pitch) * gain * struck(t, ring, 0.002), 0)
}

/** A state variable filter (trapezoidal), safe to sweep. */
export function filter(kind: 'low' | 'band' | 'high', q = 0.7): (input: number, cutoff: number) => number {
  let one = 0
  let two = 0
  return (input, cutoff) => {
    const g = Math.tan((Math.PI * Math.min(cutoff, RATE * 0.45)) / RATE)
    const k = 1 / q
    const high = (input - (g + k) * one - two) / (1 + g * (g + k))
    const band = g * high + one
    one = g * high + band
    const low = g * band + two
    two = g * band + low
    return kind === 'low' ? low : kind === 'band' ? band * k : high
  }
}

/** A plucked string (Karplus-Strong). `bright` from 0 to 1 sets how hard the pick is. */
export function pluck(frequency: number, ring: number, bright: number, seed: number): Voice {
  // Half a sample of the delay is the averaging filter's own.
  const delay = RATE / frequency - 0.5
  const line = new Float32Array(Math.ceil(delay) + 2)
  const random = noise(seed)
  const soften = filter('low')
  for (let i = 0; i < line.length; i++) line[i] = soften(random(), 800 + bright * 7000)
  const keep = 10 ** (-3 / (frequency * ring))
  let write = 0
  const read = (ago: number) => {
    const from = (write - ago + line.length * 2) % line.length
    const i = Math.floor(from)
    return line[i] + (line[(i + 1) % line.length] - line[i]) * (from - i)
  }
  return () => {
    const value = read(delay)
    line[write] = ((value + read(delay + 1)) / 2) * keep
    write = (write + 1) % line.length
    return value
  }
}
