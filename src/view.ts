import {
  type BufferGeometry, Color, type ColorRepresentation, DirectionalLight, DynamicDrawUsage, Group,
  InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D,
  OctahedronGeometry, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, TorusGeometry, Vector3,
  WebGLRenderer,
} from 'three'
import { type BulletKind, bulletKinds } from './arsenal.ts'
import { type EnemyKind, enemyKinds, isBoss } from './enemies.ts'
import {
  box, bulletColor, bulletModel, enemyColor, enemyModel, guardModel, helperModel, obstacleModels,
  padModels, palette, pickupColor, pickupModels, playerParts,
} from './models.ts'
import type { Pad } from './lobby.ts'
import { Pool } from './pool.ts'
import { Scenery } from './scenery.ts'
import { tuning } from './tuning.ts'
import type { Obstacle, Pickup, Piece, Point, World } from './world.ts'

const pieceColor = Object.fromEntries(
  Object.entries({
    ...enemyColor,
    ...bulletColor,
    player: palette.player,
    shot: palette.shoots,
    obstacle: palette.obstacle,
  }).map(([from, color]) => [from, new Color(color)]),
) as Record<Piece['from'], Color>
const pickupRingColor = Object.fromEntries(
  Object.entries(pickupColor).map(([kind, color]) => [kind, new Color(color)]),
) as Record<Pickup['kind'], Color>
// Instance colours multiply the model's own, so above 1 brightens it.
const plain = new Color(1, 1, 1)
const struck = new Color(2.6, 2.6, 2.6)
const iced = new Color(0.5, 1.2, 2)
const COMPANIONS = 40
const MAX_PADS = 16
const noPads = new Pool<Pad>(0, () => ({ kind: 'pod', weapon: 'twin', pressed: false, x: 0, z: 0 }))
const RINGS = 6
const RING_TRAVEL = 0.7
const RECOIL_TRAVEL = 0.14
const TELEGRAPH_TRAVEL = 0.35

const painted = new MeshLambertMaterial({ vertexColors: true })
const flatRing = (inner: number, outer: number) => new RingGeometry(inner, outer, 24).rotateX(-Math.PI / 2)
const see = (color: number, opacity: number) =>
  new MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false })

export class View {
  /** Screen pixels per cell at the player. */
  cellPixels = 1

  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera()
  private cameraBehind = 0
  private sun = new DirectionalLight(0xffffff, 1.6)
  private scenery = new Scenery(this.scene, this.sun)
  private runner = new Group()
  private pose = new Group()
  private flash = new Mesh(new OctahedronGeometry(0.13), new MeshBasicMaterial({ color: palette.coins }))
  private shield = new Mesh(new TorusGeometry(0.42, 0.025, 4, 24).rotateX(Math.PI / 2), see(palette.player, 0.8))
  private body = new Mesh(padModels.sprocket, painted)
  private feet: Mesh[] = []
  private key: Mesh
  private bullets: Record<BulletKind, InstancedMesh>
  private pickups: Record<Pickup['kind'], InstancedMesh>
  private pickupRings: InstancedMesh
  private pads: Record<Pad['kind'], InstancedMesh>
  private padRings: InstancedMesh
  private guards: InstancedMesh
  private helpers: InstancedMesh
  private enemies: Record<EnemyKind, InstancedMesh>
  private obstacles: Record<Obstacle['kind'], InstancedMesh>
  private shots: InstancedMesh
  private shotHalos: InstancedMesh
  private line: Mesh
  private debris: InstancedMesh
  private rings: { mesh: Mesh<RingGeometry, MeshBasicMaterial>; age: number; radius: number }[] = []
  private nextRing = 0
  private dummy = new Object3D()
  private point = new Vector3()
  private shake = 0
  private recoil = 0
  private seenTravel = 0

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    Object.assign(this.sun.shadow.camera, { left: -4, right: 4, top: 6, bottom: -6, near: 1, far: 16 })
    this.scene.add(this.sun, this.sun.target)

    this.line = new Mesh(new PlaneGeometry(40, 0.12), new MeshBasicMaterial({ color: palette.line }))
    this.line.rotation.x = -Math.PI / 2
    this.scene.add(this.line)

