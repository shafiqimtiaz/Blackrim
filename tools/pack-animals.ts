// Turns the Quaternius animals into the small models the game loads. Run by hand, not part of the build:
//   node tools/pack-animals.ts <folder holding the unpacked farm/, animals/ and monsters/ packs>
// Each animal comes out as triangles grouped by colour role and limb. models/pack.ts paints and rigs them.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AnimationMixer, type Bone, Box3, SkinnedMesh, Vector3 } from 'three'
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import type { Role } from '../src/models/pack.ts'
import type { Motion, Triple } from '../src/rig.ts'
import { tuning } from '../src/tuning.ts'

// The loader expects a browser, and complains about skin weights it has to drop
Object.assign(globalThis, { self: globalThis, window: {} })
console.warn = () => {}

/** Bones that move together. A side of -1 or 1 mirrors the turn, so wings rise together. */
type Limb = { bones: RegExp; joint: string; turn: Triple; phase?: number; rate?: number }
type Animal = {
  file: string
  /** Width and length the whole animal is stretched to, in cells. */
  size: [width: number, length: number]
  triangles: number
  /** Turns the source to face +z. */
  yaw?: number
  /** A clip to pose it with, at the moment its wings are spread widest. */
  spread?: string
  limbs: Limb[]
  /** The spot is -1 to 1 across and along the animal, and 0 to 1 up it. */
  role: (material: string, bone: string, spot: Vector3) => Role
}

// Trotting legs: each moves with the one diagonally across from it
const trot = (front: [string, string], back: [string, string], swing: number, rate: number): Limb[] =>
  [...front, ...back].map((joint, i) => ({
    bones: new RegExp(`^${joint.replace('UpLeg', '(UpLeg|LowLeg|Foot)')}$`),
    joint, turn: [swing, 0, 0], phase: i === 0 || i === 3 ? 0 : 0.5, rate,
  }))
const farm = (swing: number, rate: number): Limb[] => [
  ...trot(['FrontUpLegL', 'FrontUpLegR'], ['BackUpLegL', 'BackUpLegR'], swing, rate),
  { bones: /^(Neck|Head)$/, joint: 'Neck', turn: [0.12, 0, 0], rate: rate * 2 },
  { bones: /^Tail/, joint: 'Tail1', turn: [0, 0, 0.5], rate },
]
const wings = (bones: (side: 'L' | 'R') => RegExp, joint: (side: 'L' | 'R') => string, beat: number, rate: number) =>
  (['L', 'R'] as const).map((side): Limb => ({
    bones: bones(side), joint: joint(side), turn: [0, 0, side === 'L' ? beat : -beat], rate,
  }))

const { enemies, bosses } = tuning
const box = ({ width, length }: { width: number; length: number }, wide = 1, long = 1): [number, number] =>
  [width * wide, length * long]

