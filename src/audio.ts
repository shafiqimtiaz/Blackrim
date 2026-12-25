import { PAD } from '../music/score.ts'
import { renderSound, type SoundName } from '../music/sounds.ts'
import { RATE } from '../music/synth.ts'
import { isBoss } from './enemies.ts'
import type { Save } from './save.ts'
import { tuning } from './tuning.ts'
import type { BodyKind, GameEvent, World } from './world.ts'
import { worldAt, type WorldKind, worldKinds } from './worlds.ts'

/** What the music follows, sent every frame. */
export type Mood = {
  place: 'lobby' | 'run' | 'dead'
  world: WorldKind
  /** How fast time runs, from 0 when still to 1 at full speed. */
  pace: number
  /** 0 to 1 as the black hole closes in. */
  danger: number
  /** 1 to 3. */
  multiplier: number
  boss: boolean
  /** The player spent a full clock, and moves through a world that stands still. */
  stopped: boolean
}

export const moodOf = (world: World): Mood => ({
  place: world.lobby ? 'lobby' : world.death ? 'dead' : 'run',
  world: worldAt(world.player.z),
  pace: Math.min(1, Math.hypot(world.velocity.x, world.velocity.z) / tuning.player.maxSpeed),
  danger: world.danger,
  multiplier: world.multiplier,
  boss: world.boss !== undefined,
  stopped: world.stopTravel > 0,
})

/** 0 at `from` and below, 1 at `to` and above. */
const ramp = (value: number, from: number, to: number) => Math.max(0, Math.min(1, (value - from) / (to - from)))

/** The speed of the tape when time stands still, and the pace at which it runs true. */
const SLOWEST = 0.35
const FULL_PACE = 0.3

/** How the music should sound for a mood: the speed of the tape, the muffling, and each layer's loudness. */
export function mixOf({ place, pace, danger, multiplier, boss, stopped }: Mood) {
  const running = ramp(pace, 0, FULL_PACE)
  if (place === 'lobby') {
    const layers = { bed: 1, lead: 0.6, pulse: 0, drive: 0, boss: 0, dark: 0 }
    return { rate: 0.85 + 0.15 * running, cutoff: 3000 * 6 ** running, volume: 1, layers }
  }
  const combo = [ramp(pace, 0.5, 0.9) * 0.35, 0.75, 1][multiplier - 1]
  return {
    rate: place === 'dead' ? 0.08 : SLOWEST + (1 - SLOWEST) * running,
    cutoff: 400 * 45 ** (place === 'dead' ? 0 : running),
    // A full stop hushes the tape, and death lets it die away.
    volume: place === 'dead' || stopped ? 0 : 1,
    layers: {
      bed: 1,
      pulse: ramp(pace, 0.01, 0.15),
      drive: Math.min(1, Math.max(ramp(pace, 0.12, 0.45), (multiplier - 1) * 0.6)) * (boss ? 0.5 : 1),
      lead: combo * (boss ? 0.4 : 1),
      boss: boss ? 1 : 0,
      dark: danger,
    },
  }
}

/** Where the song is, while the tape's speed changes under it. */
export class Tape {
  rate = 1
  private position = 0
  private since = 0

  /** Seconds of song played by `time`, which may not be before the last change. */
  at(time: number) {
    return this.position + Math.max(0, time - this.since) * this.rate
  }

  change(rate: number, time: number) {
    this.position = this.at(time)
    this.since = time
    this.rate = rate
  }
}

// Kills climb D minor's five-note scale, two octaves and no further.
const CLIMB = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24]
export const killPitch = (step: number) => 2 ** (CLIMB[Math.min(step, CLIMB.length - 1)] / 12)

type Stem = { source: AudioBufferSourceNode; gain: GainNode; level: number; silentFor: number }
type Layer = keyof ReturnType<typeof mixOf>['layers']
const isWorldStem = (name: string) => name.startsWith('bed-') || name.startsWith('lead-')

