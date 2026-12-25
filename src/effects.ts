import {
  BatchedMesh, BufferGeometry, CircleGeometry, Color, type ColorRepresentation, DoubleSide, DynamicDrawUsage,
  Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion,
  type Scene, TetrahedronGeometry, Vector3,
} from 'three'
import type { Model } from './models/model.ts'
import { palette } from './palette.ts'
import { type Chunk, cut, type Cut, Shards, solid } from './shards.ts'
import { tuning } from './tuning.ts'
import type { BodyKind, GameEvent, Point } from './world.ts'

const PIECES = 700
/** Room for the chunks of every body. It grows if the models turn out bigger. */
const VERTICES = 260_000
const STEEL = 0x596673
const GOLD = 0xffc23d
const CHIPS = 240
const CHIP_TRAVEL = 0.45
const RINGS = 6
const RING_TRAVEL = 0.7
const FLASH_TRAVEL = 0.22
const STREAK_TRAVEL = 0.35
const MUZZLE_TRAVEL = 0.1

type Break = Extract<GameEvent, { type: 'break' }>
/** The ready chunks of one body kind. */
type Body = { cuts: Cut[]; altitude: number }
type Chip = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; color: Color }
type Ring = {
  mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  age: number
  life: number
  radius: number
  opacity: number
  /** How its size goes from 0 to 1 of its life. */
  size: (spread: number) => number
  /** The player's own, which also runs while time is stopped. */
  own: boolean
}

const flat = (corners: number[]) =>
  new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3))

/** A flat many-cornered outline on the floor plane. With `inner` it is a band, without it a filled shape. */
function outline(corners: number, radius: (i: number) => number, inner = 0) {
  const at = (i: number, share = 1) => {
    const angle = (i / corners) * Math.PI * 2
    const reach = radius(i % corners) * share
    return [Math.sin(angle) * reach, 0, Math.cos(angle) * reach]
  }
  const out: number[] = []
  for (let i = 0; i < corners; i++) {
    if (!inner) out.push(0, 0, 0, ...at(i), ...at(i + 1))
    else out.push(...at(i, inner), ...at(i), ...at(i + 1), ...at(i, inner), ...at(i + 1), ...at(i + 1, inner))
  }
  return flat(out)
}

/** A toothed wheel as a triangle soup. */
function cog(radius: number, teeth: number, thickness: number) {
  const out: number[] = []
  const rim = (i: number, y: number) => {
    const angle = (i / (teeth * 4)) * Math.PI * 2
    const reach = i % 4 < 2 ? radius : radius * 0.7
    return [Math.sin(angle) * reach, y, Math.cos(angle) * reach]
  }
  const half = thickness / 2
  for (let i = 0; i < teeth * 4; i++) {
    out.push(0, half, 0, ...rim(i, half), ...rim(i + 1, half))
    out.push(0, -half, 0, ...rim(i + 1, -half), ...rim(i, -half))
    out.push(...rim(i, half), ...rim(i, -half), ...rim(i + 1, -half))
    out.push(...rim(i, half), ...rim(i + 1, -half), ...rim(i + 1, half))
  }
  return out
}

/** A coil of flat wire as a triangle soup. */
function spring(radius: number, length: number, coils: number) {
  const out: number[] = []
  const steps = coils * 8
  const wire = length / coils / 3
  const at = (i: number, edge: number) => {
    const angle = (i / 8) * Math.PI * 2
    return [Math.cos(angle) * radius, (i / steps - 0.5) * length + edge, Math.sin(angle) * radius]
  }
  for (let i = 0; i < steps; i++) {
    out.push(...at(i, 0), ...at(i + 1, 0), ...at(i + 1, wire), ...at(i, 0), ...at(i + 1, wire), ...at(i, wire))
  }
  return out
}

/** Bare metal, a shade apart from face to face. */
function metal(corners: number[], color: number) {
  const paint = new Color(color)
  const colors = corners.map((_, i) => [paint.r, paint.g, paint.b][i % 3] * (1 - (Math.floor(i / 18) % 3) * 0.14))
  return solid(corners, colors)
}

const isBoss = (kind: BodyKind) => kind in tuning.bosses

