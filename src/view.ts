import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, DirectionalLight, DynamicDrawUsage, Fog,
  Group, HemisphereLight, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer,
  Float32BufferAttribute, TorusGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Pool } from './pool.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'

// Colour tells you behaviour: coral always means "comes straight at you".
const palette = {
  floor: 0xe8e4db,
  mark: 0xcbc5b8,
  player: 0x14808a,
  playerTrim: 0x7cc4c0,
  brass: 0x5b6670,
  basic: 0xf0603f,
  basicTrim: 0x7c2415,
  bullet: 0x23303a,
  darkness: 0x15121f,
}
const pieceColor = {
  player: new Color(palette.player),
  enemy: new Color(palette.basic),
  bullet: new Color(palette.bullet),
}
const MARK_SPACING = 1.5
const MARK_REACH = 6
const SPIKES = 26

function part(geometry: BufferGeometry, color: number, x: number, y: number, z: number) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  flat.computeVertexNormals()
  flat.translate(x, y, z)
  const { r, g, b } = new Color(color)
  const count = flat.getAttribute('position').count
  flat.setAttribute(
    'color',
    new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3),
  )
  return flat
}

const painted = new MeshLambertMaterial({ vertexColors: true })

export class View {
  /** Screen pixels per cell at the player. */
  cellPixels = 1

  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera()
  private cameraBehind = 0
  private sun = new DirectionalLight(0xffffff, 1.6)
  private marks: InstancedMesh
  private runner = new Group()
  private feet: Mesh[] = []
  private key: Mesh
  private bullets: InstancedMesh
  private enemies: InstancedMesh
  private debris: InstancedMesh
  private darkness = new Group()
  private spikes: InstancedMesh
  private dummy = new Object3D()

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.scene.background = new Color(palette.floor)
    this.scene.fog = new Fog(palette.floor, 6, 9)

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    Object.assign(this.sun.shadow.camera, { left: -4, right: 4, top: 6, bottom: -6, near: 1, far: 16 })
    this.scene.add(this.sun, this.sun.target, new HemisphereLight(0xffffff, 0xd9d2c4, 1.5))

    const floor = new Mesh(new PlaneGeometry(40, 40), new MeshLambertMaterial({ color: palette.floor }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.sun.target.add(floor)

    this.marks = this.createMarks()

    const { width, length } = tuning.player
    const box = (w: number, h: number, l: number) => new BoxGeometry(w, h, l)
    const body = new Mesh(
      mergeGeometries([
        part(box(width * 0.8, 0.2, length * 0.62), palette.player, 0, 0.2, 0.05),
        part(box(width * 0.66, 0.18, length * 0.34), palette.playerTrim, 0, 0.25, -length * 0.33),
        part(box(0.05, 0.06, 0.02), palette.bullet, -0.06, 0.29, -length * 0.5),
        part(box(0.05, 0.06, 0.02), palette.bullet, 0.06, 0.29, -length * 0.5),
      ]),
      painted,
    )
    this.key = new Mesh(
      mergeGeometries([
        part(box(0.04, 0.16, 0.04), palette.brass, 0, 0, 0),
        part(new TorusGeometry(0.07, 0.022, 4, 8).rotateX(Math.PI / 2), palette.brass, -0.08, 0.09, 0),
        part(new TorusGeometry(0.07, 0.022, 4, 8).rotateX(Math.PI / 2), palette.brass, 0.08, 0.09, 0),
      ]),
      painted,
    )
    this.key.position.set(0, 0.36, 0.08)
    for (const side of [-1, 1]) {
      const foot = new Mesh(part(box(0.12, 0.08, 0.2), palette.bullet, 0, 0.04, 0), painted)
      foot.position.x = side * width * 0.36
      this.feet.push(foot)
    }
    this.runner.add(body, this.key, ...this.feet)
    for (const mesh of [body, this.key, ...this.feet]) mesh.castShadow = true
    this.scene.add(this.runner)

    const enemy = tuning.enemy
    this.enemies = this.instanced(
      mergeGeometries([
        part(box(enemy.width * 0.9, 0.24, enemy.length * 0.8), palette.basic, 0, 0.18, 0),
        part(new ConeGeometry(0.06, 0.16, 4), palette.basicTrim, -0.12, 0.36, 0.04),
        part(new ConeGeometry(0.06, 0.16, 4), palette.basicTrim, 0.12, 0.36, 0.04),
        part(box(0.24, 0.05, 0.03), palette.basicTrim, 0, 0.22, enemy.length * 0.41),
      ]),
      painted,
      world.enemies,
    )
    const { bullet } = tuning
    this.bullets = this.instanced(
      box(bullet.width, bullet.width, bullet.length),
      new MeshLambertMaterial({ color: palette.bullet }),
      world.bullets,
    )
    this.debris = this.instanced(box(1, 1, 1), new MeshLambertMaterial(), world.debris)
    this.debris.setColorAt(0, pieceColor.enemy)
    this.debris.instanceColor!.setUsage(DynamicDrawUsage)

    const shade = new MeshBasicMaterial({ color: palette.darkness, fog: false })
    const mass = new Mesh(new BoxGeometry(20, 0.6, 12), shade)
    mass.position.set(0, 0.3, 6.55)
    this.spikes = new InstancedMesh(new ConeGeometry(0.34, 1, 4).rotateX(-Math.PI / 2), shade, SPIKES)
    this.spikes.frustumCulled = false
    this.darkness.add(mass, this.spikes)
    this.scene.add(this.darkness)
  }

  resize(width: number, height: number) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(width, height, false)

    const { pitchDegrees, minFovDegrees, height: up, playerDownScreen, cellOfScreenWidth } = tuning.camera
    const pitch = MathUtils.degToRad(pitchDegrees)
    const widthInCells = 1 / cellOfScreenWidth
    const cameraToPlayer = up / Math.sin(pitch)
    const heightInCells = (widthInCells * height) / width
    const halfFov = Math.max(
      MathUtils.degToRad(minFovDegrees / 2),
      Math.atan(heightInCells / 2 / cameraToPlayer),
    )
    const aboveCentre = Math.atan((1 - 2 * playerDownScreen) * Math.tan(halfFov))
    const toPlayer = pitch - aboveCentre
    const depth = (up / Math.sin(toPlayer)) * Math.cos(aboveCentre)

    this.cameraBehind = up / Math.tan(toPlayer)
    this.cellPixels = height / (2 * depth * Math.tan(halfFov))
    this.camera.fov = MathUtils.radToDeg(halfFov * 2)
    this.camera.aspect = width / height
    this.camera.near = 0.5
    this.camera.far = 30
    this.camera.rotation.x = -pitch
    this.camera.updateProjectionMatrix()
  }

