import { palette } from '../palette.ts'
import type { Triple } from '../rig.ts'
import { assemble, gem, loft, pair, part, plate } from '../shape.ts'
import type { Model } from './model.ts'
import { post, rivet, rod, spin, tones } from './tin.ts'
import { chamfered, panel, rim, round, wheel } from './toy-parts.ts'

// Everything that rolls. Colours repeat among them, so their outlines from above must do the telling apart.

/** A torpedo on four open wheels, one stripe from nose to tail. */
export function racer(): Model {
  const { main, shade, pale, cream, ink } = tones('racer')
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(loft(8, [
        { at: [0, 0.1, -0.27], width: 0.09, height: 0.07 },
        { at: [0, 0.11, -0.13], width: 0.17, height: 0.13 },
        { at: [0, 0.11, 0.06], width: 0.14, height: 0.11 },
        { at: [0, 0.09, 0.31], width: 0.05, height: 0.05 },
      ]), main),
      part(panel([[-0.022, -0.26], [0.022, -0.26], [0.014, 0.3], [-0.014, 0.3]], 0.12, 0.182, 0), cream),
      part(panel(chamfered(0.3, 0.075, 0, 0.27, 0.025), 0.05, 0.085, 0.012), shade),
      part(panel(chamfered(0.34, 0.09, 0, -0.27, 0.025), 0.19, 0.22, 0.012), main),
      ...pair((side) => part(panel(chamfered(0.025, 0.035, side * 0.1, -0.26, 0), 0.1, 0.19, 0), ink)),
      part(post(7, [[0.14, 0.1], [0.2, 0.095], [0.235, 0.045]], 0, -0.07), pale),
      ...pair((side) => part(rod([side * 0.05, 0.1, -0.2], [side * 0.06, 0.12, -0.34], 0.022, 0.03), ink, {
        slide: [0, 0.015, 0], phase: side * 0.25, rate: 4,
      })),
      ...pair((side) => wheel(side * 0.15, 0.065, 0.15, 0.065, 0.065)).flat(),
      ...pair((side) => wheel(side * 0.155, 0.08, -0.15, 0.08, 0.075)).flat(),
    ]),
  }
}

/** Big knobbly wheels far out at the corners, a cage over a narrow body and a whip with a pennant. */
export function buggy(): Model {
  const { main, shade, pale, cream, ink } = tones('buggy')
  // Five blunt teeth round each tyre
  const teeth = Array.from({ length: 10 }, (_, i): [number, number] => {
    const [angle, radius] = [(i / 10) * Math.PI * 2, i % 2 ? 0.085 : 0.125]
    return [Math.sin(angle) * radius, Math.cos(angle) * radius]
  })
  const knobby = (x: number, z: number) => {
    const motion = spin([x, 0.11, z], [1, 0, 0], 0.8)
    const tyre = panel(teeth, -0.045, 0.045, 0).rotateZ(-Math.sign(x) * Math.PI / 2).translate(x, 0.11, z)
    return [part(tyre, ink, motion), part(panel(chamfered(0.1, 0.06, x, z, 0), 0.2, 0.235, 0), cream, motion)]
  }
  const bar = (from: Triple, to: Triple) => part(rod(from, to, 0.016, 0.016, 4), cream)
  const whip = { joint: [0.06, 0.18, -0.19] as Triple, turn: [0, 0, 0.45] as Triple, rate: 1.7 }
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(panel([[-0.075, -0.2], [0.075, -0.2], [0.09, 0.02], [0.045, 0.27], [-0.045, 0.27], [-0.09, 0.02]], 0.1,
        0.19), main),
      part(panel(chamfered(0.09, 0.14, 0, 0.14, 0.025), 0.19, 0.215, 0.015), pale),
      ...pair((side) => [
        bar([side * 0.08, 0.18, 0.05], [side * 0.07, 0.3, -0.03]),
        bar([side * 0.07, 0.3, -0.03], [side * 0.07, 0.3, -0.15]),
        bar([side * 0.07, 0.3, -0.15], [side * 0.08, 0.17, -0.2]),
        part(rod([side * 0.05, 0.12, 0.17], [side * 0.13, 0.11, 0.18], 0.02, 0.02, 4), ink),
      ]).flat(),
      bar([-0.07, 0.3, -0.03], [0.07, 0.3, -0.03]),
      bar([-0.07, 0.3, -0.15], [0.07, 0.3, -0.15]),
      part(gem(0.05).translate(0, 0.23, -0.09), shade),
      part(rod([0.06, 0.18, -0.19], [0.09, 0.4, -0.33], 0.008), ink, whip),
      part(plate([[0.09, -0.32], [0.17, -0.39], [0.09, -0.41]], 0.015).translate(0, 0.39, 0), pale, whip),
      ...knobby(-0.15, 0.18), ...knobby(0.15, 0.18), ...knobby(-0.15, -0.16), ...knobby(0.15, -0.16),
    ]),
  }
}

