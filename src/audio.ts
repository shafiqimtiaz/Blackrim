import type { CrateKind, WeaponKind } from './world.ts'

const MUTE_KEY = 'time-sprint:muted'

// Pentatonic ratios (C5 major pentatonic) so climbing combos always sound musical.
const PENTATONIC = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52, 2.997]

export class SoundEngine {
  private ctx: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null
  private droneOsc: OscillatorNode | null = null
  private droneGain: GainNode | null = null
  private muted = false

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1'
    } catch {
      this.muted = false
    }
  }

  isMuted(): boolean {
    return this.muted
  }

  toggleMute(): boolean {
    this.muted = !this.muted
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0')
    } catch {
      // Ignore storage errors inside restricted WebViews.
    }
    if (this.muted && this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05)
    }
    return this.muted
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
      }
      return
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    try {
      this.ctx = new AudioCtx()
      this.noiseBuffer = this.createNoiseBuffer(this.ctx)
      this.setupDrone(this.ctx)
    } catch {
      this.ctx = null
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.3)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    return buffer
  }

  private setupDrone(ctx: AudioContext) {
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.value = 54
    filter.type = 'lowpass'
    filter.frequency.value = 140
    gain.gain.value = 0
    osc.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    this.droneOsc = osc
    this.droneGain = gain
  }

  setDarknessTension(tension: number) {
    if (!this.ctx || !this.droneGain || !this.droneOsc) return
    const now = this.ctx.currentTime
    const clamped = this.muted ? 0 : Math.max(0, Math.min(1, tension))
    this.droneGain.gain.setTargetAtTime(clamped * clamped * 0.075, now, 0.08)
    this.droneOsc.frequency.setTargetAtTime(48 + clamped * 22, now, 0.1)
  }

  shoot(weapon: WeaponKind) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    if (weapon === 'pierce') {
      this.tone(ctx => ctx.triangle, 720, 240, 0.085, 0.06, now)
      this.tone(ctx => ctx.sine, 1280, 440, 0.06, 0.035, now)
    } else if (weapon === 'spread') {
      this.tone(ctx => ctx.triangle, 460, 190, 0.06, 0.045, now)
      this.tone(ctx => ctx.sine, 620, 260, 0.055, 0.03, now)
    } else if (weapon === 'rapid') {
      this.tone(ctx => ctx.square, 540, 220, 0.032, 0.025, now)
    } else {
      this.tone(ctx => ctx.triangle, 480, 180, 0.045, 0.04, now)
    }
  }

  hit(heavy: boolean) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    this.tone(ctx => ctx.triangle, heavy ? 220 : 320, 90, 0.05, heavy ? 0.08 : 0.045, now)
  }

  kill(combo: number, isBoss: boolean) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const ratio = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.max(0, combo - 1))]
    const base = isBoss ? 196 : 330
    this.tone(ctx => ctx.sine, base * ratio, base * ratio * 1.12, isBoss ? 0.28 : 0.09, isBoss ? 0.14 : 0.065, now)
    this.noiseBurst(isBoss ? 0.28 : 0.09, isBoss ? 900 : 1800, isBoss ? 0.16 : 0.07, now)
    if (isBoss) {
      this.tone(ctx => ctx.triangle, 130, 38, 0.42, 0.2, now)
      this.tone(ctx => ctx.sine, 523, 784, 0.22, 0.08, now + 0.08)
    }
  }

  enemyShoot() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    this.tone(ctx => ctx.sine, 260, 165, 0.09, 0.035, now)
  }

  pickup(kind: CrateKind) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    if (kind === 'bomb') {
      this.tone(ctx => ctx.sine, 523, 1046, 0.12, 0.08, now)
      return
    }
    const notes =
      kind === 'shield' ? [523, 659, 988] :
      kind === 'pierce' ? [440, 659, 880] :
      kind === 'rapid' ? [523, 698, 880] :
      [494, 659, 784]
    notes.forEach((freq, i) => {
      this.tone(ctx => ctx.triangle, freq, freq * 1.03, 0.1, 0.07, now + i * 0.048)
    })
  }

  shieldBreak() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    this.tone(ctx => ctx.triangle, 920, 210, 0.22, 0.12, now)
    this.noiseBurst(0.18, 2600, 0.11, now)
  }

  bomb() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    this.tone(ctx => ctx.sine, 150, 34, 0.45, 0.24, now)
    this.tone(ctx => ctx.triangle, 620, 120, 0.28, 0.09, now)
    this.noiseBurst(0.32, 1100, 0.18, now)
  }

  bossSpawn() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    this.tone(ctx => ctx.sawtooth, 110, 74, 0.28, 0.07, now)
    this.tone(ctx => ctx.triangle, 165, 110, 0.26, 0.06, now + 0.12)
  }

  death(cause: 'enemy' | 'darkness') {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    this.setDarknessTension(0)
    if (cause === 'darkness') {
      this.tone(ctx => ctx.sawtooth, 140, 36, 0.55, 0.14, now)
      this.noiseBurst(0.35, 600, 0.12, now)
    } else {
      this.tone(ctx => ctx.triangle, 240, 48, 0.42, 0.18, now)
      this.noiseBurst(0.24, 1400, 0.14, now)
    }
  }

  private tone(
    typePick: (map: {
      sine: OscillatorType
      triangle: OscillatorType
      square: OscillatorType
      sawtooth: OscillatorType
    }) => OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    startTime: number,
  ) {
    const ctx = this.ctx
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = typePick({ sine: 'sine', triangle: 'triangle', square: 'square', sawtooth: 'sawtooth' })
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration)
    gain.gain.setValueAtTime(0.0001, startTime)
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(startTime)
    osc.stop(startTime + duration + 0.02)
  }

  private noiseBurst(duration: number, cutoff: number, volume: number, startTime: number) {
    const ctx = this.ctx
    if (!ctx || !this.noiseBuffer) return
    const source = ctx.createBufferSource()
    source.buffer = this.noiseBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(cutoff, startTime)
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.2), startTime + duration)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, startTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    source.start(startTime)
    source.stop(startTime + duration + 0.02)
  }
}
