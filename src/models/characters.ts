import type { BufferGeometry } from 'three'
import type { CharacterKind } from '../lobby.ts'
import { palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, boulder, gem, loft, pair, part, plate } from '../shape.ts'
import type { Model } from './model.ts'
import { chamfered, key, panel, rim, round, solid, type Spot, wheel } from './toy-parts.ts'

const { player, playerPale, playerDeep, cream, bone, brass, ink } = palette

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

// A wide striped disc that really spins, its key standing in for the handle.
function top(): Model {
  const spinning: Motion = { spin: true, turn: [0, 1, 0], rate: 0.45 }
  const colors = [playerDeep, cream, player, playerDeep, cream, player, playerDeep, cream, player]
  const sectors = colors.map((color, i) => {
    const edge = (step: number, radius: number, y: number): Triple => {
      const angle = ((i + step) / colors.length) * Math.PI * 2
      return [Math.sin(angle) * radius, y, Math.cos(angle) * radius]
    }
    const [a, b, c, d] = [edge(0, 0.265, 0.17), edge(1, 0.265, 0.17), edge(0, 0.12, 0.27), edge(1, 0.12, 0.27)]
    const [e, f] = [edge(0, 0.25, 0.11), edge(1, 0.25, 0.11)]
    return part(solid([c, a, b, c, b, d, a, e, f, a, f, b, e, [0, 0, 0] as Triple, f].flat()), color, spinning)
  })
  return model([
    ...sectors,
    part(panel(round(0.125, 9), 0.26, 0.31), playerPale, spinning),
    part(panel(round(0.05, 6), 0.3, 0.36, 0.015), brass, spinning),
    ...key(0, 0.45, 0, 0.33, 0.058),
  ])
}

// A base on little wheels under an open glass hoop: inside, a snowed-on house, a fir and swirling snow.
function globe(): Model {
  const snow = Array.from({ length: 7 }, (_, i) => {
    const angle = i * 2.4
    const far = 0.07 + (i % 3) * 0.025
    return sphere(0.022, [Math.sin(angle) * far, 0.31 + (i % 4) * 0.025, 0.03 + Math.cos(angle) * far], cream, {
      spin: true, joint: [0, 0, 0.03], turn: [0, 1, 0], rate: 0.5 + (i % 3) * 0.15,
    })
  })
  return model([
    ...pair((side) => [...wheel(side * 0.17, 0.06, 0.12, 0.06), ...wheel(side * 0.17, 0.06, -0.14, 0.06)]).flat(),
    part(panel(chamfered(0.28, 0.38, 0, -0.01), 0.05, 0.15), player),
    part(panel(round(0.175, 10, 0, 0.03), 0.15, 0.19, 0.015), brass),
    part(panel(round(0.145, 10, 0, 0.03), 0.19, 0.2, 0), ink),
    part(rim(round(0.17, 10, 0, 0.03), round(0.143, 10, 0, 0.03), 0.19, 0.25), playerPale),
    part(panel(chamfered(0.11, 0.13, -0.035, 0.03, 0), 0.2, 0.27, 0), bone),
    ...pair((side) => part(loft(3, [
      { at: [-0.035 + side * 0.034, 0.285, -0.045], width: 0.072, height: 0.05 },
      { at: [-0.035 + side * 0.034, 0.285, 0.105], width: 0.072, height: 0.05 },
    ]), side < 0 ? playerPale : cream)),
    part(loft(5, [
      { at: [0.07, 0.22, 0.01], width: 0.09, height: 0.07 },
      { at: [0.07, 0.3, 0.07], width: 0, height: 0 },
    ]), player),
    part(rim(
      [[-0.14, 0.03], [-0.11, 0.12], [-0.02, 0.17], [-0.02, 0.19], [-0.13, 0.14], [-0.165, 0.03]],
      [[-0.135, 0.04], [-0.105, 0.115], [-0.02, 0.165], [-0.02, 0.17], [-0.11, 0.12], [-0.14, 0.04]],
      0.29, 0.3), cream),
    ...snow,
    ...key(0, 0.28, -0.22, 0.14, 0.055),
  ])
}