/** A dump truck: a small cab and a wide open bed heaped with building blocks. */
export function truck(): Model {
  const { main, shade, pale, cream, ink } = tones('truck')
  const block = (x: number, z: number, size: number, yaw: number, color: number, phase: number) =>
    part(panel(chamfered(size, size, 0, 0, 0), 0, size, size * 0.22).rotateY(yaw).translate(x, 0.23, z), color, {
      slide: [0, 0.03, 0], phase, rate: 2.2,
    })
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(panel(chamfered(0.4, 0.96, 0, 0, 0), 0.09, 0.17, 0), ink),
      part(panel(chamfered(0.5, 0.26, 0, 0.36, 0.08), 0.15, 0.36, 0.05), main),
      part(panel(chamfered(0.36, 0.11, 0, 0.39, 0), 0.36, 0.38, 0), pale),
      part(panel([[-0.25, -0.5], [0.25, -0.5], [0.3, -0.42], [0.3, 0.19], [-0.3, 0.19], [-0.3, -0.42]], 0.17, 0.24, 0),
        shade),
      ...pair((side) => part(panel(chamfered(0.07, 0.68, side * 0.275, -0.15, 0), 0.2, 0.34), main)),
      part(panel(chamfered(0.6, 0.07, 0, 0.17, 0), 0.2, 0.37), main),
      part(panel(chamfered(0.5, 0.06, 0, -0.47, 0), 0.2, 0.3, 0.02), main),
      block(-0.1, -0.03, 0.17, 0.4, cream, 0),
      block(0.11, -0.09, 0.15, -0.3, pale, 0.35),
      block(-0.06, -0.27, 0.16, -0.7, pale, 0.6),
      block(0.1, -0.31, 0.14, 0.2, cream, 0.15),
      ...pair((side) => [0.34, -0.13, -0.36].map((z) => wheel(side * 0.265, 0.1, z, 0.1, 0.09))).flat(2),
    ]),
  }
}

/** One huge pale ribbed drum in front, wider than everything behind it. */
export function steamroller(): Model {
  const { main, shade, pale, cream, ink } = tones('steamroller')
  const roll = spin([0, 0.18, 0.24], [1, 0, 0], 1 / (2 * Math.PI * 0.18))
  const rib = (i: number) => {
    const angle = (i / 6) * Math.PI * 2
    const [y, z] = [0.18 + Math.cos(angle) * 0.178, 0.24 + Math.sin(angle) * 0.178]
    return part(rod([-0.385, y, z], [0.385, y, z], 0.02, 0.02, 3), main, roll)
  }
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(rod([-0.38, 0.18, 0.24], [0.38, 0.18, 0.24], 0.175, 0.175, 8), pale, roll),
      ...[0, 1, 2, 3, 4, 5].map(rib),
      // The straight fork that holds the drum
      part(rod([-0.42, 0.2, 0.02], [0.42, 0.2, 0.02], 0.028, 0.028, 4), ink),
      ...pair((side) => [
        part(rod([side * 0.42, 0.2, 0], [side * 0.42, 0.2, 0.25], 0.028, 0.028, 4), ink),
        part(rod([side * 0.385, 0.18, 0.24], [side * 0.41, 0.18, 0.24], 0.09, 0.06, 6), shade),
        part(rod([side * 0.15, 0.3, -0.29], [side * 0.17, 0.46, -0.29], 0.025, 0.025, 4), ink),
        ...wheel(side * 0.24, 0.15, -0.3, 0.15, 0.1),
      ]).flat(),
      part(panel(chamfered(0.24, 0.5, 0, -0.19, 0.08), 0.16, 0.34, 0.05), main),
      part(panel(chamfered(0.42, 0.28, 0, -0.3, 0.09), 0.44, 0.5, 0.045), main),
      part(panel(chamfered(0.24, 0.12, 0, -0.3, 0), 0.5, 0.52, 0.02), cream),
      part(post(6, [[0.3, 0.1], [0.5, 0.09], [0.52, 0.14], [0.57, 0.14]], 0, -0.04), ink),
      part(gem(0.06).translate(0, 0.68, -0.07), cream, { slide: [0, 0.07, -0.05], rate: 1.6 }),
    ]),
  }
}

