import {
  type BufferGeometry, Color, Mesh, MeshBasicMaterial, Object3D, RingGeometry, type Scene, TorusGeometry,
} from 'three'
import { type BulletKind, bulletKinds } from './arsenal.ts'
import { type BossKind, bossKinds, leapHeight } from './bosses.ts'
import { crowdKinds, type Enemy, type EnemyKind, isBoss } from './enemies.ts'
import { type CharacterKind, characterKinds } from './lobby.ts'
import { hardOpen } from './save.ts'
import { bossModels } from './models/bosses.ts'
import { characterModels } from './models/characters.ts'
import { crowdModels } from './models/crowd.ts'
import {
  bulletModel, guardModel, helperModel, padModels, pickupModels, poseBullet, shotModel, type StandingPad, stands,
} from './models/items.ts'
import type { Model } from './models/model.ts'
import { obstacleModels } from './models/props.ts'
import { palette } from './palette.ts'
import { Troop } from './rig.ts'
import { tuning } from './tuning.ts'
import type { Obstacle, Pickup, Point, World } from './world.ts'

// Instance colours multiply the model's own, so above 1 brightens it.
const plain = new Color(1, 1, 1)
const struck = new Color(2.6, 2.6, 2.6)
const iced = new Color(0.5, 1.2, 2)
const ghostly = new Color(1.5, 1.9, 1.9)
const dim = new Color(0.4, 0.4, 0.4)
const COMPANIONS = 40
const MAX_PADS = 24
const SHOT_HEIGHT = 0.24
const RECOIL_TRAVEL = 0.14
const TELEGRAPH_TRAVEL = 0.35
const charging = new Color()
/** How each boss gathers itself, at a full wind-up. A turn goes all the way round, so it ends where it began. */
const POSES: Record<BossKind, { crouch?: number; bow?: number; swell?: number; shake?: number; turn?: number }> = {
  jackbox: { crouch: 0.25, shake: 0.03 },
  express: { shake: 0.06 },
  steamboat: { swell: 0.12 },
  carousel: { turn: Math.PI * 2 },
  nutcracker: { bow: 0.3 },
  clock: { bow: -0.25 },
}

const mapValues = <K extends string, V, R>(from: Record<K, V>, make: (value: V) => R) =>
  Object.fromEntries(Object.entries<V>(from).map(([key, value]) => [key, make(value)])) as Record<K, R>

/** Places every body, bullet and item where the world says it is. */
export class Actors {
  private scene: Scene
  private dummy = new Object3D()
  private models: Record<CharacterKind | EnemyKind, Model>
  private bodies: Record<CharacterKind | EnemyKind, Troop>
  private obstacles: Record<Obstacle['kind'], Troop>
  private bullets: Record<BulletKind, Troop>
  private pickups: Record<Pickup['kind'], Troop>
  private pads: Record<StandingPad, Troop>
  private guards: Troop
  private helpers: Troop
  private shots: Troop
  private shield: Mesh
  private charge: Mesh<RingGeometry, MeshBasicMaterial>
  private recoil = 0
  /** How far into its stride the player is moving, so a still player stands still. */
  private effort = 0

  constructor(scene: Scene, world: World) {
    this.scene = scene
    this.models = mapValues({ ...characterModels, ...crowdModels, ...bossModels }, (make: () => Model) => make())
    const herd = world.enemies.items.length
    this.bodies = Object.fromEntries([
      ...characterKinds.map((kind) => [kind, new Troop(scene, this.models[kind].geometry, 4)]),
      ...crowdKinds.map((kind) => [kind, new Troop(scene, this.models[kind].geometry, herd)]),
      ...bossKinds.map((kind) => [kind, new Troop(scene, this.models[kind].geometry, 2)]),
    ]) as Record<CharacterKind | EnemyKind, Troop>
    this.obstacles = mapValues(obstacleModels, (shape) => new Troop(scene, shape, world.obstacles.items.length))
    this.bullets = Object.fromEntries(
      bulletKinds.map((kind) => [kind, new Troop(scene, bulletModel(kind), world.bullets.items.length)]),
    ) as Record<BulletKind, Troop>
    this.pickups = mapValues(pickupModels, (shape) => new Troop(scene, shape, world.pickups.items.length))
    this.pads = mapValues(padModels, (shape) => new Troop(scene, shape, MAX_PADS))
    this.guards = new Troop(scene, guardModel, COMPANIONS)
    this.helpers = new Troop(scene, helperModel, COMPANIONS)
    this.shots = new Troop(scene, shotModel, world.shots.items.length)
    this.shield = this.halo(new TorusGeometry(0.42, 0.025, 4, 9).rotateX(Math.PI / 2), 0.2)
    this.charge = this.halo(new RingGeometry(0.5, 0.55, 40).rotateX(-Math.PI / 2), 0.012)
  }

