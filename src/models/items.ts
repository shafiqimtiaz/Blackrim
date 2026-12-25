import { BufferGeometry, Float32BufferAttribute, type Object3D } from 'three'
import { type Bullet, type BulletKind, bulletSize } from '../arsenal.ts'
import type { Pad } from '../lobby.ts'
import { behaviourColor, palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, boulder, gem, loft, pair, part, plate, spike } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Pickup } from '../world.ts'

const { player, playerPale, playerDeep, cream, bone, ink, ice, brass } = palette
const gold = behaviourColor.coins
const violet = behaviourColor.weapon
const blue = behaviourColor.shoots

/** A body along z through [z, width, height, y, x] stations. */
const rod = (sides: number, stations: [z: number, width: number, height?: number, y?: number, x?: number][]) =>
  loft(sides, stations.map(([z, width, height = width, y = 0, x = 0]) => ({ at: [x, y, z], width, height })))

/** A turned body standing up, through [height, width, depth] levels. */
const turned = (sides: number, levels: [y: number, width: number, depth?: number][]) =>
  rod(sides, levels.map(([y, width, depth = width]) => [y, width, depth])).rotateX(-Math.PI / 2)

const faces = (corners: number[]) =>
  new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3))

/** A flat crescent bulging forward, its front at z = 0. Without `taper` its ends stay as thick as its middle. */
function crescent(width: number, span: number, thick: number, steps: number, taper = true) {
  const radius = width / 2 / Math.sin(Math.min(span, Math.PI) / 2)
  const corners: number[] = []
  const edge = (i: number) => {
    const angle = (i / steps - 0.5) * span
    const inner = radius - thick * (taper ? Math.cos((i / steps - 0.5) * Math.PI) : 1)
    return [radius, inner].map((r) => [Math.sin(angle) * r, 0, Math.cos(angle) * r - radius])
  }
  for (let i = 0; i < steps; i++) {
    const [[a, b], [c, d]] = [edge(i), edge(i + 1)]
    corners.push(...a, ...c, ...b, ...c, ...d, ...b)
  }
  return faces(corners)
}

/** A toothed wheel with a hole in it, lying flat: its face, and the walls round its rim and hole. */
function cog(radius: number, hole: number, thick: number, teeth: number) {
  const face: number[] = []
  const walls: number[] = []
  const steps = teeth * 4
  const at = (i: number, r: number, y: number): Triple => {
    const angle = (i / steps) * Math.PI * 2
    return [Math.sin(angle) * r, y, Math.cos(angle) * r]
  }
  const rim = (i: number) => (i % 4 < 2 ? radius : radius * 0.76)
  for (let i = 0; i < steps; i++) {
    const r = rim(i)
    const next = rim(i + 1)
    const [a, b, c, d] = [at(i, r, thick), at(i + 1, next, thick), at(i, hole, thick), at(i + 1, hole, thick)]
    face.push(...a, ...b, ...c, ...b, ...d, ...c)
    walls.push(...a, ...at(i, r, 0), ...at(i + 1, next, 0), ...a, ...at(i + 1, next, 0), ...b)
    walls.push(...c, ...at(i + 1, hole, 0), ...at(i, hole, 0), ...c, ...d, ...at(i + 1, hole, 0))
  }
  return [faces(face), faces(walls)]
}

/** A brass wind-up cog, gold on its face. */
const cogCoin = (radius: number) => {
  const [face, walls] = cog(radius, radius * 0.32, radius * 0.42, 7)
  return assemble([part(face, gold), part(walls, brass)])
}

const bombParts = (r: number) => [
  part(turned(8, [[-r, 0], [-r * 0.7, r * 1.5], [0, r * 2], [r * 0.7, r * 1.5], [r, 0]]), ink),
  part(turned(6, [[r * 0.82, r * 0.9], [r * 1.22, r * 0.8]]), player),
  part(rod(3, [[0, r * 0.3], [r * 0.7, r * 0.2, r * 0.2, r * 0.3]]).translate(0, r * 1.2, 0), brass),
  part(gem(r * 0.42).translate(0, r * 1.55, r * 0.75), cream),
]