/** A curved blade wider than the machine, between two tracks: armour in front. */
export function bulldozer(): Model {
  const { main, shade, pale, cream, ink } = tones('bulldozer')
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      ...pair((side) => [
        part(panel(chamfered(0.14, 0.62, side * 0.23, -0.1, 0), 0.01, 0.17, 0.05), ink),
        ...[-0.32, -0.19, -0.06, 0.07].map((z) =>
          part(panel(chamfered(0.15, 0.04, side * 0.23, z, 0), 0.16, 0.19, 0), pale,
            { slide: [0, 0, 0.065], rate: 2.5 })),
      ]).flat(),
      part(panel(chamfered(0.3, 0.55, 0, -0.11, 0.07), 0.1, 0.27, 0.04), main),
      part(panel(chamfered(0.28, 0.27, 0, -0.25, 0.08), 0.27, 0.4, 0.035), shade),
      part(panel(chamfered(0.34, 0.32, 0, -0.26, 0.1), 0.4, 0.45, 0.035), pale),
      part(post(6, [[0.27, 0.07], [0.45, 0.06]], 0.08, 0.05), ink),
      // The blade: a middle and two wings bent forward, with a pale cutting edge
      part(panel([[-0.2, 0.26], [0.2, 0.26], [0.19, 0.35], [-0.19, 0.35]], 0.02, 0.3, 0.02), shade),
      part(panel([[-0.19, 0.33], [0.19, 0.33], [0.19, 0.39], [-0.19, 0.39]], 0.02, 0.19, 0.02), cream),
      ...pair((side) => [
        part(panel([[side * 0.19, 0.26], [side * 0.36, 0.34], [side * 0.34, 0.45], [side * 0.18, 0.35]], 0.02, 0.3,
          0.02), shade),
        part(panel([[side * 0.19, 0.33], [side * 0.34, 0.41], [side * 0.33, 0.47], [side * 0.18, 0.39]], 0.02, 0.19,
          0.02), cream),
        part(rod([side * 0.19, 0.15, 0], [side * 0.15, 0.17, 0.28], 0.03, 0.03, 4), pale),
      ]).flat(),
      ...[-0.27, 0.27].map((x) => part(rivet(x, 0.31, 0.38, 0.025), cream)),
    ]),
  }
}

/** A dodgem: a thick pale rubber ring right round, an open seat with its wheel, headlights in front. */
export function bumper(): Model {
  const { main, shade, pale, cream, ink } = tones('bumper')
  const whip = { joint: [0, 0.2, -0.24] as Triple, turn: [0.1, 0, 0.3] as Triple, rate: 1.8 }
  const steer = { joint: [0, 0.27, 0.06] as Triple, turn: [0, 0.8, 0] as Triple, rate: 1.3 }
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(rim(round(0.25, 12, 0, 0, 0.3), round(0.17, 12, 0, 0, 0.21), 0.05, 0.17), cream),
      part(panel(round(0.18, 12, 0, 0, 0.22), 0.03, 0.14, 0), main),
      // The nose with its dashboard, and the seat back behind
      part(panel([[-0.14, 0.09], [0.14, 0.09], [0.07, 0.2], [-0.07, 0.2]], 0.14, 0.24, 0.04), main),
      part(panel(chamfered(0.19, 0.12, 0, -0.09, 0.04), 0.14, 0.16, 0), shade),
      part(panel(chamfered(0.22, 0.06, 0, -0.17, 0.025), 0.14, 0.3, 0.025), shade),
      part(rim(round(0.085, 8, 0, 0.06), round(0.062, 8, 0, 0.06), 0.26, 0.285), ink, steer),
      part(panel(chamfered(0.15, 0.022, 0, 0.06, 0), 0.265, 0.285, 0), ink, steer),
      part(rod([0, 0.22, 0.09], [0, 0.27, 0.06], 0.015, 0.015, 4), ink),
      ...pair((side) => part(panel(round(0.038, 6, side * 0.11, 0.25), 0.15, 0.2, 0.01), palette.brass)),
      part(rod([0, 0.17, -0.25], [0, 0.45, -0.3], 0.01, 0.01, 4), ink, whip),
      part(plate([[0, -0.3], [0.11, -0.33], [0, -0.36]], 0.015).translate(0, 0.45, 0), pale, whip),
    ]),
  }
}

