import type { BufferGeometry } from 'three'
import type { CharacterKind } from '../lobby.ts'
import { palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import {
  assemble, boulder, chamfered, gem, loft, pair, panel, part, plate, rim, round, spike, type Spot, triangles,
} from '../shape.ts'
import type { Model } from './model.ts'
import { key, wheel } from './toy-parts.ts'

const { player, playerPale, playerDeep, cream, bone, ink } = palette

// The camera looks almost straight down, so each toy must be told apart by its outline from above.
// Toys face +z. Side -1 is the body's right, 1 its left.

const model = (parts: BufferGeometry[], gait: Model['gait'] = 'walk', altitude = 0): Model =>
  ({ gait, altitude, geometry: assemble(parts) })
const sphere = (radius: number, at: Triple, color: number, motion?: Motion) =>
  part(gem(radius).translate(...at), color, motion)
/** A foot that marches: it slides fore and aft, against the other one. */
const foot = (side: -1 | 1, x: number, z: number, color: number, width = 0.12, length = 0.17) =>
  part(panel(chamfered(width, length, side * x, z), 0, 0.08, 0), color, {
    slide: [0, 0, 0.085], phase: side < 0 ? 0 : 0.5, rate: 1.4,
  })

// A square-shouldered tin body, a round dial for a face, swinging arms and marching feet.
function robot(): Model {
  const arm = (side: -1 | 1): BufferGeometry[] => {
    const swing: Motion = { joint: [side * 0.2, 0.25, -0.03], turn: [0.7, 0, 0], phase: side < 0 ? 0.5 : 0, rate: 1.4 }
    return [
      part(panel(chamfered(0.085, 0.22, side * 0.25, 0.05, 0), 0.17, 0.25, 0), playerDeep, swing),
      part(panel(round(0.062, 6, side * 0.25, 0.19), 0.16, 0.27), cream, swing),
    ]
  }
  const antenna: Motion = { joint: [-0.09, 0.42, -0.02], turn: [0, 0.3, 0], rate: 2 }
  return model([
    ...pair((side) => foot(side, 0.1, 0.09, ink, 0.13, 0.22)),
    part(panel(chamfered(0.4, 0.27, 0, -0.04), 0.07, 0.3, 0.04), player),
    ...pair((side) => part(panel(chamfered(0.12, 0.17, side * 0.17, -0.04), 0.29, 0.34), playerDeep)),
    part(panel(chamfered(0.26, 0.24, 0, 0.07), 0.29, 0.42, 0.035), playerPale),
    part(panel(round(0.105, 8, 0, 0.085), 0.42, 0.445, 0.012), cream),
    ...pair((side) => sphere(0.03, [side * 0.045, 0.455, 0.11], ink)),
    part(panel(chamfered(0.1, 0.024, 0, 0.045, 0), 0.445, 0.46, 0), ink),
    part(panel(chamfered(0.11, 0.022, -0.17, -0.02, 0), 0.4, 0.43, 0), ink, antenna),
    sphere(0.04, [-0.235, 0.43, -0.02], cream, antenna),
    ...pair(arm).flat(),
    ...key(0, 0.4, -0.23, 0.2),
  ])
}

// A spinning top caught leaning, so its point shows below the rings and its stem above them.
function top(): Model {
  const [lean, hub] = [0.8, 0.24]
  const spinning: Motion = { spin: true, joint: [0, hub, 0], turn: [0, Math.cos(lean), Math.sin(lean)], rate: 0.45 }
  const tipped = (geometry: BufferGeometry, color: number) =>
    part(geometry.rotateX(lean).translate(0, hub, 0), color, spinning)
  const step = (radius: number, from: number, to: number, color: number) =>
    tipped(panel(round(radius, 12), from, to, 0), color)
  return model([
    tipped(spike(0.27, 0.3, 12).rotateX(Math.PI).translate(0, -0.03, 0), player),
    tipped(spike(0.06, 0.09, 6).rotateX(Math.PI).translate(0, -0.28, 0), ink),
    step(0.27, -0.03, 0.025, playerDeep),
    step(0.21, 0.025, 0.055, cream),
    step(0.15, 0.055, 0.09, player),
    step(0.085, 0.09, 0.11, cream),
    // Two studs on the rim, or a spinning ring would look like it stood still.
    ...pair((side) => tipped(panel(round(0.033, 6, side * 0.24, 0), 0.025, 0.045, 0), playerPale)),
    step(0.045, 0.11, 0.3, ink),
    // The key sits where the leaning stem ends.
    ...key(0, hub + 0.33 * Math.cos(lean), 0.33 * Math.sin(lean), hub + 0.26 * Math.cos(lean), 0.72),
  ])
}

// A snow globe: a wide dark base ring, and under a glass cap open towards the camera a house, a fir and snow.
function globe(): Model {
  const [z, radius] = [0.03, 0.175]
  // A quarter of a sphere stands for the glass, so what is inside stays in sight.
  const pane = (from: number, to: number, low: number, high: number, color: number) => {
    const at = (turn: number, lift: number): Triple => [
      Math.sin(turn) * radius * Math.cos(lift), 0.19 + radius * Math.sin(lift), z + Math.cos(turn) * radius * Math.cos(lift),
    ]
    const [a, b, c, d] = [at(from, low), at(to, low), at(to, high), at(from, high)]
    return part(triangles([a, b, c, a, c, d].flat()), color)
  }
  const edges = [-2, -1.35, -0.67, 0, 0.67, 1.35, 2]
  const glass = edges.slice(1).flatMap((to, i) => [
    pane(edges[i], to, 0, 0.45, playerPale),
    ...(Math.abs(edges[i] + to) < 2.5 ? [pane(edges[i], to, 0.45, 1.05, playerPale)] : []),
  ])
  const glint = [-1.35, -0.85, -0.35, 0.15].flatMap((turn, i) => pane(turn, turn + 0.5, 0.68, 0.92 + (i % 3) * 0.08, cream))
  const house: Spot[] = [[-0.095, -0.13], [-0.095, -0.02], [-0.03, 0.06], [0.035, -0.02], [0.035, -0.13]]
  const snow = Array.from({ length: 4 }, (_, i) =>
    sphere(0.02, [Math.sin(i * 1.7) * 0.1, 0.33 + (i % 2) * 0.03, z + Math.cos(i * 1.7) * 0.1], cream, {
      spin: true, joint: [0, 0, z], turn: [0, 1, 0], rate: 0.4,
    }))
  return model([
    part(panel(round(0.22, 12, 0, z), 0.02, 0.13, 0.03), ink),
    part(panel(round(0.187, 12, 0, z), 0.13, 0.17, 0.012), bone),
    part(panel(round(radius, 12, 0, z), 0.17, 0.19, 0), playerDeep),
    ...glass,
    ...glint,
    // The house lies flat like a picture of one, the only shape that says house from straight above.
    part(panel(house, 0.2, 0.25, 0), cream),
    part(panel([[-0.115, -0.015], [-0.03, 0.085], [0.055, -0.015], [0.055, -0.05], [-0.03, 0.045], [-0.115, -0.05]],
      0.25, 0.275, 0), player),
    part(panel(chamfered(0.038, 0.06, -0.03, -0.1, 0), 0.25, 0.26, 0), ink),
    part(panel([[0.055, -0.09], [0.105, 0.06], [0.155, -0.09]], 0.2, 0.245, 0), playerPale),
    ...snow,
    ...key(0, 0.22, -0.23, 0.08, 0.85),
  ])
}

// A round dial looking up, two big bells at its head with a hammer beating between them, two stubby legs.
function alarm(): Model {
  const bell = (side: -1 | 1) => [
    part(panel(round(0.082, 8, side * 0.135, 0.17), 0.14, 0.25, 0.05), playerPale),
    sphere(0.028, [side * 0.135, 0.26, 0.17], cream),
  ]
  const beating: Motion = { joint: [0, 0.2, 0.1], turn: [0, 0.55, 0], rate: 3 }
  const hand = (length: number, width: number, y: number, motion: Motion) =>
    part(plate([[-width, 0], [0, -0.02], [width, 0], [0, length]], 0.012).translate(0, y, -0.03), ink, motion)
  return model([
    ...pair((side) => foot(side, 0.1, -0.2, ink, 0.09, 0.13)),
    ...pair(bell).flat(),
    part(panel(round(0.025, 5, 0, 0.19), 0.18, 0.25), ink, beating),
    sphere(0.045, [0, 0.26, 0.23], cream, beating),
    part(panel(round(0.185, 10, 0, -0.03), 0.07, 0.25, 0.035), player),
    part(panel(round(0.135, 10, 0, -0.03), 0.245, 0.265, 0.008), cream),
    ...[0, 1, 2, 3].map((i) =>
      part(panel(chamfered(0.02, 0.04, 0, 0.11, 0), 0.262, 0.272, 0.003)
        .translate(0, 0, 0.03).rotateY((i * Math.PI) / 2).translate(0, 0, -0.03), playerDeep)),
    hand(0.115, 0.016, 0.278, { spin: true, joint: [0, 0, -0.03], turn: [0, -1, 0], rate: 0.6 }),
    hand(0.08, 0.022, 0.285, { spin: true, joint: [0, 0, -0.03], turn: [0, -1, 0], rate: 0.05, phase: 0.18 }),
    sphere(0.022, [0, 0.29, -0.03], playerDeep),
    ...key(0, 0.3, -0.25, 0.14, 0.9),
  ])
}

// A deck box that holds a hand of cards out ahead of it, each card apart from the next.
function dealer(): Model {
  const pips: Spot[][] = [
    [[0, 0.05], [0.028, 0], [0, -0.05], [-0.028, 0]],
    round(0.03, 8),
  ]
  const cards = Array.from({ length: 5 }, (_, i) => {
    const angle = (i - 2) * 0.55
    const place = (geometry: BufferGeometry) => geometry.rotateY(angle).translate(0, 0, -0.08)
    const sway: Motion = { joint: [0, 0.2, -0.08], turn: [0, 0.07, 0], phase: i * 0.07 }
    const pip = pips[i % 2].map(([x, z]): Spot => [x, z + 0.3])
    return [
      part(place(panel(chamfered(0.118, 0.2, 0, 0.3, 0), 0.18, 0.2, 0)), playerDeep, sway),
      part(place(panel(chamfered(0.092, 0.174, 0, 0.3, 0), 0.2, 0.215, 0)), cream, sway),
      part(place(panel(pip, 0.215, 0.225, 0)), i % 2 ? ink : playerDeep, sway),
      part(place(panel(chamfered(0.016, 0.22, 0, 0.11, 0), 0.17, 0.185, 0)), playerPale, sway),
    ]
  })
  return model([
    ...pair((side) => wheel(side * 0.15, 0.06, -0.21, 0.06)).flat(),
    ...cards.flat(),
    part(panel(chamfered(0.25, 0.27, 0, -0.15), 0.06, 0.24), player),
    part(panel(chamfered(0.18, 0.2, 0, -0.14, 0), 0.24, 0.27, 0), bone),
    part(panel(chamfered(0.17, 0.19, 0.008, -0.135), 0.27, 0.3, 0.008), playerDeep),
    ...key(0, 0.42, -0.21, 0.3, 0.9),
  ])
}

// A tin knight: plumed helm, a chevron shield held out on the left and a great sword swaying out to the right.
function knight(): Model {
  const shield: Spot[] = [[0.27, 0.2], [0.47, 0.2], [0.46, -0.04], [0.37, -0.18], [0.28, -0.04]]
  const sway: Motion = { joint: [-0.22, 0.24, -0.02], turn: [0, 0.2, 0], rate: 0.7 }
  const blade = (geometry: BufferGeometry) => geometry.rotateY(-0.16).translate(-0.32, 0, 0)
  const plume: Motion = { joint: [0, 0.45, 0], turn: [0, 0.3, 0], rate: 1.4 }
  return model([
    ...pair((side) => foot(side, 0.09, 0.1, ink, 0.11, 0.2)),
    part(panel(chamfered(0.3, 0.38, 0, -0.02), 0.07, 0.29, 0.05), player),
    ...pair((side) => part(panel(round(0.085, 6, side * 0.15, 0), 0.24, 0.34, 0.04), playerPale)),
    part(panel(round(0.12, 7, 0, 0.05), 0.29, 0.44, 0.05), playerDeep),
    part(panel(chamfered(0.16, 0.035, 0, 0.11, 0), 0.43, 0.455, 0), ink),
    part(panel(chamfered(0.028, 0.09, 0, 0.08, 0), 0.43, 0.457, 0), ink),
    part(loft(5, [
      { at: [0, 0.45, 0], width: 0.05, height: 0.04 },
      { at: [0, 0.5, -0.14], width: 0.16, height: 0.09 },
      { at: [0, 0.44, -0.23], width: 0, height: 0 },
    ]), playerPale, plume),
    part(panel(chamfered(0.12, 0.05, 0.22, 0.02, 0), 0.2, 0.25, 0), playerDeep),
    part(panel(shield, 0.22, 0.3, 0.02), playerDeep),
    part(panel([[0.29, 0.02], [0.37, 0.14], [0.45, 0.02], [0.45, -0.035], [0.37, 0.075], [0.29, -0.035]], 0.3, 0.315, 0),
      cream),
    part(panel(chamfered(0.14, 0.07, -0.25, -0.01, 0), 0.19, 0.27, 0), playerDeep, sway),
    part(blade(panel([[-0.065, 0.05], [0.065, 0.05], [0.058, 0.55], [0, 0.68], [-0.058, 0.55]], 0.23, 0.27, 0.02)),
      cream, sway),
    part(blade(panel(chamfered(0.2, 0.05, 0, 0.035, 0), 0.23, 0.29, 0)), ink, sway),
    part(blade(panel(chamfered(0.045, 0.14, 0, -0.06, 0), 0.23, 0.27, 0)), playerDeep, sway),
    ...key(0, 0.4, -0.25, 0.22),
  ])
}

/** A round glass marble with a cream swirl down it from the top: each facet takes its colour from where it lies. */
function swirled(radius: number, center: Triple, motion: Motion) {
  const all = boulder(radius, 2).getAttribute('position').array
  const bands: number[][] = [[], []]
  for (let i = 0; i < all.length; i += 9) {
    const [x, y, z] = [0, 1, 2].map((axis) => (all[i + axis] + all[i + 3 + axis] + all[i + 6 + axis]) / 3)
    const turns = Math.atan2(x, z) / (Math.PI * 2) + Math.acos(y / Math.hypot(x, y, z)) * 0.34
    bands[Number((turns * 2 + 4) % 1 < 0.36)].push(...all.slice(i, i + 9))
  }
  return [playerPale, cream].map((color, i) => part(triangles(bands[i]).translate(...center), color, motion))
}

// A cart carrying a great glass marble in an open cradle.
function marbler(): Model {
  return model([
    ...pair((side) => wheel(side * 0.3, 0.09, -0.27, 0.09, 0.08)).flat(),
    part(panel(chamfered(0.48, 0.27, 0, -0.25), 0.08, 0.2), player),
    part(panel(chamfered(0.3, 0.17, 0, -0.27), 0.2, 0.3, 0.05), playerDeep),
    ...pair((side) => [
      part(panel([[side * 0.24, -0.12], [side * 0.31, -0.12], [side * 0.31, 0.24], [side * 0.25, 0.3]], 0.08, 0.2, 0.015),
        playerDeep),
      part(panel(round(0.045, 8, side * 0.272, 0.27), 0.08, 0.23, 0.02), ink),
    ]).flat(),
    ...swirled(0.175, [0, 0.24, 0.16], { spin: true, joint: [0, 0.24, 0.16], turn: [0, 1, 0], rate: 0.4 }),
    ...key(0, 0.42, -0.3, 0.3),
  ])
}

// A long torch on wheels: ribbed grip, a wide head with a big round lens, and the light it throws ahead.
function torch(): Model {
  const tube = (from: number, to: number, width: number, color: number, wider = width) =>
    part(loft(6, [
      { at: [0, 0.17, from], width, height: width },
      { at: [0, 0.17, to], width: wider, height: wider },
    ]), color)
  const lens = (radius: number, height: number, color: number) =>
    part(panel(round(radius, 10), 0, height, 0).rotateX(0.35).translate(0, 0.33, 0.21), color)
  const ray = (from: number, to: number, wide: number, color: number) =>
    part(panel([[from, 0.36], [to, 0.36], [to * wide, 0.68], [from * wide, 0.68]], 0.24, 0.25, 0), color)
  return model([
    ...pair((side) => [...wheel(side * 0.13, 0.06, -0.06, 0.06), ...wheel(side * 0.13, 0.06, -0.37, 0.06)]).flat(),
    tube(-0.5, -0.43, 0.14, bone, 0.2),
    tube(-0.43, 0.02, 0.18, player),
    ...[0, 1, 2].map((i) => tube(-0.36 + i * 0.13, -0.31 + i * 0.13, 0.215, ink)),
    tube(0.02, 0.14, 0.2, playerDeep, 0.38),
    tube(0.14, 0.3, 0.4, playerDeep),
    lens(0.17, 0.025, bone),
    lens(0.135, 0.04, cream),
    part(panel(round(0.035, 6, 0.045, 0), 0.04, 0.048, 0).rotateX(0.35).translate(0, 0.33, 0.21), playerPale),
    ray(-0.11, -0.05, 2.6, playerPale),
    ray(-0.02, 0.02, 2.6, playerPale),
    ray(0.05, 0.11, 2.6, playerPale),
    ...key(0, 0.36, -0.3, 0.26, 0.9),
  ])
}

// A horseshoe magnet on a little truck, cream poles forward, sparks jumping between them.
function magnet(): Model {
  const [outer, inner, middle] = [0.26, 0.11, -0.03]
  const at = (radius: number, i: number): Spot => {
    const angle = Math.PI / 2 + (i / 4) * Math.PI
    return [Math.sin(angle) * radius, middle + Math.cos(angle) * radius]
  }
  const bend = [0, 1, 2, 3].map((i) =>
    part(panel([at(outer, i), at(outer, i + 1), at(inner, i + 1), at(inner, i)], 0.13, 0.27, 0.025), player))
  const pole = (from: number, to: number, side: number, color: number) =>
    part(panel([[side * inner, from], [side * outer, from], [side * outer, to], [side * inner, to]], 0.13, 0.27, 0), color)
  const spark = (z: number, phase: number) =>
    part(plate([[-0.1, 0], [-0.02, 0.05], [0, 0.01], [0.1, 0.02], [0.02, -0.03], [0, 0.005]], 0.02).translate(0, 0.22, z),
      cream, { slide: [0.03, 0, 0.035], phase, rate: 3 })
  return model([
    ...pair((side) => [...wheel(side * 0.21, 0.065, 0.06, 0.065), ...wheel(side * 0.21, 0.065, -0.19, 0.065)]).flat(),
    part(panel(chamfered(0.34, 0.36, 0, -0.08), 0.07, 0.13), playerDeep),
    ...bend,
    ...pair((side) => [
      pole(middle, 0.1, side, player), pole(0.1, 0.13, side, ink), pole(0.13, 0.25, side, cream),
    ]).flat(),
    spark(0.17, 0),
    spark(0.25, 0.5),
    ...key(0, 0.38, -0.23, 0.26),
  ])
}

// A toy grabber: a squat carriage that reaches out with lazy tongs and one claw, stretching as it runs.
function grabber(): Model {
  const [half, swing, rate] = [0.075, 0.22, 0.9]
  const step = half * Math.SQRT2
  // Each pair of crossed bars opens and closes about its own pin, and all further out ride along.
  const reach = (crosses: number): Triple => [0, 0, crosses * half * Math.SQRT2 * swing]
  const tongs = [0, 1, 2].flatMap((i) => {
    const z = -0.03 + (i + 0.5) * step
    const bar = (lean: -1 | 1) =>
      part(panel(chamfered(half * 2 + 0.02, 0.032, 0, 0, 0), 0, 0.022, 0)
        .rotateY((lean * Math.PI) / 4).translate(0, 0.2 + lean * 0.012, z),
      lean < 0 ? playerPale : cream, { joint: [0, 0.2, z], turn: [0, lean * swing, 0], slide: reach(i + 0.5), rate })
    return [bar(-1), bar(1), part(panel(round(0.018, 5, 0, z), 0.22, 0.245, 0), ink, { slide: reach(i + 0.5), rate })]
  })
  const end = -0.03 + 3 * step
  const jaw = (side: -1 | 1) =>
    part(panel([[side * 0.01, 0], [side * 0.11, 0.04], [side * 0.115, 0.13], [side * 0.03, 0.18], [side * 0.065, 0.11],
      [side * 0.055, 0.065]].map(([x, z]): Spot => [x, z + end]), 0.17, 0.24, 0),
    cream, { joint: [0, 0.2, end], turn: [0, side * 0.3, 0], slide: reach(3), rate })
  return model([
    ...pair((side) => [...wheel(side * 0.26, 0.07, -0.06, 0.07), ...wheel(side * 0.26, 0.07, -0.2, 0.07)]).flat(),
    part(panel(chamfered(0.46, 0.2, 0, -0.13), 0.07, 0.17, 0.035), playerDeep),
    part(panel(chamfered(0.24, 0.16, 0, -0.12), 0.17, 0.27, 0.05), player),
    ...tongs,
    part(panel(round(0.055, 8, 0, end), 0.17, 0.26, 0.025), player, { slide: reach(3), rate }),
    jaw(-1),
    jaw(1),
    ...key(0, 0.36, -0.18, 0.27, 0.9),
  ])
}

// One big yo-yo lying flat, a star spinning on its face, its string looping back to the finger ring.
function yoyo(): Model {
  const throwing: Motion = { slide: [0, 0, 0.06], rate: 0.8 }
  const spinning: Motion = { ...throwing, spin: true, joint: [0, 0, 0.17], turn: [0, 1, 0] }
  // A flat cream band winding out from the hub.
  const spiral = Array.from({ length: 20 }, (_, i) => {
    const at = (step: number, out: number): Triple => {
      const [angle, far] = [step * 0.55, 0.025 + step * 0.0058 + out]
      return [Math.sin(angle) * far, 0.182, 0.17 + Math.cos(angle) * far]
    }
    const [from, to, across, along] = [at(i, 0), at(i, 0.028), at(i + 1, 0.028), at(i + 1, 0)]
    return [from, to, across, from, across, along].flat()
  })
  const path: Spot[] = [[0.02, 0.01], [0.11, -0.07], [0.1, -0.17], [-0.05, -0.2], [-0.08, -0.27], [0, -0.32]]
  const string = path.slice(1).map(([x, z], i) => {
    const [fromX, fromZ] = path[i]
    const far = Math.hypot(x - fromX, z - fromZ)
    const [offX, offZ] = [((z - fromZ) / far) * 0.015, ((fromX - x) / far) * 0.015]
    return part(panel([[fromX + offX, fromZ + offZ], [x + offX, z + offZ], [x - offX, z - offZ], [fromX - offX, fromZ - offZ]],
      0.09, 0.11, 0), cream)
  })
  return model([
    part(panel(round(0.19, 12, 0, 0.17), 0.05, 0.16, 0.035), player, throwing),
    part(panel(round(0.155, 12, 0, 0.17), 0.16, 0.175, 0), playerDeep, throwing),
    part(triangles(spiral.flat()), cream, spinning),
    part(panel(round(0.03, 6, 0, 0.17), 0.175, 0.2, 0.01), ink, spinning),
    ...string,
    part(rim(round(0.088, 8, 0, -0.39), round(0.05, 8, 0, -0.39), 0.08, 0.12), cream),
    ...key(0, 0.24, -0.06, 0.1, 0.72),
  ], 'swim', 0.04)
}

// A tin ship: pointed hull, cannon ports down each side, three billowing sails.
function galleon(): Model {
  const hull: Spot[] = [[0, 0.41], [0.15, 0.24], [0.19, 0], [0.18, -0.22], [0.12, -0.37], [-0.12, -0.37], [-0.18, -0.22],
    [-0.19, 0], [-0.15, 0.24]]
  const deck = hull.map(([x, z]): Spot => [x * 0.74, z * 0.87])
  const sail = (z: number, width: number, phase: number) => {
    const w = width / 2
    const billow: Motion = { joint: [0, 0.4, z], turn: [0, 0.16, 0], phase, rate: 0.9 }
    const cloth = (geometry: BufferGeometry) => geometry.rotateX(0.55).translate(0, 0.4, z)
    return [
      part(cloth(panel([[-w, -0.075], [-w * 0.5, -0.035], [w * 0.5, -0.035], [w, -0.075], [w * 0.75, 0.085], [-w * 0.75, 0.085]],
        -0.01, 0.015, 0)), cream, billow),
      part(cloth(panel(chamfered(width * 1.08, 0.018, 0, -0.08, 0), 0, 0.022, 0)), playerDeep, billow),
      part(panel(chamfered(0.026, 0.026, 0, z, 0), 0.17, 0.4, 0), playerDeep),
    ]
  }
  return model([
    part(panel(hull, 0.02, 0.16, 0.02), playerDeep),
    part(rim(hull, deck, 0.16, 0.2), playerPale),
    part(panel(deck, 0.14, 0.17, 0), playerDeep),
    ...pair((side) => [-0.17, 0.05].map((z) =>
      part(panel(chamfered(0.1, 0.05, side * 0.215, z, 0), 0.13, 0.18, 0), ink))).flat(),
    part(panel(chamfered(0.026, 0.15, 0, 0.43, 0), 0.16, 0.19, 0), cream),
    ...sail(0.2, 0.32, 0),
    ...sail(0.02, 0.44, 0.15),
    ...sail(-0.18, 0.34, 0.3),
    part(plate([[0, -0.19], [0.13, -0.22], [0, -0.25]], 0.015).translate(0.01, 0.48, 0), player, {
      joint: [0, 0.48, -0.19], turn: [0, 0.4, 0], rate: 2,
    }),
    ...key(0, 0.33, -0.39, 0.16),
  ])
}

// A fat rounded hull, a conning tower with its periscope, stubby fins and a turning propeller.
function submarine(): Model {
  const ring = (z: number, width: number) => ({ at: [0, 0.16, z] as Triple, width, height: width * 0.75 })
  const blades: Motion = { spin: true, joint: [0, 0.16, -0.42], turn: [0, 0, 1], rate: 1.2 }
  return model([
    part(loft(8, [ring(-0.38, 0.14), ring(-0.22, 0.33), ring(0.04, 0.39), ring(0.28, 0.35), ring(0.41, 0.17)]), playerDeep),
    part(loft(8, [ring(0.39, 0.19), ring(0.45, 0.08)]), cream),
    ...pair((side) => part(panel([[side * 0.16, 0.2], [side * 0.29, 0.14], [side * 0.29, 0.05], [side * 0.16, 0.05]],
      0.14, 0.17, 0), player)),
    part(panel(chamfered(0.19, 0.27, 0, -0.01, 0.075), 0.26, 0.4, 0.035), playerPale),
    part(panel(round(0.06, 8, 0, 0.035), 0.4, 0.415, 0), cream),
    part(panel(round(0.022, 5, 0, -0.07), 0.4, 0.49, 0), ink),
    part(panel(chamfered(0.05, 0.09, 0, -0.045, 0), 0.47, 0.5, 0), ink),
    ...[0.19, 0.28].map((z) => part(panel(round(0.033, 6, 0, z), 0.28, 0.315, 0), cream)),
    part(panel(chamfered(0.28, 0.045, 0, -0.42, 0), 0.14, 0.18, 0), cream, blades),
    part(panel(chamfered(0.045, 0.045, 0, -0.42, 0), 0.02, 0.3, 0), cream, blades),
    ...key(0, 0.38, -0.22, 0.24, 0.95),
  ])
}

// A great drum carried out in front by a small figure in a tall cap, his sticks beating in turn.
function drummer(): Model {
  const [z, radius] = [0.12, 0.225]
  const ropes = Array.from({ length: 8 }, (_, i) =>
    part(plate([[-0.03, radius - 0.03], [0, radius + 0.022], [0.03, radius - 0.03]], 0.02)
      .rotateY((i / 8) * Math.PI * 2).translate(0, 0.285, z), ink))
  const arm = (side: -1 | 1) => {
    const beat: Motion = { joint: [side * 0.16, 0.34, -0.16], turn: [0.55, 0, 0], phase: side < 0 ? 0 : 0.5, rate: 1.6 }
    const stick = (geometry: BufferGeometry) => geometry.rotateY(-side * 0.55).translate(side * 0.19, 0, -0.08)
    return [
      part(panel(chamfered(0.085, 0.17, side * 0.18, -0.12, 0), 0.28, 0.36, 0), player, beat),
      part(stick(panel(chamfered(0.026, 0.2, 0, 0.08, 0), 0.35, 0.37, 0.006)), ink, beat),
      part(stick(panel(round(0.035, 6, 0, 0.19), 0.34, 0.39, 0.02)), cream, beat),
    ]
  }
  return model([
    ...pair((side) => foot(side, 0.09, -0.27, ink, 0.1, 0.15)),
    part(panel(round(radius, 10, 0, z), 0.07, 0.25, 0), player),
    part(rim(round(radius, 10, 0, z), round(radius * 0.8, 10, 0, z), 0.25, 0.29), playerDeep),
    part(panel(round(radius * 0.8, 10, 0, z), 0.25, 0.27, 0), cream),
    ...ropes,
    part(panel(chamfered(0.3, 0.17, 0, -0.19), 0.08, 0.34, 0.05), player),
    part(panel(round(0.105, 6, 0, -0.2), 0.34, 0.42, 0.03), cream),
    part(panel(round(0.095, 6, 0, -0.215), 0.42, 0.55, 0.03), playerPale),
    sphere(0.04, [0, 0.58, -0.215], cream),
    ...pair(arm).flat(),
    ...key(0, 0.36, -0.37, 0.2, 0.9),
  ])
}

// Two wide wings, a round nose with a turning propeller, and a tail.
function biplane(): Model {
  const wing = (z: number, span: number, y: number, color: number, tip: number) => [
    part(panel(chamfered(span, 0.15, 0, z, 0.055), y, y + 0.035, 0.015), color),
    ...pair((side) => part(panel(round(0.04, 6, side * (span / 2 - 0.085), z), y + 0.035, y + 0.042, 0), tip)),
  ]
  const blades: Motion = { spin: true, joint: [0, 0.18, 0.235], turn: [0, 0, 1], rate: 1.3 }
  const body = (z: number, width: number) => ({ at: [0, 0.18, z] as Triple, width, height: width })
  return model([
    part(loft(6, [body(-0.33, 0.04), body(-0.12, 0.11), body(0.08, 0.17), body(0.16, 0.17)]), playerDeep),
    part(loft(6, [body(0.14, 0.2), body(0.21, 0.17)]), bone),
    part(loft(6, [body(0.21, 0.07), body(0.27, 0)]), cream),
    ...wing(0.13, 0.86, 0.1, playerDeep, cream),
    ...wing(-0.03, 0.92, 0.29, playerPale, player),
    ...pair((side) => part(panel(chamfered(0.028, 0.06, side * 0.24, 0.05, 0), 0.13, 0.29, 0), ink)),
    part(panel(chamfered(0.36, 0.11, 0, -0.3, 0.04), 0.18, 0.21, 0.012), player),
    part(panel(chamfered(0.035, 0.11, 0, -0.32, 0.01), 0.21, 0.31, 0.012), cream),
    part(panel(chamfered(0.27, 0.04, 0, 0.245, 0.012), 0.16, 0.2, 0.01), ink, blades),
    part(panel(chamfered(0.04, 0.04, 0, 0.245, 0.012), 0.045, 0.315, 0.008), ink, blades),
    ...key(0, 0.36, -0.15, 0.2, 0.95),
  ], 'fly', 0.22)
}

// Three boosters side by side, the middle one longest with a pointed nose, swept fins and flickering flames.
function starship(): Model {
  const booster = (x: number, from: number, to: number, width: number, color: number) => {
    const ring = (z: number, size: number) => ({ at: [x, 0.16, z] as Triple, width: size, height: size })
    const flicker: Motion = { slide: [0, 0, 0.035], rate: 4, phase: x * 3 }
    return [
      part(loft(6, [ring(from, width * 0.8), ring(from + 0.08, width), ring(to - 0.1, width)]), color),
      part(loft(6, [ring(to - 0.1, width), ring(to, 0)]), cream),
      part(loft(5, [ring(from - 0.04, width * 0.75), ring(from, width * 0.6)]), ink),
      part(loft(4, [ring(from - 0.13, 0), ring(from - 0.03, width * 0.55)]), cream, flicker),
    ]
  }
  return model([
    ...booster(0, -0.27, 0.42, 0.19, playerPale),
    ...pair((side) => booster(side * 0.17, -0.3, 0.21, 0.14, player)).flat(),
    ...pair((side) => part(
      panel([[side * 0.2, -0.02], [side * 0.38, -0.27], [side * 0.38, -0.36], [side * 0.2, -0.27]], 0.13, 0.18, 0.012),
      playerDeep)),
    part(panel(round(0.055, 8, 0, 0.13), 0.23, 0.265, 0.012), cream),
    part(panel(round(0.035, 8, 0, 0.13), 0.26, 0.275, 0.006), ink),
    ...pair((side) => part(panel(chamfered(0.07, 0.05, side * 0.17, 0, 0), 0.2, 0.235, 0.006), cream)),
    ...key(0, 0.37, -0.15, 0.24),
  ], 'fly', 0.14)
}

export const characterModels: Record<CharacterKind, () => Model> = {
  robot, top, globe, alarm, dealer, knight, marbler, torch, magnet, grabber, yoyo, galleon, submarine, drummer,
  biplane, starship,
}