/** Everything that flies off, flashes or spreads. It runs on travel, so it hangs in the air when time stops. */
export class Effects {
  private shards = new Shards(PIECES)
  private pieces: BatchedMesh
  private room = VERTICES
  private bodies = new Map<BodyKind, Body>()
  /** Kinds still to be cut, one a frame, so that the first of each to break costs nothing. */
  private uncut: BodyKind[]
  /** The loose clockwork that falls out of any toy. */
  private clockwork: Cut[]
  private modelOf: (kind: BodyKind) => Model
  private chips: Chip[] = Array.from({ length: CHIPS }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: CHIP_TRAVEL, color: new Color(),
  }))
  private nextChip = 0
  private chipMesh: InstancedMesh
  private waves: Ring[] = []
  private nextWave = 0
  private flashDisc: Ring
  private line: Ring
  private star: Ring
  private matrix = new Matrix4()
  private turn = new Quaternion()
  private place = new Vector3()
  private size = new Vector3()
  private tint = new Color()

  constructor(scene: Scene, modelOf: (kind: BodyKind) => Model, kinds: BodyKind[]) {
    this.modelOf = modelOf
    this.uncut = [...kinds]
    const skin = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide })
    this.pieces = new BatchedMesh(PIECES, VERTICES, 1, skin)
    this.pieces.castShadow = true
    this.pieces.receiveShadow = true
    this.pieces.frustumCulled = false
    this.pieces.perObjectFrustumCulled = false
    this.pieces.sortObjects = false
    this.clockwork = [
      metal(cog(0.085, 7, 0.03), palette.brass),
      metal(spring(0.052, 0.18, 3), STEEL),
      metal(cog(0.055, 6, 0.025), palette.brass),
      metal(spring(0.035, 0.11, 3), palette.brass),
    ].map((chunk) => this.upload(chunk))
    // The first instance exists from the start so the shader can be compiled before the first kill.
    this.pieces.addInstance(this.clockwork[0].id)
    this.pieces.setColorAt(0, this.tint.setScalar(1))
    this.pieces.setVisibleAt(0, false)

    this.chipMesh = new InstancedMesh(new TetrahedronGeometry(0.065), new MeshBasicMaterial(), CHIPS)
    this.chipMesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.chipMesh.frustumCulled = false
    this.chipMesh.setColorAt(0, this.tint)
    this.chipMesh.count = 0
    scene.add(this.pieces, this.chipMesh)

    const ring = (shape: BufferGeometry, y: number, life: number, opacity: number, size: Ring['size']): Ring => {
      const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide })
      const mesh = new Mesh(shape, material)
      mesh.position.y = y
      mesh.visible = false
      scene.add(mesh)
      return { mesh, age: life, life, radius: 0, opacity, size, own: false }
    }
    // A jagged wave, not a soft round one.
    const jagged = outline(24, (i) => (i % 2 ? 0.88 : 1), 0.94)
    for (let i = 0; i < RINGS; i++) {
      this.waves.push(ring(jagged, 0.04, RING_TRAVEL, 0.85, (spread) => 1 - (1 - spread) ** 2))
    }
    const disc = new CircleGeometry(1, 9).rotateX(-Math.PI / 2)
    this.flashDisc = ring(disc, 0.05, FLASH_TRAVEL, 0.55, (spread) => 0.6 + spread * 0.4)
    const sliver = flat([-0.5, 0, 0, 0, 0, 0.03, 0.5, 0, 0, -0.5, 0, 0, 0.5, 0, 0, 0, 0, -0.03])
    this.line = ring(sliver, 0.2, STREAK_TRAVEL, 0.95, (spread) => 0.5 + spread)
    const points = outline(12, (i) => (i % 2 ? 0.34 : i % 4 ? 0.7 : 1))
    this.star = ring(points, 0.26, MUZZLE_TRAVEL, 1, (spread) => 1 - spread * 0.5)
  }

  /** A body comes apart. The player's own pieces are kept, so that they can be wound back. */
  shatter({ kind, x, z, dx, dz, pushX, pushZ }: Break, kept: boolean) {
    const { cuts, altitude } = this.body(kind)
    const boss = isBoss(kind)
    const mass = boss ? 2 : (tuning.enemies as Record<string, { mass: number }>)[kind]?.mass ?? 1
    const heft = Math.max(0.6, Math.min(1.12, mass ** -0.18))
    // Blocks and walls are solid wood, every other toy is full of clockwork.
    const loose = kind === 'rock' || kind === 'wall' ? 0 : boss ? 14 : kept ? 6 : 3
    const inside = Array.from({ length: loose }, (_, i) => {
      const from = cuts[(i * 5 + 2) % cuts.length].centre
      const part = this.clockwork[i % this.clockwork.length]
      return { ...part, centre: [from[0] * 0.5, from[1] * 0.7 + part.half[1], from[2] * 0.5] as Cut['centre'] }
    })
    const yaw = Math.atan2(dx, dz)
    this.shards.burst([...cuts, ...inside], x, altitude, z, yaw, pushX, pushZ, heft, Math.random, kept)
  }

  /** Winds the player's pieces back: 1 is the whole body again, after which they are let go. */
  rewind(progress: number) {
    this.shards.rewind(progress)
    if (progress >= 1) this.shards.release()
  }

  /** Small chips in the colour of what struck. */
  spark({ x, z }: Point, color: ColorRepresentation) {
    for (let i = 0; i < 6; i++) {
      const chip = this.chips[this.nextChip]
      this.nextChip = (this.nextChip + 1) % CHIPS
      const angle = Math.random() * Math.PI * 2
      const speed = 0.7 + Math.random() * 1.6
      chip.x = x
      chip.y = 0.22
      chip.z = z
      chip.vx = Math.sin(angle) * speed
      chip.vy = 0.6 + Math.random() * 1.8
      chip.vz = Math.cos(angle) * speed
      chip.age = 0
      // Tin on tin strikes a few bright ones.
      chip.color.set(i < 2 ? GOLD : color)
    }
  }

  /** A wave that spreads over the floor from a point. */
  ring(at: Point, color: ColorRepresentation, radius: number, own = false) {
    this.start(this.waves[this.nextWave], at.x, at.z, color, radius, own)
    this.nextWave = (this.nextWave + 1) % RINGS
  }

  flash({ x, z }: Point, radius: number) {
    this.start(this.flashDisc, x, z, palette.cream, radius * 0.75, false)
  }

  /** A quick line past the player, along the side that was nearly hit. */
  streak(near: Point, player: Point) {
    const x = player.x + (near.x - player.x) * 0.55
    const z = player.z + (near.z - player.z) * 0.55
    this.start(this.line, x, z, palette.player, 1.3, true)
    this.line.mesh.rotation.y = Math.atan2(near.x - player.x, near.z - player.z)
  }

  muzzle(x: number, z: number) {
    this.start(this.star, x, z, GOLD, 0.17, true)
    this.star.mesh.rotation.y = Math.random() * Math.PI
  }

  /** Travel is the world's clock, own is the player's, which also runs during a Full Stop. */
  update(travel: number, own: number) {
    const next = this.uncut.pop()
    if (next) this.body(next)
    this.shards.step(travel)
    this.drawPieces()
    this.drawChips(travel)
    for (const ring of this.waves) this.grow(ring, travel, own)
    this.grow(this.flashDisc, travel, own)
    this.grow(this.line, travel, own)
    this.grow(this.star, travel, own)
  }

  clear() {
    this.shards.clear()
    for (const chip of this.chips) chip.age = CHIP_TRAVEL
    for (const ring of [...this.waves, this.flashDisc, this.line, this.star]) ring.age = ring.life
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
    const { geometry, altitude } = this.modelOf(kind)
    const { array, count } = geometry.getAttribute('position')
    const chunks = isBoss(kind) ? 32 : Math.max(8, Math.min(15, Math.round(count / 3 / 28)))
    const cuts = cut(array, geometry.getAttribute('color').array, chunks).map((chunk) => this.upload(chunk))
    body = { cuts, altitude }
    this.bodies.set(kind, body)
    return body
  }

  private drawPieces() {
    const mesh = this.pieces
    this.shards.pieces.forEach((piece, i) => {
      const alive = piece.age < piece.life
      if (i >= mesh.instanceCount) {
        if (!alive) return
        while (i >= mesh.instanceCount) mesh.setVisibleAt(mesh.addInstance(piece.id), false)
      }
      mesh.setVisibleAt(i, alive)
      if (!alive) return
      mesh.setGeometryIdAt(i, piece.id)
      this.place.set(piece.x, piece.y, piece.z)
      this.turn.set(piece.qx, piece.qy, piece.qz, piece.qw)
      this.size.setScalar(Math.min(1, (piece.life - piece.age) / 0.6))
      mesh.setMatrixAt(i, this.matrix.compose(this.place, this.turn, this.size))
      // The blow flashes white for an instant. What lies still turns pale, so it is never taken for a threat.
      mesh.setColorAt(i, this.tint.setScalar(piece.asleep && !piece.kept ? 1.5 : 1 + Math.max(0, 1 - piece.age / 0.1) * 1.4))
    })
  }

  private drawChips(travel: number) {
    let count = 0
    for (const chip of this.chips) {
      if (chip.age >= CHIP_TRAVEL) continue
      chip.age += travel
      const { age } = chip
      const height = Math.max(0.03, chip.y + chip.vy * age - 4 * age * age)
      this.place.set(chip.x + chip.vx * age, height, chip.z + chip.vz * age)
      this.turn.setFromAxisAngle(this.size.set(0.6, 0.64, 0.48), age * 18 + chip.vx * 3)
      this.size.setScalar(Math.max(0, 1 - (age / CHIP_TRAVEL) ** 2))
      this.chipMesh.setMatrixAt(count, this.matrix.compose(this.place, this.turn, this.size))
      this.chipMesh.setColorAt(count++, chip.color)
    }
    this.chipMesh.count = count
    this.chipMesh.visible = count > 0
    this.chipMesh.instanceMatrix.needsUpdate = true
    this.chipMesh.instanceColor!.needsUpdate = true
  }

  private start(ring: Ring, x: number, z: number, color: ColorRepresentation, radius: number, own: boolean) {
    ring.age = 0
    ring.radius = radius
    ring.own = own
    ring.mesh.position.x = x
    ring.mesh.position.z = z
    ring.mesh.material.color.set(color)
  }

  private grow(ring: Ring, travel: number, own: number) {
    ring.age = Math.min(ring.life, ring.age + (ring.own ? Math.max(own, travel) : travel))
    const spread = ring.age / ring.life
    ring.mesh.visible = spread < 1
    ring.mesh.scale.setScalar(Math.max(0.01, ring.radius * ring.size(spread)))
    ring.mesh.material.opacity = ring.opacity * (1 - spread ** 2)
  }
}