/** A huge boxing glove far out on a folding spring, pushed by a small wheeled box. */
export function puncher(): Model {
  const { main, shade, pale, cream } = tones('puncher')
  const punch = (share: number) => ({ slide: [0, 0, 0.08 * share] as Triple, rate: 1.2 })
  // Crossed rails, stretching further the nearer they are to the glove
  const spring = [0, 1, 2].flatMap((i) => {
    const [near, far] = [-0.17 + i * 0.07, -0.1 + i * 0.07]
    return pair((side) => part(rod([side * 0.07, 0.2, near], [-side * 0.07, 0.2, far], 0.016, 0.016, 4), palette.steel,
      punch((i + 0.5) / 3)))
  })
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(panel(chamfered(0.2, 0.15, 0, -0.24, 0.025), 0.07, 0.19, 0.025), shade),
      part(panel(chamfered(0.1, 0.07, 0, -0.24, 0), 0.19, 0.22, 0), pale),
      ...spring,
      part(panel(chamfered(0.26, 0.09, 0, 0.07, 0.025), 0.12, 0.27, 0.025), cream, punch(1)),
      part(loft(8, [
        { at: [0.02, 0.2, 0.1], width: 0.22, height: 0.17 },
        { at: [0.04, 0.22, 0.2], width: 0.38, height: 0.24 },
        { at: [0.04, 0.22, 0.32], width: 0.36, height: 0.23 },
        { at: [0.03, 0.2, 0.41], width: 0.18, height: 0.12 },
      ]), main, punch(1)),
      // The thumb stands clear of the mitten
      part(loft(6, [
        { at: [-0.11, 0.21, 0.11], width: 0.1, height: 0.11 },
        { at: [-0.21, 0.23, 0.23], width: 0.13, height: 0.14 },
        { at: [-0.19, 0.23, 0.38], width: 0.07, height: 0.08 },
      ]), shade, punch(1)),
      part(panel(chamfered(0.24, 0.025, 0.04, 0.19, 0), 0.32, 0.345, 0), cream, punch(1)),
      ...pair((side) => wheel(side * 0.13, 0.07, -0.24, 0.07, 0.05)).flat(),
    ]),
  }
}

/** Tracks, an eight-sided turret looking about and a long barrel. */
export function tank(): Model {
  const { main, shade, pale, cream, ink } = tones('tank')
  const look = { joint: [0, 0.27, -0.05] as Triple, turn: [0, 0.3, 0] as Triple, rate: 0.7 }
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      ...pair((side) => [
        part(panel(chamfered(0.15, 0.78, side * 0.23, 0, 0.065), 0.01, 0.17, 0.04), ink),
        ...[-0.29, -0.16, -0.03, 0.1, 0.23].map((z) =>
          part(panel(chamfered(0.155, 0.04, side * 0.23, z, 0), 0.16, 0.188, 0), shade,
            { slide: [0, 0, 0.065], rate: 2.5 })),
      ]).flat(),
      part(panel([[-0.17, -0.37], [0.17, -0.37], [0.2, -0.25], [0.2, 0.2], [0.11, 0.38], [-0.11, 0.38], [-0.2, 0.2],
        [-0.2, -0.25]], 0.1, 0.27, 0.045), main),
      part(panel(chamfered(0.22, 0.1, 0, -0.29, 0.03), 0.27, 0.29, 0.015), shade),
      part(panel(round(0.165, 8, 0, -0.05, 0.175), 0.27, 0.4, 0.06), main, look),
      part(panel(round(0.065, 8, 0, -0.09), 0.4, 0.43, 0.02), pale, look),
      part(rod([0, 0.34, 0.08], [0, 0.34, 0.43], 0.035, 0.03, 8), pale, look),
      part(rod([0, 0.34, 0.4], [0, 0.34, 0.47], 0.05, 0.05, 8), ink, look),
      ...pair((side) => part(rivet(side * 0.11, 0.39, 0.02, 0.022), cream, look)),
    ]),
  }
}