/** The soundtrack: loops of the same length, all on one tape, faded in and out. */
class Music {
  private context: AudioContext
  private output: AudioNode
  private input: GainNode
  private wow: GainNode
  private flutter: GainNode
  private muffle: BiquadFilterNode
  private volume: GainNode
  readonly duck: GainNode
  private tape = new Tape()
  private stems = new Map<string, Stem>()
  private loading = new Map<string, Promise<void>>()
  private buffers = new Map<string, AudioBuffer>()
  private world: WorldKind = worldKinds[0]
  private asked: WorldKind | null = null
  private cutoff = 0
  private loudness = 1
  private frozen: { gain: GainNode; sources: AudioBufferSourceNode[] } | null = null

  constructor(context: AudioContext, output: AudioNode) {
    this.context = context
    this.output = output
    this.input = context.createGain()
    // Room for every layer at once, so the limiter doesn't pump.
    this.input.gain.value = 0.75
    // A tired spring can't hold its speed: two slow waves on a short delay bend the pitch.
    const delay = context.createDelay(0.1)
    delay.delayTime.value = 0.02
    const wave = (frequency: number) => {
      const oscillator = context.createOscillator()
      oscillator.frequency.value = frequency
      const depth = context.createGain()
      depth.gain.value = 0
      oscillator.connect(depth).connect(delay.delayTime)
      oscillator.start()
      return depth
    }
    this.wow = wave(0.8)
    this.flutter = wave(7.3)
    this.muffle = context.createBiquadFilter()
    this.muffle.frequency.value = 18000
    this.duck = context.createGain()
    this.volume = context.createGain()
    this.input.connect(delay).connect(this.muffle).connect(this.duck).connect(this.volume).connect(output)
  }

  /** The first room's loops and the shared ones, one after another so decoding never piles up. */
  async preload() {
    for (const name of ['bed-drift', 'lead-drift', 'pulse', 'drive', 'dark', 'boss']) await this.load(name)
  }

