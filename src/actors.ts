import {
  BufferGeometry, Color, DynamicDrawUsage, EdgesGeometry, Float32BufferAttribute, Group, IcosahedronGeometry,
  InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D,
  type Scene, Vector3,
} from 'three'
import { type BulletKind, bulletKinds } from './arsenal.ts'
import { type BossKind, bossKinds, leapHeight } from './bosses.ts'
import { crowdKinds, type Enemy, type EnemyKind, enemyStats, isBoss } from './enemies.ts'
import { type CharacterKind, characterKinds } from './lobby.ts'
import { bossModels } from './models/bosses.ts'
import { characterModels } from './models/characters.ts'
import { crowdModels } from './models/crowd.ts'
import {
  bulletModel, guardModel, helperModel, padModels, pickupModels, shotModel, type StandingPad, stands,
} from './models/items.ts'
import type { Model } from './models/model.ts'
import { obstacleModels } from './models/props.ts'
import { palette } from './palette.ts'
import { faceted, Troop } from './rig.ts'
import { tuning } from './tuning.ts'
import type { BodyKind, Obstacle, Pickup, Point, World } from './world.ts'

// Instance colours multiply the model's own, so above 1 brightens it.
const plain = new Color(1, 1, 1)
const struck = new Color(2.6, 2.6, 2.6)
const iced = new Color(0.5, 1.2, 2)
const COMPANIONS = 40
const CRYSTALS = 64
const MAX_PADS = 24
const SHOT_HEIGHT = 0.24
const TELEGRAPH_TRAVEL = 0.35
/** The clock round the player. */
const MARKS = 12
const markEmpty = new Color(0x9fc9c6)
const markFull = new Color(palette.playerDeep)
const markReady = new Color(0xf0a81f)
const markStopped = new Color(0x2f7fd0)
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

/** The past self: pale, broken up and striped, so it is never taken for the player. */
const ghost = faceted.clone()
const ghostClock = { value: 0 }
ghost.onBeforeCompile = (shader, renderer) => {
  faceted.onBeforeCompile(shader, renderer)
  shader.uniforms.ghostClock = ghostClock
  shader.fragmentShader = `uniform float ghostClock;\n${shader.fragmentShader}`.replace(
    '#include <dithering_fragment>',
    /* glsl */ `
    vec2 cell = floor(gl_FragCoord.xy / 2.0);
    if (mod(cell.x + cell.y, 2.0) < 0.5) discard;
    float band = step(0.84, fract(gl_FragCoord.y / 26.0 - ghostClock * 2.0));
    float light = dot(gl_FragColor.rgb, vec3(0.33));
    gl_FragColor.rgb = mix(vec3(0.36, 0.38, 0.72), vec3(0.8, 0.84, 1.0), clamp(light * 0.9 + band, 0.0, 1.0));
    `,
  )
}
ghost.customProgramCacheKey = () => 'ghost'

const mapValues = <K extends string, V, R>(from: Record<K, V>, make: (value: V) => R) =>
  Object.fromEntries(Object.entries<V>(from).map(([key, value]) => [key, make(value)])) as Record<K, R>

const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value))

/** How an enemy was last seen, to tell how hard it is turning. */
type Posture = { yaw: number; age: number; bank: number }