// A round dial looking up, two big bells at its head with a hammer beating between them, two stubby legs.
function alarm(): Model {
  const bell = (side: -1 | 1) => [
    part(panel(round(0.082, 8, side * 0.135, 0.17), 0.14, 0.25, 0.05), playerPale),
    sphere(0.028, [side * 0.135, 0.26, 0.17], brass),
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
    sphere(0.022, [0, 0.29, -0.03], brass),
    ...key(0, 0.3, -0.25, 0.14, 0.055),
  ])
}

// A deck box on wheels, holding up a great half circle of cards behind it.
function dealer(): Model {
  const cards = Array.from({ length: 7 }, (_, i) => {
    const angle = (i - 3) * 0.43
    const face = (geometry: BufferGeometry, lift: number) =>
      geometry.rotateX(0.18).rotateY(angle).translate(0, 0.2 + i * 0.008 + lift, -0.03)
    const sway: Motion = { joint: [0, 0.2, -0.03], turn: [0, 0.14, 0], phase: i * 0.07 }
    return [
      part(face(panel([[-0.02, -0.06], [0.02, -0.06], [0.07, -0.33], [-0.07, -0.33]], -0.006, 0.006, 0), 0),
        i % 2 ? playerPale : cream, sway),
      part(face(plate([[0, -0.22], [0.025, -0.27], [0, -0.31], [-0.025, -0.27]], 0.02), 0.012),
        i % 2 ? cream : playerDeep, sway),
    ]
  })
  return model([
    ...pair((side) => [...wheel(side * 0.17, 0.06, 0.16, 0.06)]).flat(),
    ...cards.flat(),
    part(panel(chamfered(0.28, 0.34, 0, 0.06), 0.06, 0.23), playerDeep),
    part(panel(chamfered(0.23, 0.29, 0, 0.065), 0.23, 0.26, 0.008), cream),
    part(panel(chamfered(0.22, 0.28, 0.012, 0.07), 0.26, 0.29, 0.008), bone),
    part(panel(chamfered(0.21, 0.27, -0.004, 0.072), 0.29, 0.32, 0.008), player),
    part(plate([[0, 0.17], [0.065, 0.08], [0, -0.01], [-0.065, 0.08]], 0.03).translate(0, 0.33, 0), cream),
    ...key(0, 0.43, -0.03, 0.3, 0.055),
  ])
}

// A tin knight: plumed helm, a heater shield on the left and a long sword swaying out to the right.
function knight(): Model {
  const shield: Spot[] = [[0.14, 0.17], [0.37, 0.17], [0.36, -0.03], [0.255, -0.17], [0.15, -0.03]]
  const sway: Motion = { joint: [-0.22, 0.24, -0.02], turn: [0, 0.25, 0], rate: 0.7 }
  const blade = (geometry: BufferGeometry) => geometry.rotateY(-0.22).translate(-0.265, 0, 0.02)
  const plume: Motion = { joint: [0, 0.45, 0], turn: [0, 0.3, 0], rate: 1.4 }
  return model([
    ...pair((side) => foot(side, 0.1, 0.1, ink, 0.12, 0.2)),
    part(panel(chamfered(0.36, 0.38, 0, -0.02), 0.07, 0.29, 0.05), player),
    ...pair((side) => part(panel(round(0.1, 6, side * 0.18, 0), 0.24, 0.34, 0.05), playerPale)),
    part(panel(round(0.13, 7, 0, 0.05), 0.29, 0.44, 0.05), playerDeep),
    part(panel(chamfered(0.17, 0.035, 0, 0.12, 0), 0.43, 0.455, 0.004), ink),
    part(panel(chamfered(0.028, 0.09, 0, 0.08, 0), 0.43, 0.457, 0.004), ink),
    part(loft(5, [
      { at: [0, 0.45, 0], width: 0.05, height: 0.04 },
      { at: [0, 0.5, -0.14], width: 0.16, height: 0.09 },
      { at: [0, 0.44, -0.23], width: 0, height: 0 },
    ]), playerPale, plume),
    part(panel(shield, 0.22, 0.3, 0.02), cream),
    part(panel(chamfered(0.05, 0.25, 0.255, 0.02, 0), 0.29, 0.315, 0), playerDeep),
    part(panel(chamfered(0.17, 0.05, 0.255, 0.07, 0), 0.29, 0.318, 0), playerDeep),
    part(panel(chamfered(0.09, 0.09, -0.24, -0.01), 0.18, 0.3), playerDeep, sway),
    part(blade(panel([[-0.04, 0.05], [0.04, 0.05], [0.036, 0.46], [0, 0.56], [-0.036, 0.46]], 0.23, 0.27, 0.02)), cream, sway),
    part(blade(panel(chamfered(0.19, 0.05, 0, 0.045, 0.01), 0.23, 0.29, 0.01)), brass, sway),
    part(blade(panel(chamfered(0.04, 0.13, 0, -0.04, 0), 0.23, 0.27, 0.01)), brass, sway),
    ...key(0, 0.4, -0.23, 0.22),
  ])
}