    const model = playerParts()
    this.key = new Mesh(model.key, painted)
    this.key.position.set(0, 0.36, 0.08)
    for (const side of [-1, 1]) {
      const foot = new Mesh(model.foot, painted)
      foot.position.x = side * tuning.player.width * 0.36
      this.feet.push(foot)
    }
    this.flash.position.set(0, 0.24, -tuning.player.length * 0.66)
    this.shield.position.y = 0.2
    this.pose.add(this.body, this.key, this.flash, ...this.feet)
    this.runner.add(this.pose, this.shield)
    for (const mesh of [this.body, this.key, ...this.feet]) mesh.castShadow = true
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
    this.shotHalos = this.instanced(flatRing(0.13, 0.18), see(palette.light, 0.9), world.shots, false)
    this.bullets = Object.fromEntries(
      bulletKinds.map((kind) => [kind, this.instanced(bulletModel(kind), painted, world.bullets)]),
    ) as unknown as Record<BulletKind, InstancedMesh>
    this.pickups = {
      coin: this.instanced(pickupModels.coin, painted, world.pickups),
      weapon: this.instanced(pickupModels.weapon, painted, world.pickups),
      shield: this.instanced(pickupModels.shield, painted, world.pickups),
      bomb: this.instanced(pickupModels.bomb, painted, world.pickups),
    }
    this.pickupRings = this.instanced(flatRing(0.3, 0.35), see(0xffffff, 0.8), world.pickups, false)
    this.pads = Object.fromEntries(
      Object.entries(padModels).map(([kind, model]) => [kind, this.instanced(model, painted, MAX_PADS)]),
    ) as unknown as Record<Pad['kind'], InstancedMesh>
    this.padRings = this.instanced(flatRing(0.26, 0.3), see(palette.player, 0.8), MAX_PADS, false)
    this.guards = this.instanced(guardModel, painted, COMPANIONS)
    this.helpers = this.instanced(helperModel, painted, COMPANIONS)
    this.debris = this.instanced(box(1, 1, 1), new MeshLambertMaterial(), world.debris)

    for (let i = 0; i < RINGS; i++) {
      const mesh = new Mesh(flatRing(0.88, 1), see(0xffffff, 0))
      mesh.position.y = 0.04
      this.rings.push({ mesh, age: RING_TRAVEL, radius: 0 })
      this.scene.add(mesh)
    }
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

  kick() {
    this.recoil = 1
  }

  addShake(amount: number) {
    this.shake = Math.min(1, this.shake + amount)
  }

  /** A wave that spreads over the floor from a point. */
  ring({ x, z }: Point, color: ColorRepresentation, radius: number) {
    const ring = this.rings[this.nextRing]
    this.nextRing = (this.nextRing + 1) % RINGS
    ring.age = 0
    ring.radius = radius
    ring.mesh.position.x = x
    ring.mesh.position.z = z
    ring.mesh.material.color.set(color)
  }

  /** Where a point is on screen, from 0 to 1. */
  project({ x, z }: Point, up: number) {
    this.point.set(x, up, z).project(this.camera)
    return { x: (this.point.x + 1) / 2, y: (1 - this.point.y) / 2 }
  }

