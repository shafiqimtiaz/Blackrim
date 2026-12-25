import { Lobby } from './lobby.ts'
import { seeded } from './random.ts'
import type { Save } from './save.ts'
import { tuning } from './tuning.ts'
import { World } from './world.ts'

/** Anything the player does to a world, time passing included. */
type Act = (world: World) => void

/**
 * One run, flown twice: a second world with the same chances goes through the same acts some way behind. When the run
 * ends, what it has left to do is the replay.
 */
export class Flight {
  world: World
  past: World
  private log: Act[] = []
  private due = 0

  constructor(save: Save, seed = Math.random() * 2 ** 32) {
    const start = (save: Save) => {
      const random = seeded(seed)
      return new World(random, new Lobby(save, random))
    }
    this.world = start(save)
    // On a copy, or it would pay for everything again.
    this.past = start(structuredClone(save))
  }

  /** Every change to the world goes through here. Nothing changes a lost one. */
  do(act: Act) {
    if (this.world.death) return
    act(this.world)
    this.log.push(act)
    const { seconds, pace } = tuning.replay
    while (this.log.length && (this.world.lobby || this.world.stride - this.past.stride > seconds * pace)) this.step()
    this.due = this.past.stride
  }

  get replaying() {
    return this.world.death !== null && this.log.length > 0
  }

  /** Moves the replay on without the pauses: never slower than its pace, and never slower than it was flown. */
  play(seconds: number) {
    this.due = Math.max(this.due, this.past.stride) + seconds * tuning.replay.pace
    const events = []
    do {
      this.step()
      events.push(...this.past.events)
    } while (this.log.length && this.past.stride < this.due)
    this.past.events = events
  }

  /** Jumps to the end of the replay. Only the end itself is left to show. */
  skip() {
    while (this.log.length) this.step()
  }

  /** Winds the run back. The picture is at the end of the replay, so the run goes on from there. */
  revive() {
    this.skip()
    ;[this.world, this.past] = [this.past, this.world]
    this.world.revive()
    this.past.revive()
  }

  private step() {
    this.past.events = []
    this.log.shift()!(this.past)
  }
}