  kick() {
    this.recoil = 1
  }

  /** The step is how far the player moved since the last frame. */
  update(world: World, step: number) {
    this.recoil = Math.max(0, this.recoil - step / RECOIL_TRAVEL)
    const everything: Record<string, Troop>[] = [
      this.bodies, this.obstacles, this.bullets, this.pickups, this.pads,
      { guards: this.guards, helpers: this.helpers, shots: this.shots },
    ]
    for (const troops of everything) for (const kind in troops) troops[kind].clear()
    this.placePlayer(world, step)
    for (let i = 0; i < world.enemies.count; i++) this.placeEnemy(world.enemies.items[i])
    this.placeRest(world)
    for (const troops of everything) for (const kind in troops) troops[kind].flush()
  }

  private halo<Shape extends BufferGeometry>(shape: Shape, y: number) {
    const material = new MeshBasicMaterial({ color: palette.player, transparent: true, opacity: 0.8, depthWrite: false })
    const mesh = new Mesh(shape, material)
    mesh.position.y = y
    this.scene.add(mesh)
    return mesh
  }

  /** Puts the dummy down at a spot, facing a heading, and level. */
  private stand({ x, z }: Point, y: number, dx = 0, dz = 1, size = 1) {
    this.dummy.position.set(x, y, z)
    this.dummy.rotation.set(0, Math.atan2(dx, dz), 0)
    this.dummy.scale.setScalar(size)
    return this.dummy
  }

  private body(kind: CharacterKind | EnemyKind, at: Point, dx: number, dz: number, stride: number, effort: number, tint = plain, size = 1) {
    const { gait, altitude } = this.models[kind]
    const hop = gait === 'hop' ? Math.abs(Math.sin(stride * 1.4 * Math.PI)) * 0.1 : 0
    const bob = gait === 'fly' || gait === 'swim' ? Math.sin(stride * 3) * 0.04 : 0
    this.stand(at, altitude + (hop + bob) * effort, dx, dz, size)
    if (gait === 'roll') this.dummy.rotation.x = stride * 4
    if (gait === 'walk') this.dummy.rotateZ(Math.sin(stride * Math.PI * 2) * 0.05 * effort)
    this.dummy.updateMatrix()
    this.bodies[kind].add(this.dummy.matrix, tint, stride, effort)
  }

  private placePlayer(world: World, step: number) {
    const { player, velocity, character, stride, shield, safeTravel, charge, stopTravel } = world
    this.effort += (Math.min(1, step * 40) - this.effort) * 0.25
    if (!world.death) {
      // Turning is small on purpose: the player always fires up the screen.
      const lean = Math.max(-0.45, Math.min(0.45, velocity.x * 0.12))
      const back = { x: player.x, z: player.z + this.recoil * 0.04 }
      this.body(character, back, lean, -1, stride, this.effort)
    }
    if (world.echo) this.body(character, world.echo, 0, -1, stride - tuning.echo.behind, 1, ghostly)
    const safe = Math.max(safeTravel / tuning.crates.shieldSafeTravel, world.safeSeconds / tuning.revive.safeSeconds)
    this.shield.scale.setScalar(world.death ? 0 : shield ? 1 : Math.max(0, Math.min(1, safe)))
    this.shield.position.set(player.x, 0.2, player.z)
    const filled = stopTravel > 0 ? stopTravel / tuning.stop.travel : charge
    this.charge.visible = filled > 0 && !world.death
    this.charge.position.set(player.x, 0.012, player.z)
    this.charge.geometry.setDrawRange(0, Math.round(filled * 40) * 6)
    this.charge.material.opacity = charge >= 1 || stopTravel > 0 ? 1 : 0.45
  }

