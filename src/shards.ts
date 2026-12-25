// Broken bodies: cutting a model into solid chunks, and throwing them about. No three.js, so it can be tested.
// They drift in empty space. Everything runs on cells travelled, so the pieces hang still when time stops.

type Triple = [x: number, y: number, z: number]
/** One solid piece of a model, around its own middle. */
export type Chunk = { positions: Float32Array; colors: Float32Array; centre: Triple; half: Triple }
/** A chunk as the pool needs it: whatever the drawing calls it, where it sat in the body, and its size. */
export type Cut = Pick<Chunk, 'centre' | 'half'> & { id: number }
type Shard = {
  id: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  /** Which way it is turned, and how fast it spins (radians per cell). */
  qx: number; qy: number; qz: number; qw: number
  wx: number; wy: number; wz: number
  hx: number; hy: number; hz: number
  /** The pull on it at the last step, which the drawing stretches it along. */
  px: number; pz: number
  /** Travel since it broke off, and the travel at which it is gone. */
  age: number
  life: number
  /** The player's own pieces, which can be wound back. */
  kept: boolean
}
type Spot = { x: number; z: number }
/** What the hole does to a spot: how it pulls there, and whether it has it. `eaten` is asked until it says yes. */
export type Gravity = { pull: (at: Spot) => Spot; eaten: (at: Spot) => boolean }

/** Longer edges are halved before cutting, or a long facet would fly off as a needle. */
const LONGEST_EDGE = 0.17
/** The share of its speed a piece loses per cell, roughly. Little, in empty space. */
const DRAG = 0.3
/** Up and down dies out faster, so the pieces stay near the plane the game is played on. */
const LEVELLING = 1.5
/** The player's own pieces fall slower, so that the wreck stays to be looked at and wound back. */
const KEPT_PULL = 0.5
const STEP = 0.1
/** A piece this wide each way bumps into others. None is counted wider than half a bucket. */
const BIG = 0.08
const BUCKET = 0.3
const BUCKETS = 256
/** Freshly broken pieces overlap, so they only bump once they are apart. */
const BUMP_AFTER = 0.25
const BUMP = 0.6
const TAPE_STEP = 0.03
const TAPE_LENGTH = 400
/** Cut faces are darker than the skin, so a piece reads as a solid thing. */
const INSIDE_SHADE = 0.7

/**
 * Cuts a triangle soup into about `count` chunks by position, and closes each one: every edge on its open border
 * gets a triangle to a point inside.
 */
export function cut(skin: ArrayLike<number>, paint: ArrayLike<number>, count: number): Chunk[] {
  const [positions, colors] = refine(skin, paint)
  const faces = positions.length / 9
  const middles = Array.from({ length: faces }, (_, f): Triple => {
    const at = (axis: number) => (positions[f * 9 + axis] + positions[f * 9 + 3 + axis] + positions[f * 9 + 6 + axis]) / 3
    return [at(0), at(1), at(2)]
  })
  const body = mean(middles)
  return cluster(middles, Math.min(count, faces)).map((group) => {
    const inside = mean(group.map((f) => middles[f]))
    // A point a little further in than the skin gives a patch of hide some depth.
    const depth = Math.min(0.3, 0.08 / (Math.sqrt(apart(inside, body)) || 1))
    for (let axis = 0; axis < 3; axis++) inside[axis] += (body[axis] - inside[axis]) * depth

    const out: number[] = []
    const shades: number[] = []
    const edges = new Map<string, { from: number; to: number }>()
    const step = (value: number) => Math.round(value * 1e4)
    const key = (at: number) => `${step(positions[at])},${step(positions[at + 1])},${step(positions[at + 2])}`
    for (const f of group) {
      for (let i = f * 9; i < f * 9 + 9; i++) {
        out.push(positions[i])
        shades.push(colors[i])
      }
      for (let corner = 0; corner < 3; corner++) {
        const from = f * 9 + corner * 3
        const to = f * 9 + ((corner + 1) % 3) * 3
        const [a, b] = [key(from), key(to)]
        // An edge met from both sides is not on the border.
        if (!edges.delete(`${b} ${a}`)) edges.set(`${a} ${b}`, { from, to })
      }
    }
    for (const { from, to } of edges.values()) {
      for (const at of [to, from]) out.push(positions[at], positions[at + 1], positions[at + 2])
      out.push(...inside)
      for (let i = 0; i < 9; i++) shades.push(colors[from + (i % 3)] * INSIDE_SHADE)
    }
    return solid(out, shades)
  })
}