/** Places every body, bullet and item where the world says it is, and makes it carry itself like a toy. */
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
  private echo: { kind: CharacterKind; troop: Troop } | null = null
  private shield = new Group()
  private marks: InstancedMesh
  private crystals: InstancedMesh
  private postures = new WeakMap<Enemy, Posture>()
  private middles = new Map<CharacterKind | EnemyKind, number>()
  private axis = new Vector3()
  private color = new Color()
  private matrix = new Matrix4()
  /** The spring of the recoil: how far back the player is pushed, and how fast that changes. */
  private kickBack = 0
  private kickSpeed = 0
  /** The player's speed, followed slowly, so that the difference says how they speed up. */
  private pace = 0
  private flash = 0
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
      bulletKinds.map((kind) => [kind, this.flat(bulletModel(kind), world.bullets.items.length)]),
    ) as Record<BulletKind, Troop>
    this.pickups = mapValues(pickupModels, (shape) => new Troop(scene, shape, world.pickups.items.length))
    this.pads = mapValues(padModels, (shape) => new Troop(scene, shape, MAX_PADS))
    this.guards = new Troop(scene, guardModel, COMPANIONS)
    this.helpers = new Troop(scene, helperModel, COMPANIONS)
    this.shots = this.flat(shotModel, world.shots.items.length)

    // A faceted glass shell with its edges drawn.
    const shell = new IcosahedronGeometry(1, 0)
    const glass = new MeshLambertMaterial({
      color: palette.playerPale, transparent: true, opacity: 0.2, depthWrite: false, flatShading: true,
    })
    const edges = new LineBasicMaterial({ color: palette.player, transparent: true, opacity: 0.85 })
    this.shield.add(new Mesh(shell, glass), new LineSegments(new EdgesGeometry(shell), edges))

    // One mark of the clock, at twelve o'clock on a ring of radius 1.
    const mark = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(
      [-0.08, 0, -1, 0.13, 0, -1.34, -0.13, 0, -1.34, -0.08, 0, -1, 0.08, 0, -1, 0.13, 0, -1.34], 3,
    ))
    this.marks = new InstancedMesh(mark, new MeshBasicMaterial(), MARKS)
    this.marks.setColorAt(0, markEmpty)
    const ice = new MeshLambertMaterial({
      color: palette.ice, transparent: true, opacity: 0.4, depthWrite: false, flatShading: true,
    })
    this.crystals = new InstancedMesh(new IcosahedronGeometry(1, 0), ice, CRYSTALS)
    for (const mesh of [this.marks, this.crystals]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.frustumCulled = false
    }
    scene.add(this.shield, this.marks, this.crystals)
  }

  get kinds(): BodyKind[] {
    return [...(Object.keys(this.models) as (CharacterKind | EnemyKind)[]), 'rock', 'wall']
  }

  /** The shape of anything that can break. */
  shape(kind: BodyKind): Model {
    if (kind === 'rock' || kind === 'wall') return { geometry: obstacleModels[kind], gait: 'walk', altitude: 0 }
    return this.models[kind]
  }

  kick() {
    this.kickSpeed += 1.1
  }

  flashClock() {
    this.flash = 1
  }

  /** The step is how far the player moved since the last frame. A hidden player is in pieces. */
  update(world: World, step: number, seconds: number, hidden: boolean) {
    const everything: Record<string, Troop>[] = [
      this.bodies, this.obstacles, this.bullets, this.pickups, this.pads,
      { guards: this.guards, helpers: this.helpers, shots: this.shots, ...(this.echo && { echo: this.echo.troop }) },
    ]
    for (const troops of everything) for (const kind in troops) troops[kind].clear()
    this.crystals.count = 0
    this.spring(step)
    this.placePlayer(world, step, seconds, hidden)
    for (let i = 0; i < world.enemies.count; i++) this.placeEnemy(world.enemies.items[i])
    this.placeRest(world)
    for (const troops of everything) for (const kind in troops) troops[kind].flush()
    this.crystals.visible = this.crystals.count > 0
    this.crystals.instanceMatrix.needsUpdate = true
  }

  /** Bullets are too many and too small to be worth a shadow. */
  private flat(shape: BufferGeometry, capacity: number) {
    const troop = new Troop(this.scene, shape, capacity)
    troop.mesh.castShadow = false
    return troop
  }

  private spring(step: number) {
    const parts = Math.ceil(step / 0.02)
    for (let i = 0; i < parts; i++) {
      this.kickSpeed -= (300 * this.kickBack + 20 * this.kickSpeed) * (step / parts)
      this.kickBack += this.kickSpeed * (step / parts)
    }
  }

  /** Puts the dummy down at a spot, facing a heading, and level. */
  private stand({ x, z }: Point, y: number, dx = 0, dz = 1, size = 1) {
    this.dummy.position.set(x, y, z)
    this.dummy.rotation.set(0, Math.atan2(dx, dz), 0, 'YXZ')
    this.dummy.scale.setScalar(size)
    return this.dummy
  }

  /**
   * Puts the dummy down as a body of this kind carrying itself: tin waddles and rattles, springs hop and wobble,
   * things on strings sway, floating things rock. Squash flattens it, below 0 it stretches.
   */
  private carry(kind: CharacterKind | EnemyKind, at: Point, yaw: number, s: number, effort: number, size = 1) {
    const { gait, altitude } = this.models[kind]
    let y = altitude
    let pitch = 0
    let roll = 0
    let squash = 0
    let wag = 0
    if (gait === 'walk') {
      const sway = Math.sin(s * Math.PI * 3.2)
      y += Math.abs(sway) * 0.028 * effort
      roll = sway * 0.085 * effort
      wag = Math.sin(s * Math.PI * 13) * 0.03 * effort
    } else if (gait === 'hop') {
      const phase = (((s * 1.4) % 1) + 1) % 1
      const lift = Math.sin(phase * Math.PI)
      const landing = Math.max(0, 1 - Math.min(phase, 1 - phase) / 0.14)
      y += lift * 0.16 * effort
      squash = (landing * 0.24 - lift * 0.1) * effort
      roll = Math.sin(s * Math.PI * 14) * 0.07 * landing * effort
    } else if (gait === 'fly') {
      y += Math.sin(s * 3) * 0.05 * effort
      roll = Math.sin(s * 2.2) * 0.14 * effort
      pitch = Math.sin(s * 3 + 1.2) * 0.07 * effort
    } else if (gait === 'swim') {
      y += Math.sin(s * 4) * 0.035 * effort
      wag = Math.sin(s * 5) * 0.11 * effort
      roll = Math.sin(s * 4 + 1.5) * 0.1 * effort
      pitch = Math.sin(s * 4 + 0.4) * 0.05 * effort
    } else {
      pitch = s * 4
    }
    this.dummy.position.set(at.x, y, at.z)
    this.dummy.rotation.set(pitch, yaw + wag, roll, 'YXZ')
    this.dummy.scale.set(size * (1 + squash * 0.7), size * (1 - squash), size * (1 + squash * 0.7))
    if (gait === 'roll') {
      // It turns about its own middle, not about the floor under it.
      const middle = this.middle(kind) * size
      this.dummy.position.x -= middle * Math.sin(pitch) * Math.sin(yaw)
      this.dummy.position.y += middle * (1 - Math.cos(pitch))
      this.dummy.position.z -= middle * Math.sin(pitch) * Math.cos(yaw)
    }
    return this.dummy
  }

  private middle(kind: CharacterKind | EnemyKind) {
    let middle = this.middles.get(kind)
    if (middle === undefined) {
      const { geometry } = this.models[kind]
      geometry.computeBoundingBox()
      middle = geometry.boundingBox!.max.y / 2
      this.middles.set(kind, middle)
    }
    return middle
  }

  private add(troop: Troop, tint = plain, stride = 0, effort = 1) {
    this.dummy.updateMatrix()
    troop.add(this.dummy.matrix, tint, stride, effort)
  }

  private placePlayer(world: World, step: number, seconds: number, hidden: boolean) {
    const { player, velocity, character, stride } = world
    this.effort += (Math.min(1, step * 40) - this.effort) * 0.25
    this.pace += (Math.hypot(velocity.x, velocity.z) - this.pace) * Math.min(1, seconds * 8)
    const surge = clamp(Math.hypot(velocity.x, velocity.z) - this.pace, 2)
    if (!hidden) {
      // Turning is small on purpose: the player always fires up the screen.
      const yaw = Math.atan2(clamp(velocity.x * 0.12, 0.45), -1)
      const at = { x: player.x, z: player.z + this.kickBack }
      const dummy = this.carry(character, at, yaw, stride, this.effort)
      // Speeding up it leans in and stretches, braking it rocks back, and a shot throws its nose up.
      dummy.rotation.x += surge * 0.12 - this.kickBack * 3
      dummy.rotation.z += clamp(velocity.x * 0.07, 0.3)
      dummy.scale.z *= 1 + surge * 0.05
      dummy.scale.y *= 1 - surge * 0.035
      this.add(this.bodies[character], plain, stride, this.effort)
    }
    if (world.echo) this.placeEcho(world.echo, character, stride - tuning.echo.behind)
    this.placeShield(world, hidden)
    this.placeClock(world, seconds, hidden)
  }

  private placeEcho(at: Point, character: CharacterKind, stride: number) {
    if (this.echo?.kind !== character) {
      if (this.echo) this.scene.remove(this.echo.troop.mesh)
      const troop = this.flat(this.models[character].geometry, 1)
      troop.mesh.material = ghost
      this.echo = { kind: character, troop }
    }
    ghostClock.value = stride
    this.carry(character, at, Math.PI, stride, 1, 1.06)
    this.add(this.echo.troop, plain, stride)
  }

  private placeShield({ player, character, shield, safeTravel, safeSeconds, stride }: World, hidden: boolean) {
    const safe = Math.max(safeTravel / tuning.crates.shieldSafeTravel, safeSeconds / tuning.revive.safeSeconds)
    const full = hidden ? 0 : shield ? 1 : Math.max(0, Math.min(1, safe))
    const { width, length } = tuning.characters[character]
    const radius = (Math.max(width, length) / 2 + 0.2) * full
    this.shield.visible = full > 0
    this.shield.scale.set(radius, radius * 0.75, radius)
    this.shield.position.set(player.x, 0.2, player.z)
    this.shield.rotation.y = stride * 1.5
  }

  private placeClock({ player, character, charge, stopTravel, stride }: World, seconds: number, hidden: boolean) {
    this.flash = Math.max(0, this.flash - seconds * 2.5)
    const stopped = stopTravel > 0
    const filled = (stopped ? stopTravel / tuning.stop.travel : charge) * MARKS
    this.marks.visible = filled > 0 && !hidden
    if (!this.marks.visible) return
    const { width, length } = tuning.characters[character]
    const radius = Math.max(width, length) / 2 + 0.12
    const ready = charge >= 1 && !stopped
    const swell = 1 + this.flash * 0.35 + (ready ? Math.sin(stride * 9) * 0.04 : 0)
    for (let i = 0; i < MARKS; i++) {
      const share = Math.max(0, Math.min(1, filled - i))
      this.dummy.position.set(player.x, 0.014, player.z)
      this.dummy.rotation.set(0, (-i / MARKS) * Math.PI * 2, 0)
      this.dummy.scale.setScalar(radius * swell)
      this.dummy.updateMatrix()
      this.marks.setMatrixAt(i, this.dummy.matrix)
      const full = stopped ? markStopped : ready ? markReady : markFull
      this.marks.setColorAt(i, this.color.lerpColors(markEmpty, full, share).lerp(markReady, this.flash))
    }
    this.marks.instanceMatrix.needsUpdate = true
    this.marks.instanceColor!.needsUpdate = true
  }

  private placeEnemy(enemy: Enemy) {
    const { kind, untilShot, tint, frozen, age, speedX, pushX, pushZ } = enemy
    const aims = kind in tuning.enemies && kind !== 'helicopter' && tuning.enemies[kind as keyof typeof tuning.enemies].behaviour === 'shoots'
    const swell = aims && untilShot > 0 && untilShot < TELEGRAPH_TRAVEL ? 1.3 - (untilShot / TELEGRAPH_TRAVEL) * 0.3 : 1
    const shade = tint > 0 ? struck : frozen > 0 ? iced : plain
    const stride = age * Math.max(0.6, speedX)
    if (isBoss(kind)) {
      this.placeBoss(enemy, kind, shade, stride)
      if (frozen > 0) this.encase(enemy)
      return
    }
    const yaw = Math.atan2(enemy.dx, enemy.dz)
    const dummy = this.carry(kind, enemy, yaw, stride, 1, swell)

    // Banking into turns.
    let posture = this.postures.get(enemy)
    if (!posture || age < posture.age) this.postures.set(enemy, (posture = { yaw, age, bank: 0 }))
    const passed = age - posture.age
    if (passed > 0) {
      const rate = Math.atan2(Math.sin(yaw - posture.yaw), Math.cos(yaw - posture.yaw)) / passed
      posture.bank += (clamp(-rate * 0.45, 0.55) - posture.bank) * Math.min(1, passed * 7)
      posture.yaw = yaw
      posture.age = age
    }
    dummy.rotation.z += posture.bank

    // A toy winding up its trick rears back and crouches.
    const { windup } = enemy
    dummy.rotation.x -= windup * 0.3
    dummy.scale.y *= 1 - windup * 0.18

    // A hit makes it jolt and rattle, a shove tips it away from the blow.
    const jolt = Math.max(0, tint) / tuning.hitTintTravel
    dummy.scale.x *= 1 + jolt * 0.14
    dummy.scale.y *= 1 - jolt * 0.14
    dummy.position.y += jolt * 0.04
    const push = Math.hypot(pushX, pushZ)
    if (push > 0.02) dummy.rotateOnWorldAxis(this.axis.set(pushZ / push, 0, -pushX / push), Math.min(0.55, push * 1.6))
    this.add(this.bodies[kind], shade, stride)
    if (frozen > 0) this.encase(enemy)
  }

  /** A boss leans, crouches, shakes or spins up as its attack comes near, and glows with it. */
  private placeBoss(enemy: Enemy, kind: BossKind, tint: Color, stride: number) {
    const { windup, age, dx, dz } = enemy
    const { crouch = 0, bow = 0, swell = 0, shake = 0, turn = 0 } = POSES[kind]
    const bob = this.models[kind].gait === 'swim' ? Math.sin(age * 3) * 0.04 : 0
    // Lifted as it bows, so the low end stays out of the floor.
    const clear = Math.abs(Math.sin(bow * windup)) * tuning.bosses[kind].length * 0.4
    this.stand(enemy, leapHeight(enemy) + bob + clear, dx, dz, 1 + swell * windup)
    this.dummy.position.x += Math.sin(age * 70) * shake * windup
    this.dummy.scale.y *= 1 - crouch * windup
    this.dummy.rotateY(turn * windup * windup)
    this.dummy.rotateX(bow * windup)
    this.add(this.bodies[kind], tint === plain ? charging.setScalar(1 + windup * 0.35) : tint, stride)
  }

  /** Cut ice round a frozen toy. */
  private encase(enemy: Enemy) {
    if (this.crystals.count === CRYSTALS) return
    const { width, length } = enemyStats[enemy.kind]
    this.dummy.position.set(enemy.x, this.models[enemy.kind].altitude + 0.16, enemy.z)
    this.dummy.rotation.set(0.2, Math.atan2(enemy.dx, enemy.dz) + 0.3, 0.15)
    this.dummy.scale.set(width * 0.72, Math.min(width, length) * 0.65, length * 0.72)
    this.dummy.updateMatrix()
    this.crystals.setMatrixAt(this.crystals.count++, this.matrix.copy(this.dummy.matrix))
  }

  private placeRest(world: World) {
    const { travel, arsenal, lobby } = world
    const each = <T>({ items, count }: { items: T[]; count: number }, place: (item: T) => void) => {
      for (let i = 0; i < count; i++) place(items[i])
    }
    each(world.obstacles, (obstacle) => {
      this.stand(obstacle, 0)
      this.add(this.obstacles[obstacle.kind], obstacle.tint > 0 ? struck : plain)
    })
    each(world.bullets, (bullet) => {
      this.stand(bullet, 0.22, bullet.dx, bullet.dz)
      this.add(this.bullets[bullet.kind])
    })
    each(world.shots, (shot) => {
      this.stand(shot, SHOT_HEIGHT, Math.sin(travel * 6), Math.cos(travel * 6))
      this.add(this.shots)
    })
    each(world.pickups, (pickup) => {
      this.stand(pickup, 0.05 + Math.sin(travel * 4 + pickup.x * 9) * 0.04)
      this.dummy.rotation.y = travel * 2.5 + pickup.x * 9
      this.add(this.pickups[pickup.kind], plain, travel)
    })
    for (const guard of arsenal.guards) {
      this.stand(guard, 0)
      this.dummy.rotation.y = travel * 6
      this.add(this.guards, plain, travel)
    }
    for (const helper of arsenal.helpers) {
      if (helper.respawnIn > 0) continue
      this.stand(helper, 0, 0, -1)
      this.add(this.helpers, plain, travel)
    }
    if (!lobby) return
    each(lobby.pads, (pad) => {
      if (!stands(pad.kind)) {
        this.carry(pad.kind, pad, 0, 0, 0)
        return this.add(this.bodies[pad.kind], plain, 0, 0)
      }
      this.stand(pad, 0.02)
      if (pad.kind === 'weapon') this.dummy.rotation.y = travel * 2.5
      this.add(this.pads[pad.kind], plain, travel)
    })
  }
}
