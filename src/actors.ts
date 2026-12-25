import {
  type BufferGeometry, Color, DynamicDrawUsage, EdgesGeometry, Group, IcosahedronGeometry,
  InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D,
  type Scene, Vector3,
} from 'three'
import { type BulletKind } from './arsenal.ts'
import { type BossKind, leapHeight } from './bosses.ts'
import { type Enemy, enemyStats, isBoss } from './enemies.ts'
import type { Glows } from './glows.ts'
import { type CharacterKind } from './lobby.ts'
import { bossModels } from './models/bosses.ts'
import { bulletModels, poseBullet, shotModel } from './models/bullets.ts'
import { crowdModels } from './models/crowd.ts'
import { guardModel, helperModel, padModels, pickupModels, type StandingPad, stands } from './models/items.ts'
import { FLIGHT, type Light, type Model } from './models/model.ts'
import { rockModels } from './models/rocks.ts'
import { shipModels } from './models/ships.ts'
import { palette } from './palette.ts'
import { painted, Troop } from './rig.ts'
import { hardOpen } from './save.ts'
import { triangles } from './shape.ts'
import { tuning } from './tuning.ts'
import type { BodyKind, Pickup, Point, World } from './world.ts'

// Instance colours multiply the model's own, so above 1 brightens it.
const plain = new Color(1, 1, 1)
const struck = new Color(4, 4, 4)
/** Under steady fire a boss flashes all the time, so faintly, or it would lose its own colour. */
const bossStruck = new Color(1.25, 1.2, 1.15)
const iced = new Color(0.5, 1.2, 2)
const dim = new Color(0.4, 0.4, 0.4)
const COMPANIONS = 40
const CRYSTALS = 64
const MAX_PADS = 24
/** The clock round the player. */
const MARKS = 12
const markEmpty = new Color(0x9fc9c6)
const markFull = new Color(palette.accent)
const markReady = new Color(0xf0a81f)
const markStopped = new Color(0x2f7fd0)
const charging = new Color()
/** How each boss gathers itself, at a full wind-up. A turn goes all the way round, so it ends where it began. */
const POSES: Record<BossKind, { crouch?: number; bow?: number; swell?: number; shake?: number; turn?: number }> = {
  maul: { crouch: 0.3, swell: 0.08, shake: 0.03 },
  spear: { shake: 0.035 },
  eye: { swell: 0.12 },
  ringkeeper: { turn: Math.PI * 2 },
  matriarch: { bow: 0.3 },
  metronome: { bow: -0.12 },
}

