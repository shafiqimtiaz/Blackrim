import {
  type BufferGeometry, Color, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, PlaneGeometry, type Scene, SphereGeometry, TorusGeometry, Vector3,
} from 'three'
import { type BulletKind } from './arsenal.ts'
import { type BossKind, leapHeight } from './bosses.ts'
import { type Enemy, enemyStats, isBoss } from './enemies.ts'
import type { Glows } from './glows.ts'
import { type CharacterKind } from './lobby.ts'
import { bossModels } from './models/bosses.ts'
import { bulletModels, poseBullet, shotModel } from './models/bullets.ts'
import { crowdModels } from './models/crowd.ts'
import { bladesModel, gunModels } from './models/evolution.ts'
import { captainModel, crownModel, gateModel, guardModel, helperModel, padModels, pickupModels, powerModel, type StandingPad, stands, wayModel } from './models/items.ts'
import { FLIGHT, type Model } from './models/model.ts'
import { rockModels } from './models/rocks.ts'
import { shipModels } from './models/ships.ts'
import { palette } from './palette.ts'
import { coldness, moonSize, pointsIn } from './paths.ts'
import { painted, Troop } from './rig.ts'
import { hardOpen } from './save.ts'
import { triangles } from './shape.ts'
import { tuning } from './tuning.ts'
import type { BodyKind, Pickup, Point, World } from './world.ts'

// Instance colours multiply the model's own, so above 1 brightens it.
const plain = new Color(1, 1, 1)
const struck = new Color(4, 4, 4)
/** The player's own shots stay behind what they are fired at. */
const quiet = new Color(0.35, 0.35, 0.38)
/** Under steady fire a boss flashes all the time, so faintly, or it would lose its own colour. */
const bossStruck = new Color(1.25, 1.2, 1.15)
const iced = new Color(0.5, 1.2, 2)
const dim = new Color(0.4, 0.4, 0.4)
/** An ally is painted over, pale like the player. */
const turned = new Color(-0.95, -0.95, -1)
/** Cold dark grey, so a dead hull is not taken for a live one. */
const dead = new Color(0.12, 0.14, 0.18)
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
/** What the twists add: pale with orange, as all that is the player's. */
const heavy = new Color(0.95, 0.6, 0.35)
const mooned = new Color(2.6, 1.6, 0.8)
const lassoLine = new Color(0x70482e)
const rope = new Color(0x6a6f80)
const trailIce = new Color(palette.ice).multiplyScalar(0.25)
const cometIce = new Color(0x4fa8ff).multiplyScalar(0.6)
/** A Sulky moon is black: it shows against its own halo and the ring round it. */
const sulking = new Color(0.04, 0.03, 0.05)
const sulkRing = new Color(palette.accent)
/** Room for the lasso's path, the ice, and the moon's line and ring. */
const RIBBONS = 140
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

/** The casts of what a ship grows. */
type Grown = 'blades' | 'guns' | 'heavyGuns'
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

  /** Drawn where the dummy is. An engine, being a light at the back, burns with a flame this long. */
  add(dummy: Object3D, tint = plain, stride = 0, effort = 1, shine = 1, flame = 0) {
    dummy.updateMatrix()
    this.troop.add(dummy.matrix, tint, stride, effort)
    if (!this.model.lights || !shine) return
    for (const { at, size, color } of this.model.lights) {
      const { x, y, z } = this.at.fromArray(at).applyMatrix4(dummy.matrix)
      this.glows.add(x, y, z, size * dummy.scale.x, color, shine)
      if (!flame || at[2] > -0.2) continue
      // More links in a longer one, or it would fall apart into dots.
      const links = Math.ceil(4 * Math.max(1, flame ** 2))
      for (let i = 1; i <= links; i++) {
        const along = i / links
        this.glows.add(x, y, z + along * flame * 0.72, size * (1 - along * 0.6), color, shine * (1 - along * 0.75))
      }
    }
  }
}