/** The same skin with no long edges. Both sides of an edge halve it at the same spot, so nothing gaps. */
function refine(positions: ArrayLike<number>, colors: ArrayLike<number>): [number[], number[]] {
  const out: number[] = []
  const shades: number[] = []
  // A corner is x, y, z, r, g, b.
  const add = (a: number[], b: number[], c: number[]) => {
    const [ab, bc, ca] = [apart(a, b), apart(b, c), apart(c, a)]
    const longest = Math.max(ab, bc, ca)
    if (longest <= LONGEST_EDGE * LONGEST_EDGE) {
      for (const corner of [a, b, c]) {
        out.push(corner[0], corner[1], corner[2])
        shades.push(corner[3], corner[4], corner[5])
      }
      return
    }
    // Turned so that the longest edge runs from p to q, with the winding kept.
    const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b]
    const middle = p.map((value, i) => (value + q[i]) / 2)
    add(p, middle, r)
    add(middle, q, r)
  }
  const corner = (at: number) => [
    positions[at], positions[at + 1], positions[at + 2], colors[at], colors[at + 1], colors[at + 2],
  ]
  for (let i = 0; i < positions.length; i += 9) add(corner(i), corner(i + 3), corner(i + 6))
  return [out, shades]
}

/** A triangle soup as a chunk: moved to the middle of its bounds. */
export function solid(positions: ArrayLike<number>, colors: ArrayLike<number>): Chunk {
  const low: Triple = [Infinity, Infinity, Infinity]
  const high: Triple = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i++) {
    low[i % 3] = Math.min(low[i % 3], positions[i])
    high[i % 3] = Math.max(high[i % 3], positions[i])
  }
  const centre = low.map((value, axis) => (value + high[axis]) / 2) as Triple
  return {
    positions: Float32Array.from(positions, (value, i) => value - centre[i % 3]),
    colors: Float32Array.from(colors),
    centre,
    half: low.map((value, axis) => (high[axis] - value) / 2) as Triple,
  }
}

/** Squared, and without Math.hypot: this runs while the game does. */
const apart = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2])

const mean = (points: Triple[]): Triple => {
  const sum: Triple = [0, 0, 0]
  for (const point of points) for (let axis = 0; axis < 3; axis++) sum[axis] += point[axis]
  return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length]
}

/** K-means, started from points far apart so the same model always breaks the same way. */
function cluster(points: Triple[], count: number) {
  const seeds = [points[0]]
  const far = points.map((point) => apart(point, seeds[0]))
  while (seeds.length < count) {
    const next = points[far.indexOf(Math.max(...far))]
    seeds.push(next)
    points.forEach((point, i) => (far[i] = Math.min(far[i], apart(point, next))))
  }
  let groups: number[][] = []
  for (let round = 0; round < 5; round++) {
    groups = seeds.map(() => [])
    points.forEach((point, i) => {
      let best = 0
      let nearest = apart(point, seeds[0])
      for (let s = 1; s < seeds.length; s++) {
        const gap = apart(point, seeds[s])
        if (gap >= nearest) continue
        best = s
        nearest = gap
      }
      groups[best].push(i)
    })
    groups.forEach((group, s) => group.length && (seeds[s] = mean(group.map((i) => points[i]))))
  }
  return groups.filter((group) => group.length)
}

/** Turns a piece about an axis given in the world. */
function turn(piece: Shard, x: number, y: number, z: number, angle: number) {
  const length = Math.hypot(x, y, z)
  if (!length || !angle) return
  const s = Math.sin(angle / 2) / length
  const [ax, ay, az, aw] = [x * s, y * s, z * s, Math.cos(angle / 2)]
  const { qx, qy, qz, qw } = piece
  piece.qx = aw * qx + ax * qw + ay * qz - az * qy
  piece.qy = aw * qy - ax * qz + ay * qw + az * qx
  piece.qz = aw * qz + ax * qy - ay * qx + az * qw
  piece.qw = aw * qw - ax * qx - ay * qy - az * qz
  const size = Math.hypot(piece.qx, piece.qy, piece.qz, piece.qw)
  piece.qx /= size
  piece.qy /= size
  piece.qz /= size
  piece.qw /= size
}