  render(world: World, now: number, seconds: number) {
    const { player, travel, velocity } = world
    const step = world.death ? seconds * tuning.debris.deathPlaybackX : Math.max(0, travel - this.seenTravel)
    this.seenTravel = travel
    this.shake = Math.max(0, this.shake - seconds * 3)
    const shake = this.shake ** 2 * 0.12
    this.camera.position.set(
      player.x + Math.sin(now * 91) * shake,
      tuning.camera.height,
      player.z + this.cameraBehind + Math.sin(now * 113) * shake,
    )
    this.sun.position.set(player.x - 2.5, 7, player.z + 1.5)
    this.sun.target.position.set(player.x, 0, player.z)
    this.sun.target.updateMatrixWorld()
    this.scenery.update(player, world.darknessZ, now)
    this.line.position.set(player.x, 0.006, world.waves.lineZ)

    this.runner.visible = !world.death
    this.body.geometry = padModels[world.character]
    this.runner.position.set(player.x, Math.abs(Math.sin(travel * 9)) * 0.03, player.z)
    this.key.rotation.y = -travel * 5
    this.feet.forEach((foot, i) => (foot.position.z = Math.sin(travel * 9 + i * Math.PI) * 0.16))
    this.recoil = Math.max(0, this.recoil - step / RECOIL_TRAVEL)
    this.pose.rotation.x = MathUtils.clamp(velocity.z * 0.035, -0.18, 0.18) + this.recoil * 0.06
    this.pose.rotation.z = MathUtils.clamp(-velocity.x * 0.055, -0.28, 0.28)
    this.pose.position.z = this.recoil * 0.04
    this.flash.scale.setScalar(this.recoil)
    this.shield.scale.setScalar(world.shield ? 1 : Math.max(0, world.safeTravel / tuning.crates.shieldSafeTravel))

    this.placeByKind(this.bullets, world.bullets, (bullet) => {
      this.dummy.position.set(bullet.x, 0.22, bullet.z)
      this.dummy.rotation.set(0, Math.atan2(bullet.dx, bullet.dz), 0)
    })
    this.placeByKind(this.pickups, world.pickups, (pickup) => {
      this.dummy.position.set(pickup.x, 0.05 + Math.sin(travel * 4 + pickup.x * 9) * 0.04, pickup.z)
      this.dummy.rotation.set(0, travel * 2.5 + pickup.x * 9, 0)
    })
    this.place(this.pickupRings, world.pickups.items, world.pickups.count, (pickup, i) => {
      this.dummy.position.set(pickup.x, 0.01, pickup.z)
      this.dummy.scale.setScalar(pickup.kind === 'coin' ? 0 : 1 + Math.sin(travel * 5) * 0.12)
      this.pickupRings.setColorAt(i, pickupRingColor[pickup.kind])
    })
    this.pickupRings.instanceColor!.needsUpdate = true
    const pads = world.lobby?.pads ?? noPads
    this.placeByKind(this.pads, pads, (pad) => {
      this.dummy.position.set(pad.x, 0.02, pad.z)
      this.dummy.rotation.set(0, pad.kind === 'weapon' ? travel * 2.5 : 0, 0)
    })
    this.place(this.padRings, pads.items, pads.count, (pad) => {
      this.dummy.position.set(pad.x, 0.01, pad.z)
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
    this.place(this.shotHalos, world.shots.items, world.shots.count, (shot) => {
      this.dummy.position.set(shot.x, 0.2, shot.z)
    })
    this.placeByKind(this.enemies, world.enemies, (enemy) => {
      const hop = enemy.kind === 'turret' || enemy.kind === 'vehicle' || isBoss(enemy.kind) ? 0 : 0.08
      this.dummy.position.set(enemy.x, Math.abs(Math.sin(enemy.age * 6)) * hop, enemy.z)
      this.dummy.rotation.set(0, Math.atan2(enemy.dx, enemy.dz), 0)
      const aiming = enemy.kind === 'soldier' && enemy.untilShot > 0 && enemy.untilShot < TELEGRAPH_TRAVEL
      if (aiming) this.dummy.scale.setScalar(1.3 - (enemy.untilShot / TELEGRAPH_TRAVEL) * 0.3)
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

    for (const ring of this.rings) {
      ring.age = Math.min(RING_TRAVEL, ring.age + step)
      const spread = ring.age / RING_TRAVEL
      ring.mesh.visible = spread < 1
      ring.mesh.scale.setScalar(Math.max(0.01, ring.radius * (1 - (1 - spread) ** 2)))
      ring.mesh.material.opacity = 0.75 * (1 - spread)
    }

    this.renderer.render(this.scene, this.camera)
  }

  private instanced(
    geometry: BufferGeometry,
    material: MeshLambertMaterial | MeshBasicMaterial,
    room: Pool<unknown> | number,
    castShadow = true,
  ) {
    const capacity = typeof room === 'number' ? room : room.items.length
    const mesh = new InstancedMesh(geometry, material, capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = castShadow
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
}
