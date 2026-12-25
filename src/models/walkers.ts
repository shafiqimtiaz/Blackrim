import { BufferGeometry, Float32BufferAttribute } from 'three'
import { palette } from '../palette.ts'
import type { Motion, Triple } from '../rig.ts'
import { assemble, gem, loft, pair, part, plate } from '../shape.ts'
import type { Model } from './model.ts'
import { post, rivet, rod, spin, tones } from './tin.ts'
import { type Spot, chamfered, panel, rim, round } from './toy-parts.ts'

// Toys that march, hop, roll, float or are pulled along.

/** A tin soldier: a tall dark hat, wide shoulders, crossed straps on his coat and a rifle held across. */
export function soldier(): Model {
  const { main, shade, cream, ink } = tones('soldier')
  const march = (joint: Triple, reach: number): Motion => ({ joint, turn: [reach, 0, 0], rate: 1.5 })
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      ...pair((side) => {
        const hip = march([side * 0.07, 0.17, -0.03], side * 0.85)
        return [
          part(rod([side * 0.07, 0.17, -0.03], [side * 0.075, 0.05, -0.02], 0.035, 0.03, 4), shade, hip),
          part(panel(chamfered(0.09, 0.14, side * 0.075, 0.02, 0.03), 0, 0.06, 0), ink, hip),
          // An arm bent forward to the rifle
          part(rod([side * 0.18, 0.3, -0.02], [side * 0.23, 0.23, 0.07], 0.045, 0.038, 4), main),
          part(rod([side * 0.23, 0.23, 0.07], [side * 0.15, 0.24, 0.17], 0.038, 0.03, 4), main),
          part(gem(0.04).translate(side * 0.14, 0.245, 0.18), cream),
          part(panel(chamfered(0.09, 0.1, side * 0.17, -0.03, 0), 0.31, 0.345), cream),
          // A strap from this shoulder to the other hip, lying on the sloping chest
          part(rod([side * 0.13, 0.345, 0.0], [-side * 0.09, 0.24, 0.15], 0.022, 0.022, 3), cream),
        ]
      }).flat(),
      part(post(6, [[0.13, 0.2, 0.2], [0.24, 0.3, 0.26], [0.33, 0.38, 0.14]], 0, 0.02), main),
      part(post(8, [[0.32, 0.14], [0.4, 0.15]], 0, -0.04), cream),
      // The hat stands well above the coat, narrower than the shoulders
      part(post(8, [[0.39, 0.19], [0.41, 0.19]], 0, -0.04), ink),
      part(post(8, [[0.41, 0.15], [0.64, 0.17]], 0, -0.04), ink),
      part(gem(0.04).translate(0, 0.53, 0.05), palette.brass),
      part(gem(0.04).translate(0, 0.67, -0.04), main),
      part(rod([-0.21, 0.22, 0.2], [0.06, 0.25, 0.19], 0.028, 0.02, 4), palette.bone),
      part(rod([0.06, 0.25, 0.19], [0.27, 0.27, 0.18], 0.012, 0.012, 3), ink),
    ]),
  }
}

/** A fat coil spring leaning back on two big feet, with a starred cap on top. */
export function hopper(): Model {
  const { main, shade, cream } = tones('hopper')
  // The higher up the spring, the further it squashes
  const squash = (share: number): Motion => ({ slide: [0, 0.08 * share, 0], phase: 0.25, rate: 1.4 })
  const [turns, steps] = [4, 7]
  // The wire climbs and leans back, so from above every turn of it shows in front of the one behind
  const at = (i: number): Triple => {
    const share = i / (turns * steps)
    const angle = (i / steps) * Math.PI * 2
    const [x, up] = [Math.sin(angle) * 0.14, Math.cos(angle) * 0.11]
    return [x, 0.09 + share * 0.2 + up * 0.35, 0.1 - share * 0.22 + up]
  }
  const star = Array.from({ length: 10 }, (_, i): Spot => {
    const [angle, radius] = [(i / 10) * Math.PI * 2, i % 2 ? 0.04 : 0.105]
    return [Math.sin(angle) * radius, -0.14 + Math.cos(angle) * radius]
  })
  return {
    gait: 'hop',
    altitude: 0,
    geometry: assemble([
      ...pair((side) => part(panel(round(0.075, 6, side * 0.1, 0.16, 0.11), 0, 0.06, 0), shade)),
      ...Array.from({ length: turns * steps }, (_, i) =>
        part(rod(at(i), at(i + 1), 0.022, 0.022, 3), palette.stone, squash(i / (turns * steps)))),
      part(panel(round(0.14, 8, 0, -0.14), 0.33, 0.38, 0.02), main, squash(1)),
      part(plate(star, 0.02).translate(0, 0.392, 0), cream, squash(1)),
    ]),
  }
}