function move(piece: Shard, travel: number, gravity?: Gravity) {
  if (gravity) {
    const { x, z } = gravity.pull(piece)
    const share = piece.kept ? KEPT_PULL : 1
    piece.px = x * share
    piece.pz = z * share
    piece.vx += piece.px * travel
    piece.vz += piece.pz * travel
  }
  const slow = Math.exp(-DRAG * travel)
  piece.vx *= slow
  piece.vz *= slow
  piece.vy *= Math.exp(-LEVELLING * travel)
  piece.x += piece.vx * travel
  piece.y += piece.vy * travel
  piece.z += piece.vz * travel
  turn(piece, piece.wx, piece.wy, piece.wz, Math.hypot(piece.wx, piece.wy, piece.wz) * travel)
}

const radius = ({ hx, hy, hz }: Shard) => Math.min(BUCKET / 2, (hx + hy + hz) / 2)

/** Two pieces that touch and close in trade speed, the bigger one giving way less. */
function bump(a: Shard, b: Shard) {
  const x = b.x - a.x
  const y = b.y - a.y
  const z = b.z - a.z
  const gap = x * x + y * y + z * z
  const [ra, rb] = [radius(a), radius(b)]
  if (!gap || gap >= (ra + rb) * (ra + rb)) return
  const closing = (a.vx - b.vx) * x + (a.vy - b.vy) * y + (a.vz - b.vz) * z
  if (closing <= 0) return
  const impulse = ((1 + BUMP) * closing) / (gap * (ra * ra + rb * rb))
  const [toA, toB] = [impulse * rb * rb, impulse * ra * ra]
  a.vx -= toA * x
  a.vy -= toA * y
  a.vz -= toA * z
  b.vx += toB * x
  b.vy += toB * y
  b.vz += toB * z
}

const hash = (column: number, row: number) => (column * 31 + row * 17) & (BUCKETS - 1)

/** A fixed ring of pieces. When it is full the oldest make way. */
export class Shards {
  readonly pieces: Shard[]
  private next = 0
  private kept: Shard[] = []
  private tape: Float32Array[] = []
  private untaped = 0
  private rewinding = false
  /** The broad phase: the last big piece put in each bucket, and the one before each. */
  private head = new Int16Array(BUCKETS)
  private link: Int16Array

  constructor(capacity: number) {
    this.pieces = Array.from({ length: capacity }, () => ({
      id: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0,
      hx: 0, hy: 0, hz: 0, px: 0, pz: 0, age: 0, life: 0, kept: false,
    }))
    this.link = new Int16Array(capacity)
  }