/** The past self: pale, broken up and striped, so it is never taken for the player. */
const ghost = painted.clone()
const ghostClock = { value: 0 }
ghost.onBeforeCompile = (shader, renderer) => {
  painted.onBeforeCompile(shader, renderer)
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

/** One model, how many of it can be drawn, and its halos. */
class Cast {
  readonly model: Model
  readonly troop: Troop
  private glows: Glows
  private at = new Vector3()

  constructor(scene: Scene, glows: Glows, model: Model, capacity: number) {
    this.model = model
    this.glows = glows
    this.troop = new Troop(scene, model.geometry, capacity)
  }

  /** Drawn where the dummy is. */
  add(dummy: Object3D, tint = plain, stride = 0, effort = 1, shine = 1) {
    dummy.updateMatrix()
    this.troop.add(dummy.matrix, tint, stride, effort)
    if (!this.model.lights || !shine) return
    for (const { at, size, color } of this.model.lights as Light[]) {
      const { x, y, z } = this.at.fromArray(at).applyMatrix4(dummy.matrix)
      this.glows.add(x, y, z, size * dummy.scale.x, color, shine)
    }
  }
}

/** Places every body, bullet and item where the world says it is, and makes it carry itself. */
export class Actors {
  private scene: Scene
  private dummy = new Object3D()
  private bodies: Record<BodyKind, Cast>
  private bullets: Record<BulletKind, Cast>
  private pickups: Record<Pickup['kind'], Cast>
  private pads: Record<StandingPad, Cast>
  private rest: Record<'guard' | 'helper' | 'shot', Cast>
  private echo: { kind: CharacterKind; troop: Troop } | null = null
  private shield = new Group()
  private marks: InstancedMesh
  private crystals: InstancedMesh
  private postures = new WeakMap<Enemy, Posture>()
  private axis = new Vector3()
  private color = new Color()
  /** The spring of the recoil: how far back the player is pushed, and how fast that changes. */
  private kickBack = 0
  private kickSpeed = 0
  /** The player's speed, followed slowly, so that the difference says how they speed up. */
  private pace = 0
  private flash = 0
  /** How far into its stride the player is moving, so a still player stands still. */
  private effort = 0

  constructor(scene: Scene, glows: Glows, world: World) {
    this.scene = scene
    const casts = <K extends string>(models: Record<K, () => Model>, capacity: number) =>
      mapValues(models, (make) => new Cast(scene, glows, make(), capacity))
    this.bodies = {
      ...casts(shipModels, 4), ...casts(crowdModels, world.enemies.items.length), ...casts(bossModels, 2),
      ...casts(rockModels, world.obstacles.items.length),
    }
    this.bullets = casts(bulletModels, world.bullets.items.length)
    this.pickups = casts(pickupModels, world.pickups.items.length)
    this.pads = casts(padModels, MAX_PADS)
    this.rest = {
      guard: new Cast(scene, glows, guardModel(), COMPANIONS), helper: new Cast(scene, glows, helperModel(), COMPANIONS),
      shot: new Cast(scene, glows, shotModel(), world.shots.items.length),
    }

    // A painted glass shell with its edges drawn.
    const shell = new IcosahedronGeometry(1, 0)
    const glass = new MeshLambertMaterial({
      color: palette.accent, transparent: true, opacity: 0.2, depthWrite: false, flatShading: true,
    })
    const edges = new LineBasicMaterial({ color: palette.accent, transparent: true, opacity: 0.85 })
    this.shield.add(new Mesh(shell, glass), new LineSegments(new EdgesGeometry(shell), edges))

    // One mark of the clock, at twelve o'clock on a ring of radius 1.
    const mark = triangles(
      [-0.08, 0, -1, 0.13, 0, -1.34, -0.13, 0, -1.34, -0.08, 0, -1, 0.08, 0, -1, 0.13, 0, -1.34],
    )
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

  get kinds() {
    return Object.keys(this.bodies) as BodyKind[]
  }

  /** The shape of anything that can break. */
  shape(kind: BodyKind): BufferGeometry {
    return this.bodies[kind].model.geometry
  }

  kick() {
    this.kickSpeed += 1.1
  }

  flashClock() {
    this.flash = 1
  }

  /** The step is how far the player moved since the last frame. A hidden player is in pieces. */
  update(world: World, step: number, seconds: number, hidden: boolean) {
    const everything = [this.bodies, this.bullets, this.pickups, this.pads, this.rest].flatMap((casts) =>
      Object.values<Cast>(casts).map(({ troop }) => troop))
    if (this.echo) everything.push(this.echo.troop)
    for (const troop of everything) troop.clear()
    this.crystals.count = 0
    this.spring(step)
    this.placePlayer(world, step, seconds, hidden)
    for (let i = 0; i < world.enemies.count; i++) this.placeEnemy(world.enemies.items[i])
    this.placeRest(world)
    for (const troop of everything) troop.flush()
    this.crystals.visible = this.crystals.count > 0
    this.crystals.instanceMatrix.needsUpdate = true
  }

  private spring(step: number) {
    const parts = Math.ceil(step / 0.02)
    for (let i = 0; i < parts; i++) {
      this.kickSpeed -= (300 * this.kickBack + 20 * this.kickSpeed) * (step / parts)
      this.kickBack += this.kickSpeed * (step / parts)
    }
  }

  /** Puts the dummy at a spot, facing a heading, and level. The height is above where everything flies. */
  private stand({ x, z }: Point, up = 0, dx = 0, dz = 1, size = 1) {
    this.dummy.position.set(x, FLIGHT + up, z)
    this.dummy.rotation.set(0, Math.atan2(dx, dz), 0, 'YXZ')
    this.dummy.scale.setScalar(size)
    return this.dummy
  }

  /** Puts the dummy down as a body of this kind carrying itself, `s` cells into its way. */
  private carry(kind: BodyKind, at: Point, yaw: number, s: number, effort: number, size = 1) {
    const { gait } = this.bodies[kind].model
    let y = Math.sin(s * 3) * 0.04 * effort
    let pitch = 0
    let roll = 0
    let wag = 0
    if (gait === 'glide') {
      roll = Math.sin(s * 2.2) * 0.12 * effort
      pitch = Math.sin(s * 3 + 1.2) * 0.05 * effort
    } else if (gait === 'tumble') {
      roll = s * 2.6
    } else if (gait === 'swim') {
      wag = Math.sin(s * 5) * 0.14 * effort
      roll = Math.sin(s * 4 + 1.5) * 0.1 * effort
    }
    this.dummy.position.set(at.x, FLIGHT + y, at.z)
    this.dummy.rotation.set(pitch, yaw + wag, roll, 'YXZ')
    this.dummy.scale.setScalar(size)
    return this.dummy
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
      this.bodies[character].add(dummy, plain, stride, this.effort, 0.55 + 0.45 * this.effort)
    }
    if (world.echo) this.placeEcho(world.echo, character, stride - tuning.echo.behind)
    this.placeShield(world, hidden)
    this.placeClock(world, seconds, hidden)
  }

  private placeEcho(at: Point, character: CharacterKind, stride: number) {
    if (this.echo?.kind !== character) {
      if (this.echo) this.scene.remove(this.echo.troop.mesh)
      const troop = new Troop(this.scene, this.shape(character), 1)
      troop.mesh.material = ghost
      this.echo = { kind: character, troop }
    }
    ghostClock.value = stride
    this.carry(character, at, Math.PI, stride, 1, 1.06)
    this.dummy.updateMatrix()
    this.echo.troop.add(this.dummy.matrix, plain, stride)
  }

  private placeShield({ player, character, shield, safeTravel, safeSeconds, stride }: World, hidden: boolean) {
    const safe = Math.max(safeTravel / tuning.crates.shieldSafeTravel, safeSeconds / tuning.revive.safeSeconds)
    const full = hidden ? 0 : shield ? 1 : Math.max(0, Math.min(1, safe))
    const { width, length } = tuning.characters[character]
    const radius = (Math.max(width, length) / 2 + 0.2) * full
    this.shield.visible = full > 0
    this.shield.scale.set(radius, radius * 0.75, radius)
    this.shield.position.set(player.x, FLIGHT, player.z)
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
      this.dummy.position.set(player.x, 0.05, player.z)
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
    const { kind, tint, frozen, age, speedX, pushX, pushZ } = enemy
    const shade = tint > 0 ? struck : frozen > 0 ? iced : plain
    const stride = age * Math.max(0.6, speedX)
    if (isBoss(kind)) {
      this.placeBoss(enemy, kind, shade === struck ? bossStruck : shade, stride)
      if (frozen > 0) this.encase(enemy)
      return
    }
    const yaw = Math.atan2(enemy.dx, enemy.dz)
    const dummy = this.carry(kind, enemy, yaw, stride, 1)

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

    // Winding up it rears back.
    const { windup } = enemy
    dummy.rotation.x -= windup * 0.3

    // A hit makes it jolt, a shove tips it away from the blow.
    const jolt = Math.max(0, tint) / tuning.hitTintTravel
    dummy.scale.x *= 1 + jolt * 0.14
    dummy.scale.y *= 1 - jolt * 0.14
    const push = Math.hypot(pushX, pushZ)
    if (push > 0.02) dummy.rotateOnWorldAxis(this.axis.set(pushZ / push, 0, -pushX / push), Math.min(0.55, push * 1.6))
    this.bodies[kind].add(dummy, shade, stride, 1 + windup, 1 + windup)
    if (frozen > 0) this.encase(enemy)
  }

  /** A boss leans, crouches, shakes or spins up as its attack comes near, and glows with it. */
  private placeBoss(enemy: Enemy, kind: BossKind, tint: Color, stride: number) {
    const { windup, age, dx, dz } = enemy
    const { crouch = 0, bow = 0, swell = 0, shake = 0, turn = 0 } = POSES[kind]
    this.stand(enemy, leapHeight(enemy) + Math.sin(age * 3) * 0.04, dx, dz, 1 + swell * windup)
    this.dummy.position.x += Math.sin(age * 70) * shake * windup
    this.dummy.scale.y *= 1 - crouch * windup
    this.dummy.rotateY(turn * windup * windup)
    this.dummy.rotateX(bow * windup)
    this.bodies[kind].add(this.dummy, tint === plain ? charging.setScalar(1 + windup * 0.15) : tint, stride, 1 + windup, 1 + windup)
  }

  /** Cut ice round a frozen body. */
  private encase(enemy: Enemy) {
    if (this.crystals.count === CRYSTALS) return
    const { width, length } = enemyStats[enemy.kind]
    this.dummy.position.set(enemy.x, FLIGHT, enemy.z)
    this.dummy.rotation.set(0.2, Math.atan2(enemy.dx, enemy.dz) + 0.3, 0.15)
    this.dummy.scale.set(width * 0.72, Math.min(width, length) * 0.65, length * 0.72)
    this.dummy.updateMatrix()
    this.crystals.setMatrixAt(this.crystals.count++, this.dummy.matrix)
  }

  private placeRest(world: World) {
    const { travel, arsenal, lobby } = world
    const each = <T>({ items, count }: { items: T[]; count: number }, place: (item: T) => void) => {
      for (let i = 0; i < count; i++) place(items[i])
    }
    each(world.obstacles, ({ kind, x, z, angle, tint }) => {
      this.stand({ x, z })
      // A hulk only turns about its own length, or it wouldn't fit its hitbox.
      if (kind !== 'hulk') this.dummy.rotation.set(angle * 0.7, angle, angle * 0.4)
      this.bodies[kind].add(this.dummy, tint > 0 ? struck : plain, travel)
    })
    each(world.bullets, (bullet) => {
      poseBullet(this.stand(bullet, 0, bullet.dx, bullet.dz), bullet)
      this.bullets[bullet.kind].add(this.dummy, plain, travel)
    })
    each(world.shots, (shot) => this.rest.shot.add(this.stand(shot), plain, travel))
    each(world.pickups, (pickup) => {
      this.stand(pickup, Math.sin(travel * 4 + pickup.x * 9) * 0.04)
      this.dummy.rotation.y = travel * 2.5 + pickup.x * 9
      this.pickups[pickup.kind].add(this.dummy, plain, travel)
    })
    for (const guard of arsenal.guards) this.rest.guard.add(this.stand(guard), plain, travel)
    for (const helper of arsenal.helpers) {
      if (helper.respawnIn <= 0) this.rest.helper.add(this.stand(helper, 0, 0, -1), plain, travel)
    }
    if (!lobby) return
    each(lobby.pads, (pad) => {
      if (!stands(pad.kind)) {
        this.carry(pad.kind, pad, Math.PI, 0, 0, tuning.lobby.shelfSize)
        return this.bodies[pad.kind].add(this.dummy, plain, 0, 0, 0.4)
      }
      this.stand(pad, 0, 0, 1, tuning.lobby.padSize)
      if (pad.kind === 'weapon') this.dummy.rotation.y = travel * 2.5
      this.pads[pad.kind].add(this.dummy, pad.kind === 'hard' && !hardOpen(lobby.save) ? dim : plain, travel)
    })
  }
}