const herd: Record<string, Animal> = {
  zebra: {
    file: 'farm/Zebra', size: box(enemies.zebra, 0.95, 1.2), triangles: 450, limbs: farm(0.7, 1.4),
    role: (material) => (material === 'Black' ? 'ink' : 'main'),
  },
  pig: {
    file: 'farm/Pig', size: box(enemies.pig, 1.05, 1.15), triangles: 450, limbs: farm(0.6, 2.2),
    role: (material, bone) => (material === 'Material' ? 'ink' : bone === 'Head' ? 'pale' : 'main'),
  },
  llama: {
    file: 'farm/Llama', size: box(enemies.llama, 0.95, 1.15), triangles: 400, limbs: farm(0.55, 1.3),
    role: (material) => (material === 'White' ? 'pale' : material === 'Grey' ? 'ink' : 'main'),
  },
  ram: {
    file: 'farm/Sheep', size: box(enemies.ram, 1.05, 1.1), triangles: 380, limbs: farm(0.55, 1.7),
    role: (material) => (material === 'White' ? 'main' : 'ink'),
  },
  wolf: {
    file: 'animals/Wolf', size: box(enemies.wolf, 1, 1.25), triangles: 450, yaw: -Math.PI / 2,
    limbs: [
      { bones: /^Bone01[456]$/, joint: 'Bone014', turn: [0.75, 0, 0], rate: 1.5 },
      { bones: /^Bone01[789]$/, joint: 'Bone017', turn: [0.75, 0, 0], phase: 0.15, rate: 1.5 },
      { bones: /^Bone0(11|12|13)$/, joint: 'Bone011', turn: [0.75, 0, 0], phase: 0.55, rate: 1.5 },
      { bones: /^Bone0(08|09|10)$/, joint: 'Bone008', turn: [0.75, 0, 0], phase: 0.7, rate: 1.5 },
      { bones: /^Bone003$/, joint: 'Bone003', turn: [0.14, 0, 0], rate: 3 },
      { bones: /^Bone00[4-7]$/, joint: 'Bone004', turn: [0, 0.45, 0], rate: 1.5 },
    ],
    // Pale muzzle, dark mane and tail tip
    role: (_, bone, spot) =>
      bone === 'Bone003' && spot.z > 0.72 ? (spot.z > 0.93 ? 'ink' : 'pale')
      : bone === 'Bone007' ? 'pale'
      : bone === 'Bone002' || /^Bone00[456]$/.test(bone) || (bone === 'Bone003' && spot.y > 0.9) ? 'shade'
      : 'main',
  },
  eagle: {
    file: 'animals/Eagle', size: box(enemies.eagle, 1.35, 1.35), triangles: 450, spread: 'Flying',
    limbs: wings(
      (side) => (side === 'L' ? /^Bone0(07|08|09|10|11)$/ : /^Bone01[2-5]$/),
      (side) => (side === 'L' ? 'Bone007' : 'Bone012'), 0.6, 1,
    ),
    role: (material, bone, spot) =>
      material === 'Beak' || material === 'Claws' ? 'ink'
      : material === 'Head' && !/^Bone00[123]$/.test(bone) ? 'main'
      : material === 'Head' || bone === 'Bone006' ? 'pale'
      : Math.abs(spot.x) > 0.66 ? 'shade'
      : 'main',
  },
  piranha: {
    file: 'animals/Piranha', size: box(enemies.piranha, 1.05, 1.2), triangles: 420,
    limbs: [
      { bones: /^Bone00[56]$/, joint: 'Bone005', turn: [0, 0.6, 0], rate: 2.2 },
      { bones: /^Bone004$/, joint: 'Bone004', turn: [0.35, 0, 0], rate: 3 },
      ...wings((side) => (side === 'L' ? /^Bone007$/ : /^Bone008$/), (side) => (side === 'L' ? 'Bone007' : 'Bone008'), 0.6, 2.2),
    ],
    role: (material, bone, spot) =>
      material === 'Black' ? 'ink'
      : material === 'White' || material === 'LightYellow' ? 'pale'
      : /^Bone00[5-8]$/.test(bone) || spot.y > 0.85 ? 'shade'
      : 'main',
  },
  bat: {
    file: 'monsters/Bat', size: box(enemies.bat, 2, 1.1), triangles: 450, spread: 'Bat_Flying',
    limbs: wings((side) => new RegExp(`^Wing[1-4]${side}$`), (side) => `Wing1${side}`, 0.75, 2),
    role: (material, bone) =>
      material === 'Eyes' ? 'pale' : material === 'Black' || material === 'Nose' ? 'ink'
      : /^Wing/.test(bone) ? 'shade' : material === 'Belly' ? 'pale' : 'main',
  },
}

const dragon: Record<string, Animal> = {
  dragon: {
    file: 'monsters/Dragon', size: box(bosses.dragon, 1.5, 1.4), triangles: 1200, spread: 'Dragon_Flying',
    limbs: [
      ...wings((side) => new RegExp(`^Wing[1-4]${side}$`), (side) => `Wing1${side}`, 0.6, 0.8),
      { bones: /^Tail[12]$/, joint: 'Tail1', turn: [0, 0.3, 0], rate: 0.8 },
      { bones: /^Tail[34]$/, joint: 'Tail1', turn: [0, 0.45, 0], phase: 0.85, rate: 0.8 },
      { bones: /^(Neck|Head|Face|Nose)$/, joint: 'Neck', turn: [0.12, 0, 0], rate: 0.8 },
    ],
    role: (material) =>
      material === 'Wings' ? 'shade' : material === 'Belly' || material === 'Eyes' ? 'pale'
      : material === 'Claws' ? 'ink' : 'main',
  },
}

