import { type BufferGeometry, Color, Float32BufferAttribute, Mesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { palette } from '../palette.ts'
import type { Motion } from '../rig.ts'
import { part } from '../shape.ts'

export type Role = 'main' | 'shade' | 'pale' | 'ink'

/** The colours one behaviour colour is worn in. */
export function tones(color: number): Record<Role, number> {
  const mix = (towards: number, share: number) => new Color(color).lerp(new Color(towards), share).getHex()
  return { main: color, shade: mix(palette.ink, 0.4), pale: mix(palette.cream, 0.72), ink: palette.ink }
}

/**
 * Loads animals made by tools/pack-animals.ts, from public/models/. Each comes back as a maker that paints it in a
 * colour and gives every corner its limb's motion, as parts ready to be assembled.
 */
export async function loadPack(file: string) {
  const { scene } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${file}.glb`)
  return Object.fromEntries(scene.children.map((animal) => [animal.name, (color: number) => {
    const limbs: Motion[] = animal.userData.limbs
    const paint = tones(color)
    const parts: BufferGeometry[] = []
    animal.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const role: Role = node.geometry.userData.role
      const painted = part(node.geometry, paint[role])
      // One triangle can bridge two limbs, so motion is set corner by corner
      const limb = node.geometry.getAttribute('_limb')
      const corners = Array.from({ length: limb.count }, (_, i) => limbs[limb.getX(i)])
      const set = (name: string, size: number, of: (motion: Motion) => number[]) =>
        painted.setAttribute(name, new Float32BufferAttribute(corners.flatMap(of), size))
      set('joint', 3, ({ joint = [0, 0, 0] }) => joint)
      set('turn', 3, ({ turn = [0, 0, 0] }) => turn)
      set('beat', 2, ({ phase = 0, rate = 1 }) => [phase, rate])
      parts.push(painted)
    })
    return parts
  }]))
}