/** Each bullet built w wide and l long, facing +z. */
const shapes: Record<BulletKind, (w: number, l: number) => BufferGeometry[]> = {
  // A tin cork-gun dart.
  gun: (w, l) => [
    part(rod(4, [[-l / 2, 0], [l * 0.1, w * 0.7], [l * 0.26, w]]), ink),
    part(rod(4, [[l * 0.26, w * 1.15], [l * 0.4, w], [l / 2, 0]]), player),
  ],
  // A bolt: hex head in front, threaded shank behind.
  homing: (w, l) => [
    part(rod(6, [[l * 0.08, w * 1.7], [l / 2, w * 1.7]]), playerDeep),
    part(rod(4, [[-l / 2, 0], [-l * 0.3, w * 0.6], [-l * 0.2, w * 0.4], [-l * 0.02, w * 0.7], [l * 0.1, w * 0.45]]),
      ink),
    part(gem(w * 0.4).translate(0, w * 0.75, l * 0.3), cream),
  ],
  // A firework rocket.
  rocket: (w, l) => [
    part(rod(6, [[-l * 0.35, w * 0.5], [-l * 0.2, w * 0.8], [l * 0.2, w * 0.8]]), ink),
    part(rod(6, [[l * 0.2, w], [l / 2, 0]]), cream),
    part(plate([[0, l * 0.02], [w, -l / 2], [0, -l * 0.3], [-w, -l / 2]], w * 0.16), player),
    part(rod(3, [[-l * 0.75, w * 0.18], [-l * 0.35, w * 0.18]]), brass),
  ],
  ice: (w, l) => [
    part(rod(4, [[-l * 0.6, 0], [0, w, w * 0.7], [l * 0.65, 0]]), ice),
    ...pair((side) => {
      const splinter = rod(3, [[-l * 0.5, 0], [-l * 0.1, w * 0.45], [l * 0.3, 0]]).rotateY(side * 0.45)
      return part(splinter.translate(side * w * 0.4, 0, 0), cream)
    }),
  ],
  // A shaft of torchlight.
  beam: (w, l) => [
    part(rod(4, [[-l / 2, 0], [l * 0.3, w * 2.6, w * 0.6], [l / 2, 0]]), player),
    part(rod(4, [[-l * 0.2, 0], [l * 0.3, w * 1.1], [l / 2, 0]]).translate(0, w * 0.35, 0), cream),
  ],
  missile: (w, l) => [
    part(rod(5, [[-l / 2, w * 0.4], [l * 0.15, w * 0.9], [l / 2, 0]]), player),
    part(plate([[0, l * 0.15], [w * 1.2, -l * 0.5], [0, -l * 0.25], [-w * 1.2, -l * 0.5]], w * 0.2), ink),
    part(gem(w * 0.35).translate(0, w * 0.45, l * 0.12), cream),
  ],
  // A wind-up bot: a squat tin shell on stubby feet with a lamp on top.
  mine: (w) => [
    part(turned(8, [[-w * 0.25, w * 0.8], [0, w], [w * 0.3, w * 0.55]]), ink),
    ...[0, 1, 2, 3].map((i) =>
      part(rod(3, [[w * 0.3, w * 0.28], [w * 0.75, w * 0.16]]).rotateY((i + 0.5) * (Math.PI / 2)), brass)),
    part(gem(w * 0.25).translate(0, w * 0.42, 0), cream),
  ],
  // A spinning disc with a peg, seen as rings.
  disc: (w) => [
    part(turned(6, [[-w * 0.2, 0], [0, w * 1.15], [w * 0.16, w * 0.9]]), player),
    part(turned(6, [[w * 0.16, w * 0.62], [w * 0.28, w * 0.45]]), cream),
    part(gem(w * 0.2).translate(0, w * 0.34, 0), ink),
  ],
  // The ring of a bell: two even ripples, one inside the other.
  chime: (w, l) => [
    part(crescent(w * 2.6, 1.7, l * 0.22, 5, false).translate(0, 0, l / 2), ink),
    part(crescent(w * 2, 1.7, l * 0.2, 4, false).translate(0, 0, l * 0.08), player),
  ],
  // A playing card with cut corners, edged in ink so cream shows on a pale floor.
  card: (w, l) => {
    const corners = [[-0.3, 0.5], [0.3, 0.5], [0.5, 0.34], [0.5, -0.34], [0.3, -0.5], [-0.3, -0.5], [-0.5, -0.34],
      [-0.5, 0.34]]
    const face = (grow: number) => plate(corners.map(([x, z]) => [x * (w + grow), z * (l + grow)]), 0.02)
    return [
      part(face(0.05), ink),
      part(face(0).translate(0, 0.012, 0), cream),
      part(plate([[0, l * 0.24], [w * 0.26, 0], [0, -l * 0.24], [-w * 0.26, 0]], 0.02).translate(0, 0.026, 0), player),
    ]
  },
  // The sweep of a sword.
  slash: (w, l) => [
    part(crescent(w * 1.04, 2.3, l, 8).translate(0, 0, l * 0.6), ink),
    part(crescent(w, 2.3, l * 0.72, 8).translate(0, 0.012, l * 0.45), cream),
    part(crescent(w * 0.84, 2.1, l * 0.3, 6).translate(0, 0.024, l * 0.16), ice),
  ],
  // A glass marble with twists of colour all round it, so it is seen to roll.
  marble: (w) => {
    const twist = (lean: number, roll: number, color: number) =>
      part(rod(4, [[-w * 0.52, 0], [-w * 0.3, w * 0.24, w * 0.14, w * 0.43], [0, w * 0.34, w * 0.14, w * 0.55],
        [w * 0.3, w * 0.24, w * 0.14, w * 0.43], [w * 0.52, 0]]).rotateY(lean).rotateZ(roll), color)
    return [part(boulder(w / 2), player), twist(0.6, 0, cream), twist(-0.9, 2.1, ice), twist(0.3, -2.1, cream)]
  },
  // The yo-yo at the end of its string. It starts at the hand, so it can be drawn out and back.
  string: (w, l) => [
    part(rod(3, [[0, w * 0.22], [l - w * 1.4, w * 0.22]]), ink),
    part(turned(8, [[-w * 0.3, w], [0, w * 1.7], [w * 0.3, w]]).translate(0, 0, l - w * 0.85), player),
    part(turned(6, [[w * 0.3, w * 0.8], [w * 0.5, w * 0.3]]).translate(0, 0, l - w * 0.85), cream),
  ],
  cannonball: (w, l) => [
    part(boulder(w * 0.5).translate(0, 0, l * 0.1), ink),
    part(gem(w * 0.16).translate(-w * 0.16, w * 0.42, l * 0.22), cream),
    part(rod(4, [[-l * 0.95, 0], [-l * 0.3, w * 0.5]]), bone),
  ],
  // One jaw of a grabber: it bows out to model -x and hooks back in at the tip.
  pincer: (w, l) => [
    part(rod(4, [[-l / 2, w * 0.45], [-l * 0.1, w * 0.9, w * 0.6, 0, -w * 0.55],
      [l * 0.25, w * 0.7, w * 0.5, 0, -w * 0.4], [l * 0.55, 0, 0, 0, w * 0.6]]), playerDeep),
    ...[-0.05, 0.18].map((at) => part(rod(3, [[l * at, w * 0.4], [l * (at + 0.1), 0, 0, 0, w * 0.4]]), cream)),
  ],
  torpedo: (w, l) => [
    part(rod(6, [[-l * 0.8, w * 0.35], [-l * 0.3, w], [l * 0.35, w]]), player),
    part(rod(6, [[l * 0.35, w * 1.05], [l * 0.55, w * 1.05]]), ice),
    part(rod(6, [[l * 0.55, w], [l * 0.9, 0]]), ink),
    part(plate([[0, -l * 0.5], [w * 0.85, -l], [0, -l * 0.85], [-w * 0.85, -l]], w * 0.14), ink),
  ],
  // The front of a drum beat.
  drumbeat: (w, l) => [
    part(crescent(w, 1.9, l * 0.45, 8, false).translate(0, 0, l / 2), player),
    part(crescent(w * 1.01, 1.9, l * 0.14, 8, false).translate(0, 0.012, l / 2), ink),
    part(crescent(w * 0.72, 1.7, l * 0.25, 6).translate(0, 0, -l * 0.2), cream),
  ],
  bomb: (w) => bombParts(w * 0.46),
}

