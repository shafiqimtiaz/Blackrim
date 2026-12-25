import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { isBoss } from './enemies.ts'
import type { GameEvent } from './world.ts'

export type Strength = 'light' | 'medium' | 'heavy'
const order: Strength[] = ['light', 'medium', 'heavy']
/** The least time between two buzzes of a strength, so a big fight doesn't become one long rattle. */
const GAP: Record<Strength, number> = { light: 90, medium: 250, heavy: 400 }

function strengthOf(event: GameEvent): Strength | null {
  switch (event.type) {
    case 'close':
      return 'light'
    case 'kill':
      return isBoss(event.kind) ? 'heavy' : event.chain ? 'light' : null
    case 'shield':
    case 'shieldBreak':
    case 'weapon':
    case 'twist':
    case 'prize':
    case 'heat':
      return 'medium'
    case 'blast':
      // Every rocket makes a small blast. Only the big ones are felt.
      return event.radius > 1.5 ? 'medium' : null
    case 'boss':
    case 'combo':
    case 'death':
    case 'stop':
    case 'gate':
      return 'heavy'
    default:
      return null
  }
}

/** Turns each frame's events into at most one buzz, the strongest that is due. */
export function createBuzzer() {
  const last: Record<Strength, number> = { light: -Infinity, medium: -Infinity, heavy: -Infinity }
  return (events: GameEvent[], now: number): Strength | null => {
    let best: Strength | null = null
    for (const event of events) {
      const strength = strengthOf(event)
      if (strength && now - last[strength] >= GAP[strength] && (!best || order.indexOf(strength) > order.indexOf(best))) {
        best = strength
      }
    }
    if (best) last[best] = now
    return best
  }
}

const styles: Record<Strength, ImpactStyle> = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy }
const next = createBuzzer()

export function buzz(events: GameEvent[]) {
  if (!Capacitor.isNativePlatform()) return
  const strength = next(events, performance.now())
  if (strength) impact(strength)
}

// A phone without a motor, or with touch feedback off, is no reason to fail.
const impact = (strength: Strength) => void Haptics.impact({ style: styles[strength] }).catch(() => {})