/** Places every body, bullet and item where the world says it is, and makes it carry itself. */
export class Actors {
  private scene: Scene
  private glows: Glows
  private dummy = new Object3D()
  private bodies: Record<BodyKind, Cast>
  private bullets: Record<BulletKind, Cast>
  private pickups: Record<Pickup['kind'], Cast>
  private pads: Record<StandingPad, Cast>
  private rest: Record<'guard' | 'helper' | 'shot' | 'captain' | 'crown' | 'power' | 'pup' | 'moon' | 'way' | 'gate' | Grown, Cast>
  private echo: { kind: CharacterKind; troop: Troop } | null = null
  /** Every cast's, emptied and filled each frame. */
  private troops: Troop[]
  private shield = new Group()
  private marks: InstancedMesh
  private crystals: InstancedMesh
  /** Flat strips on the floor, under all that flies. */
  private ribbons: InstancedMesh
  private postures = new WeakMap<Enemy, Posture>()
  private axis = new Vector3()
  private color = new Color()
  /** The recoil: how far back the player is pushed, and how fast that changes. */
  private kickBack = 0
  private kickSpeed = 0
  /** The player's speed, and how much of it is sideways, both evened out. */
  private pace = 0
  private slip = 0
  /** The level of heat its engines show. */
  private glow = 0
  private flash = 0
  /** How far the grown parts are out, which trails their level. */
  private blades = 0
  private guns = 0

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
      captain: new Cast(scene, glows, captainModel(), COMPANIONS),
      crown: new Cast(scene, glows, crownModel(), 1),
      power: new Cast(scene, glows, powerModel(), COMPANIONS),
      pup: new Cast(scene, glows, bulletModels.well(), 1),
      moon: new Cast(scene, glows, rockModels.asteroid(), 1),
      way: new Cast(scene, glows, wayModel(), 2),
      gate: new Cast(scene, glows, gateModel(), 1),
      blades: new Cast(scene, glows, bladesModel(), 1),
      guns: new Cast(scene, glows, gunModels[0](), 1),
      heavyGuns: new Cast(scene, glows, gunModels[1](), 1),
    }
    this.glows = glows
    this.troops = [this.bodies, this.bullets, this.pickups, this.pads, this.rest].flatMap((casts) =>
      Object.values<Cast>(casts).map(({ troop }) => troop))

    // A smooth bubble with a bright rim, and a second ring that tumbles round the ship like a gyroscope's.
    const glass = new MeshBasicMaterial({ color: palette.accent, transparent: true, opacity: 0.1, depthWrite: false })
    const line = new MeshBasicMaterial({ color: palette.rim })
    const round = new TorusGeometry(1, 0.014, 6, 72).rotateX(Math.PI / 2)
    this.shield.add(new Mesh(new SphereGeometry(1, 32, 16), glass), new Mesh(round, line), new Mesh(round.clone().rotateX(0.9), line))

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
    const strip = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    // Solid: see-through strips would show a rung at every joint.
    this.ribbons = new InstancedMesh(strip, new MeshBasicMaterial(), RIBBONS)
    this.ribbons.setColorAt(0, plain)
    for (const mesh of [this.marks, this.crystals, this.ribbons]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.frustumCulled = false
    }
    scene.add(this.shield, this.marks, this.crystals, this.ribbons)
  }

  get kinds() {
    return Object.keys(this.bodies) as BodyKind[]
  }

  /** The shape of anything that can break. */
  shape(kind: BodyKind): BufferGeometry {
    return this.bodies[kind].model.geometry
  }

  /** The slower a weapon, the harder it kicks: a fast one would only make the ship shiver. */
  kick(every: number) {
    this.kickSpeed += Math.min(1.1, every)
  }

  flashClock() {
    this.flash = 1
  }

  /** The step is how far the player moved since the last frame. A hidden player is in pieces. */
  update(world: World, step: number, seconds: number, hidden: boolean) {
    for (const troop of this.troops) troop.clear()
    this.echo?.troop.clear()
    this.crystals.count = 0
    this.recoil(step)
    if (!hidden) this.placePlayer(world, step)
    if (world.echo) this.placeEcho(world.echo, world.character, world.stride - tuning.echo.behind, world.aim)
    this.placeShield(world, hidden)
    this.placeClock(world, seconds, hidden)
    world.enemies.each((enemy) => this.placeEnemy(enemy))
    this.placeTwists(world, hidden)
    this.placeRest(world)
    for (const troop of this.troops) troop.flush()
    this.echo?.troop.flush()
    this.crystals.visible = this.crystals.count > 0
    this.crystals.instanceMatrix.needsUpdate = true
  }

  private recoil(step: number) {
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

  /** Puts the dummy down as a body of this kind `s` cells into its way. */
  private carry(kind: BodyKind, at: Point, yaw: number, s: number, size = 1) {
    this.dummy.position.set(at.x, FLIGHT, at.z)
    this.dummy.rotation.set(0, yaw, this.bodies[kind].model.tumbles ? s * 2.6 : 0, 'YXZ')
    this.dummy.scale.setScalar(size)
    return this.dummy
  }

  private placePlayer(world: World, step: number) {
    const { player, velocity, character, stride, shave, aim, size, twists, heatLevel } = world
    // It settles with travel, not time, so a stopped ship hangs in the middle of its turn.
    const settling = stride ? Math.min(1, step * 4) : 1
    this.pace += (Math.hypot(velocity.x, velocity.z) - this.pace) * settling
    this.slip += (velocity.x - this.slip) * settling
    // Turning is small on purpose: the player fires up the screen, unless a twist turns the ship.
    const yaw = aim ? Math.PI - aim : Math.atan2(clamp(this.slip * 0.12, 0.45), -1)
    const dummy = this.carry(character, { x: player.x, z: player.z + this.kickBack }, yaw, stride, shave)
    dummy.rotation.x -= clamp(this.pace * 0.03, 0.15)
    dummy.rotation.z += clamp(this.slip * 0.13, 0.6)
    const burn = clamp(this.pace * 0.2, 1)
    // Easing in and out over a third of a cell or so.
    this.glow += (heatLevel - this.glow) * settling * 0.75
    this.bodies[character].add(dummy, plain, stride, 1, (0.6 + 0.4 * burn) * (1 + this.glow * 0.3), burn * (1 + this.glow * 0.5))
    // It lights up from below, and its tail turns white.
    this.glows.add(player.x, FLIGHT - 0.1, player.z + size.length * 0.2, size.length * 2.4, palette.flame, this.glow * 0.3)
    this.glows.add(player.x, FLIGHT, player.z + size.length * 0.55, size.length * 0.7, palette.white, this.glow * 0.5)
    this.placeGrown(world, step)
    // Over the tail, clear of the nose and of what it fires.
    for (let i = 0; i < twists.size; i++) {
      this.rest.power.add(this.stand({ x: player.x, z: player.z + size.length * (0.2 + i * 0.3) }, 0.2), plain, stride, 1, 0.5)
    }
  }

  /** Blades and barrels, on the dummy as the ship left it, so they turn and tilt with it. */
  private placeGrown({ character, shave, blades, guns, stride }: World, step: number) {
    const { ease } = tuning.evolve
    this.blades = Math.min(blades, this.blades + step / ease)
    this.guns = Math.min(guns, this.guns + step / ease)
    const { width, length } = tuning.characters[character]
    const grow = (cast: Cast, across: number, along: number) => {
      if (!along) return
      this.dummy.scale.set(width * across, 1, length * along).multiplyScalar(shave)
      cast.add(this.dummy, plain, stride)
    }
    // The second level draws the blades further out, and slides a thicker barrel over the first.
    const reach = Math.min(1, this.blades) + Math.max(0, this.blades - 1) * 0.4
    grow(this.rest.blades, reach, reach)
    grow(this.rest.guns, 1, Math.min(1, this.guns))
    grow(this.rest.heavyGuns, 1, Math.max(0, this.guns - 1))
  }

  private placeEcho(at: Point, character: CharacterKind, stride: number, aim: number) {
    if (this.echo?.kind !== character) {
      if (this.echo) {
        const { mesh } = this.echo.troop
        this.scene.remove(mesh)
        mesh.geometry.dispose()
        mesh.dispose()
      }
      const troop = new Troop(this.scene, this.shape(character), 1)
      troop.mesh.material = ghost
      this.echo = { kind: character, troop }
    }
    ghostClock.value = stride
    this.carry(character, at, Math.PI - aim, stride, 1.06)
    this.dummy.updateMatrix()
    this.echo.troop.add(this.dummy.matrix, plain, stride)
  }

  private placeShield({ player, size, shield, safeTravel, safeSeconds, stride }: World, hidden: boolean) {
    const safe = Math.max(safeTravel / tuning.crates.shieldSafeTravel, safeSeconds / tuning.revive.safeSeconds)
    const full = hidden ? 0 : shield ? 1 : Math.max(0, Math.min(1, safe))
    const radius = (Math.max(size.width, size.length) / 2 + 0.2) * full
    this.shield.visible = full > 0
    this.shield.scale.set(radius, radius * 0.75, radius)
    this.shield.position.set(player.x, FLIGHT, player.z)
    this.shield.rotation.y = stride * 1.5
  }

  private placeClock({ player, size, charge, stopTravel, stride }: World, seconds: number, hidden: boolean) {
    this.flash = Math.max(0, this.flash - seconds * 2.5)
    const stopped = stopTravel > 0
    const filled = (stopped ? stopTravel / tuning.stop.travel : charge) * MARKS
    this.marks.visible = filled > 0 && !hidden
    if (!this.marks.visible) return
    const radius = Math.max(size.width, size.length) / 2 + 0.12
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
      // A boss's top is mostly off the screen, so its crown sits below it.
      const under = { x: enemy.x, z: enemy.z + enemyStats[kind].length / 2 + 0.6 }
      if (enemy.bounty) this.crown(under, 0.8, leapHeight(enemy) + 0.6)
      if (frozen > 0) this.encase(enemy)
      return
    }
    // A carrier drifts from side to side with its nose held, or it would waddle.
    const yaw = kind === 'courier' || kind === 'geode' ? 0 : Math.atan2(enemy.dx, enemy.dz)
    const dummy = this.carry(kind, enemy, yaw, stride)
    // A pin reels as it slides.
    if (enemy.slide) dummy.rotation.y += enemy.slide * 14

    // Banking into turns.
    let posture = this.postures.get(enemy)
    if (!posture || age < posture.age) this.postures.set(enemy, (posture = { yaw, age, bank: 0 }))
    const passed = age - posture.age
    if (passed > 0) {
      const rate = Math.atan2(Math.sin(yaw - posture.yaw), Math.cos(yaw - posture.yaw)) / passed
      posture.bank += (clamp(-rate * 0.3, 0.4) - posture.bank) * Math.min(1, passed * 3)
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
    const { width, length } = enemyStats[kind]
    const ring = Math.max(width, length) + 0.25
    if (enemy.bounty) this.crown(enemy, ring, 0.1)
    if (!enemy.captain) return
    this.rest.captain.add(this.stand(enemy, 0, 0, 1, ring), plain, stride)
    if (enemy.loot) this.rest.power.add(this.stand(enemy, 0.3, 0, 1, 1.5), plain, stride)
  }

  /** The rival's mark, `size` cells across like a captain's ring round the same spot. */
  private crown(at: Point, size: number, up: number) {
    this.rest.crown.add(this.stand(at, up, 0, 1, size), plain, 0)
  }

  /** A boss leans, crouches, shakes or spins up as its attack comes near, and glows with it. */
  private placeBoss(enemy: Enemy, kind: BossKind, tint: Color, stride: number) {
    const { windup, age, dx, dz } = enemy
    const { crouch = 0, bow = 0, swell = 0, shake = 0, turn = 0 } = POSES[kind]
    this.stand(enemy, leapHeight(enemy), dx, dz, 1 + swell * windup)
    this.dummy.position.x += Math.sin(age * 70) * shake * windup
    this.dummy.scale.y *= 1 - crouch * windup
    this.dummy.rotateY(turn * windup * windup)
    this.dummy.rotateX(bow * windup)
    this.bodies[kind].add(this.dummy, tint === plain ? charging.setScalar(1 + windup * 0.15) : tint, stride, 1 + windup, 1 + windup)
  }

  /** The paths, the moon, and the light the ship gathers or burns at its nose. */
  private placeTwists(world: World, hidden: boolean) {
    const { player, twists, trail, moon, size, travel, aim } = world
    this.ribbons.count = 0
    const path = (cells: number, width: number, color: Color) => {
      for (let i = Math.max(1, trail.length - pointsIn(cells)); i < trail.length; i++) {
        this.ribbon(trail[i - 1], trail[i], width, color)
      }
    }
    const comet = world.combos.has('comet')
    if (twists.has('coldTrail')) {
      path(coldness(world).length, tuning.twists.coldTrail.width * (comet ? 0.55 : 0.45), comet ? cometIce : trailIce)
    }
    if (twists.has('lasso')) path(tuning.twists.lasso.length, 0.025, lassoLine)
    if (moon) {
      this.ribbon(player, moon, 0.02, rope)
      this.stand(moon, 0, 0, 1, moonSize(moon, world.combos) / tuning.obstacles.asteroid.width).rotation.set(travel, travel * 2, 0)
      const dark = world.combos.has('darkMoon')
      const across = moonSize(moon, world.combos)
      this.rest.moon.add(this.dummy, dark ? sulking : mooned, travel)
      this.glows.add(moon.x, 0, moon.z, across * (dark ? 2.6 : 1.6), palette.accent, dark ? 1.3 : 0.5)
      if (dark) this.circle(moon, across * 0.8, 0.035, sulkRing)
    }
    this.ribbons.visible = this.ribbons.count > 0
    this.ribbons.instanceMatrix.needsUpdate = true
    this.ribbons.instanceColor!.needsUpdate = true
    if (hidden) return
    const gathered = world.rested / tuning.twists.heldBreath.seconds
    if (gathered > 0.05) {
      this.glows.add(player.x, 0.05, player.z, 0.5 + gathered * 1.1, palette.accent, 0.3 + gathered * 0.9)
      this.glows.add(player.x, 0.05, player.z, 0.2 + gathered * 0.4, palette.needle, gathered)
    }
    if (!world.ramming) return
    if (comet) {
      this.glows.add(player.x, 0.05, player.z, 1.7, palette.ice, 1.1)
      this.circle(player, Math.max(size.width, size.length) / 2 + 0.16, 0.05, cometIce)
    }
    // Just past the nose and over it, or the hull would hide the light.
    const nose = size.length / 2 + 0.06
    const [x, z] = [player.x + Math.sin(aim) * nose, player.z - Math.cos(aim) * nose]
    this.glows.add(x, FLIGHT + 0.25, z, 0.8, palette.flame, 3)
    this.glows.add(x, FLIGHT + 0.25, z, 0.34, palette.needle, 3)
  }

  private circle({ x, z }: Point, radius: number, width: number, color: Color) {
    const sides = 12
    const at = (i: number) => {
      const angle = (i / sides) * Math.PI * 2
      return { x: x + Math.sin(angle) * radius, z: z + Math.cos(angle) * radius }
    }
    for (let i = 0; i < sides; i++) this.ribbon(at(i), at(i + 1), width, color)
  }

  /** One strip from a spot to the next. */
  private ribbon(from: Point, to: Point, width: number, color: Color) {
    if (this.ribbons.count === RIBBONS) return
    const [x, z] = [to.x - from.x, to.z - from.z]
    this.dummy.position.set((from.x + to.x) / 2, 0.06, (from.z + to.z) / 2)
    this.dummy.rotation.set(0, Math.atan2(x, z), 0, 'YXZ')
    this.dummy.scale.set(width, 1, Math.hypot(x, z) + width * 0.3)
    this.dummy.updateMatrix()
    this.ribbons.setColorAt(this.ribbons.count, color)
    this.ribbons.setMatrixAt(this.ribbons.count++, this.dummy.matrix)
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
    world.obstacles.each( ({ kind, x, z, angle, tint }) => {
      this.stand({ x, z })
      // A hulk only turns about its own length, or it wouldn't fit its hitbox.
      if (kind !== 'hulk') this.dummy.rotation.set(angle * 0.7, angle, angle * 0.4)
      this.bodies[kind].add(this.dummy, tint > 0 ? struck : plain, travel)
    })
    world.bullets.each((bullet) => {
      poseBullet(this.stand(bullet, 0, bullet.dx, bullet.dz), bullet)
      const weighty = bullet.power > 1
      if (weighty) this.dummy.scale.multiplyScalar((1 + Math.min(3, bullet.power - 1) * 0.3) * bullet.grown)
      this.bullets[bullet.kind].add(this.dummy, weighty ? heavy : quiet, travel, 1, weighty ? 1 : 0.5)
    })
    world.shots.each((shot) => this.rest.shot.add(this.stand(shot), plain, travel))
    world.pickups.each((pickup) => {
      const wrecked = pickup.kind === 'wreck'
      if (wrecked) {
        // The dead ship, dark and rolling over.
        this.stand(pickup).rotation.set(Math.sin(travel * 0.8) * 0.4, travel * 0.5, travel * 0.9)
        this.bodies[world.wreck!.character].add(this.dummy, dead, 0, 0, 0)
      }
      this.stand(pickup, (wrecked ? 0.2 : 0) + Math.sin(travel * 4 + pickup.x * 9) * 0.04)
      this.dummy.rotation.y = travel * 2.5 + pickup.x * 9
      this.pickups[pickup.kind].add(this.dummy, plain, travel)
    })
    world.allies.each((ally) => {
      // Without its lights: those say what an enemy does.
      this.bodies[ally.kind].add(this.carry(ally.kind, ally, Math.atan2(ally.dx, ally.dz), travel), turned, travel, 1, 0)
    })
    for (const { x } of world.fork?.ways ?? []) {
      this.rest.way.add(this.stand({ x, z: world.borders[world.borders.length - 1] }, 0, 0, -1), plain, travel)
    }
    if (world.gate) this.rest.gate.add(this.stand(world.gate), plain, travel)
    if (world.pup) this.rest.pup.add(this.stand(world.pup), plain, travel)
    for (const guard of arsenal.guards) this.rest.guard.add(this.stand(guard), plain, travel)
    for (const helper of arsenal.helpers) {
      if (helper.respawnIn <= 0) this.rest.helper.add(this.stand(helper, 0, 0, -1), plain, travel)
    }
    if (!lobby) return
    lobby.pads.each((pad) => {
      if (!stands(pad.kind)) {
        this.carry(pad.kind, pad, Math.PI, 0, tuning.lobby.shelfSize)
        // One not yet won is only its dark shape, with no lights.
        const won = lobby.save.won.includes(pad.kind)
        return this.bodies[pad.kind].add(this.dummy, won ? plain : dead, 0, 0, won ? 0.4 : 0)
      }
      this.stand(pad, 0, 0, 1, tuning.lobby.padSize)
      if (pad.kind === 'weapon') this.dummy.rotation.y = travel * 2.5
      this.pads[pad.kind].add(this.dummy, pad.kind === 'hard' && !hardOpen(lobby.save) ? dim : plain, travel)
    })
  }
}