  /** A file that fails to load stays silent, and the rest play on. */
  private load(name: string) {
    let loading = this.loading.get(name)
    if (!loading) {
      loading = fetch(`music/${name}.ogg`)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.statusText))))
        .then((data) => this.context.decodeAudioData(data))
        .then((buffer) => void this.buffers.set(name, buffer))
        .catch((error) => console.warn(`no music: ${name}`, error))
      this.loading.set(name, loading)
    }
    return loading
  }

  /** The next moment that falls on a block of samples, where every change takes hold at once. */
  private next() {
    const block = 128 / this.context.sampleRate
    return Math.ceil((this.context.currentTime + 0.01) / block) * block
  }

  update(mood: Mood, seconds: number) {
    const mix = mixOf(mood)
    this.turn(mood, mix.rate, seconds)

    if (mood.world !== this.asked) {
      this.asked = mood.world
      void this.load(`bed-${mood.world}`)
        .then(() => this.load(`lead-${mood.world}`))
        .then(() => this.load(`bed-${worldKinds[(worldKinds.indexOf(mood.world) + 1) % worldKinds.length]}`))
    }
    // The old room plays on until the new one has arrived.
    if (this.buffers.has(`bed-${mood.world}`)) this.world = mood.world

    const wanted = new Map<string, number>()
    for (const [layer, level] of Object.entries(mix.layers) as [Layer, number][]) {
      wanted.set(layer === 'bed' || layer === 'lead' ? `${layer}-${this.world}` : layer, level)
    }
    for (const [name, level] of wanted) {
      if (!this.stems.has(name) && this.buffers.has(name)) this.startStem(name)
      this.setLevel(name, level, 0.25, 1)
    }
    for (const [name, stem] of this.stems) {
      if (wanted.has(name)) continue
      this.setLevel(name, 0, 1, 1)
      stem.silentFor += seconds
      if (stem.silentFor < 5) continue
      stem.source.stop()
      stem.gain.disconnect()
      this.stems.delete(name)
    }
    this.forget(mood.world)

    if (mix.volume !== this.loudness) {
      this.loudness = mix.volume
      this.volume.gain.setTargetAtTime(mix.volume, this.context.currentTime, mood.stopped ? 0.03 : mix.volume ? 0.2 : 0.45)
    }
    if (Math.abs(mix.cutoff - this.cutoff) > this.cutoff * 0.02) {
      this.cutoff = mix.cutoff
      this.muffle.frequency.setTargetAtTime(mix.cutoff, this.context.currentTime, 0.08)
    }
    if (mood.stopped && !this.frozen) this.freeze()
    if (!mood.stopped && this.frozen) this.thaw()
  }

  /** Moves the tape towards its speed. Every loop gets the same change at the same moment, so none drifts. */
  private turn({ place }: Mood, target: number, seconds: number) {
    const slowing = target < this.tape.rate
    const settle = place === 'dead' ? 0.5 : slowing ? 0.18 : 0.12
    let rate = this.tape.rate + (target - this.tape.rate) * (1 - Math.exp(-seconds / settle))
    if (Math.abs(target - rate) < 0.003) rate = target
    if (rate === this.tape.rate) return
    const at = this.next()
    this.tape.change(rate, at)
    for (const { source } of this.stems.values()) source.playbackRate.setValueAtTime(rate, at)
    const tired = place === 'lobby' ? 0 : 1 - ramp(rate, SLOWEST, 1)
    this.wow.gain.setTargetAtTime(tired * 0.005, at, 0.2)
    this.flutter.gain.setTargetAtTime(tired * 0.00018, at, 0.2)
  }

  /** Joins a loop where the song is now. */
  private startStem(name: string) {
    const buffer = this.buffers.get(name)!
    const length = buffer.duration - PAD * 2
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.loopStart = PAD
    source.loopEnd = PAD + length
    const at = this.next()
    source.playbackRate.value = this.tape.rate
    const gain = this.context.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(this.input)
    source.start(at, PAD + (this.tape.at(at) % length))
    this.stems.set(name, { source, gain, level: 0, silentFor: 0 })
  }

  private setLevel(name: string, level: number, rise: number, fall: number) {
    const stem = this.stems.get(name)
    if (!stem) return
    if (level > 0) stem.silentFor = 0
    if (Math.abs(level - stem.level) < 0.02 && (level > 0 || stem.level === 0)) return
    stem.gain.gain.setTargetAtTime(level, this.context.currentTime, level > stem.level ? rise : fall)
    stem.level = level
  }

  /** A minute of one room's music is many megabytes once decoded, so only the near rooms stay. */
  private forget(here: WorldKind) {
    const near = [here, this.world, worldKinds[(worldKinds.indexOf(here) + 1) % worldKinds.length]]
    for (const name of this.buffers.keys()) {
      if (!isWorldStem(name) || this.stems.has(name) || near.some((world) => name.endsWith(world))) continue
      this.buffers.delete(name)
      this.loading.delete(name)
    }
  }

  /** Time stops: the last moment of the music hangs, played backwards over and over, while a clock ticks. */
  private freeze() {
    const gain = this.context.createGain()
    gain.gain.value = 0
    gain.gain.setTargetAtTime(1, this.context.currentTime, 0.05)
    gain.connect(this.output)
    const sources: AudioBufferSourceNode[] = []
    const hold = (buffer: AudioBuffer, level: number) => {
      const source = this.context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const own = this.context.createGain()
      own.gain.value = level
      source.connect(own).connect(gain)
      source.start()
      sources.push(source)
    }
    const bed = this.buffers.get(`bed-${this.world}`)
    if (bed) hold(this.held(bed), 0.8)
    const ticking = renderSound('ticking')
    const clock = this.context.createBuffer(1, ticking.length, RATE)
    clock.copyToChannel(ticking, 0)
    hold(clock, 0.2)
    this.frozen = { gain, sources }
  }

  private held(bed: AudioBuffer) {
    const rate = bed.sampleRate
    const length = bed.duration - PAD * 2
    const end = Math.round((PAD + (this.tape.at(this.context.currentTime) % length)) * rate)
    const count = Math.round(rate * 1.2)
    const fade = Math.round(rate * 0.3)
    const loop = this.context.createBuffer(bed.numberOfChannels, count, rate)
    for (let channel = 0; channel < bed.numberOfChannels; channel++) {
      const from = bed.getChannelData(channel)
      const to = loop.getChannelData(channel)
      const read = (i: number) => from[(end - i + from.length) % from.length]
      for (let i = 0; i < count; i++) {
        const join = Math.min(1, i / fade)
        to[i] = read(i) * join + read(count + i) * (1 - join)
      }
    }
    return loop
  }

  private thaw() {
    const { gain, sources } = this.frozen!
    const now = this.context.currentTime
    gain.gain.setTargetAtTime(0, now, 0.05)
    for (const source of sources) source.stop(now + 0.4)
    sources[0].onended = () => gain.disconnect()
    this.frozen = null
  }
}

