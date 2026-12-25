import {
  type BufferGeometry, Color, ConeGeometry, DirectionalLight, DynamicDrawUsage, Fog, Group,
  HemisphereLight, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, OctahedronGeometry, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer,
} from 'three'
import { type BulletKind, bulletKinds } from './arsenal.ts'
import { type EnemyKind, enemyKinds, isBoss } from './enemies.ts'
import {
  box, bulletColor, bulletModel, enemyColor, enemyModel, guardModel, helperModel, obstacleModels,
  palette, pickupModels, playerModel,
} from './models.ts'
import type { Pool } from './pool.ts'
import { tuning } from './tuning.ts'
import type { Obstacle, Pickup, Piece, World } from './world.ts'

const pieceColor = Object.fromEntries(
  Object.entries({
    ...enemyColor,
    ...bulletColor,
    player: palette.player,
    shot: palette.shoots,
    obstacle: palette.obstacle,
  }).map(([from, color]) => [from, new Color(color)]),
) as Record<Piece['from'], Color>
// Instance colours multiply the model's own, so above 1 brightens it.
const plain = new Color(1, 1, 1)
const struck = new Color(2.6, 2.6, 2.6)
const iced = new Color(0.5, 1.2, 2)
const COMPANIONS = 40
const MARK_SPACING = 1.5
const MARK_REACH = 6
const SPIKES = 26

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
  private bullets: Record<BulletKind, InstancedMesh>
  private pickups: Record<Pickup['kind'], InstancedMesh>
  private guards: InstancedMesh
  private helpers: InstancedMesh
  private enemies: Record<EnemyKind, InstancedMesh>
  private obstacles: Record<Obstacle['kind'], InstancedMesh>
  private shots: InstancedMesh
  private line: Mesh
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

    this.line = new Mesh(new PlaneGeometry(40, 0.12), new MeshBasicMaterial({ color: palette.line }))
    this.line.rotation.x = -Math.PI / 2
    this.scene.add(this.line)

    const model = playerModel()
    const body = new Mesh(model.body, painted)
    this.key = new Mesh(model.key, painted)
    this.key.position.set(0, 0.36, 0.08)
    for (const side of [-1, 1]) {
      const foot = new Mesh(model.foot, painted)
      foot.position.x = side * tuning.player.width * 0.36
      this.feet.push(foot)
    }
    this.runner.add(body, this.key, ...this.feet)
    for (const mesh of [body, this.key, ...this.feet]) mesh.castShadow = true
    this.scene.add(this.runner)

    this.enemies = Object.fromEntries(
      enemyKinds.map((kind) => [kind, this.instanced(enemyModel(kind), painted, world.enemies)]),
    ) as unknown as Record<EnemyKind, InstancedMesh>
    this.obstacles = {
      rock: this.instanced(obstacleModels.rock, painted, world.obstacles),
      wall: this.instanced(obstacleModels.wall, painted, world.obstacles),
    }
    this.shots = this.instanced(
      new OctahedronGeometry(tuning.shot.width * 0.75),
      new MeshLambertMaterial({ color: palette.shoots }),
      world.shots,
    )
    this.bullets = Object.fromEntries(
      bulletKinds.map((kind) => [kind, this.instanced(bulletModel(kind), painted, world.bullets)]),
    ) as unknown as Record<BulletKind, InstancedMesh>
    this.pickups = {
      coin: this.instanced(pickupModels.coin, painted, world.pickups),
      weapon: this.instanced(pickupModels.weapon, painted, world.pickups),
    }
    this.guards = this.instanced(guardModel, painted, COMPANIONS)
    this.helpers = this.instanced(helperModel, painted, COMPANIONS)
    this.debris = this.instanced(box(1, 1, 1), new MeshLambertMaterial(), world.debris)

    const shade = new MeshBasicMaterial({ color: palette.darkness, fog: false })
    const mass = new Mesh(box(20, 0.6, 12), shade)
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

    this.line.position.set(player.x, 0.006, world.waves.lineZ)

    this.runner.visible = !world.death
    this.runner.position.set(player.x, Math.abs(Math.sin(travel * 9)) * 0.03, player.z)
    this.key.rotation.y = -travel * 5
    this.feet.forEach((foot, i) => (foot.position.z = Math.sin(travel * 9 + i * Math.PI) * 0.16))

    this.placeByKind(this.bullets, world.bullets, (bullet) => {
      this.dummy.position.set(bullet.x, 0.22, bullet.z)
      this.dummy.rotation.set(0, Math.atan2(bullet.dx, bullet.dz), 0)
    })
    this.placeByKind(this.pickups, world.pickups, (pickup) => {
      this.dummy.position.set(pickup.x, 0.05 + Math.sin(travel * 4 + pickup.x * 9) * 0.04, pickup.z)
      this.dummy.rotation.set(0, travel * 2.5 + pickup.x * 9, 0)
    })
    const { guards, helpers } = world.arsenal
    this.place(this.guards, guards, guards.length, (guard) => {
      this.dummy.position.set(guard.x, 0, guard.z)
      this.dummy.rotation.set(0, travel * 6, 0)
    })
    this.place(this.helpers, helpers, helpers.length, (helper) => {
      this.dummy.position.set(helper.x, 0, helper.z)
      this.dummy.scale.setScalar(helper.respawnIn > 0 ? 0 : 1)
    })
    this.place(this.shots, world.shots.items, world.shots.count, (shot) => {
      this.dummy.position.set(shot.x, 0.24, shot.z)
    })
    this.placeByKind(this.enemies, world.enemies, (enemy) => {
      const hop = enemy.kind === 'turret' || enemy.kind === 'vehicle' || isBoss(enemy.kind) ? 0 : 0.08
      this.dummy.position.set(enemy.x, Math.abs(Math.sin(enemy.age * 6)) * hop, enemy.z)
      this.dummy.rotation.set(0, Math.atan2(enemy.dx, enemy.dz), 0)
    })
    this.placeByKind(this.obstacles, world.obstacles, (obstacle) => {
      const { width, length } = tuning.obstacles[obstacle.kind]
      this.dummy.position.set(obstacle.x, 0, obstacle.z)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.set(width, 1, length)
    })
    this.place(this.debris, world.debris.items, world.debris.count, (piece, i) => {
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
    room: Pool<unknown> | number,
  ) {
    const capacity = typeof room === 'number' ? room : room.items.length
    const mesh = new InstancedMesh(geometry, material, capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.setColorAt(0, plain)
    mesh.instanceColor!.array.fill(1)
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
    this.scene.add(mesh)
    return mesh
  }

  private place<T>(mesh: InstancedMesh, items: T[], count: number, pose: (item: T, index: number) => void) {
    this.dummy.rotation.set(0, 0, 0)
    this.dummy.scale.setScalar(1)
    mesh.count = Math.min(count, mesh.instanceMatrix.count)
    for (let i = 0; i < mesh.count; i++) {
      pose(items[i], i)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  private placeByKind<Kind extends string, T extends { kind: Kind; tint?: number; frozen?: number }>(
    meshes: Record<Kind, InstancedMesh>,
    pool: Pool<T>,
    pose: (item: T) => void,
  ) {
    for (const kind in meshes) meshes[kind].count = 0
    for (let i = 0; i < pool.count; i++) {
      const item = pool.items[i]
      const mesh = meshes[item.kind]
      this.dummy.scale.setScalar(1)
      pose(item)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(mesh.count, this.dummy.matrix)
      mesh.setColorAt(mesh.count, (item.tint ?? 0) > 0 ? struck : (item.frozen ?? 0) > 0 ? iced : plain)
      mesh.count++
    }
    for (const kind in meshes) {
      meshes[kind].instanceMatrix.needsUpdate = true
      meshes[kind].instanceColor!.needsUpdate = true
    }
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