  private placeEnemy(enemy: Enemy) {
    const { kind, untilShot, tint, frozen, age, speedX } = enemy
    const aims = kind in tuning.enemies && kind !== 'helicopter' && tuning.enemies[kind as keyof typeof tuning.enemies].behaviour === 'shoots'
    const swell = aims && untilShot > 0 && untilShot < TELEGRAPH_TRAVEL ? 1.3 - (untilShot / TELEGRAPH_TRAVEL) * 0.3 : 1
    const shade = tint > 0 ? struck : frozen > 0 ? iced : plain
    if (isBoss(kind)) return this.boss(enemy, kind, shade)
    this.body(kind, enemy, enemy.dx, enemy.dz, age * Math.max(0.6, speedX), 1, shade, swell)
  }

  /** A boss leans, crouches, shakes or spins up as its attack comes near, and glows with it. */
  private boss(enemy: Enemy, kind: BossKind, tint: Color) {
    const { windup, age, speedX, dx, dz } = enemy
    const { crouch = 0, bow = 0, swell = 0, shake = 0, turn = 0 } = POSES[kind]
    const bob = this.models[kind].gait === 'swim' ? Math.sin(age * 3) * 0.04 : 0
    // Lifted as it bows, so the low end stays out of the floor.
    const clear = Math.abs(Math.sin(bow * windup)) * tuning.bosses[kind].length * 0.4
    this.stand(enemy, leapHeight(enemy) + bob + clear, dx, dz, 1 + swell * windup)
    this.dummy.position.x += Math.sin(age * 70) * shake * windup
    this.dummy.scale.y *= 1 - crouch * windup
    this.dummy.rotateY(turn * windup * windup)
    this.dummy.rotateX(bow * windup)
    this.dummy.updateMatrix()
    const glow = tint === plain ? charging.setScalar(1 + windup * 0.35) : tint
    this.bodies[kind].add(this.dummy.matrix, glow, age * Math.max(0.6, speedX))
  }

  private placeRest(world: World) {
    const { travel, arsenal, lobby } = world
    const put = (troop: Troop, tint = plain, stride = travel) => {
      this.dummy.updateMatrix()
      troop.add(this.dummy.matrix, tint, stride)
    }
    const each = <T>({ items, count }: { items: T[]; count: number }, place: (item: T) => void) => {
      for (let i = 0; i < count; i++) place(items[i])
    }
    each(world.obstacles, (obstacle) => {
      this.stand(obstacle, 0)
      put(this.obstacles[obstacle.kind], obstacle.tint > 0 ? struck : plain)
    })
    each(world.bullets, (bullet) => {
      poseBullet(this.stand(bullet, 0.22, bullet.dx, bullet.dz), bullet)
      put(this.bullets[bullet.kind])
    })
    each(world.shots, (shot) => {
      this.stand(shot, SHOT_HEIGHT, Math.sin(travel * 6), Math.cos(travel * 6))
      put(this.shots)
    })
    each(world.pickups, (pickup) => {
      this.stand(pickup, 0.05 + Math.sin(travel * 4 + pickup.x * 9) * 0.04)
      this.dummy.rotation.y = travel * 2.5 + pickup.x * 9
      put(this.pickups[pickup.kind])
    })
    for (const guard of arsenal.guards) {
      this.stand(guard, 0)
      this.dummy.rotation.y = travel * 6
      put(this.guards)
    }
    for (const helper of arsenal.helpers) {
      if (helper.respawnIn > 0) continue
      this.stand(helper, 0, 0, -1)
      put(this.helpers)
    }
    if (!lobby) return
    each(lobby.pads, (pad) => {
      if (!stands(pad.kind)) return this.body(pad.kind, pad, 0, 1, 0, 0, plain, tuning.lobby.shelfSize)
      this.stand(pad, 0.02)
      if (pad.kind === 'weapon') this.dummy.rotation.y = travel * 2.5
      put(this.pads[pad.kind], pad.kind === 'hard' && !hardOpen(lobby.save) ? dim : plain)
    })
  }
}
