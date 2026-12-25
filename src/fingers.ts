import { tuning } from './tuning.ts'

type Finger = {
  x: number; y: number
  /** How far it has slid since the last frame. */
  movedX: number; movedY: number
  /** Where and when it came down, until it has slid too far to be a tap. */
  down: { x: number; y: number; at: number } | null
}

/** Every finger on the screen. Any of them can steer, so one can take over from another without a break. */
export class Fingers {
  private touching = new Map<number, Finger>()

  press(id: number, x: number, y: number, at: number) {
    this.touching.set(id, { x, y, movedX: 0, movedY: 0, down: { x, y, at } })
  }

  move(id: number, x: number, y: number) {
    const finger = this.touching.get(id)
    if (!finger) return
    finger.movedX += x - finger.x
    finger.movedY += y - finger.y
    finger.x = x
    finger.y = y
    // A dodge that comes back to where it began is no tap.
    const { down } = finger
    if (down && Math.hypot(x - down.x, y - down.y) >= tuning.tap.pixels) finger.down = null
  }

  /** Whether it was a tap. */
  lift(id: number, at: number) {
    const down = this.touching.get(id)?.down
    this.touching.delete(id)
    return !!down && at - down.at <= tuning.tap.seconds * 1000
  }

  /** The slide to steer by since the last call: that of the finger that moved most, so two are no faster than one. */
  slide() {
    let most = { x: 0, y: 0 }
    for (const finger of this.touching.values()) {
      if (Math.hypot(finger.movedX, finger.movedY) > Math.hypot(most.x, most.y)) {
        most = { x: finger.movedX, y: finger.movedY }
      }
      finger.movedX = finger.movedY = 0
    }
    return most
  }

  clear() {
    this.touching.clear()
  }
}
