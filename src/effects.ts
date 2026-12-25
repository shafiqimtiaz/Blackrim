import {
  AdditiveBlending, BatchedMesh, BufferGeometry, Color, type ColorRepresentation, DoubleSide, DynamicDrawUsage,
  Float32BufferAttribute, InstancedMesh, type Material, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion,
  RingGeometry, type Scene, Vector3,
} from 'three'
import { isBoss } from './enemies.ts'
import { Glows } from './glows.ts'
import { FLIGHT } from './models/model.ts'
import { enemyColor, palette } from './palette.ts'
import { fall, swallowed } from './physics.ts'
import { hull } from './shape.ts'
import { type Chunk, cut, type Cut, type Gravity, Shards, solid } from './shards.ts'
import { tuning } from './tuning.ts'
import type { BodyKind, GameEvent, Point, World } from './world.ts'

const PIECES = 700
/** Room for the chunks of every body. It grows if the models turn out bigger. */
const VERTICES = 320_000
const SPLINTERS = 320
const RINGS = 32
const LIGHTS = 240
const THREADS = 8
const RING_TRAVEL = 0.55
const STREAK_TRAVEL = 0.3
const MUZZLE_TRAVEL = 0.1
const THREAD_TRAVEL = 0.4
/** Halos lie under the flight height, so that whatever flies, enemy shots above all, is drawn over them. */
const UNDER = 0
const LOW = 0.14
/** Over the disc of the hole, to show on its black. */
const ON_HOLE = 0.55
const WHITE = new Color(1, 1, 1)
const ROCK = 0x9a95a8

type Break = Extract<GameEvent, { type: 'break' }>
/** Whatever plays out and is gone. A negative age has not begun yet. The player's own also runs during a Full Stop. */
type Passing = { x: number; z: number; age: number; life: number; own: boolean; color: Color }
/** A sharp crystal flung from a point: how far it gets, and its size. */
type Splinter = Passing & { y: number; dx: number; dy: number; dz: number; length: number; width: number }
type Ring = Passing & { from: number; to: number; strength: number }
/** A soft halo. An ember drifts, and falls towards the hole. */
type Light = Passing & { y: number; vx: number; vz: number; size: number; strength: number; ember: boolean }
/** A whole body drawn out into the hole. */
type Thread = Passing & { id: number; dx: number; dz: number }

/** A fixed number of things. When all are taken the oldest makes way. */
class Cycle<T extends Passing> {
  readonly items: T[]
  private at = 0

  constructor(count: number, extra: () => Omit<T, keyof Passing>) {
    this.items = Array.from({ length: count }, () =>
      ({ x: 0, z: 0, age: 0, life: 0, own: false, color: new Color(), ...extra() }) as T)
  }

  start(x: number, z: number, life: number, color: ColorRepresentation, delay = 0, own = false) {
    const item = this.items[this.at]
    this.at = (this.at + 1) % this.items.length
    Object.assign(item, { x, z, life, own, age: -delay }).color.set(color)
    return item
  }

  clear() {
    for (const item of this.items) item.age = item.life = 0
  }
}

/** Moves a thing on. Its share of life gone by, or -1 while it is not to be seen. */
function pass(item: Passing, travel: number, own: number) {
  if (item.age >= item.life) return -1
  item.age += item.own ? Math.max(own, travel) : travel
  return item.age < 0 || item.age >= item.life ? -1 : item.age / item.life
}

const ease = (share: number) => 1 - (1 - share) ** 3