function source(folder: string, file: string) {
  const [pack, name] = file.split('/')
  const inner = readdirSync(join(folder, pack))[0]
  const data = readFileSync(join(folder, pack, inner, 'FBX', `${name}.fbx`))
  return new FBXLoader().parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
}

function convert(folder: string, name: string, animal: Animal) {
  const model = source(folder, animal.file)
  const meshes: SkinnedMesh[] = []
  model.traverse((node) => node instanceof SkinnedMesh && meshes.push(node))
  const bones = new Map<string, Bone>(meshes.flatMap((mesh) => mesh.skeleton.bones.map((bone) => [bone.name, bone])))

  const point = new Vector3()
  const bake = () => {
    model.updateMatrixWorld(true)
    return meshes.flatMap((mesh) =>
      Array.from({ length: mesh.geometry.getAttribute('position').count }, (_, i) => {
        const at = mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).clone()
        return at.applyAxisAngle(new Vector3(0, 1, 0), animal.yaw ?? 0)
      }),
    )
  }
  if (animal.spread) {
    const clip = model.animations.find((clip) => clip.name.endsWith(animal.spread!))!
    const mixer = new AnimationMixer(model)
    mixer.clipAction(clip).play()
    const width = (time: number) => {
      mixer.setTime(time)
      return new Box3().setFromPoints(bake()).getSize(new Vector3()).x
    }
    const times = Array.from({ length: 24 }, (_, i) => (clip.duration * i) / 24)
    const widths = times.map(width)
    mixer.setTime(times[widths.indexOf(Math.max(...widths))])
  }

  const corners = bake()
  const all = new Box3().setFromPoints(corners)
  const size = all.getSize(new Vector3())
  const centre = all.getCenter(new Vector3())
  const [across, along] = [animal.size[0] / size.x, animal.size[1] / size.z]
  const scale = new Vector3(across, Math.sqrt(across * along), along)
  const place = (at: Vector3) => at.sub(new Vector3(centre.x, all.min.y, centre.z)).multiply(scale)

  // Strongest bone and material of every corner
  const bone: string[] = []
  const material: string[] = []
  for (const mesh of meshes) {
    const { geometry, skeleton } = mesh
    const materials = [mesh.material].flat()
    const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }]
    for (let i = 0; i < geometry.getAttribute('position').count; i++) {
      const weights = [0, 1, 2, 3].map((k) => geometry.getAttribute('skinWeight').getComponent(i, k))
      const strongest = geometry.getAttribute('skinIndex').getComponent(i, weights.indexOf(Math.max(...weights)))
      bone.push(skeleton.bones[strongest].name)
      const group = groups.find(({ start, count }) => i >= start && i < start + count)!
      material.push(materials[group.materialIndex!].name)
    }
  }

  // Weld corners that share a spot and a role, so the simplifier sees one surface
  const positions: number[] = []
  const vertexRole: Role[] = []
  const vertexLimb: number[] = []
  const welded = new Map<string, number>()
  const limbAt = new Map<string, number>()
  const indices: number[] = []
  for (let t = 0; t < corners.length; t += 3) {
    const middle = corners[t].clone().add(corners[t + 1]).add(corners[t + 2]).divideScalar(3)
    const spot = new Vector3(
      ((middle.x - centre.x) / size.x) * 2,
      (middle.y - all.min.y) / size.y,
      ((middle.z - centre.z) / size.z) * 2,
    )
    const role = animal.role(material[t], bone[t], spot)
    for (let i = t; i < t + 3; i++) {
      const at = place(corners[i].clone()).toArray()
      const spotKey = at.map((value) => value.toFixed(4)).join()
      if (!limbAt.has(spotKey)) limbAt.set(spotKey, animal.limbs.findIndex((limb) => limb.bones.test(bone[i])))
      const key = `${spotKey} ${role}`
      if (!welded.has(key)) {
        welded.set(key, vertexRole.length)
        positions.push(...at)
        vertexRole.push(role)
        vertexLimb.push(limbAt.get(spotKey)!)
      }
      indices.push(welded.get(key)!)
    }
  }

  const [simplified] = MeshoptSimplifier.simplify(
    new Uint32Array(indices), new Float32Array(positions), 3, animal.triangles * 3, 1, ['Permissive'],
  )

  // The joints are where the bones stand in this pose
  const limbs: Motion[] = [{}, ...animal.limbs.map(({ joint, turn, phase, rate }) => {
    const at = bones.get(joint)!.getWorldPosition(new Vector3()).applyAxisAngle(new Vector3(0, 1, 0), animal.yaw ?? 0)
    return { joint: place(at).toArray().map((value) => +value.toFixed(3)) as Triple, turn, phase, rate }
  })]
  const roles = [...new Set(vertexRole)]
  const primitives = roles.map((role) => {
    const kept = Array.from(simplified).filter((_, i) => vertexRole[simplified[i - (i % 3)]] === role)
    return {
      role,
      position: kept.flatMap((vertex) => positions.slice(vertex * 3, vertex * 3 + 3)),
      // 0 is the body, which stays put
      limb: kept.map((vertex) => vertexLimb[vertex] + 1),
    }
  }).filter(({ limb }) => limb.length)
  console.log(name, corners.length / 3, '->', simplified.length / 3)
  return { name, limbs, primitives }
}