export const bulletModel = (kind: BulletKind): BufferGeometry => {
  const { width, length } = tuning.bullets[kind]
  return assemble(shapes[kind](width * 1.2, length * 1.2))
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
  } else if (kind === 'disc' || kind === 'card') dummy.rotation.y += flown * 9
  else if (kind === 'marble') dummy.rotateX(flown * 7)
  else if (kind === 'pincer' && side < 0) dummy.rotateZ(Math.PI)
  else if (kind === 'string') {
    // Its place in the world is the middle of the line it strikes, its picture starts at the hand.
    dummy.position.x -= (dx * stats.length) / 2
    dummy.position.z -= (dz * stats.length) / 2
    // Out at once, held, then snapped back.
    dummy.scale.z = Math.min(1, 1 - (flown / stats.life - 0.4) * 1.3)
  }
}

/** A wrapped parcel with cut corners, a ribbon both ways and a bow. */
const parcel = assemble([
  part(turned(8, [[0, 0.24], [0.04, 0.34], [0.18, 0.34], [0.22, 0.26]]), violet),
  part(turned(4, [[0.2, 0.34, 0.08], [0.245, 0.3, 0.07]]), cream),
  part(turned(4, [[0.2, 0.08, 0.34], [0.245, 0.07, 0.3]]), cream),
  ...pair((side) =>
    part(plate([[0, 0], [side * 0.13, 0.08], [side * 0.15, -0.02], [side * 0.07, -0.06]], 0.05).translate(0, 0.28, 0),
      cream)),
  part(gem(0.045).translate(0, 0.29, 0), gold),
])