/** Everything that flies off, flashes or spreads. It runs on travel, so it hangs still when time stops. */
export class Effects {
  private glows: Glows
  /** The flares on the hole itself, which the shared halos would be painted over by. */
  private flares: Glows
  private shards = new Shards(PIECES)
  private pieces: BatchedMesh
  private room = VERTICES
  private bodies = new Map<BodyKind, { cuts: Cut[]; whole: Cut }>()
  /** Kinds still to be cut, one a frame, so that the first of each to break costs nothing. */
  private uncut: BodyKind[]
  private shapeOf: (kind: BodyKind) => BufferGeometry
  private splinters = new Cycle<Splinter>(SPLINTERS, () => ({ y: 0, dx: 0, dy: 0, dz: 1, length: 0, width: 0 }))
  private rings = new Cycle<Ring>(RINGS, () => ({ from: 0, to: 0, strength: 0 }))
  private lights = new Cycle<Light>(LIGHTS, () => ({ y: 0, vx: 0, vz: 0, size: 0, strength: 0, ember: false }))
  private threads = new Cycle<Thread>(THREADS, () => ({ id: 0, dx: 0, dz: 1 }))
  private splinterMesh: InstancedMesh
  private ringMesh: InstancedMesh
  /** A boss goes in stages: bursts, a collapse inwards, then the last wave. */
  private doom = { x: 0, z: 0, age: Infinity }
  private world!: World
  private gravity: Gravity = {
    pull: (at) => fall(this.world, at),
    eaten: (at) => {
      if (!swallowed(this.world, at)) return false
      this.light(at.x, ON_HOLE, at.z, 0.4, palette.rim, 1.3, 0.22)
      return true
    },
  }
  private matrix = new Matrix4()
  private stretch = new Matrix4()
  private turn = new Quaternion()
  private place = new Vector3()
  private size = new Vector3()
  private ahead = new Vector3()
  private tint = new Color()

