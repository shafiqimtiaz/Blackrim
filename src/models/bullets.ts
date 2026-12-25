import type { BufferGeometry, Object3D } from 'three'
import { type Bullet, type BulletKind, bulletSize } from '../arsenal.ts'
import { behaviourColor, palette } from '../palette.ts'
import type { Motion } from '../rig.ts'
import { assemble, ball, gem, hull, part, plate, round, triangles } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Light, Model } from './model.ts'

const { needle: cream, white, accent, ice, rim, iron } = palette

/** A splinter from tail to nose, widest at `mid`. */
export const splinter = (tail: number, mid: number, nose: number, width: number, x = 0, up = width / 2) =>
  hull([{ z: tail, width: 0, up: 0, x }, { z: mid, width, up, x }, { z: nose, width: 0, up: 0, x }])

/** A curved blade that runs through these points: across, along and how wide it is there. */
const curve = (...points: [x: number, z: number, width: number][]) =>
  hull(points.map(([x, z, width]) => ({ x, z, width, up: width * 0.3 })))

/** A blade lying across the flight, its middle leading and its tips `sweep` behind, through so many spots. */
const bow = (across: number, sweep: number, thick: number, ...spots: number[]) =>
  hull(spots.map((s) => ({
    z: (s * across) / 2, x: sweep * (s * s - 0.5), width: thick * (1 - s * s), up: thick * (1 - s * s) * 0.3,
  }))).rotateY(Math.PI / 2)

/** A flat ring, or a part of one, seen from above. Its width can run to a point along the way. */
export function annulus(inner: number, outer: number, steps: number, from = 0, to = Math.PI * 2, taper = false) {
  const at = (i: number, edge: number) => {
    const angle = from + ((to - from) * i) / steps
    const radius = taper ? inner + (outer - inner) * (0.5 + (edge - 0.5) * (1 - i / steps)) : edge ? outer : inner
    return [Math.sin(angle) * radius, 0, Math.cos(angle) * radius]
  }
  const corners: number[] = []
  for (let i = 0; i < steps; i++) {
    corners.push(...at(i, 0), ...at(i, 1), ...at(i + 1, 1), ...at(i, 0), ...at(i + 1, 1), ...at(i + 1, 0))
  }
  return triangles(corners)
}

/** Turns so many whole turns a cell about the upright axis. */
export const spin = (rate: number, phase = 0): Motion => ({ turn: [0, 1, 0], spin: true, rate, phase })

type Shapes = (width: number, length: number) => { parts: BufferGeometry[]; lights?: Light[] }

const halo = (size: number, color = accent, z = 0, y = 0): Light => ({ at: [0, y, z], size, color })

/** A flame behind an engine, licking as it flies. */
const flame = (z: number, width: number, long: number) =>
  part(splinter(z - long, z - long * 0.2, z + 0.02, width), accent, { slide: [0, 0, long * 0.2], rate: 5 }, 0.8)

/** A pair of thin fins or wings, mirrored. */
const fins = (outline: [x: number, z: number][], color: number, glow: number) =>
  [1, -1].map((side) => part(plate(outline.map(([x, z]) => [x * side, z]), 0.015), color, {}, glow))

