import {
  BufferGeometry, CircleGeometry, Color, type DirectionalLight, Float32BufferAttribute, Fog, HemisphereLight,
  InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, Object3D, RingGeometry, type Scene, Vector3,
} from 'three'
import { Darkness } from './darkness.ts'
import { createFloor } from './floor.ts'
import { createHorizon } from './horizon.ts'
import { roomProps } from './models/props.ts'
import { palette, rooms } from './palette.ts'
import { Troop } from './rig.ts'
import { tuning } from './tuning.ts'
import type { Point, World } from './world.ts'
import { stretchAt, worldAt, type WorldKind, worldKinds } from './worlds.ts'

/** Light and night turn over this many cells around each doorway. */
const BLEND_CELLS = 10
const SMALL_CELL = 1.7
const BIG_DEPTH = 2.4
/** Big things stand in columns this far apart, half of it to each side of where a run starts. */
const BIG_COLUMNS = 3.5
const MOTES = 80
const PLAIN = new Color(1, 1, 1)
const DASH = 0.45

/** How much is in the air of each room, how big, and how it moves per cell of travel. */
const air: Record<WorldKind, { share: number; size: number; drift: number; fall: number; bubbles?: true }> = {
  bedroom: { share: 0.35, size: 0.018, drift: 0.04, fall: 0.05 },
  kitchen: { share: 0.3, size: 0.02, drift: 0.02, fall: 0.12 },
  bathroom: { share: 0.3, size: 0.075, drift: 0.1, fall: -0.16, bubbles: true },
  garden: { share: 0.3, size: 0.06, drift: 0.3, fall: 0.22 },
  attic: { share: 1, size: 0.022, drift: 0.05, fall: 0.03 },
  workshop: { share: 0.3, size: 0.018, drift: -0.05, fall: 0.06 },
}

/** Everything about where the run is: the floor and what lies on it, the night, the air, the line and the dark. */
export class Scenery {
  private sun: DirectionalLight
  private background = new Color()
  private fog = new Fog(0, 6.4, 11.5)
  private sky = new HemisphereLight(0xffffff, 0, 1.4)
  private floor = createFloor()
  private horizon = createHorizon()
  private darkness = new Darkness()
  private props: Record<WorldKind, { small: Troop[]; big: Troop[] }>
  private motes: InstancedMesh
  private bubbles: InstancedMesh
  private line = createLine()
  private dummy = new Object3D()
  private color = new Color()
  private direction = new Vector3()
  private towards = new Vector3()
  private troops: Troop[]

