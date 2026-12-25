import type { Triple } from '../rig.ts'
import { assemble, gem, loft, pair, part, plate } from '../shape.ts'
import type { Model } from './model.ts'
import { post, rod, spin, tones } from './tin.ts'
import { chamfered, panel, round, type Spot } from './toy-parts.ts'

// Everything that flies.

const sheet = (outline: Spot[], y: number, thickness: number) => plate(outline, thickness).translate(0, y, 0)

/** A folded sheet: a sharp arrow with its wing edges turned up and pale creases. */
export function paperplane(): Model {
  const { main, shade, pale, cream } = tones('paperplane')
  const flutter = (side: -1 | 1) => ({ turn: [0, 0, side * 0.16] as Triple, rate: 1.2 })
  // Each wing rises from the fold to its turned edge
  const wing = (outline: Spot[], above: number) => {
    const shape = plate(outline, 0.012)
    const at = shape.getAttribute('position')
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + above + Math.abs(at.getX(i)) * 0.36)
    return shape
  }
  return {
    gait: 'fly',
    altitude: 0.34,
    geometry: assemble([
      ...pair((side) => [
        part(wing([[0, 0.3], [side * 0.31, -0.21], [side * 0.035, -0.17]], 0), main, flutter(side)),
        part(wing([[0, 0.3], [side * 0.19, -0.21], [side * 0.11, -0.17]], 0.008), pale, flutter(side)),
        // The turned-up tips
        part(wing([[side * 0.24, -0.08], [side * 0.31, -0.21], [side * 0.25, -0.2]], 0.01), cream, flutter(side)),
      ]).flat(),
      part(loft(3, [
        { at: [0, -0.04, -0.19], width: 0.05, height: 0.1 },
        { at: [0, 0, 0.31], width: 0, height: 0 },
      ]), shade),
    ]),
  }
}

/** A tubby monoplane with swept, round-tipped wings and a big nose propeller, rocking as it goes. */
export function stuntplane(): Model {
  const { main, shade, pale, cream, ink } = tones('stuntplane')
  const rock = { joint: [0, 0.05, 0] as Triple, turn: [0, 0, 0.45] as Triple, rate: 0.9 }
  const prop = spin([0, 0.05, 0.23], [0, 0, 1], 2.5)
  return {
    gait: 'fly',
    altitude: 0.38,
    geometry: assemble([
      part(loft(8, [
        { at: [0, 0.06, -0.22], width: 0.04, height: 0.05 },
        { at: [0, 0.05, -0.04], width: 0.12, height: 0.12 },
        { at: [0, 0.05, 0.12], width: 0.16, height: 0.15 },
        { at: [0, 0.05, 0.2], width: 0.11, height: 0.11 },
      ]), main, rock),
      ...pair((side) => [
        part(sheet([[side * 0.04, 0.13], [side * 0.27, -0.02], [side * 0.31, -0.08], [side * 0.27, -0.12],
          [side * 0.04, -0.02]], 0.045, 0.03), main, rock),
        part(sheet([[side * 0.2, 0.02], [side * 0.27, -0.025], [side * 0.29, -0.11], [side * 0.21, -0.095]], 0.052,
          0.03),
          cream, rock),
        part(sheet([[0, -0.15], [side * 0.14, -0.22], [side * 0.12, -0.26], [0, -0.23]], 0.07, 0.03), shade, rock),
      ]).flat(),
      part(loft(3, [
        { at: [0, 0.13, -0.24], width: 0.025, height: 0.13 },
        { at: [0, 0.09, -0.13], width: 0.02, height: 0.04 },
      ]), cream, rock),
      part(post(7, [[0.09, 0.08, 0.11], [0.14, 0.06, 0.08], [0.16, 0.025]], 0, 0.02), pale, rock),
      part(rod([0, 0.05, 0.2], [0, 0.05, 0.25], 0.04, 0.012, 6), cream, rock),
      part(rod([0, -0.08, 0.23], [0, 0.18, 0.23], 0.016, 0.016, 4), ink, prop),
    ]),
  }
}

/** A knob on a stem under three broad paddles that whirl. */
export function whirligig(): Model {
  const { main, shade, pale, cream, ink } = tones('whirligig')
  const whirl = spin([0, 0, 0], [0, 1, 0], 1.3)
  const blade = (outline: Spot[], y: number, yaw: number, color: number) =>
    part(plate(outline, 0.02).rotateY(yaw).translate(0, y, 0), color, whirl)
  return {
    gait: 'fly',
    altitude: 0.36,
    geometry: assemble([
      part(post(8, [[-0.07, 0.03], [0, 0.13], [0.06, 0.1], [0.08, 0.04]]), shade),
      part(rod([0, -0.02, -0.04], [0, -0.04, -0.17], 0.018), ink),
      part(sheet([[0, -0.13], [0.06, -0.2], [-0.06, -0.2]], -0.04, 0.015), cream),
      part(rod([0, 0.07, 0], [0, 0.11, 0], 0.015), ink),
      ...[0, 1, 2].flatMap((i) => {
        const yaw = (i / 3) * Math.PI * 2
        return [
          blade([[-0.015, 0.02], [-0.07, 0.14], [0.02, 0.2], [0.06, 0.13], [0.015, 0.02]], 0.11, yaw, main),
          blade([[-0.045, 0.13], [0.015, 0.175], [0.04, 0.135]], 0.124, yaw, i ? pale : cream),
        ]
      }),
      part(gem(0.035).translate(0, 0.13, 0), cream),
    ]),
  }
}