/** A glass ball with a swirl through it. It rolls about its own middle. */
export function marble(): Model {
  const { main, shade, cream } = tones('marble')
  const radius = 0.15
  const bands = [main, main, cream, main, main, shade, main, main, cream, main, main, shade]
  const rows = 8
  const corner = (column: number, row: number): Triple => {
    const down = (row / rows) * Math.PI
    const around = ((column + row * 0.7) / bands.length) * Math.PI * 2
    const out = Math.sin(down) * radius
    return [out * Math.cos(around), Math.cos(down) * radius, out * Math.sin(around)]
  }
  return {
    gait: 'roll',
    altitude: radius,
    geometry: assemble(bands.map((color, column) => {
      const corners = Array.from({ length: rows }, (_, row) => {
        const [a, b] = [corner(column, row), corner(column + 1, row)]
        const [c, d] = [corner(column, row + 1), corner(column + 1, row + 1)]
        return [...(row > 0 ? [a, b, c] : []), ...(row < rows - 1 ? [b, d, c] : [])].flat()
      }).flat()
      return part(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3)), color)
    })),
  }
}

/** A toy engine and two wagons on a string, each swinging a beat behind the one in front. */
export function pulltrain(): Model {
  const { main, shade, pale, cream, ink } = tones('pulltrain')
  const car = (z: number, phase: number) => {
    const motion: Motion = { joint: [0, 0, z], turn: [0, 0.35, 0], slide: [0.07, 0, 0], phase, rate: 0.9 }
    const wheels = [z - 0.06, z + 0.06].map((at) =>
      part(rod([-0.15, 0.05, at], [0.15, 0.05, at], 0.05, 0.05, 5), ink, motion))
    return { z, motion, wheels }
  }
  const engine = car(0.24, 0)
  const wagons = [{ ...car(-0.07, 0.8), load: cream }, { ...car(-0.34, 0.6), load: pale }]
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      ...engine.wheels,
      part(panel(chamfered(0.24, 0.3, 0, 0.24, 0), 0.07, 0.11, 0), shade, engine.motion),
      part(rod([0, 0.17, 0.19], [0, 0.17, 0.39], 0.08, 0.08, 6), main, engine.motion),
      part(panel(chamfered(0.22, 0.12, 0, 0.15, 0.04), 0.1, 0.3, 0.03), main, engine.motion),
      part(panel(chamfered(0.25, 0.14, 0, 0.14, 0), 0.3, 0.33, 0), pale, engine.motion),
      part(post(6, [[0.22, 0.06], [0.33, 0.07], [0.35, 0.11], [0.38, 0.11]], 0, 0.33), ink, engine.motion),
      ...wagons.flatMap(({ motion, wheels, z, load }) => [
        ...wheels,
        part(panel(chamfered(0.24, 0.21, 0, z, 0.04), 0.07, 0.18, 0.02), main, motion),
        part(panel(chamfered(0.17, 0.14, 0, z, 0), 0.18, 0.185, 0), shade, motion),
        part(panel(round(0.065, 6, 0, z), 0.18, 0.27, 0.035), load, motion),
        part(panel(chamfered(0.022, 0.08, 0, z + 0.13, 0), 0.1, 0.12, 0), ink, motion),
      ]),
    ]),
  }
}