  constructor(scene: Scene, sun: DirectionalLight) {
    this.sun = sun
    scene.background = this.background
    scene.fog = this.fog

    this.props = Object.fromEntries(
      worldKinds.map((kind) => {
        const { small, big } = roomProps[kind]()
        const flat = small.map((shape) => new Troop(scene, shape, 48))
        // Low litter casts no shadow worth a draw call.
        for (const troop of flat) troop.mesh.castShadow = false
        return [kind, { small: flat, big: big.map((shape) => new Troop(scene, shape, 12)) }]
      }),
    ) as Record<WorldKind, { small: Troop[]; big: Troop[] }>
    this.troops = Object.values(this.props).flatMap(({ small, big }) => [...small, ...big])

    const mote = new MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false })
    this.motes = new InstancedMesh(new CircleGeometry(1, 6).rotateX(-Math.PI / 2), mote, MOTES)
    this.bubbles = new InstancedMesh(new RingGeometry(0.78, 1, 9).rotateX(-Math.PI / 2), mote, MOTES)
    for (const mesh of [this.motes, this.bubbles]) mesh.frustumCulled = false

    scene.add(this.sky, this.floor.mesh, this.horizon.mesh, this.line, this.motes, this.bubbles, this.darkness.group)
  }

  /** `low` is how far the camera has dropped after a fall, when it can see past the floor. */
  update({ player, travel, darknessZ, waves }: World, seconds: number, low: number) {
    this.light(player)
    this.floor.mesh.position.set(player.x, 0, player.z)
    this.floor.travel.value = travel % 1000
    this.layProps(player, travel, darknessZ)
    this.drift(player, travel)
    this.line.position.set(Math.round(player.x / DASH / 5) * DASH * 5, 0.008, waves.lineZ)
    this.horizon.show(worldAt(player.z), player, this.fog.color, low > 0)
    // Out of sight it costs nothing.
    this.darkness.group.visible = darknessZ - player.z < 4 || low > 0
    this.darkness.update(player.x, darknessZ, seconds)
  }

  /** The night and the lamps turn from one room's to the next around the doorway between them. */
  private light({ x, z }: Point) {
    const forward = Math.max(0, -z)
    const door = Math.max(1, Math.round(forward / tuning.worldEvery))
    const blend = MathUtils.smoothstep(forward - door * tuning.worldEvery, -BLEND_CELLS / 2, BLEND_CELLS / 2)
    const from = rooms[worldKinds[(door - 1) % worldKinds.length]]
    const to = rooms[worldKinds[door % worldKinds.length]]
    const mix = (target: Color, a: number, b: number) => target.set(a).lerp(this.color.set(b), blend)
    mix(this.fog.color, from.fog, to.fog)
    this.background.copy(this.fog.color)
    mix(this.sun.color, from.sun, to.sun)
    mix(this.sky.groundColor, from.bounce, to.bounce)
    mix(this.sky.color, from.sun, to.sun)
    this.direction.fromArray(from.sunFrom).lerp(this.towards.fromArray(to.sunFrom), blend)
    this.sun.position.set(x, 0, z).add(this.direction)
  }

  /** Things belong to their cell of floor, so they stay put as the player passes. */
  private layProps(player: Point, travel: number, darknessZ: number) {
    for (const troop of this.troops) troop.clear()
    const put = (troop: Troop, x: number, z: number, turn: number, size: number) => {
      // What the dark has swallowed would poke through it.
      if (z > darknessZ) return
      this.dummy.position.set(x, 0, z)
      this.dummy.rotation.set(0, turn, 0)
      this.dummy.scale.setScalar(size)
      this.dummy.updateMatrix()
      troop.add(this.dummy.matrix, PLAIN, travel)
    }
    const atDoor = (z: number, clear: number) => {
      const past = -z - stretchAt(z - tuning.worldEvery / 2) * tuning.worldEvery
      return -z > tuning.worldEvery / 2 && Math.abs(past - tuning.worldEvery) < clear
    }

    const [cellX, cellZ] = [Math.round(player.x / SMALL_CELL), Math.round(player.z / SMALL_CELL)]
    for (let j = cellZ - 4; j <= cellZ + 2; j++) {
      for (let i = cellX - 2; i <= cellX + 2; i++) {
        if (hashCell(i, j) < 0.6) continue
        const x = (i + hashCell(i + 17, j - 3) * 0.6 - 0.3) * SMALL_CELL
        const z = (j + hashCell(i - 9, j + 23) * 0.6 - 0.3) * SMALL_CELL
        if (atDoor(z, 0.8)) continue
        const { small } = this.props[worldAt(z)]
        const pick = small[hashCell(i + 31, j + 7) < 0.5 ? 0 : 1]
        put(pick, x, z, hashCell(i, j + 41) * Math.PI * 2, 0.8 + hashCell(i + 5, j + 11) * 0.35)
      }
    }

    const column = Math.floor(player.x / BIG_COLUMNS)
    const row = Math.round(player.z / BIG_DEPTH)
    for (let j = row - 3; j <= row + 1; j++) {
      for (let i = column - 1; i <= column + 1; i++) {
        const z = (j + hashCell(i + 3, j + 13) * 0.5) * BIG_DEPTH
        // None where the pads of the start area are.
        if (hashCell(i + 61, j - 29) < 0.2 || atDoor(z, 2) || z > -1) continue
        const side = hashCell(i + 2, j + 19) < 0.5 ? -1 : 1
        const x = (i + 0.5) * BIG_COLUMNS + side * (0.05 + hashCell(i, j + 3) * 0.3)
        const { big } = this.props[worldAt(z)]
        // Each reaches in from the side it stands on.
        const turn = -side * (Math.PI / 2) + (hashCell(i + 8, j) - 0.5) * 1.6
        put(big[Math.floor(hashCell(i - 7, j + 37) * big.length)], x, z, turn, 0.85 + hashCell(i, j - 5) * 0.2)
      }
    }
    for (const troop of this.troops) troop.flush()
  }

  /** What hangs in the air moves with travel, so it stops dead when time does. */
  private drift(player: Point, travel: number) {
    const [across, deep, high] = [4.4, 8, 1.3]
    const around = (value: number, middle: number, span: number) =>
      middle + MathUtils.euclideanModulo(value - middle + span / 2, span) - span / 2
    let motes = 0
    let bubbles = 0
    for (let i = 0; i < MOTES; i++) {
      const sway = Math.sin(travel * 1.3 + i * 2.4) * 0.12
      const z = around(hashCell(i, 2) * deep + sway, player.z - 1.6, deep)
      const kind = worldAt(z)
      const { share, size, drift, fall, bubbles: round } = air[kind]
      if (hashCell(i, 4) > share) continue
      const x = around(hashCell(i, 1) * across + travel * drift + sway, player.x, across)
      const y = 0.05 + MathUtils.euclideanModulo(hashCell(i, 3) * high - travel * fall, high)
      this.dummy.position.set(x, y, z)
      this.dummy.rotation.set(0, travel * 2 + i, 0)
      const scale = size * (0.6 + hashCell(i, 5) * 0.8)
      // Petals are long, everything else is round.
      this.dummy.scale.set(scale * (kind === 'garden' ? 0.55 : 1), 1, scale)
      this.dummy.updateMatrix()
      const mesh = round ? this.bubbles : this.motes
      const at = round ? bubbles++ : motes++
      mesh.setMatrixAt(at, this.dummy.matrix)
      mesh.setColorAt(at, this.color.set(rooms[kind].mote))
    }
    for (const [mesh, count] of [[this.motes, motes], [this.bubbles, bubbles]] as const) {
      mesh.count = count
      mesh.visible = count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}

/** The wave line: the minute ticks of a clock face laid straight, every fifth one long. */
function createLine() {
  const corners: number[] = []
  const bar = (x: number, width: number, length: number) => {
    const [left, right, far, near] = [x - width / 2, x + width / 2, -length / 2, length / 2]
    corners.push(left, 0, far, left, 0, near, right, 0, near, left, 0, far, right, 0, near, right, 0, far)
  }
  for (let i = -40; i <= 40; i++) {
    const hour = i % 5 === 0
    bar(i * DASH, hour ? 0.085 : 0.055, hour ? 0.34 : 0.15)
    bar((i + 0.5) * DASH, 0.14, 0.035)
  }
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3))
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ color: palette.player }))
  mesh.frustumCulled = false
  return mesh
}

/** The same number from 0 to 1 for the same cell, every time. */
function hashCell(x: number, z: number) {
  let n = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) >>> 0
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
