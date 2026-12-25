import { isBoss } from './enemies.ts'
import type { Save } from './save.ts'
import { tuning } from './tuning.ts'
import type { GameEvent, World } from './world.ts'
import { worldAt, type WorldKind } from './worlds.ts'

/** What the music follows, sent every frame. */
export type Mood = {
  place: 'lobby' | 'run' | 'dead'
  world: WorldKind
  /** How fast time runs, from 0 when still to 1 at full speed. */
  pace: number
  /** 0 to 1 as the darkness closes in. */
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

// Notes of one major chord, a step up for each combo multiplier.
const COMBO_PITCH = [1, 1.26, 1.498]

/** Every sound is made here, so there are no audio files. */
export class SoundEngine {
  private save: Save
  private context: AudioContext | null = null
  private noise: AudioBuffer | null = null
  private drone: { oscillator: OscillatorNode; gain: GainNode } | null = null

  constructor(save: Save) {
    this.save = save
  }

  /** Browsers only allow sound after a touch, so call this from one. */
  unlock() {
    if (!this.context) {
      this.context = new AudioContext()
      this.noise = this.createNoise(this.context)
      this.drone = this.createDrone(this.context)
    }
    if (this.context.state === 'suspended') void this.context.resume()
  }

  /** Without this the hum would go on after the player leaves the app. */
  pause() {
    void this.context?.suspend()
  }

  /** The darkness hums louder and higher as it closes in. */
  setMood({ danger }: Mood) {
    if (!this.context || !this.drone) return
    const now = this.context.currentTime
    const level = this.save.muted ? 0 : danger
    this.drone.gain.gain.setTargetAtTime(level * level * 0.075, now, 0.08)
    this.drone.oscillator.frequency.setTargetAtTime(48 + level * 22, now, 0.1)
  }

  /** Ten of the same thing in one frame sound once, or a big fight would start hundreds of notes. */
  play(events: GameEvent[], multiplier: number) {
    const heard = new Set<string>()
    for (const event of events) {
      const detail = event.type === 'shoot' ? event.bullet : event.type === 'kill' && isBoss(event.kind)
      const name = `${event.type} ${detail}`
      if (!heard.has(name)) this.playOne(event, multiplier)
      heard.add(name)
    }
  }

  private playOne(event: GameEvent, multiplier: number) {
    switch (event.type) {
      case 'shoot':
        if (event.bullet === 'beam') this.tone('triangle', 720, 240, 0.085, 0.06)
        else if (event.bullet === 'ice') this.tone('sine', 1280, 640, 0.1, 0.035)
        else if (event.bullet === 'rocket') this.burst(0.2, 700, 0.09)
        else if (event.bullet === 'missile') this.burst(0.12, 1500, 0.05)
        else this.tone('triangle', 480, 180, 0.045, 0.03)
        break
      case 'enemyShoot':
        this.tone('sine', 260, 165, 0.09, 0.03)
        break
      case 'hit':
        this.tone('triangle', 260, 90, 0.05, 0.045)
        break
      case 'kill':
        if (isBoss(event.kind)) {
          this.tone('triangle', 130, 38, 0.42, 0.2)
          this.tone('sine', 523, 784, 0.22, 0.08, 0.08)
          this.burst(0.28, 900, 0.16)
        } else {
          const pitch = 330 * COMBO_PITCH[multiplier - 1]
          this.tone('sine', pitch, pitch * 1.12, 0.09, 0.065)
          this.burst(0.09, 1800, 0.07)
        }
        break
      case 'boss':
        this.tone('sawtooth', 110, 74, 0.4, 0.07)
        this.tone('triangle', 165, 110, 0.4, 0.06, 0.2)
        break
      case 'wave':
        this.chime([392, 523])
        break
      case 'coin':
        this.tone('sine', 988, 1319, 0.08, 0.05)
        break
      case 'weapon':
        this.chime([523, 698, 880])
        break
      case 'poor':
        this.tone('triangle', 196, 147, 0.16, 0.08)
        break
      case 'gift':
        this.chime([784, 988, 1175, 1568])
        break
      case 'character':
        this.chime([392, 523, 659, 784])
        break
      case 'shield':
        this.chime([523, 659, 988])
        break
      case 'shieldBreak':
        this.tone('triangle', 920, 210, 0.22, 0.12)
        this.burst(0.18, 2600, 0.11)
        break
      case 'bomb':
        this.tone('sine', 150, 34, 0.45, 0.24)
        this.tone('triangle', 620, 120, 0.28, 0.09)
        this.burst(0.3, 1100, 0.18)
        break
      case 'death':
        if (event.cause === 'darkness') this.tone('sawtooth', 140, 36, 0.55, 0.14)
        else this.tone('triangle', 240, 48, 0.42, 0.18)
        this.burst(0.3, event.cause === 'darkness' ? 600 : 1400, 0.13)
    }
  }

  private chime(notes: number[]) {
    notes.forEach((note, i) => this.tone('triangle', note, note * 1.03, 0.1, 0.07, i * 0.048))
  }

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0) {
    if (this.save.muted || this.context?.state !== 'running') return
    const start = this.context.currentTime + delay
    const oscillator = this.context.createOscillator()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds)
    const gain = this.context.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.linearRampToValueAtTime(volume, start + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    oscillator.connect(gain).connect(this.context.destination)
    oscillator.start(start)
    oscillator.stop(start + seconds + 0.02)
  }

  private burst(seconds: number, cutoff: number, volume: number) {
    if (this.save.muted || this.context?.state !== 'running') return
    const start = this.context.currentTime
    const source = this.context.createBufferSource()
    source.buffer = this.noise
    const filter = this.context.createBiquadFilter()
    filter.frequency.setValueAtTime(cutoff, start)
    filter.frequency.exponentialRampToValueAtTime(cutoff * 0.2, start + seconds)
    const gain = this.context.createGain()
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    source.connect(filter).connect(gain).connect(this.context.destination)
    source.start(start)
    source.stop(start + seconds)
  }

  private createNoise(context: AudioContext) {
    const buffer = context.createBuffer(1, context.sampleRate * 0.3, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }

  private createDrone(context: AudioContext) {
    const oscillator = context.createOscillator()
    oscillator.type = 'sawtooth'
    const filter = context.createBiquadFilter()
    filter.frequency.value = 140
    const gain = context.createGain()
    gain.gain.value = 0
    oscillator.connect(filter).connect(gain).connect(context.destination)
    oscillator.start()
    return { oscillator, gain }
  }
}