// The player's own: cream, white and orange, ice pale blue. Each is told by its outline.
const shapes: Record<BulletKind, Shapes> = {
  gun: (w, l) => ({ parts: [part(splinter(-l * 0.75, 0.02, l * 0.75, w * 0.65), cream, {}, 1.1)] }),
  // A small barbed head that swims after its prey.
  homing: (w, l) => ({
    parts: [
      part(splinter(-l * 0.3, l * 0.15, l * 0.7, w * 0.6), cream, {}, 0.9),
      ...fins([[0.01, l * 0.4], [w * 0.95, -l * 0.55], [0.015, -l * 0.05]], accent, 0.8),
      part(splinter(-l * 1.2, -l * 0.5, 0, w * 0.25), rim, { joint: [0, 0, 0], turn: [0, 0.5, 0], rate: 2.5 }, 0.9),
    ],
    lights: [halo(w * 2.4)],
  }),
  // Heavy: a fat body, four broad fins and a long flame.
  rocket: (w, l) => ({
    parts: [
      part(hull([
        { z: -l * 0.4, width: w * 0.3, up: w * 0.15 }, { z: -l * 0.25, width: w * 0.55, up: w * 0.3 },
        { z: l * 0.2, width: w * 0.6, up: w * 0.32 }, { z: l * 0.6, width: 0, up: 0 },
      ]), white, {}, 0.25),
      ...fins([[w * 0.2, 0], [w * 0.8, -l * 0.42], [w * 0.75, -l * 0.56], [w * 0.15, -l * 0.35]], accent, 0.5),
      part(splinter(-l * 0.02, l * 0.07, l * 0.16, w * 0.62, 0, w * 0.36), accent, {}, 0.8),
      flame(-l * 0.38, w * 0.4, l * 0.55),
    ],
    lights: [halo(w * 2.2, accent, -l * 0.6)],
  }),
  ice: (w, l) => ({
    parts: [
      part(splinter(-l * 0.6, -l * 0.05, l * 0.8, w * 0.6), ice, {}, 0.55),
      ...[1, -1].map((s) => part(curve([s * w * 0.15, -l * 0.1, 0], [s * w * 0.4, -l * 0.15, w * 0.25],
        [s * w * 0.75, -l * 0.65, 0]), ice, {}, 0.8)),
      part(splinter(-l * 0.3, 0, l * 0.4, w * 0.2, 0, w * 0.45), white, {}, 1),
    ],
    lights: [halo(w * 2.6, ice)],
  }),
  // One long white line in an orange edge.
  beam: (w, l) => ({
    parts: [
      part(splinter(-l * 0.65, l * 0.2, l * 0.6, w * 0.75), white, {}, 1.2),
      part(splinter(-l * 0.7, -l * 0.05, l * 0.3, w * 1.4, 0, 0.004), accent, {}, 0.5),
    ],
    lights: [halo(w * 4, accent, l * 0.2)],
  }),
  // Slim, with swept wings, small nose fins and a wagging flame.
  missile: (w, l) => ({
    parts: [
      part(splinter(-l * 0.45, l * 0.15, l * 0.7, w * 0.36), white, {}, 0.3),
      ...fins([[0.01, l * 0.02], [w * 0.85, -l * 0.45], [w * 0.8, -l * 0.6], [0.02, -l * 0.3]], cream, 0.5),
      ...fins([[0.01, l * 0.4], [w * 0.4, l * 0.18], [0.01, l * 0.2]], accent, 0.8),
      flame(-l * 0.42, w * 0.25, l * 0.45),
    ],
    lights: [halo(w * 2, accent, -l * 0.55)],
  }),
  // A dark three-legged bot with one orange eye, turning.
  mine: (w) => ({
    parts: [
      part(plate(round(w * 0.4, 9), w * 0.4), iron, spin(0.5), 0.15),
      ...[0, 1, 2].map((i) =>
        part(splinter(w * 0.25, w * 0.4, w * 0.68, w * 0.2).rotateY((i * Math.PI * 2) / 3), cream, spin(0.5), 0.5)),
      part(gem(w * 0.2).translate(0, w * 0.26, 0), accent, {}, 0.8),
    ],
    lights: [halo(w * 2.2)],
  }),
  // A thin ring with three hooked teeth, which poseBullet spins.
  disc: (w) => ({
    parts: [
      part(annulus(w * 0.3, w * 0.42, 14), cream, {}, 1),
      ...[0, 1, 2].map((i) =>
        part(plate([[0, w * 0.4], [w * 0.3, w * 0.36], [w * 0.55, w * 0.05], [w * 0.33, w * 0.2]], 0.012)
          .rotateY((i * Math.PI * 2) / 3), accent, {}, 0.6)),
    ],
  }),
  // A comet drop: blunt bright head, long orange tail.
  pulse: (w, l) => ({
    parts: [
      part(splinter(-l * 0.1, l * 0.3, l * 0.55, w), cream, {}, 1.1),
      part(splinter(-l * 0.8, -l * 0.05, l * 0.25, w * 0.55), accent, {}, 0.6),
    ],
  }),
  // One curved feather, which poseBullet spins.
  blade: (w, l) => ({
    parts: [
      part(curve([w * 0.3, -l * 0.6, 0], [-w * 0.1, -l * 0.3, w * 0.45], [-w * 0.15, l * 0.15, w * 0.55],
        [w * 0.4, l * 0.65, 0]), cream, {}, 0.7),
      part(curve([w * 0.3, -l * 0.55, 0], [w * 0.1, -l * 0.2, w * 0.2], [w * 0.4, l * 0.62, 0]), accent, {}, 0.6),
    ],
  }),
  // A deep sickle, its tips trailing: white edge, orange inside it.
  crescent: (w, l) => ({
    parts: [
      part(bow(w, l * 1.3, l * 0.55, -1, -0.75, -0.4, 0, 0.4, 0.75, 1).translate(0, 0, l * 0.1), cream, {}, 0.9),
      part(bow(w * 0.55, l * 0.55, l * 0.3, -1, -0.4, 0.4, 1).translate(0, 0, -l * 0.25), accent, {}, 0.6),
    ],
  }),
  // A spiked star in all three directions, so it stays one as it rolls.
  star: (w) => {
    const ray = (long: number, thick: number) => splinter(0, long * 0.2, long, thick)
    const turns = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2)
    return {
      parts: [
        part(gem(w * 0.3), accent, {}, 1.3),
        ...turns.map((a) => part(ray(w * 0.75, w * 0.24).rotateY(a), cream, {}, 0.8)),
        ...[1, -1].map((s) => part(ray(w * 0.6, w * 0.22).rotateX((-s * Math.PI) / 2), cream, {}, 0.8)),
      ],
      lights: [halo(w * 3)],
    }
  },
  // Lightning from the hand, z = 0, to the far end, with one fork. See poseBullet.
  tether: (w, l) => {
    const jag = (width: number, ...points: [x: number, z: number][]) =>
      curve(...points.map(([x, z], i): [number, number, number] =>
        [x * w, z * l, i && i < points.length - 1 ? width * w : 0]))
    return {
      parts: [
        part(jag(0.3, [0, 0], [0.55, 0.14], [-0.45, 0.31], [0.15, 0.47], [-0.55, 0.65], [0.4, 0.82], [0.1, 1]),
          white, {}, 1.4),
        part(jag(0.2, [0.15, 0.47], [0.95, 0.6], [1, 0.8]), rim, {}, 1.2),
      ],
      lights: [halo(w * 2.5, accent, 0.03), halo(w * 2, accent, l * 0.98)],
    }
  },
  // A heavy blunt ball of shot with an orange band behind.
  slug: (w, l) => ({
    parts: [
      part(hull([
        { z: -l * 0.4, width: w * 0.35, up: w * 0.15 }, { z: l * 0.15, width: w * 0.7, up: w * 0.35 },
        { z: l * 0.42, width: w * 0.45, up: w * 0.22 }, { z: l * 0.55, width: 0, up: 0 },
      ]), cream, {}, 0.7),
      part(annulus(w * 0.36, w * 0.5, 10, Math.PI * 0.45, Math.PI * 1.55), accent, {}, 0.6),
      part(splinter(-l * 0.9, -l * 0.4, -l * 0.2, w * 0.3), accent, {}, 0.6),
    ],
  }),
  // A hook curling to +x, which is inwards for the right claw. poseBullet turns the left one over.
  claw: (w, l) => ({
    parts: [
      part(curve([-w * 0.1, -l * 0.6, 0], [-w * 0.45, -l * 0.15, w * 0.35], [-w * 0.3, l * 0.3, w * 0.55],
        [w * 0.75, l * 0.55, 0]), cream, {}, 0.8),
      part(curve([-w * 0.1, -l * 0.55, 0], [w * 0.05, -l * 0.05, w * 0.25], [w * 0.45, l * 0.12, 0]), accent, {}, 0.6),
    ],
  }),
  // A little torpedo with a tail that swims as it weaves.
  helix: (w, l) => ({
    parts: [
      part(gem(w * 0.36).scale(1, 0.8, 1.5).translate(0, 0, l * 0.2), cream, {}, 1),
      part(splinter(-l * 1.4, -l * 0.3, l * 0.1, w * 0.4), accent, { joint: [0, 0, 0], turn: [0, 0.45, 0], rate: 1.5 }, 0.6),
    ],
    lights: [halo(w * 2.4)],
  }),
  // Two ripples, one behind the other.
  wave: (w, l) => ({
    parts: [
      part(bow(w, l * 0.35, l * 0.3, -1, -0.6, 0, 0.6, 1).translate(0, 0, l * 0.3), cream, {}, 1),
      part(bow(w * 0.8, l * 0.28, l * 0.18, -1, -0.6, 0, 0.6, 1).translate(0, 0, -l * 0.3), accent, {}, 0.6),
    ],
  }),
  // A tiny black hole: a black ball the light goes round, and wisps falling in.
  well: (w) => {
    const r = w * 0.36
    return {
      parts: [
        part(ball(r, 7), 0x020204),
        part(annulus(r * 0.98, r * 1.12, 20), white, {}, 1.4),
        part(annulus(r * 1.12, r * 1.45, 20), accent, {}, 0.6),
        ...[0, 1, 2].map((i) =>
          part(annulus(r * 1.6, r * 2.05, 8, 0, 2.2, true).rotateY((i * Math.PI * 2) / 3), i ? rim : accent, spin(0.9), 0.6)),
      ],
      // Under the ball, so it stays black and the rim stays hard.
      lights: [halo(w * 2.6, palette.flame, 0, -w * 0.3)],
    }
  },
  // A finned bomb that tumbles over as it is lobbed.
  shell: (w, l) => ({
    parts: [
      part(hull([
        { z: -l * 0.45, width: w * 0.4, up: w * 0.2 }, { z: l * 0.05, width: w * 0.75, up: w * 0.38 },
        { z: l * 0.6, width: 0, up: 0 },
      ]), cream, {}, 0.45),
      part(splinter(-l * 0.35, -l * 0.08, l * 0.2, w * 0.82, 0, w * 0.4), accent, {}, 0.6),
      ...fins([[0.02, -l * 0.3], [w * 0.5, -l * 0.65], [w * 0.1, -l * 0.55]], accent, 0.8),
    ],
  }),
}

export const bulletModels = Object.fromEntries(Object.entries(shapes).map(([kind, shape]) => [kind, (): Model => {
  const { width, length } = tuning.bullets[kind as BulletKind]
  const { parts, lights } = shape(width, length)
  return { geometry: assemble(parts), gait: 'hover', lights }
}])) as Record<BulletKind, () => Model>

/** The one thing to dodge, so the clearest: a white core in a hard magenta rim and a wide halo. */
export const shotModel = (): Model => {
  const r = tuning.shot.width
  return {
    geometry: assemble([
      part(ball(r * 0.52, 6), 0xffffff, {}, 1.5),
      part(annulus(r * 0.5, r * 0.92, 16), behaviourColor.shoots, {}, 0.15),
    ]),
    gait: 'hover',
    // Under the body, so it doesn't wash the rim out.
    lights: [halo(r * 6, behaviourColor.shoots, 0, -r), halo(r * 3.4, behaviourColor.shoots, 0, -r)],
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