/** Kinds of shot that sound like something other than the pop-gun. */
const shots: Partial<Record<string, SoundName>> = {
  homing: 'zip', blade: 'zip', beam: 'zap', ice: 'glint', pulse: 'glint', disc: 'twang', tether: 'twang', claw: 'twang',
  crescent: 'whoosh', rocket: 'whoosh', missile: 'whoosh', helix: 'whoosh', shell: 'whoosh', star: 'thump',
  slug: 'thump', wave: 'thump', mine: 'thump', well: 'thump',
}

/** The least time between two of a sound, so a big fight stays clean. */
const GAPS: Partial<Record<SoundName, number>> = {
  pop: 0.07, zip: 0.07, zap: 0.08, glint: 0.09, twang: 0.08, whoosh: 0.12, thump: 0.1, enemyShot: 0.1, hit: 0.05,
  tick: 0.12, kill: 0.04, small: 0.05, mid: 0.08, big: 0.12, wood: 0.1, thud: 0.12, boom: 0.25, close: 0.09, coin: 0.05,
}
const VOICES = 20
/** Small sounds give way first. */
const SMALL_VOICES = 12

function bodySound(kind: BodyKind): SoundName {
  if (kind in tuning.obstacles) return 'wood'
  const bodies: Partial<Record<string, { width: number; length: number }>> =
    { ...tuning.characters, ...tuning.enemies, ...tuning.bosses }
  if (kind in tuning.bosses) return 'huge'
  const { width, length } = bodies[kind] ?? { width: 0.4, length: 0.6 }
  const area = width * length
  return area < 0.2 ? 'small' : area < 0.45 ? 'mid' : 'big'
}

/** Music from public/music, and effects made here as they are first needed. */
export class SoundEngine {
  private save: Save
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private music: Music | null = null
  private sounds = new Map<SoundName, AudioBuffer>()
  private heard = new Map<SoundName, number>()
  private voices: number[] = []
  private kills = 0
  private lastKill = 0
  private lastMultiplier = 1
  private lastMood = 0

  constructor(save: Save) {
    this.save = save
  }

  /** Browsers only allow sound after a touch, so call this from one. */
  unlock() {
    if (!this.context) {
      const context = new AudioContext()
      this.context = context
      // The limiter: nothing that piles up gets past it.
      const limiter = context.createDynamicsCompressor()
      limiter.threshold.value = -8
      limiter.knee.value = 6
      limiter.ratio.value = 12
      limiter.attack.value = 0.003
      limiter.release.value = 0.2
      this.master = context.createGain()
      // The limiter lets the start of a hit through, and lifts what it squashes, so the last word is a trim.
      const trim = context.createGain()
      trim.gain.value = 0.88
      this.master.connect(limiter).connect(trim).connect(context.destination)
      this.music = new Music(context, this.master)
      void this.music.preload()
    }
    if (this.context.state === 'suspended') void this.context.resume()
  }

  /** Without this the music would go on after the player leaves the app. */
  pause() {
    void this.context?.suspend()
  }