/** A pointed launch with a windscreen, an outboard motor and a wake spreading behind. */
export function speedboat(): Model {
  const { main, shade, pale, cream, ink } = tones('speedboat')
  const hull = (width: number, bow: number, stern: number): Spot[] => [
    [0, bow], [width * 0.36, bow - 0.17], [width / 2, 0.02], [width * 0.45, stern],
    [-width * 0.45, stern], [-width / 2, 0.02], [-width * 0.36, bow - 0.17],
  ]
  return {
    gait: 'swim',
    altitude: 0,
    geometry: assemble([
      part(panel(hull(0.36, 0.43, -0.3), 0.02, 0.13, 0), shade),
      part(panel(hull(0.42, 0.46, -0.31), 0.12, 0.17, 0.02), cream),
      part(panel(hull(0.34, 0.4, -0.28), 0.17, 0.21, 0.03), main),
      part(panel([[-0.025, 0.02], [0.025, 0.02], [0.008, 0.36], [-0.008, 0.36]], 0.2, 0.222, 0), cream),
      part(panel(chamfered(0.2, 0.2, 0, -0.1, 0.05), 0.21, 0.225, 0), ink),
      part(panel([[-0.13, -0.03], [-0.07, 0.04], [0.07, 0.04], [0.13, -0.03], [0.09, -0.02], [-0.09, -0.02]], 0.21,
        0.3, 0), pale),
      part(panel(chamfered(0.13, 0.07, 0, -0.14, 0.02), 0.22, 0.26, 0.015), main),
      part(panel(chamfered(0.13, 0.11, 0, -0.34, 0.04), 0.1, 0.26, 0.04), ink),
      part(rivet(0, 0.27, -0.34, 0.03), cream),
      ...pair((side) => [0, 1].map((i) => part(
        plate([[side * 0.15, -0.2 - i * 0.14], [side * (0.37 + i * 0.05), -0.45 - i * 0.15],
          [side * 0.15, -0.31 - i * 0.14]], 0.025).translate(0, 0.02, 0),
        i ? palette.ice : cream,
        { slide: [side * 0.05, 0, -0.03], phase: i * 0.3, rate: 2.4 },
      ))).flat(),
    ]),
  }
}

/** An open box with a brass pin drum turning inside, a flared horn in front and its lid standing behind. */
export function musicbox(): Model {
  const { main, shade, cream, ink } = tones('musicbox')
  const roll = spin([0, 0.19, -0.03], [1, 0, 0], 0.7)
  const blow: Motion = { joint: [0, 0.2, 0.12], turn: [0.22, 0, 0], rate: 1.6 }
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(panel(chamfered(0.42, 0.34, 0, -0.03, 0.07), 0.04, 0.12, 0), shade),
      part(panel(chamfered(0.36, 0.06, 0, 0.11, 0.02), 0.1, 0.24, 0.015), main),
      part(panel(chamfered(0.36, 0.06, 0, -0.17, 0.02), 0.1, 0.24, 0.015), main),
      part(rod([-0.14, 0.19, -0.03], [0.14, 0.19, -0.03], 0.085, 0.085, 8), palette.brass, roll),
      ...[0, 1, 2, 3, 4, 5].map((i) => {
        const angle = (i / 6) * Math.PI * 2
        const [y, z] = [0.19 + Math.cos(angle) * 0.09, -0.03 + Math.sin(angle) * 0.09]
        return part(rivet(-0.1 + ((i * 3) % 5) * 0.05, y, z, 0.022), cream, roll)
      }),
      part(panel(chamfered(0.4, 0.2, 0, -0.1, 0.05), 0, 0.03, 0.012).rotateX(0.6).translate(0, 0.23, -0.19), main),
      part(plate([[0, -0.07], [0.1, 0], [0, 0.07], [-0.1, 0]], 0.03).rotateX(0.6).translate(0, 0.33, -0.275), cream),
      part(loft(8, [
        { at: [0, 0.2, 0.12], width: 0.05, height: 0.05 },
        { at: [0, 0.25, 0.22], width: 0.09, height: 0.09 },
        { at: [0, 0.29, 0.28], width: 0.23, height: 0.2 },
      ]), main, blow),
      part(loft(8, [
        { at: [0, 0.29, 0.278], width: 0.17, height: 0.15 },
        { at: [0, 0.293, 0.284], width: 0, height: 0 },
      ]), cream, blow),
      ...pair((side) => [
        part(panel(chamfered(0.06, 0.34, side * 0.18, -0.03, 0.02), 0.1, 0.24, 0.015), main),
        ...[-0.16, 0.1].map((z) => part(gem(0.045).translate(side * 0.17, 0.04, z), ink)),
      ]).flat(),
    ]),
  }
}