/** Four folded paper sails turning on a stick. */
export function pinwheel(): Model {
  const { main, shade, pale, cream, ink } = tones('pinwheel')
  const whirl = spin([0, 0, 0], [0, 1, 0], 0.8)
  return {
    gait: 'fly',
    altitude: 0.34,
    geometry: assemble([
      ...[0, 1, 2, 3].flatMap((i) => {
        const sail = (outline: Spot[], y: number, color: number) =>
          part(plate(outline, 0.012).rotateY((i / 4) * Math.PI * 2).translate(0, y, 0), color, whirl)
        // The fold comes back over the flat half of the sail, a hooked shape no other toy has
        return [
          sail([[0, 0], [0.05, 0.25], [0.22, 0.22]], 0, main),
          sail([[0, 0], [0.2, 0.2], [0.17, 0.05]], 0.035, pale),
        ]
      }),
      part(gem(0.045).translate(0, 0.055, 0), cream, whirl),
      part(rod([0, -0.03, 0], [0, -0.09, -0.32], 0.014), ink),
      part(rod([0, -0.04, 0], [0, 0.04, 0], 0.012), shade),
    ]),
  }
}

/** A diamond of two colours on crossed spars, trailing a string of bows. */
export function kite(): Model {
  const { main, shade, pale, cream, ink } = tones('kite')
  const quarter = (x: number, z: number, color: number) => part(plate([[0, 0.03], [0, z], [x, 0.03]], 0.02), color)
  const tail = [0, 1, 2].flatMap((i) => {
    const z = -0.31 - i * 0.12
    const sway = { slide: [0.04 + i * 0.02, 0, 0] as Triple, phase: -i * 0.18, rate: 0.9 }
    return [
      part(rod([0, 0, z + 0.12], [0, 0, z], 0.008, 0.008, 3), ink, sway),
      ...pair((side) => part(plate([[0, z], [side * 0.09, z + 0.06], [side * 0.09, z - 0.05]], 0.02),
        i === 1 ? cream : pale, sway)),
    ]
  })
  return {
    gait: 'fly',
    altitude: 0.42,
    geometry: assemble([
      quarter(0.23, 0.23, main), quarter(-0.23, 0.23, pale), quarter(0.23, -0.22, pale), quarter(-0.23, -0.22, main),
      part(rod([0, 0.016, 0.22], [0, 0.016, -0.22], 0.007, 0.007, 3), ink),
      part(rod([-0.22, 0.016, 0.03], [0.22, 0.016, 0.03], 0.007, 0.007, 3), ink),
      part(panel(round(0.035, 4, 0, 0.03), 0.01, 0.035, 0), shade),
      part(gem(0.022).translate(0, 0.045, 0.03), cream),
      ...tail,
    ]),
  }
}

/** A round cabin, a long tail boom with its own rotor, skids and two long blades going round. */
export function helicopter(): Model {
  const { main, shade, pale, cream, ink } = tones('helicopter')
  const rotor = spin([0, 0, 0.08], [0, 1, 0], 1.1)
  const tailRotor = spin([0.055, 0.12, -0.42], [1, 0, 0], 3)
  return {
    gait: 'fly',
    altitude: 0.42,
    geometry: assemble([
      part(loft(8, [
        { at: [0, 0.09, -0.08], width: 0.14, height: 0.13 },
        { at: [0, 0.07, 0.08], width: 0.3, height: 0.24 },
        { at: [0, 0.05, 0.23], width: 0.24, height: 0.18 },
        { at: [0, 0.03, 0.32], width: 0.08, height: 0.07 },
      ]), main),
      part(loft(8, [
        { at: [0, 0.13, 0.13], width: 0.17, height: 0.1 },
        { at: [0, 0.11, 0.24], width: 0.2, height: 0.1 },
        { at: [0, 0.06, 0.32], width: 0.09, height: 0.06 },
      ]), pale),
      part(rod([0, 0.11, -0.05], [0, 0.13, -0.43], 0.05, 0.025, 6), shade),
      part(panel(chamfered(0.22, 0.07, 0, -0.34, 0.025), 0.11, 0.135, 0), main),
      part(loft(3, [
        { at: [0, 0.18, -0.46], width: 0.025, height: 0.13 },
        { at: [0, 0.13, -0.37], width: 0.02, height: 0.04 },
      ]), main),
      part(rod([0.055, 0.04, -0.42], [0.055, 0.2, -0.42], 0.014, 0.014, 4), cream, tailRotor),
      part(rod([0, 0.18, 0.08], [0, 0.25, 0.08], 0.02), ink),
      ...pair((side) => [
        part(rod([side * 0.14, -0.1, -0.08], [side * 0.14, -0.1, 0.24], 0.018), ink),
        part(rod([side * 0.08, 0, 0.08], [side * 0.14, -0.1, 0.08], 0.014), ink),
        part(panel(chamfered(0.36, 0.05, side * 0.19, 0.08, 0.015), 0.25, 0.262, 0), ink, rotor),
        part(panel(chamfered(0.07, 0.052, side * 0.34, 0.08, 0.015), 0.255, 0.268, 0), cream, rotor),
      ]).flat(),
      part(gem(0.035).translate(0, 0.27, 0.08), cream),
    ]),
  }
}