/** A marble with a swirl in its glass: the facets take their colour from where they lie, so rolling shows. */
function swirled(radius: number, center: Triple, motion: Motion) {
  const all = boulder(radius, 1).getAttribute('position').array
  const bands: number[][] = [[], [], []]
  for (let i = 0; i < all.length; i += 9) {
    const [x, y, z] = [0, 1, 2].map((axis) => (all[i + axis] + all[i + 3 + axis] + all[i + 6 + axis]) / 3)
    const turns = Math.atan2(y, z) / (Math.PI * 2) + (x / radius) * 0.5
    bands[Math.floor((turns + 2) * 6) % 3].push(...all.slice(i, i + 9))
  }
  return [playerPale, cream, playerDeep].map((color, i) => part(solid(bands[i]).translate(...center), color, motion))
}

// A cart pushing a great glass marble in a scoop.
function marbler(): Model {
  const scoop: Spot[] = [[-0.31, 0.36], [-0.29, 0.05], [-0.15, -0.09], [0.15, -0.09], [0.29, 0.05], [0.31, 0.36]]
  const hollow: Spot[] = [[-0.23, 0.36], [-0.21, 0.09], [-0.12, -0.02], [0.12, -0.02], [0.21, 0.09], [0.23, 0.36]]
  return model([
    ...pair((side) => wheel(side * 0.3, 0.09, -0.27, 0.09, 0.08)).flat(),
    part(panel(chamfered(0.48, 0.34, 0, -0.23), 0.08, 0.2), player),
    part(panel(chamfered(0.3, 0.2, 0, -0.27), 0.2, 0.3, 0.05), playerDeep),
    part(rim(scoop, hollow, 0.08, 0.2), playerDeep),
    part(panel(hollow, 0.08, 0.11, 0), ink),
    ...swirled(0.19, [0, 0.27, 0.16], { spin: true, joint: [0, 0.27, 0.16], turn: [1, 0, 0], rate: 0.5 }),
    ...key(0, 0.42, -0.3, 0.3, 0.068),
  ])
}