  constructor(scene: Scene, glows: Glows, shapeOf: (kind: BodyKind) => BufferGeometry, kinds: BodyKind[]) {
    this.glows = glows
    this.flares = new Glows(scene, 6)
    this.shapeOf = shapeOf
    this.uncut = [...kinds]
    const skin = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide })
    // Broken crystal keeps a little light of its own.
    skin.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.16 + vec3(0.014, 0.016, 0.028);')
    }
    this.pieces = new BatchedMesh(THREADS + PIECES, VERTICES, 1, skin)
    this.pieces.frustumCulled = false
    this.pieces.perObjectFrustumCulled = false
    this.pieces.sortObjects = false
    // The first instances exist from the start so the shader can be compiled before the first kill.
    const first = this.body(this.uncut.pop()!).whole.id
    for (let i = 0; i < THREADS; i++) {
      this.pieces.addInstance(first)
      this.pieces.setColorAt(i, WHITE)
      this.pieces.setVisibleAt(i, false)
    }

    const needle = hull([{ z: -0.5, width: 0, up: 0 }, { z: 0.15, width: 1, up: 0.5 }, { z: 0.5, width: 0, up: 0 }])
    // One flank lit and one shaded, so that a splinter reads as cut crystal.
    const shades = Array.from({ length: needle.getAttribute('position').count }, (_, i) => (Math.floor(i / 3) % 2 ? 0.5 : 1))
    needle.setAttribute('color', new Float32BufferAttribute(shades.flatMap((shade) => [shade, shade, shade]), 3))
    this.splinterMesh = this.instances(scene, needle, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), SPLINTERS)
    const thin = new RingGeometry(0.982, 1, 96).rotateX(-Math.PI / 2)
    const glow = new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
    this.ringMesh = this.instances(scene, thin, glow, RINGS)
    scene.add(this.pieces)
  }

  /** A body comes apart. The player's own pieces are kept, so that they can be wound back. */
  shatter({ kind, x, z, dx, dz, pushX, pushZ }: Break, kept: boolean) {
    const boss = isBoss(kind)
    const enemy = boss || kind in tuning.enemies
    const rock = kind === 'asteroid' || kind === 'fragment' || kind === 'hulk'
    const mass = boss ? 40
      : enemy ? tuning.enemies[kind as keyof typeof tuning.enemies].mass
        : rock ? tuning.obstacles[kind].mass : 1
    const heft = Math.max(0.6, Math.min(1.12, mass ** -0.18))
    this.shards.burst(this.body(kind).cuts, x, FLIGHT, z, Math.atan2(dx, dz), pushX, pushZ, heft, Math.random, kept, boss ? 5 : 1.1)

    const color = enemy ? enemyColor(kind as keyof typeof tuning.enemies) : rock ? ROCK : palette.accent
    const hot = enemy ? color : palette.needle
    const size = boss ? 2 : Math.max(0.8, Math.min(1.5, mass ** 0.22))
    this.burst(x, z, size, color, hot, 0)
    if (!boss) return
    for (let i = 1; i <= 5; i++) {
      const angle = i * 2.4
      this.burst(x + Math.sin(angle) * 0.6, z + Math.cos(angle) * 0.45, 1 + (i % 2) * 0.4, color, hot, i * 0.16)
    }
    Object.assign(this.doom, { x, z, age: 0 })
    // The collapse: everything rushes back to the middle, and then the last wave goes out.
    this.wave(x, z, 3, 0.1, color, 1, 0.45, 0.85)
    for (let i = 0; i < 36; i++) {
      const angle = Math.random() * Math.PI * 2
      const away = 1.3 + Math.random() * 1.2
      const [ax, az] = [Math.sin(angle) * away, Math.cos(angle) * away]
      this.splinter(x + ax, LOW, z + az, -ax, 0, -az, i % 3 ? color : palette.needle, 0.5, 0.025, 0.4, 0.85)
    }
    this.light(x, UNDER, z, 2.4, palette.needle, 3, 0.5, 1.25)
    this.light(x, UNDER, z, 6, color, 1.2, 0.8, 1.25)
    this.wave(x, z, 0.2, 4, palette.needle, 1, 0.9, 1.25)
    this.wave(x, z, 0.1, 2.6, color, 0.8, 1, 1.35)
    this.fling(x, z, 40, 3, color, palette.needle, 1.25)
  }

  /** Winds the player's pieces back: 1 is the whole body again, after which they are let go. */
  rewind(progress: number) {
    this.shards.rewind(progress)
    if (progress >= 1) this.shards.release()
  }

  /** The hole takes a whole body: it is drawn out into a thread and is gone, with a flare on the rim. */
  swallow({ x, z, kind }: Point & { kind: BodyKind }, { player, rimZ }: World) {
    const toX = player.x - x
    const toZ = rimZ + tuning.hole.radius - z
    const away = Math.hypot(toX, toZ) || 1
    const thread = this.threads.start(x, z, THREAD_TRAVEL, WHITE)
    Object.assign(thread, { id: this.body(kind).whole.id, dx: toX / away, dz: toZ / away })
    this.light(x, ON_HOLE, z, 1.3, palette.flame, 1.2, THREAD_TRAVEL)
    this.light(x, ON_HOLE, z, 0.55, palette.needle, 2, THREAD_TRAVEL * 0.7)
  }

  /** Thin quick slivers in the colour of what struck. */
  spark({ x, z }: Point, color: ColorRepresentation) {
    for (let i = 0; i < 2; i++) {
      const angle = Math.random() * Math.PI * 2
      const far = 0.2 + Math.random() * 0.25
      this.splinter(x, LOW, z, Math.sin(angle) * far, 0.1, Math.cos(angle) * far,
        i ? color : palette.needle, 0.16, 0.014, 0.18)
    }
    this.light(x, UNDER, z, 0.35, color, 0.8, 0.1)
  }

  /** A blast: a flash, a wave, and everything loose thrown outwards. */
  blast({ x, z }: Point, radius: number) {
    this.wave(x, z, 0.1, radius, palette.rim, 1.2)
    this.flash({ x, z }, radius)
    this.shards.shove(x, z, radius * tuning.collide.blastReach, 2.5)
  }

  /** Two bodies knock together. */
  knock(at: Point) {
    this.shards.shove(at.x, at.z, 0.9, 1.4)
    this.spark(at, palette.rim)
  }

  /** A thin wave that spreads from a point. */
  ring({ x, z }: Point, color: ColorRepresentation, radius: number, own = false) {
    this.wave(x, z, 0.1, radius, color, 0.9, RING_TRAVEL, 0, own)
  }

  flash({ x, z }: Point, radius: number) {
    // Its own clock, or the flash of a Full Stop would hang over the ship until time ran again.
    this.light(x, UNDER, z, radius * 1.1, palette.needle, 1.6, 0.16, 0, true)
    this.light(x, UNDER, z, radius * 2.4, palette.flame, 0.6, 0.3, 0, true)
  }

  /** A thin bright line past the player, along the side that was nearly hit. */
  streak(near: Point, player: Point) {
    const x = player.x + (near.x - player.x) * 0.6
    const z = player.z + (near.z - player.z) * 0.6
    // Square to the line from the player to what nearly hit.
    const away = Math.hypot(near.x - player.x, near.z - player.z) || 1
    let [dx, dz] = [-(near.z - player.z) / away, (near.x - player.x) / away]
    if (dz < 0) [dx, dz] = [-dx, -dz]
    this.splinter(x, 0.2, z, dx * 0.4, 0, dz * 0.4, palette.needle, 1.5, 0.03, STREAK_TRAVEL, 0, true)
    this.light(x, UNDER, z, 0.8, palette.accent, 0.8, STREAK_TRAVEL, 0, true)
  }

  /** The loop of a lasso lights up as it closes. */
  loop(points: Point[]) {
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      // A splinter that all but stays put: its way is only which side it points to.
      this.splinter((a.x + b.x) / 2, 0.2, (a.z + b.z) / 2, (b.x - a.x) * 1e-3, 0, (b.z - a.z) * 1e-3,
        palette.accent, length * 2.5, 0.05, 0.6, 0, true)
    })
  }

  muzzle(x: number, z: number) {
    this.light(x, 0.2, z, 0.34, palette.flame, 1.3, MUZZLE_TRAVEL, 0, true)
    this.light(x, 0.2, z, 0.16, palette.needle, 1.5, MUZZLE_TRAVEL, 0, true)
  }

  /** Travel is the world's clock, own is the player's, which also runs during a Full Stop. */
  update(travel: number, own: number, world: World) {
    this.world = world
    const next = this.uncut.pop()
    if (next) this.body(next)
    this.collapse(travel)
    this.shards.step(travel, this.gravity)
    this.drawPieces()
    this.drawThreads(travel, own)
    this.drawSplinters(travel, own)
    this.drawRings(travel, own)
    this.flares.clear()
    this.drawLights(travel, own)
    this.flares.flush()
  }

  clear() {
    this.shards.clear()
    this.splinters.clear()
    this.rings.clear()
    this.lights.clear()
    this.threads.clear()
    this.doom.age = Infinity
  }

  private burst(x: number, z: number, size: number, color: number, hot: number, delay: number) {
    this.light(x, UNDER, z, 0.8 * size, palette.needle, 2.6, 0.14, delay)
    this.light(x, UNDER, z, 1.5 * size, color, 0.7, 0.28, delay)
    // Only something heavy is worth a wave.
    if (size > 1.3) this.wave(x, z, 0.1, 0.8 * size, hot, 0.6, 0.4, delay)
    this.fling(x, z, Math.round(5 * size), size, color, hot, delay)
  }

  /** Splinters in the body's colour, a few of them white-hot, and embers that drift off to the hole. */
  private fling(x: number, z: number, count: number, size: number, color: number, hot: number, delay: number) {
    for (let i = 0; i < count; i++) {
      const angle = ((i + Math.random()) / count) * Math.PI * 2
      const far = (0.25 + Math.random() * 0.75) * size
      this.splinter(x, LOW, z, Math.sin(angle) * far, (Math.random() - 0.4) * 0.5, Math.cos(angle) * far,
        i % 4 ? color : palette.needle, (0.14 + Math.random() * 0.2) * size, 0.028 + Math.random() * 0.025,
        0.3 + Math.random() * 0.3, delay)
    }
    for (let i = 0; i < count / 3; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = (0.3 + Math.random() * 0.6) * size
      const ember = this.light(x, 0.15, z, 0.11, i % 2 ? hot : palette.flame, 1.8, 0.9 + Math.random() * 1.4, delay)
      ember.ember = true
      ember.vx = Math.sin(angle) * speed
      ember.vz = Math.cos(angle) * speed
    }
  }

  private splinter(
    x: number, y: number, z: number, dx: number, dy: number, dz: number, color: ColorRepresentation,
    length: number, width: number, life: number, delay = 0, own = false,
  ) {
    Object.assign(this.splinters.start(x, z, life, color, delay, own), { y, dx, dy, dz, length, width })
  }

  private wave(
    x: number, z: number, from: number, to: number, color: ColorRepresentation, strength: number,
    life = RING_TRAVEL, delay = 0, own = false,
  ) {
    Object.assign(this.rings.start(x, z, life, color, delay, own), { from, to, strength })
  }

  private light(
    x: number, y: number, z: number, size: number, color: ColorRepresentation, strength: number, life: number,
    delay = 0, own = false,
  ) {
    const light = this.lights.start(x, z, life, color, delay, own)
    return Object.assign(light, { y, size, strength, vx: 0, vz: 0, ember: false })
  }

  /** Draws a boss's pieces back in, then throws them out again with the last wave. */
  private collapse(travel: number) {
    const { x, z, age } = this.doom
    this.doom.age += travel
    if (age < 0.85 && this.doom.age >= 0.85) this.shards.shove(x, z, 4, -3)
    if (age < 1.25 && this.doom.age >= 1.25) this.shards.shove(x, z, 4, 2.5)
  }

  private instances(scene: Scene, shape: BufferGeometry, material: Material, count: number) {
    const mesh = new InstancedMesh(shape, material, count)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.setColorAt(0, WHITE)
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
    // Visible and empty until the first update, so that its shader is compiled with the rest.
    mesh.count = 0
    scene.add(mesh)
    return mesh
  }

  private upload(chunk: Chunk): Cut {
    const count = chunk.positions.length / 3
    if (this.pieces.unusedVertexCount < count) {
      this.room = this.room * 2 + count
      this.pieces.setGeometrySize(this.room, 1)
    }
    const shape = new BufferGeometry()
      .setAttribute('position', new Float32BufferAttribute(chunk.positions, 3))
      .setAttribute('color', new Float32BufferAttribute(chunk.colors, 3))
    return { id: this.pieces.addGeometry(shape), centre: chunk.centre, half: chunk.half }
  }

  /** Cut once, and at once if a kind breaks before its turn. */
  private body(kind: BodyKind) {
    let body = this.bodies.get(kind)
    if (body) return body
    const geometry = this.shapeOf(kind)
    const { array, count } = geometry.getAttribute('position')
    // What glows on the body stays bright on its pieces.
    const glow = geometry.getAttribute('glow')
    const colors = Float32Array.from(geometry.getAttribute('color').array, (value, i) => value * (1 + 0.4 * glow.getX((i / 3) | 0)))
    const chunks = isBoss(kind) ? 32 : Math.max(8, Math.min(15, Math.round(count / 3 / 28)))
    body = {
      cuts: cut(array, colors, chunks).map((chunk) => this.upload(chunk)),
      whole: this.upload(solid(array, colors)),
    }
    this.bodies.set(kind, body)
    return body
  }

  /** Draws `matrix` out along a direction in the plane, and thins it across. */
  private pullOut(dx: number, dz: number, along: number, across: number) {
    const more = along - across
    this.matrix.premultiply(this.stretch.set(
      across + more * dx * dx, 0, more * dx * dz, 0,
      0, across, 0, 0,
      more * dx * dz, 0, across + more * dz * dz, 0,
      0, 0, 0, 1,
    ))
  }

  private drawPieces() {
    const mesh = this.pieces
    const { pieces } = this.shards
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i]
      const at = THREADS + i
      const alive = piece.age < piece.life
      if (at >= mesh.instanceCount) {
        if (!alive) continue
        while (at >= mesh.instanceCount) mesh.setVisibleAt(mesh.addInstance(piece.id), false)
      }
      mesh.setVisibleAt(at, alive)
      if (!alive) continue
      mesh.setGeometryIdAt(at, piece.id)
      this.turn.set(piece.qx, piece.qy, piece.qz, piece.qw)
      // Debris dwindles to nothing over its life.
      this.size.setScalar(piece.kept ? 1 : 1 - (piece.age / piece.life) ** 2)
      this.matrix.compose(this.place.set(0, 0, 0), this.turn, this.size)
      const pull = Math.hypot(piece.px, piece.pz)
      if (pull > 0.1) {
        const along = 1 + 2.5 * (pull / tuning.hole.pull) ** 2
        this.pullOut(piece.px / pull, piece.pz / pull, along, 1 / Math.sqrt(along))
      }
      // Debris sinks under the flight height, so that enemy shots are always drawn over it.
      const sunk = piece.kept ? 0 : Math.min(0.3, piece.age)
      mesh.setMatrixAt(at, this.matrix.setPosition(piece.x, piece.y - sunk, piece.z))
      // Hot from the break, then cooling to darker than a living body, so it is never taken for a threat.
      const heat = Math.max(0, 1 - piece.age / 0.4) ** 2
      const cold = piece.kept ? 1 : Math.max(0.18, 0.6 - piece.age * 1.2)
      mesh.setColorAt(at, this.tint.setRGB(cold + 2.2 * heat, cold + 1.2 * heat, cold + 0.8 * heat))
    }
  }

  private drawThreads(travel: number, own: number) {
    for (let i = 0; i < THREADS; i++) {
      const thread = this.threads.items[i]
      const share = pass(thread, travel, own)
      this.pieces.setVisibleAt(i, share >= 0)
      if (share < 0) continue
      const { x, z, dx, dz, id } = thread
      this.pieces.setGeometryIdAt(i, id)
      // It faces the way it came, nose to the hole.
      this.turn.setFromAxisAngle(this.ahead.set(0, 1, 0), Math.atan2(dx, dz))
      this.matrix.compose(this.place.set(0, 0, 0), this.turn, this.size.setScalar(1))
      this.pullOut(dx, dz, 1 + 5 * share * share + share, Math.max(0.02, (1 - share) ** 1.6))
      const slide = 0.7 * share * share
      this.pieces.setMatrixAt(i, this.matrix.setPosition(x + dx * slide, ON_HOLE, z + dz * slide))
      this.pieces.setColorAt(i, this.tint.setRGB(1 + 5 * share, 1 + 2.5 * share, 1 + share))
    }
  }

  private drawSplinters(travel: number, own: number) {
    let count = 0
    for (const splinter of this.splinters.items) {
      const share = pass(splinter, travel, own)
      if (share < 0) continue
      const { x, y, z, dx, dy, dz, length, width, color } = splinter
      const gone = ease(share)
      this.turn.setFromUnitVectors(this.ahead.set(0, 0, 1), this.place.set(dx, dy, dz).normalize())
      this.place.set(x + dx * gone, y + dy * gone, z + dz * gone)
      // It starts long with speed and dwindles to nothing.
      const thick = width * (1 - share * share)
      this.size.set(thick, thick, length * (1 - share * 0.7))
      this.splinterMesh.setMatrixAt(count, this.matrix.compose(this.place, this.turn, this.size))
      const heat = Math.max(0, 1 - share * 4)
      this.splinterMesh.setColorAt(count++, this.tint.copy(color).lerp(WHITE, heat).multiplyScalar(1 + heat * 1.5))
    }
    flush(this.splinterMesh, count)
  }

  private drawRings(travel: number, own: number) {
    let count = 0
    for (const ring of this.rings.items) {
      const share = pass(ring, travel, own)
      if (share < 0) continue
      const radius = ring.from + (ring.to - ring.from) * ease(share)
      this.matrix.makeScale(radius, 1, radius).setPosition(ring.x, 0.1, ring.z)
      this.ringMesh.setMatrixAt(count, this.matrix)
      // Added light: dimming it is fading it.
      this.ringMesh.setColorAt(count++, this.tint.copy(ring.color).multiplyScalar(ring.strength * (1 - share) ** 1.5))
    }
    flush(this.ringMesh, count)
  }

  private drawLights(travel: number, own: number) {
    for (const light of this.lights.items) {
      const share = pass(light, travel, own)
      if (share < 0) continue
      if (light.ember) this.drift(light, travel)
      const { x, y, z, size, color, strength } = light
      const fade = light.ember ? 1 - share : (1 - share) ** 2
      const glows = y === ON_HOLE ? this.flares : this.glows
      glows.add(x, y, z, size * (light.ember ? 1 : 0.7 + 0.3 * ease(share)), color, strength * fade)
    }
  }

  private drift(ember: Light, travel: number) {
    const { x, z } = fall(this.world, ember)
    const toX = this.world.player.x - ember.x
    const toZ = this.world.rimZ + tuning.hole.radius - ember.z
    // Even far off, where the pull is nothing, an ember leans the hole's way.
    const lean = 0.7 / (Math.hypot(toX, toZ) || 1)
    ember.vx += (x + toX * lean) * travel
    ember.vz += (z + toZ * lean) * travel
    ember.x += ember.vx * travel
    ember.z += ember.vz * travel
    if (swallowed(this.world, ember)) ember.life = 0
  }
}

function flush(mesh: InstancedMesh, count: number) {
  mesh.count = count
  mesh.visible = count > 0
  mesh.instanceMatrix.needsUpdate = true
  mesh.instanceColor!.needsUpdate = true
}