/** An egg timer lying aslant: two glass funnels, brass ends and the sand. */
const eggTimer = assemble([
  ...pair((side) => part(rod(6, [[0, 0.05], [side * 0.14, 0.24], [side * 0.18, 0.22]]), cream)),
  ...pair((side) => part(rod(8, [[side * 0.18, 0.3], [side * 0.24, 0.3]]), brass)),
  part(rod(6, [[-0.03, 0.08], [-0.15, 0.2], [-0.175, 0]]).translate(0, 0.035, 0), player),
  part(rod(6, [[0.02, 0.05], [0.1, 0.12, 0.08], [0.13, 0]]).translate(0, 0.07, 0), player),
  ...pair((side) => part(rod(3, [[-0.2, 0.035], [0.2, 0.035]]).translate(side * 0.125, 0, 0), brass)),
]).rotateY(Math.PI / 3).rotateX(-0.25).translate(0, 0.26, 0)

export const pickupModels: Record<Pickup['kind'], BufferGeometry> = {
  coin: cogCoin(0.17).rotateX(0.55).translate(0, 0.14, 0),
  weapon: parcel.clone().rotateX(0.25).translate(0, 0.06, 0),
  // A tin lid.
  shield: assemble([
    part(turned(10, [[0, 0.4], [0.035, 0.4], [0.045, 0.32]]), cream),
    part(turned(10, [[0.045, 0.32], [0.1, 0.24], [0.12, 0.08]]), player),
    part(turned(6, [[0.11, 0.07], [0.15, 0.11], [0.18, 0.05]]), brass),
    ...[0, 1, 2, 3, 4].map((i) =>
      part(gem(0.022).translate(Math.sin(i * 1.2566) * 0.17, 0.06, Math.cos(i * 1.2566) * 0.17), ink)),
  ]).rotateX(0.45).translate(0, 0.16, 0),
  bomb: assemble(bombParts(0.16)).rotateX(0.3).translate(0, 0.2, 0),
  hourglass: eggTimer,
}

/** A lidded chest, its lid rocking while the player moves. */
function toyBox() {
  const hinge: Motion = { joint: [0, 0.24, -0.17], turn: [-0.25, 0, 0], phase: 0.25, rate: 0.8 }
  const open = (shape: BufferGeometry) => shape.translate(0, 0, 0.17).rotateX(-0.75).translate(0, 0.25, -0.17)
  const across = (stations: Parameters<typeof rod>[1]) => rod(8, stations).rotateY(Math.PI / 2)
  return assemble([
    part(across([[-0.25, 0.28, 0.18, 0.13], [-0.22, 0.34, 0.24, 0.13], [0.22, 0.34, 0.24, 0.13],
      [0.25, 0.28, 0.18, 0.13]]), player),
    // The dark inside, and something bright waiting in it.
    part(turned(4, [[0.245, 0.56, 0.34], [0.256, 0.54, 0.32]]), ink),
    part(gem(0.08).translate(-0.1, 0.29, 0.03), gold),
    part(boulder(0.065).translate(0.09, 0.3, 0.05), cream),
    part(rod(5, [[0, 0.07], [0.14, 0]]).rotateX(-1.2).translate(0.02, 0.27, -0.04), violet),
    ...pair((s) => part(turned(4, [[0.01, 0.06, 0.36], [0.25, 0.06, 0.36]]).translate(s * 0.17, 0, 0), brass)),
    part(gem(0.05).translate(0, 0.17, 0.18), brass),
    part(open(across([[-0.25, 0.26, 0.08, 0.02], [-0.22, 0.34, 0.13, 0.04], [0.22, 0.34, 0.13, 0.04],
      [0.25, 0.26, 0.08, 0.02]])), playerPale, hinge),
    ...pair((s) =>
      part(open(turned(4, [[0.02, 0.06, 0.35], [0.115, 0.05, 0.26]]).translate(s * 0.17, 0, 0)), brass, hinge)),
  ])
}