  /**
   * Breaks a body standing at x, y, z and turned by yaw. Every piece starts exactly where it sat.
   * The push is the way the blow came and how hard. Heft is 1 for a light body, less for a heavy one.
   * It lasts about `lasts` cells of travel.
   */
  burst(
    cuts: Cut[], x: number, y: number, z: number, yaw: number, pushX: number, pushZ: number, heft: number,
    random: () => number, kept: boolean, lasts = 5,
  ) {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)]
    const middle = mean(cuts.map((cut) => cut.centre))
    const push = Math.hypot(pushX, pushZ)
    const [towardX, towardZ] = push ? [pushX / push, pushZ / push] : [0, 0]
    for (const { id, centre, half } of cuts) {
      const piece = this.pieces[this.next]
      this.next = (this.next + 1) % this.pieces.length
      const outX = centre[0] - middle[0]
      const outZ = centre[2] - middle[2]
      const out = Math.atan2(outX * cos + outZ * sin, outZ * cos - outX * sin) + (random() - 0.5) * 1.2
      const speed = (0.2 + random() * 0.8) * heft
      const blow = push && (0.3 + Math.min(1.3, push)) * (0.35 + random() * 0.65) * heft
      const spin = (2 + random() * 7) * heft
      Object.assign(piece, {
        id,
        x: x + centre[0] * cos + centre[2] * sin,
        y: y + centre[1],
        z: z + centre[2] * cos - centre[0] * sin,
        vx: Math.sin(out) * speed + towardX * blow,
        vy: (random() - 0.45) * 0.7 * heft,
        vz: Math.cos(out) * speed + towardZ * blow,
        qx: 0, qy: Math.sin(yaw / 2), qz: 0, qw: Math.cos(yaw / 2),
        wx: (random() - 0.5) * 2 * spin,
        wy: (random() - 0.5) * spin,
        wz: (random() - 0.5) * 2 * spin,
        hx: half[0], hy: half[1], hz: half[2],
        px: 0, pz: 0,
        age: 0,
        life: kept ? Infinity : lasts * (0.6 + random() * 0.8),
        kept,
      })
      if (kept) this.kept.push(piece)
    }
    if (kept) this.tape = [this.frame()]
  }

  step(travel: number, gravity?: Gravity) {
    if (travel <= 0) return
    const steps = Math.ceil(travel / STEP)
    for (const piece of this.pieces) {
      if (piece.age >= piece.life || (this.rewinding && piece.kept)) continue
      piece.age += travel
      for (let i = 0; i < steps; i++) {
        move(piece, travel / steps, gravity)
        if (!gravity?.eaten(piece)) continue
        piece.life = 0
        break
      }
    }
    this.jostle()
    if (this.rewinding || this.tape.length >= TAPE_LENGTH || this.kept.every((piece) => piece.life === 0)) return
    this.untaped += travel
    if (this.untaped < TAPE_STEP) return
    this.untaped = 0
    this.tape.push(this.frame())
  }

  /** Throws what is near away from a point, less the further it is. A negative strength draws it in. */
  shove(x: number, z: number, reach: number, strength: number) {
    for (const piece of this.pieces) {
      if (piece.age >= piece.life) continue
      const [awayX, awayZ] = [piece.x - x, piece.z - z]
      const distance = Math.hypot(awayX, awayZ)
      if (distance >= reach || !distance) continue
      const force = (strength * (1 - distance / reach)) / distance
      piece.vx += awayX * force
      piece.vz += awayZ * force
    }
  }

  /** Plays the kept pieces backwards: 0 is where they lie now, 1 is the body whole again. */
  rewind(progress: number) {
    if (!this.tape.length) return
    if (!this.rewinding) this.tape.push(this.frame())
    this.rewinding = true
    // Whatever the hole took comes back out of it.
    for (const piece of this.kept) {
      piece.life = Infinity
      piece.px = piece.pz = 0
    }
    const at = (1 - Math.min(1, progress)) * (this.tape.length - 1)
    const before = this.tape[Math.floor(at)]
    const after = this.tape[Math.ceil(at)]
    const share = at % 1
    this.kept.forEach((piece, i) => {
      const mix = (field: number) => before[i * 7 + field] * (1 - share) + after[i * 7 + field] * share
      piece.x = mix(0)
      piece.y = mix(1)
      piece.z = mix(2)
      const size = Math.hypot(mix(3), mix(4), mix(5), mix(6)) || 1
      piece.qx = mix(3) / size
      piece.qy = mix(4) / size
      piece.qz = mix(5) / size
      piece.qw = mix(6) / size
    })
  }

  /** Lets go of the kept pieces, once the body is whole again. */
  release() {
    for (const piece of this.kept) piece.age = piece.life = 0
    this.kept = []
    this.tape = []
    this.rewinding = false
  }

  clear() {
    this.release()
    for (const piece of this.pieces) piece.age = piece.life = 0
  }

  /** Big pieces bump off each other. Each is only tried against those in the buckets round it. */
  private jostle() {
    const { pieces, head, link } = this
    head.fill(-1)
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i]
      if (piece.age >= piece.life || piece.age < BUMP_AFTER || radius(piece) < BIG) continue
      if (this.rewinding && piece.kept) continue
      const column = Math.floor(piece.x / BUCKET)
      const row = Math.floor(piece.z / BUCKET)
      for (let near = 0; near < 9; near++) {
        const bucket = hash(column + (near % 3) - 1, row + Math.floor(near / 3) - 1)
        for (let other = head[bucket]; other >= 0; other = link[other]) bump(piece, pieces[other])
      }
      const own = hash(column, row)
      link[i] = head[own]
      head[own] = i
    }
  }

  private frame() {
    const frame = new Float32Array(this.kept.length * 7)
    this.kept.forEach(({ x, y, z, qx, qy, qz, qw }, i) => frame.set([x, y, z, qx, qy, qz, qw], i * 7))
    return frame
  }
}
