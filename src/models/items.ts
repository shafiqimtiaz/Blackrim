import { type BufferGeometry, ConeGeometry, TorusGeometry } from 'three'
import type { Pad } from '../lobby.ts'
import { behaviourColor, palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, ball, band, gem, hull, part, plate, round, splinter, type Spot, triangles } from '../shape.ts'
import { tuning } from '../tuning.ts'
import type { Pickup } from '../world.ts'
import { annulus, spin } from './bullets.ts'
import type { Light, Model } from './model.ts'

const { accent, white, ice, needle: cream, silver, iron, night, rim } = palette
const { coins: gold, straight: red } = behaviourColor

const hover = (parts: Parameters<typeof assemble>[0], ...lights: Light[]): Model =>
  ({ geometry: assemble(parts), lights })
const halo = (size: number, color: number, at: Triple = [0, 0, 0]): Light => ({ at, size, color })

/** So many copies of a shape set round the middle. */
const around = <T>(count: number, make: (angle: number, i: number) => T) =>
  Array.from({ length: count }, (_, i) => make((i / count) * Math.PI * 2, i))

/** A round gold piece cut like a crystal: faceted rim, a raised diamond in the middle. */
const coin = (r: number, motion: Motion = {}) => [
  part(plate(round(r, 12), r * 0.5), gold, motion, 0.05),
  part(annulus(r * 0.74, r * 0.92, 12).translate(0, r * 0.28, 0), gold, motion, 0.7),
  part(plate([[0, r * 0.55], [r * 0.36, 0], [0, -r * 0.55], [-r * 0.36, 0]], r * 0.6).translate(0, r * 0.2, 0),
    rim, motion, 0.5),
]

/** A white power cell with orange bands, lying along z. */
const core = (s: number) => [
  part(hull([
    { z: -s, width: 0, up: 0 }, { z: -s * 0.5, width: s * 0.75, up: s * 0.38 }, { z: s * 0.5, width: s * 0.75, up: s * 0.38 },
    { z: s, width: 0, up: 0 },
  ]), white, {}, 0.3),
  ...[-0.33, 0.33].map((z) => part(band(s * 0.42, s * 0.1, 12).rotateX(Math.PI / 2).translate(0, 0, s * z), accent, {}, 0.6)),
  part(splinter(-s * 0.2, 0, s * 0.2, s * 0.2, s * 0.5), rim, {}, 1.4),
]

/** Two cones of glass touching at their points, with light running through. */
const hourglass = (s: number) => [
  ...[1, -1].flatMap((end) => {
    // Every other facet of the glass is left out, so the light inside shows.
    const cone = new ConeGeometry(s * 0.66, s, 12, 1, true).toNonIndexed()
    const panes = Array.from(cone.getAttribute('position').array).filter((_, i) => Math.floor(i / 9) % 2 === 0)
    const glazed = triangles(panes).rotateX((-end * Math.PI) / 2).translate(0, 0, (end * s) / 2)
    return [
      part(glazed, ice, {}, 0.35),
      part(band(s * 0.66, s * 0.055, 14).rotateX(Math.PI / 2).translate(0, 0, end * s), white, {}, 0.8),
    ]
  }),
  part(splinter(-s, 0, s, s * 0.14), rim, {}, 1.6),
  part(gem(s * 0.16), white, { slide: [0, 0, s * 0.8], rate: 1.5 }, 1.6),
]

/** Three small kites going round: a power, on its pad, over the captain that carries it and on the ship that stole it. */
const hand = (s: number) => around(3, (a) =>
  part(plate([[0, s * 1.35], [s, 0], [0, -s * 1.35], [-s, 0]], 0.04).translate(0, 0, s * 1.75).rotateY(a), a ? cream : accent, spin(0.5), 0.8))
const twist = (): Model => hover([
  ...hand(0.085),
  part(annulus(0.27, 0.288, 32), rim, {}, 0.7),
  part(ball(0.035, 4), rim, {}, 1),
], halo(0.6, rim))