/** A binary glTF holding one node per animal. */
function glb(animals: ReturnType<typeof convert>[]) {
  const floats: Buffer[] = []
  const bufferViews: object[] = []
  const accessors: object[] = []
  let offset = 0
  const accessor = (values: number[], size: 1 | 3) => {
    const data = Buffer.from(new Float32Array(values).buffer)
    floats.push(data)
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target: 34962 })
    offset += data.length
    const column = (i: number) => values.filter((_, at) => at % size === i)
    accessors.push({
      bufferView: bufferViews.length - 1, componentType: 5126, count: values.length / size,
      type: size === 3 ? 'VEC3' : 'SCALAR',
      min: Array.from({ length: size }, (_, i) => Math.fround(Math.min(...column(i)))),
      max: Array.from({ length: size }, (_, i) => Math.fround(Math.max(...column(i)))),
    })
    return accessors.length - 1
  }
  const meshes = animals.map(({ primitives }) => ({
    primitives: primitives.map(({ role, position, limb }) => ({
      attributes: { POSITION: accessor(position, 3), _LIMB: accessor(limb, 1) },
      extras: { role },
    })),
  }))
  const json = {
    asset: { version: '2.0', generator: 'tools/pack-animals.ts', copyright: 'Quaternius, CC0 1.0' },
    scene: 0,
    scenes: [{ nodes: animals.map((_, i) => i) }],
    nodes: animals.map(({ name, limbs }, i) => ({ name, mesh: i, extras: { limbs } })),
    meshes, accessors, bufferViews, buffers: [{ byteLength: offset }],
  }
  const chunk = (type: number, data: Buffer, filler: number) => {
    const padded = Buffer.alloc(Math.ceil(data.length / 4) * 4, filler)
    data.copy(padded)
    const head = Buffer.alloc(8)
    head.writeUInt32LE(padded.length, 0)
    head.writeUInt32LE(type, 4)
    return Buffer.concat([head, padded])
  }
  const body = Buffer.concat([
    chunk(0x4e4f534a, Buffer.from(JSON.stringify(json)), 0x20),
    chunk(0x004e4942, Buffer.concat(floats), 0),
  ])
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + body.length, 8)
  return Buffer.concat([header, body])
}

await MeshoptSimplifier.ready
const [folder] = process.argv.slice(2)
for (const [file, animals] of Object.entries({ herd, dragon })) {
  const converted = []
  for (const [name, animal] of Object.entries(animals)) converted.push(convert(folder, name, animal))
  writeFileSync(new URL(`../public/models/${file}.glb`, import.meta.url), glb(converted))
}