// A long torch on wheels: ribbed grip, and a wide head with its lens tipped up to the sky.
function torch(): Model {
  const tube = (from: number, to: number, width: number, color: number, wider = width) =>
    part(loft(6, [
      { at: [0, 0.17, from], width, height: width },
      { at: [0, 0.17, to], width: wider, height: wider },
    ]), color)
  return model([
    ...pair((side) => [...wheel(side * 0.13, 0.06, 0.04, 0.06), ...wheel(side * 0.13, 0.06, -0.24, 0.06)]).flat(),
    tube(-0.36, -0.29, 0.15, brass, 0.2),
    tube(-0.29, 0.11, 0.18, player),
    ...[0, 1, 2].map((i) => tube(-0.23 + i * 0.12, -0.19 + i * 0.12, 0.215, ink)),
    tube(0.11, 0.21, 0.2, playerDeep, 0.36),
    tube(0.21, 0.31, 0.36, playerDeep),
    part(panel(round(0.17), -0.012, 0.02, 0.015).rotateX(0.55).translate(0, 0.27, 0.31), brass),
    part(panel(round(0.13), -0.006, 0.014, 0.008).rotateX(0.55).translate(0, 0.295, 0.315), cream),
    part(panel(chamfered(0.07, 0.11, 0, -0.01), 0.26, 0.3), cream),
    ...key(0, 0.36, -0.21, 0.26, 0.058),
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

// A low wide body with two great claw arms, their jaws opening and closing.
function grabber(): Model {
  const arm = (side: -1 | 1) => {
    const jaw = (inward: -1 | 1) => {
      const x = (across: number) => side * (0.25 - inward * across)
      return part(
        panel([[x(0.015), 0.04], [x(0.1), 0.09], [x(0.115), 0.19], [x(0.02), 0.29], [x(0.06), 0.18], [x(0.045), 0.11]],
          0.18, 0.25, 0),
        inward > 0 ? cream : bone,
        { joint: [x(0.015), 0.2, 0.05], turn: [0, side * inward * 0.3, 0], rate: 1.1, phase: 0.5 },
      )
    }
    return [
      part(panel([[side * 0.1, -0.09], [side * 0.3, -0.04], [side * 0.3, 0.05], [side * 0.2, 0.05], [side * 0.1, 0]],
        0.13, 0.23, 0), playerDeep),
      part(panel(round(0.072, 7, side * 0.25, 0.035), 0.16, 0.28, 0.035), player),
      jaw(1),
      jaw(-1),
    ]
  }
  return model([
    ...pair((side) => wheel(side * 0.18, 0.065, -0.13, 0.065, 0.07)).flat(),
    part(panel(chamfered(0.32, 0.26, 0, -0.07), 0.07, 0.2, 0.04), player),
    part(panel(round(0.09, 8, 0, -0.04), 0.2, 0.29, 0.05), playerPale),
    part(panel(round(0.035, 6, 0, -0.01), 0.29, 0.31, 0), ink),
    ...pair(arm).flat(),
    ...key(0, 0.33, -0.2, 0.2, 0.055),
  ])
}

// A narrow launcher cart that throws a fat yo-yo out ahead of it on its string. The yo-yo leans, so its face shows.
function yoyo(): Model {
  const lean = 0.75
  const throwing: Motion = { slide: [0, 0, 0.09], rate: 0.8 }
  const spinning: Motion = {
    ...throwing, spin: true, joint: [0, 0.23, 0.19], turn: [Math.cos(lean), Math.sin(lean), 0],
  }
  // Built with its axle upright, then tipped over towards the side.
  const tipped = (geometry: BufferGeometry) => geometry.rotateZ(lean - Math.PI / 2).translate(0, 0.23, 0.19)
  const disc = (from: number, to: number, color: number, radius = 0.17) =>
    part(tipped(panel(round(radius, 8), from, to, 0.025)), color, spinning)
  return model([
    ...pair((side) => [...wheel(side * 0.11, 0.055, -0.16, 0.055, 0.05), ...wheel(side * 0.11, 0.055, -0.33, 0.055, 0.05)])
      .flat(),
    part(panel(chamfered(0.17, 0.28, 0, -0.25), 0.05, 0.16), playerDeep),
    part(panel(chamfered(0.045, 0.3, 0, -0.08, 0), 0.19, 0.23, 0), brass, throwing),
    disc(-0.085, -0.03, playerDeep),
    disc(-0.03, 0.025, cream, 0.075),
    disc(0.025, 0.09, player),
    part(tipped(rim(round(0.12, 10), round(0.085, 10), 0.09, 0.098)), cream, spinning),
    part(tipped(panel(round(0.032, 6), 0.09, 0.11, 0)), brass, spinning),
    part(tipped(panel(round(0.022, 5, 0.053, 0), 0.09, 0.1, 0)), cream, spinning),
    part(rim(round(0.055, 6, 0, -0.41), round(0.028, 6, 0, -0.41), 0.14, 0.17), cream),
    ...key(0, 0.3, -0.25, 0.16, 0.055),
  ])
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
      part(cloth(panel(chamfered(width * 1.08, 0.018, 0, -0.08, 0), 0, 0.022, 0)), brass, billow),
      part(panel(chamfered(0.026, 0.026, 0, z, 0), 0.17, 0.4, 0), brass),
    ]
  }
  return model([
    part(panel(hull, 0.02, 0.16, 0.02), playerDeep),
    part(rim(hull, deck, 0.16, 0.2), playerPale),
    part(panel(deck, 0.14, 0.17, 0), playerDeep),
    ...pair((side) => [-0.17, 0.05].map((z) =>
      part(panel(chamfered(0.1, 0.05, side * 0.215, z, 0), 0.13, 0.18, 0), ink))).flat(),
    part(panel(chamfered(0.026, 0.15, 0, 0.43, 0), 0.16, 0.19, 0), brass),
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
    part(panel(round(0.022, 5, 0, -0.07), 0.4, 0.49, 0), brass),
    part(panel(chamfered(0.05, 0.09, 0, -0.045, 0), 0.47, 0.5, 0), brass),
    ...[0.19, 0.28].map((z) => part(panel(round(0.033, 6, 0, z), 0.28, 0.315, 0), cream)),
    part(panel(chamfered(0.28, 0.045, 0, -0.42, 0), 0.14, 0.18, 0), brass, blades),
    part(panel(chamfered(0.045, 0.045, 0, -0.42, 0), 0.02, 0.3, 0), brass, blades),
    ...key(0, 0.38, -0.22, 0.24, 0.058),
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
      part(stick(panel(chamfered(0.026, 0.2, 0, 0.08, 0), 0.35, 0.37, 0.006)), brass, beat),
      part(stick(panel(round(0.035, 6, 0, 0.19), 0.34, 0.39, 0.02)), cream, beat),
    ]
  }
  return model([
    ...pair((side) => foot(side, 0.09, -0.27, ink, 0.1, 0.15)),
    part(panel(round(radius, 10, 0, z), 0.07, 0.25, 0), playerDeep),
    part(rim(round(radius, 10, 0, z), round(radius * 0.8, 10, 0, z), 0.25, 0.29), brass),
    part(panel(round(radius * 0.8, 10, 0, z), 0.25, 0.27, 0), cream),
    ...ropes,
    part(panel(chamfered(0.3, 0.17, 0, -0.19), 0.08, 0.34, 0.05), player),
    part(panel(round(0.105, 6, 0, -0.2), 0.34, 0.42, 0.03), cream),
    part(panel(round(0.095, 6, 0, -0.215), 0.42, 0.55, 0.03), playerPale),
    sphere(0.04, [0, 0.58, -0.215], brass),
    ...pair(arm).flat(),
    ...key(0, 0.36, -0.37, 0.2, 0.055),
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
    part(loft(6, [body(0.14, 0.2), body(0.21, 0.17)]), brass),
    part(loft(6, [body(0.21, 0.07), body(0.27, 0)]), cream),
    ...wing(0.13, 0.86, 0.1, playerDeep, cream),
    ...wing(-0.03, 0.92, 0.29, playerPale, player),
    ...pair((side) => part(panel(chamfered(0.028, 0.06, side * 0.24, 0.05, 0), 0.13, 0.29, 0), ink)),
    part(panel(chamfered(0.36, 0.11, 0, -0.3, 0.04), 0.18, 0.21, 0.012), player),
    part(panel(chamfered(0.035, 0.11, 0, -0.32, 0.01), 0.21, 0.31, 0.012), cream),
    part(panel(chamfered(0.27, 0.04, 0, 0.245, 0.012), 0.16, 0.2, 0.01), ink, blades),
    part(panel(chamfered(0.04, 0.04, 0, 0.245, 0.012), 0.045, 0.315, 0.008), ink, blades),
    ...key(0, 0.36, -0.15, 0.2, 0.06),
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
      part(loft(4, [ring(from - 0.13, 0), ring(from - 0.03, width * 0.55)]), brass, flicker),
    ]
  }
  return model([
    ...booster(0, -0.27, 0.42, 0.19, playerPale),
    ...pair((side) => booster(side * 0.17, -0.3, 0.21, 0.14, player)).flat(),
    ...pair((side) => part(
      panel([[side * 0.2, -0.02], [side * 0.38, -0.27], [side * 0.38, -0.36], [side * 0.2, -0.27]], 0.13, 0.18, 0.012),
      playerDeep)),
    part(panel(round(0.055, 8, 0, 0.13), 0.23, 0.265, 0.012), brass),
    part(panel(round(0.035, 8, 0, 0.13), 0.26, 0.275, 0.006), ink),
    ...pair((side) => part(panel(chamfered(0.07, 0.05, side * 0.17, 0, 0), 0.2, 0.235, 0.006), cream)),
    ...key(0, 0.37, -0.15, 0.24),
  ], 'fly', 0.14)
}

export const characterModels: Record<CharacterKind, () => Model> = {
  robot, top, globe, alarm, dealer, knight, marbler, torch, magnet, grabber, yoyo, galleon, submarine, drummer,
  biplane, starship,
}