/** A toy cannon: a long flared barrel between two big spoked wheels, its cork out on a string. */
export function popgun(): Model {
  const { main, shade, cream, ink } = tones('popgun')
  const pop: Motion = { slide: [0, 0.01, 0.07], rate: 1.8 }
  // The wheels lean out at the top, so their spokes show from above
  const spoked = (side: -1 | 1) => {
    const [x, lean] = [side * 0.19, side * 0.95]
    const motion = spin([x, 0.14, -0.04], [Math.cos(lean), Math.sin(lean), 0], 0.8)
    const stand = (shape: BufferGeometry) => shape.rotateZ(-side * Math.PI / 2 + lean).translate(x, 0.14, -0.04)
    return [
      part(stand(rim(round(0.15, 10), round(0.105, 10), -0.025, 0.025)), ink, motion),
      ...[0, 1, 2].map((i) =>
        part(stand(panel(chamfered(0.03, 0.23, 0, 0, 0), -0.01, 0.01, 0).rotateY((i * Math.PI) / 3)), palette.bone,
          motion)),
      part(stand(gem(0.045)), cream, motion),
    ]
  }
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      part(loft(8, [
        { at: [0, 0.18, -0.17], width: 0.09, height: 0.09 },
        { at: [0, 0.19, -0.12], width: 0.17, height: 0.16 },
        { at: [0, 0.23, 0.17], width: 0.12, height: 0.12 },
        { at: [0, 0.25, 0.3], width: 0.24, height: 0.22 },
      ]), main),
      part(rod([0, 0.249, 0.298], [0, 0.25, 0.304], 0.085, 0.085, 8), ink),
      part(rod([0, 0.21, -0.05], [0, 0.214, -0.01], 0.092, 0.09, 8), cream),
      part(gem(0.045).translate(0, 0.18, -0.2), cream),
      part(rod([0, 0.1, -0.08], [0, 0.03, -0.29], 0.035, 0.028, 4), shade),
      part(rod([0, 0.25, 0.37], [0, 0.26, 0.45], 0.045, 0.065, 7), palette.bone, pop),
      part(rod([0.11, 0.27, 0.27], [0.11, 0.27, 0.39], 0.008, 0.008, 3), ink),
      part(rod([0.11, 0.27, 0.39], [0.03, 0.27, 0.43], 0.008, 0.008, 3), ink, pop),
      ...pair(spoked).flat(),
    ]),
  }
}

/** Wind-up chattering teeth: two horseshoe gums hinged at the back and gaping, five big teeth in each. */
export function chatterer(): Model {
  const { main, shade, cream } = tones('chatterer')
  // Round the horseshoe, from the hinge forward and back
  const arch: Spot[] = [[-0.14, -0.17], [-0.15, 0.08], [-0.08, 0.2], [0.08, 0.2], [0.15, 0.08], [0.14, -0.17]]
  const teeth: Spot[] = [[-0.15, 0.05], [-0.095, 0.17], [0, 0.205], [0.095, 0.17], [0.15, 0.05]]
  const jaw: Motion = { joint: [0, 0.12, -0.18], turn: [-0.25, 0, 0], rate: 2.6 }
  // The top jaw is built gaping and swings about that
  const open = (shape: BufferGeometry) => shape.translate(0, -0.12, 0.18).rotateX(-1.4).translate(0, 0.12, -0.18)
  // Teeth stand up from the bottom gum and hang from the top one
  const gum = (y: number, towards: -1 | 1, place: (shape: BufferGeometry) => BufferGeometry, motion: Motion) => [
    ...arch.slice(1).map(([x, z], i) =>
      part(place(rod([arch[i][0], y, arch[i][1]], [x, y, z], 0.04, 0.04, 5)), main, motion)),
    ...teeth.map(([x, z]) =>
      part(place(rod([x, y + towards * 0.02, z], [x * 1.18, y + towards * 0.13, z + 0.035], 0.052, 0.032, 4)), cream,
        motion)),
    part(place(plate(arch, 0.01).translate(0, y - towards * 0.02, 0)), shade, motion),
  ]
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      ...gum(0.09, 1, (shape) => shape, {}),
      ...gum(0.21, -1, open, jaw),
      part(rod([-0.17, 0.12, -0.18], [0.17, 0.12, -0.18], 0.045, 0.045, 6), shade),
      ...pair((side) => part(panel(round(0.055, 6, side * 0.19, 0.04, 0.085), 0, 0.055, 0), cream,
        { slide: [0, 0, side * 0.07], rate: 1.6 })),
    ]),
  }
}