export const pickupModels: Record<Pickup['kind'], () => Model> = {
  // Flips over as well as turning, to catch the light.
  coin: () => hover(coin(0.12, { turn: [0.6, 0, 0], rate: 1.5 }), halo(0.4, gold)),
  weapon: () => hover([...core(0.19), part(annulus(0.222, 0.238, 28), accent, {}, 0.6)], halo(0.6, accent)),
  // A kite shield inside a thin ring.
  shield: () => hover([
    part(plate([[0, -0.15], [0.11, 0.02], [0.1, 0.12], [0, 0.09], [-0.1, 0.12], [-0.11, 0.02]], 0.07, [0, 0.01]), ice, {}, 0.45),
    part(plate([[0, -0.07], [0.04, 0.02], [0, 0.06], [-0.04, 0.02]], 0.1), white, {}, 1),
    part(annulus(0.18, 0.198, 28), ice, {}, 0.6),
  ], halo(0.65, ice)),
  // A dark charge, white-hot where its casing is split.
  bomb: () => hover([
    part(ball(0.11, 6), night),
    part(band(0.112, 0.018, 16), accent, {}, 0.7),
    ...around(4, (a) => part(splinter(0.08, 0.11, 0.2, 0.06).rotateY(a + Math.PI / 4), cream, {}, 0.6)),
    part(ball(0.035, 4).translate(0, 0.11, 0), white, {}, 1.5),
  ], halo(0.55, accent)),
  hourglass: () => hover(hourglass(0.17), halo(0.55, rim)),
  // What the last ship still holds: a smaller cell with a faint light. The ship itself is drawn under it.
  wreck: () => hover(core(0.13), halo(0.3, accent)),
}

/** What waits at a pad in the start area. The ships wait at theirs in person. */
export const padModels: Record<'weapon' | 'gift' | 'twist' | 'hard', () => Model> = {
  twist,
  // The weapon cell, held between four prongs.
  weapon: () => hover([
    ...core(0.19),
    ...around(4, (a) => part(splinter(0.19, 0.22, 0.31, 0.06).rotateY(a + Math.PI / 4), silver, {}, 0.3)),
    part(annulus(0.245, 0.26, 32), accent, {}, 0.8),
  ], halo(0.65, accent)),
  // A great coin, with small ones going round it.
  gift: () => hover([
    ...coin(0.15),
    ...around(3, (a) => coin(0.055).map((p) => p.translate(Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25))).flat(),
  ], halo(0.7, gold)),
  // A crown of red thorns round a dark middle: a warning.
  hard: () => hover([
    part(ball(0.1, 6), night),
    part(annulus(0.13, 0.17, 24), red, {}, 0.9),
    ...around(7, (a) => part(splinter(0.14, 0.18, 0.36, 0.085).rotateY(a), red, {}, 0.6)),
    ...around(7, (a) => part(new ConeGeometry(0.022, 0.13, 4).translate(0, 0.065, 0).translate(Math.sin(a + 0.45) * 0.15, 0, Math.cos(a + 0.45) * 0.15), red, {}, 0.9)),
    part(splinter(-0.08, 0.02, 0.08, 0.05, 0.14), red, {}, 1.3),
  ], halo(0.8, red)),
}
export type StandingPad = keyof typeof padModels
export const stands = (kind: Pad['kind']): kind is StandingPad => kind in padModels

/** A way on: a slim pale crystal, the same both ends so it is taken for no ship, in an orange ring that turns. */
export const wayModel = (): Model => hover([
  part(hull([
    { z: -0.55, width: 0, up: 0 }, { z: 0, width: 0.13, up: 0.11 }, { z: 0.55, width: 0, up: 0 },
  ]), white, {}, 0.6),
  ...around(2, (a) => part(annulus(0.25, 0.28, 16, a, a + 2.2), accent, spin(0.2), 1)),
  ...[-0.72, 0.72].map((z) => part(gem(0.055).translate(0, 0, z), rim, {}, 1)),
], halo(0.8, accent))

/**
 * A risky gate: a tall ring of facets leaning to face the eye, with coins turning inside. It is
 * unlike all else that flies, and pale and orange as what is the player's.
 */