  setMood(mood: Mood) {
    if (this.context?.state !== 'running') return
    this.master!.gain.value = this.save.muted ? 0 : 1
    const now = this.context.currentTime
    this.music!.update(mood, Math.min(0.1, now - this.lastMood))
    this.lastMood = now
  }

  play(events: GameEvent[], multiplier: number) {
    if (this.save.muted || this.context?.state !== 'running') return
    if (multiplier < this.lastMultiplier || this.context.currentTime - this.lastKill > 2.5) this.kills = 0
    this.lastMultiplier = multiplier
    for (const event of events) this.playOne(event)
  }

  private playOne(event: GameEvent) {
    switch (event.type) {
      case 'shoot':
        return this.sound(shots[event.bullet] ?? 'pop', 0.16)
      case 'enemyShoot':
        return this.sound('enemyShot', 0.12)
      case 'hit':
        return this.sound('hit', 0.14)
      case 'spark':
        if (event.from === 'shot' || event.from === 'player') this.sound('tick', 0.08)
        return
      case 'break': {
        const name = bodySound(event.kind)
        if (name === 'huge') this.duck()
        return this.sound(name, name === 'huge' ? 0.8 : name === 'small' ? 0.16 : 0.24)
      }
      case 'blast':
        if (event.radius < 1.5) return this.sound('thud', 0.28)
        this.duck()
        return this.sound('boom', 0.6)
      case 'kill':
        if (isBoss(event.kind)) return this.sound('fanfare', 0.5)
        this.lastKill = this.context!.currentTime
        return this.sound('kill', 0.3, killPitch(this.kills++))
      case 'boss':
        this.duck()
        return this.sound('horn', 0.5)
      case 'death':
        this.duck()
        return this.sound(event.cause === 'hole' ? 'lightsOut' : 'unwind', 0.6)
      case 'bomb':
        return this.sound('bomb', 0.5)
      case 'shieldBreak':
        this.duck()
        return this.sound('shieldBreak', 0.5)
      case 'character':
        return this.sound('fanfare', 0.4)
      case 'knock':
        return this.sound('wood', 0.16)
      case 'swallow':
        return this.sound('thud', 0.12)
      case 'close':
        return this.sound('close', 0.22)
      case 'hard':
        return this.sound(event.locked ? 'poor' : 'horn', 0.4)
      default:
        // The rest share their event's name: wave, coin, shield, hourglass, charged, stop, resume and so on.
        return this.sound(event.type, event.type === 'coin' ? 0.2 : 0.4)
    }
  }

  /** The music steps back from the biggest hits. */
  private duck() {
    const { gain } = this.music!.duck
    const now = this.context!.currentTime
    gain.cancelScheduledValues(now)
    gain.setTargetAtTime(0.35, now, 0.02)
    gain.setTargetAtTime(1, now + 0.25, 0.4)
  }

  private sound(name: SoundName, volume: number, rate = 1) {
    const context = this.context!
    const now = context.currentTime
    if (now - (this.heard.get(name) ?? -1) < (GAPS[name] ?? 0)) return
    this.voices = this.voices.filter((end) => end > now)
    // Only the sounds with a gap are ones that come in crowds.
    if (this.voices.length >= (name in GAPS ? SMALL_VOICES : VOICES)) return
    this.heard.set(name, now)
    let buffer = this.sounds.get(name)
    if (!buffer) {
      const data = renderSound(name)
      buffer = context.createBuffer(1, data.length, RATE)
      buffer.copyToChannel(data, 0)
      this.sounds.set(name, buffer)
    }
    const source = context.createBufferSource()
    source.buffer = buffer
    // A hair out of true each time, or a volley sounds like a machine. Tuned sounds stay in key.
    source.playbackRate.value = name in GAPS && name !== 'kill' ? rate * (0.96 + Math.random() * 0.08) : rate
    const gain = context.createGain()
    gain.gain.value = volume
    source.connect(gain).connect(this.master!)
    source.start()
    this.voices.push(now + buffer.duration / rate)
  }
}