/** A gold strongbox walking on little feet, a big coin going in and out of the slot in its lid. */
export function moneybox(): Model {
  const { main, shade, pale, cream, ink } = tones('moneybox')
  const drop: Motion = { slide: [0, 0.05, 0], rate: 1.5 }
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      ...pair((side) => [-0.12, 0.12].map((z) => part(
        panel(round(0.055, 6, side * 0.14, z + 0.02, 0.065), 0, 0.07, 0.02), ink,
        { slide: [0, 0, 0.05], phase: (side > 0) === (z > 0) ? 0 : 0.5, rate: 2 },
      ))).flat(),
      part(panel(chamfered(0.4, 0.42, 0, 0, 0.08), 0.06, 0.27, 0), main),
      part(panel(chamfered(0.43, 0.45, 0, 0, 0.09), 0.25, 0.36, 0.06), shade),
      part(panel(chamfered(0.31, 0.33, 0, 0, 0.06), 0.34, 0.375, 0.02), main),
      part(panel(chamfered(0.23, 0.07, 0, 0, 0.02), 0.375, 0.382, 0), ink),
      part(rod([0, 0.43, -0.012], [0, 0.43, 0.012], 0.095, 0.095, 10), pale, drop),
      part(rod([0, 0.43, -0.018], [0, 0.43, 0.018], 0.045, 0.045, 6), cream, drop),
      part(panel(chamfered(0.1, 0.03, 0, 0.215, 0.008), 0.13, 0.24, 0.008), cream),
      part(rivet(0, 0.18, 0.235, 0.022), ink),
      ...pair((side) => [-0.13, 0.13].map((z) => part(rivet(side * 0.15, 0.365, z, 0.026), cream))).flat(),
    ]),
  }
}

/** A wrapped present with a huge bow, walking off on two thin legs. */
export function parcel(): Model {
  const { main, shade, pale, cream, ink } = tones('parcel')
  return {
    gait: 'walk',
    altitude: 0,
    geometry: assemble([
      ...pair((side) => {
        const stride: Motion = { joint: [side * 0.09, 0.16, 0], turn: [side * 0.8, 0, 0], rate: 1.8 }
        return [
          part(rod([side * 0.09, 0.16, 0], [side * 0.1, 0.04, 0.02], 0.022), ink, stride),
          part(panel(round(0.05, 8, side * 0.1, 0.06, 0.08), 0, 0.06), shade, stride),
          // A loop of the bow and the ribbon end under it
          part(loft(6, [
            { at: [0, 0.43, side * 0.02], width: 0.05, height: 0.04 },
            { at: [0, 0.5, side * 0.13], width: 0.18, height: 0.09 },
            { at: [0, 0.46, side * 0.22], width: 0.08, height: 0.05 },
          ]).rotateY(Math.PI / 2), cream, { joint: [0, 0.43, 0], turn: [0, 0.3, side * 0.18], rate: 1.6 }),
          part(plate([[0, 0.02], [side * 0.11, 0.19], [side * 0.04, 0.21]], 0.02).translate(0, 0.43, 0), cream),
        ]
      }).flat(),
      part(panel(chamfered(0.36, 0.46, 0, 0, 0.05), 0.12, 0.34, 0), main),
      part(panel(chamfered(0.4, 0.5, 0, 0, 0.06), 0.32, 0.41), main),
      part(panel(chamfered(0.075, 0.505, 0, 0, 0.012), 0.34, 0.418, 0.012), pale),
      part(panel(chamfered(0.405, 0.075, 0, 0, 0.012), 0.34, 0.421, 0.012), pale),
      part(gem(0.055).translate(0, 0.45, 0), pale),
      part(panel(chamfered(0.09, 0.12, 0.1, -0.13, 0.03), 0.41, 0.425, 0), shade),
    ]),
  }
}
