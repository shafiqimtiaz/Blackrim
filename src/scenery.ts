import {
  BoxGeometry, CanvasTexture, Color, ConeGeometry, Fog, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, RepeatWrapping, type Scene,
  type DirectionalLight,
} from 'three'
import { palette } from './palette.ts'
import { tuning } from './tuning.ts'
import type { Point } from './world.ts'

const MARK_SPACING = 1.5
const MARK_REACH = 7
const TUFT_SPACING = 2
const TUFT_REACH = 6
const EMBERS = 18
const BLEND_CELLS = 12
const GRAIN_SIZE = 3.5
const GRAIN_TILES = 16

const place = (floor: number, mark: number, tuft: number, ground: number, sun: number) => ({
  floor: new Color(floor),
  mark: new Color(mark),
  tuft: new Color(tuft),
  ground: new Color(ground),
  sun: new Color(sun),
})
const places = [
  place(0xe8e4db, 0xcbc5b8, 0xb5bfa9, 0xd8cfc0, 0xfffbf2),
  place(0xdde8db, 0xb2c8b0, 0x9db79d, 0xc4d4c1, 0xf8fff6),
  place(0xf0e0cb, 0xd2b796, 0xc4a57f, 0xd9c1a5, 0xfff3de),
  place(0xdde4ed, 0xb2c0d1, 0x9aabbf, 0xc3cedb, 0xf2f8ff),
]