export const gateModel = (): Model => {
  const tip = -0.75
  // Taller than wide, and tipped back so the camera sees it as a ring and not a bar.
  const stand = <T extends BufferGeometry>(shape: T) => shape.scale(1, 1.3, 1).rotateX(tip) as T
  // Unindexed, so that its facets stay flat.
  const ring = (radius: number, tube: number) => stand(new TorusGeometry(radius, tube, 4, 10).toNonIndexed())
  // Laid flat, then stood up in the ring's own plane, where they go round like a wheel.
  const piece = plate(round(0.07, 10), 0.04).rotateX(Math.PI / 2).translate(0, 0.16, 0)
  const wheel: Motion = { turn: [0, -Math.sin(tip), Math.cos(tip)], spin: true, rate: 0.5 }
  return hover([
    part(ring(0.45, 0.035), white, {}, 0.35),
    part(ring(0.38, 0.018), accent, {}, 1),
    ...around(4, (a) => part(stand(splinter(0.4, 0.5, 0.64, 0.1).rotateY(a).rotateX(-Math.PI / 2)), accent, {}, 0.9)),
    ...around(3, (a) => part(piece.clone().rotateZ(a).rotateX(tip), gold, wheel, 0.6)),
    part(ball(0.045, 4), rim, {}, 1),
  ], halo(0.5, accent))
}

/** What marks a captain: a crown of four white-gold blades in a ring round it, as wide as one cell. */
export const captainModel = (): Model => hover([
  part(annulus(0.475, 0.5, 40), rim, {}, 1),
  ...around(4, (a) => part(splinter(0.42, 0.52, 0.66, 0.1).rotateY(a + Math.PI / 4), cream, spin(0.12), 0.9)),
])

/** What marks the rival: three dark spikes edged in orange, up the screen from the captain's ring. */
export const crownModel = (): Model => hover([-1, 0, 1].flatMap((side) => {
  const tip = side ? 0.76 : 0.86
  const spike = (half: number, far: number, lift: number) =>
    plate([[-half, -0.52], [0, -far], [half, -0.52]], 0.04).translate(0, lift, 0).rotateY(-side * 0.55)
  return [part(spike(0.13, tip + 0.06, 0), accent, {}, 1), part(spike(0.075, tip - 0.04, 0.04), night)]
}))

/** The power itself, by a captain or on the ship. */
export const powerModel = (): Model => hover(hand(0.05), halo(0.4, accent))

/** A star of four hooked blades, spinning. */
export const guardModel = (): Model => {
  const r = tuning.guard.width / 2
  const blade: Spot[] = [[-r * 0.2, r * 0.2], [-r * 0.15, r * 0.95], [r * 0.6, r * 1.35], [r * 0.3, r * 0.75], [r * 0.4, r * 0.1]]
  return hover([
    ...around(3, (a) => part(plate(blade, 0.035, [r * 0.1, r * 0.55]).rotateY(a), silver, spin(1.4), 0.3)),
    ...around(3, (a) => part(splinter(r * 0.2, r * 0.45, r * 1.05, r * 0.28).rotateY(a + Math.PI / 3), accent, spin(1.4), 0.6)),
    part(ball(r * 0.3, 4), rim, {}, 1),
  ], halo(0.45, accent))
}

/** A tiny wingman: needle nose, swept wings, one engine. */
export const helperModel = (): Model => {
  const { width: w, length: l } = tuning.helper
  return hover([
    part(hull([
      { z: -l * 0.42, width: w * 0.12, up: 0.02 }, { z: -l * 0.1, width: w * 0.32, up: 0.05 },
      { z: l * 0.6, width: 0, up: 0 },
    ]), white, {}, 0.15),
    ...[1, -1].map((s) =>
      part(plate([[s * 0.02, l * 0.1], [s * w * 0.65, -l * 0.5], [s * w * 0.3, -l * 0.3], [s * 0.02, -l * 0.25]], 0.025),
        silver, {}, 0.15)),
    ...[1, -1].map((s) => part(splinter(-l * 0.45, -l * 0.2, l * 0.05, w * 0.1, undefined, s * w * 0.18), accent, {}, 0.9)),
    part(splinter(-l * 0.1, l * 0.05, l * 0.22, w * 0.16, 0.07), iron),
  ], halo(0.28, accent, [0, 0, -l * 0.5]))
}
