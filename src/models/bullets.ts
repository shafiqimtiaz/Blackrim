import type { Object3D } from 'three'
import { type Bullet, type BulletKind, bulletKinds, bulletSize } from '../arsenal.ts'
import { behaviourColor, palette } from '../palette.ts'
import { assemble, ball, hull, part } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Model } from './model.ts'

/** Stands in until each has its own shape. */
const dart = (kind: BulletKind) => (): Model => {
  const { width: w, length: l } = tuning.bullets[kind]
  return {
    geometry: assemble([
      part(hull([{ z: l * 0.6, width: 0, up: 0 }, { z: 0, width: w * 0.6, up: w * 0.3 }, { z: -l * 0.6, width: 0, up: 0 }]),
        palette.needle, {}, 1),
    ]),
    gait: 'hover',
    lights: [{ at: [0, 0, 0], size: Math.max(w, 0.16) * 1.6, color: palette.accent }],
  }
}

export const bulletModels = Object.fromEntries(bulletKinds.map((kind) => [kind, dart(kind)])) as Record<BulletKind, () => Model>

/** The one thing to dodge, so the brightest. */
export const shotModel = (): Model => {
  const r = tuning.shot.width
  return {
    geometry: assemble([part(ball(r * 0.45, 8), 0xffffff, {}, 1)]),
    gait: 'hover',
    lights: [{ at: [0, 0, 0], size: r * 4.5, color: behaviourColor.shoots }],
  }
}

/** Turns the level dummy into how this bullet looks right now: grown, spun, thrown or drawn out. */
export function poseBullet(dummy: Object3D, bullet: Bullet) {
  const { kind, life, dx, dz, side } = bullet
  const stats = tuning.bullets[kind]
  const size = bulletSize(bullet)
  const flown = stats.life - life
  const along = size.length / stats.length
  dummy.scale.set(size.width / stats.width, along, along)
  if (stats.lob) {
    dummy.position.y += stats.lob * Math.sin((Math.PI * flown) / stats.life)
    dummy.rotateX(flown * 5)
  } else if (kind === 'disc' || kind === 'blade') dummy.rotation.y += flown * 9
  else if (kind === 'star') dummy.rotateX(flown * 7)
  else if (kind === 'claw' && side < 0) dummy.rotateZ(Math.PI)
  else if (kind === 'tether') {
    // Its place in the world is the middle of the line it strikes, its picture starts at the hand.
    dummy.position.x -= (dx * stats.length) / 2
    dummy.position.z -= (dz * stats.length) / 2
    // Out at once, held, then snapped back.
    dummy.scale.z = Math.min(1, 1 - (flown / stats.life - 0.4) * 1.3)
  }
}