  render(world: World, seconds: number) {
    const { player, travel } = world
    this.camera.position.set(player.x, tuning.camera.height, player.z + this.cameraBehind)
    this.sun.position.set(player.x - 2.5, 7, player.z + 1.5)
    this.sun.target.position.set(player.x, 0, player.z)
    this.sun.target.updateMatrixWorld()
    this.marks.position.set(
      Math.round(player.x / MARK_SPACING) * MARK_SPACING,
      0,
      Math.round(player.z / MARK_SPACING) * MARK_SPACING,
    )

    this.runner.visible = !world.death
    this.runner.position.set(player.x, Math.abs(Math.sin(travel * 9)) * 0.03, player.z)
    this.key.rotation.y = -travel * 5
    this.feet.forEach((foot, i) => (foot.position.z = Math.sin(travel * 9 + i * Math.PI) * 0.16))

    this.place(this.bullets, world.bullets, (bullet) => {
      this.dummy.position.set(bullet.x, 0.22, bullet.z)
    })
    this.place(this.enemies, world.enemies, (enemy) => {
      this.dummy.position.set(enemy.x, Math.abs(Math.sin(enemy.z * 6)) * 0.08, enemy.z)
    })
    this.place(this.debris, world.debris, (piece, i) => {
      this.dummy.position.set(piece.x, piece.y, piece.z)
      this.dummy.rotation.set(piece.life * piece.vz * 6, piece.life * 5, piece.life * piece.vx * 6)
      this.dummy.scale.setScalar(piece.size * Math.min(1, piece.life))
      this.debris.setColorAt(i, pieceColor[piece.from])
    })
    this.debris.instanceColor!.needsUpdate = true

    // Real time, not travel: the darkness is the one thing that moves in a frozen world.
    this.darkness.position.set(player.x, 0, world.darknessZ)
    for (let i = 0; i < SPIKES; i++) {
      const length = 0.6 + 0.25 * Math.sin(seconds * 2.3 + i * 2.1) + 0.15 * Math.sin(seconds * 3.7 + i * 5.3)
      this.dummy.position.set((i - (SPIKES - 1) / 2) * 0.42, 0.3, 0.65 - length / 2)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.set(1, 1, length)
      this.dummy.updateMatrix()
      this.spikes.setMatrixAt(i, this.dummy.matrix)
    }
    this.spikes.instanceMatrix.needsUpdate = true

    this.renderer.render(this.scene, this.camera)
  }

  private instanced(
    geometry: BufferGeometry,
    material: MeshLambertMaterial,
    pool: Pool<unknown>,
  ) {
    const mesh = new InstancedMesh(geometry, material, pool.items.length)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = true
    this.scene.add(mesh)
    return mesh
  }

  private place<T>(mesh: InstancedMesh, pool: Pool<T>, pose: (item: T, index: number) => void) {
    this.dummy.rotation.set(0, 0, 0)
    this.dummy.scale.setScalar(1)
    for (let i = 0; i < pool.count; i++) {
      pose(pool.items[i], i)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
    }
    mesh.count = pool.count
    mesh.instanceMatrix.needsUpdate = true
  }

  private createMarks() {
    const across = MARK_REACH * 2 + 1
    const marks = new InstancedMesh(
      new PlaneGeometry(0.05, 0.2).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: palette.mark }),
      across * across,
    )
    const matrix = new Matrix4()
    for (let i = 0; i < across * across; i++) {
      const column = (i % across) - MARK_REACH
      const row = Math.floor(i / across) - MARK_REACH
      matrix.makeTranslation(column * MARK_SPACING, 0.005, row * MARK_SPACING)
      marks.setMatrixAt(i, matrix)
    }
    marks.frustumCulled = false
    this.scene.add(marks)
    return marks
  }
}