/** What stands on a pad in the start area. The characters stand on theirs in person. */
export const padModels: Record<'weapon' | 'gift' | 'pod' | 'hard', BufferGeometry> = {
  // A turned wooden stand with the parcel on it.
  weapon: assemble([
    part(turned(8, [[0, 0.42], [0.04, 0.42], [0.07, 0.24], [0.11, 0.3]]), bone),
    parcel.clone().scale(0.85, 0.85, 0.85).translate(0, 0.11, 0),
  ]),
  // A stack of cogs.
  gift: assemble([
    cogCoin(0.19),
    cogCoin(0.15).rotateY(0.4).translate(0.03, 0.08, -0.02),
    cogCoin(0.12).rotateY(0.9).translate(-0.01, 0.145, 0.01),
    cogCoin(0.11).rotateX(1.2).translate(0.17, 0.09, 0.13),
  ]),
  pod: toyBox(),
  // A horned stake, for hard mode.
  hard: assemble([
    part(spike(0.2, 0.2, 5), ink),
    part(gem(0.14).translate(0, 0.33, 0), behaviourColor.straight),
    part(spike(0.055, 0.2).rotateZ(0.75).translate(-0.08, 0.36, 0), behaviourColor.straight),
    part(spike(0.055, 0.2).rotateZ(-0.75).translate(0.08, 0.36, 0), behaviourColor.straight),
  ]),
}
export type StandingPad = keyof typeof padModels
export const stands = (kind: Pad['kind']): kind is StandingPad => kind in padModels

const prong = tuning.guard.width * 0.62
/** A spiked jack, a ball on the end of every prong. */
export const guardModel = assemble([
  ...([[0, 0, cream], [0, Math.PI / 2, brass], [Math.PI / 2, 0, cream]] as const).flatMap(([x, y, tip]) => [
    part(rod(4, [[-prong, 0.04], [prong, 0.04]]).rotateX(x).rotateY(y), player),
    ...pair((s) => part(boulder(0.038).translate(0, 0, s * prong).rotateX(x).rotateY(y), tip)),
  ]),
  part(boulder(0.06), playerDeep),
]).rotateX(0.6).rotateZ(0.6).translate(0, 0.24, 0)

/** A tiny tin drone: a saucer with a rotor and a tail key. */
export const helperModel = (() => {
  const r = tuning.helper.width / 2
  const rotor = plate([[-r * 1.5, r * 0.16], [r * 1.5, -r * 0.16], [r * 1.5, r * 0.16], [-r * 1.5, -r * 0.16]], 0.012,
    [0, 0])
  return assemble([
    part(turned(8, [[-r * 0.45, r * 0.7], [0, r * 1.7], [r * 0.35, r * 1.2]]), player),
    part(turned(8, [[r * 0.35, r], [r * 0.75, r * 0.55]]), playerPale),
    part(gem(r * 0.22).translate(0, r * 0.25, r * 0.85), cream),
    part(turned(3, [[r * 0.7, r * 0.3], [r * 1.2, r * 0.3]]), brass),
    part(rotor.translate(0, r * 1.22, 0), ink, { turn: [0, 3, 0], rate: 2 }),
    ...pair((s) =>
      part(plate([[0, -r], [s * r * 0.55, -r * 1.25], [s * r * 0.55, -r * 1.65], [0, -r * 1.45]], r * 0.2), brass)),
  ]).translate(0, 0.34, 0)
})()

/** The one thing to dodge, so the brightest: a cream core on a blue disc, ringed by a blue halo. */
export const shotModel = (() => {
  const r = tuning.shot.width
  return assemble([
    part(turned(8, [[-r * 0.2, r * 1.6], [0, r * 1.6]]), blue),
    part(turned(6, [[0, r * 1.15], [r * 0.5, r * 0.85], [r * 0.75, 0]]), cream),
    part(crescent(r * 2.4, Math.PI * 2, r * 0.22, 10, false).translate(0, 0, r * 1.2), blue),
  ])
})()