/** The floor and what lies on it, the light's colour, and the darkness. */
export class Scenery {
  private background = new Color()
  private fog = new Fog(0, 6.2, 11.5)
  private sky = new HemisphereLight(0xffffff, 0, 1.45)
  private floor = new Mesh(
    new PlaneGeometry(GRAIN_SIZE * GRAIN_TILES, GRAIN_SIZE * GRAIN_TILES).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ map: createGrain() }),
  )
  private marks: InstancedMesh<PlaneGeometry, MeshBasicMaterial>
  private tufts: InstancedMesh<ConeGeometry, MeshLambertMaterial>
  private tuftsAt: Point = { x: NaN, z: NaN }
  private darkness = new Group()
  private frontSpikes: InstancedMesh
  private backSpikes: InstancedMesh
  private embers: InstancedMesh
  private dummy = new Object3D()
  private sun: DirectionalLight

  constructor(scene: Scene, sun: DirectionalLight) {
    this.sun = sun
    scene.background = this.background
    scene.fog = this.fog
    this.floor.receiveShadow = true

    this.marks = this.createMarks()
    const cells = (TUFT_REACH * 2 + 1) ** 2
    this.tufts = new InstancedMesh(new ConeGeometry(0.07, 0.16, 5), new MeshLambertMaterial(), cells)
    this.tufts.castShadow = true

    const front = new MeshBasicMaterial({ color: palette.darkness, fog: false })
    const back = new MeshBasicMaterial({ color: palette.darknessBack, fog: false })
    const mass = new Mesh(new BoxGeometry(36, 0.7, 16), front)
    mass.position.set(0, 0.35, 8.55)
    this.frontSpikes = new InstancedMesh(new ConeGeometry(0.38, 1, 4).rotateX(-Math.PI / 2), front, 30)
    this.backSpikes = new InstancedMesh(new ConeGeometry(0.55, 1.3, 4).rotateX(-Math.PI / 2), back, 22)
    const ember = new MeshBasicMaterial({ color: palette.ember, fog: false, transparent: true, opacity: 0.75 })
    this.embers = new InstancedMesh(new BoxGeometry(0.09, 0.09, 0.09), ember, EMBERS)
    this.darkness.add(mass, this.backSpikes, this.frontSpikes, this.embers)

    for (const mesh of [this.marks, this.tufts, this.frontSpikes, this.backSpikes, this.embers]) {
      mesh.frustumCulled = false
    }
    scene.add(this.sky, this.floor, this.marks, this.tufts, this.darkness)
  }

  update(player: Point, darknessZ: number, seconds: number) {
    this.tint(Math.max(0, -player.z))
    follow(this.floor, player, GRAIN_SIZE)
    follow(this.marks, player, MARK_SPACING)
    this.growTufts(player)
    // Real time, not travel: the darkness is the one thing that moves in a frozen world.
    this.darkness.position.set(player.x, 0, darknessZ)
    this.waver(this.frontSpikes, 0.48, 0.56, 0.65, 0.62, seconds * 2.4)
    this.waver(this.backSpikes, 0.66, 0.34, 0.85, 0.78, seconds * 1.9 + 1.2)
    this.riseEmbers(seconds)
  }

  private tint(progress: number) {
    const from = places[Math.floor(progress / tuning.worldEvery) % places.length]
    const to = places[(Math.floor(progress / tuning.worldEvery) + 1) % places.length]
    const floor = this.floor.material.color
    const blend = Math.max(0, (progress % tuning.worldEvery) - (tuning.worldEvery - BLEND_CELLS)) / BLEND_CELLS
    floor.lerpColors(from.floor, to.floor, blend)
    this.background.copy(floor)
    this.fog.color.copy(floor)
    this.marks.material.color.lerpColors(from.mark, to.mark, blend)
    this.tufts.material.color.lerpColors(from.tuft, to.tuft, blend)
    this.sky.groundColor.lerpColors(from.ground, to.ground, blend)
    this.sun.color.lerpColors(from.sun, to.sun, blend)
  }

  private waver(mesh: InstancedMesh, spacing: number, y: number, z: number, length: number, time: number) {
    for (let i = 0; i < mesh.count; i++) {
      const reach = length + 0.28 * Math.sin(time + i * 2.1) + 0.16 * Math.sin(time * 1.7 + i * 5.3)
      this.dummy.position.set((i - (mesh.count - 1) / 2) * spacing, y, z - reach / 2)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.set(1, 1, reach)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  private riseEmbers(seconds: number) {
    for (let i = 0; i < EMBERS; i++) {
      const cycle = (seconds * 0.55 + i * 0.37) % 1
      const x = (i - (EMBERS - 1) / 2) * 0.62 + Math.sin(seconds * 1.8 + i * 3.1) * 0.22
      this.dummy.position.set(x, 0.2 + cycle * 1.25, 0.45 - cycle * 0.55)
      this.dummy.rotation.set(seconds * 1.7 + i, seconds * 2.1, 0)
      this.dummy.scale.setScalar(Math.sin(cycle * Math.PI) * 1.25)
      this.dummy.updateMatrix()
      this.embers.setMatrixAt(i, this.dummy.matrix)
    }
    this.embers.instanceMatrix.needsUpdate = true
  }

  /** Tufts belong to their cell of floor, so they are only laid out again when the player changes cell. */
  private growTufts(player: Point) {
    const cellX = Math.round(player.x / TUFT_SPACING)
    const cellZ = Math.round(player.z / TUFT_SPACING)
    if (cellX === this.tuftsAt.x && cellZ === this.tuftsAt.z) return
    this.tuftsAt = { x: cellX, z: cellZ }
    let count = 0
    for (let z = cellZ - TUFT_REACH; z <= cellZ + TUFT_REACH; z++) {
      for (let x = cellX - TUFT_REACH; x <= cellX + TUFT_REACH; x++) {
        if (hashCell(x, z) < 0.84) continue
        const size = 0.7 + hashCell(x + 5, z + 11) * 0.6
        this.dummy.position.set(
          x * TUFT_SPACING + hashCell(x + 17, z - 3) * 0.9,
          0.08 * size,
          z * TUFT_SPACING + hashCell(x - 9, z + 23) * 0.9,
        )
        this.dummy.rotation.set(0, size * 9, 0)
        this.dummy.scale.setScalar(size)
        this.dummy.updateMatrix()
        this.tufts.setMatrixAt(count++, this.dummy.matrix)
      }
    }
    this.tufts.count = count
    this.tufts.instanceMatrix.needsUpdate = true
  }

  private createMarks() {
    const across = MARK_REACH * 2 + 1
    const mesh = new InstancedMesh(
      new PlaneGeometry(0.05, 0.2).rotateX(-Math.PI / 2),
      new MeshBasicMaterial(),
      across * across,
    )
    const matrix = new Matrix4()
    for (let i = 0; i < across * across; i++) {
      const column = (i % across) - MARK_REACH
      const row = Math.floor(i / across) - MARK_REACH
      mesh.setMatrixAt(i, matrix.makeTranslation(column * MARK_SPACING, 0.005, row * MARK_SPACING))
    }
    return mesh
  }
}

/** Keeps a repeating pattern under the player without it appearing to slide along. */
function follow(object: Object3D, player: Point, every: number) {
  object.position.x = Math.round(player.x / every) * every
  object.position.z = Math.round(player.z / every) * every
}

/** The same number from 0 to 1 for the same cell, every time. */
function hashCell(x: number, z: number) {
  let n = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) >>> 0
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

/** Fine paper grain, so the floor isn't a flat colour up close. */
function createGrain() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fcfcfc'
  context.fillRect(0, 0, size, size)
  for (let i = 0; i < 2400; i++) {
    context.fillStyle = `rgba(${i % 2 ? '242,240,237' : '255,253,250'},${0.14 + hashCell(i, 1) * 0.18})`
    const grain = 0.6 + hashCell(i, 2) * 1.4
    context.fillRect(hashCell(i, 3) * size, hashCell(i, 4) * size, grain, grain)
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(GRAIN_TILES, GRAIN_TILES)
  return texture
}
