// Broken bodies: cutting a model into solid chunks, and throwing them about. No three.js, so it can be tested.
// Everything runs on cells travelled, so the pieces hang in the air when time stops.

type Triple = [x: number, y: number, z: number]
/** One solid piece of a model, around its own middle. */
export type Chunk = { positions: Float32Array; colors: Float32Array; centre: Triple; half: Triple }
/** A chunk as the pool needs it: whatever the drawing calls it, where it sat in the body, and its size. */
export type Cut = Pick<Chunk, 'centre' | 'half'> & { id: number }
export type Shard = {
  id: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  /** Which way it is turned, and how fast it spins (radians per cell). */
  qx: number; qy: number; qz: number; qw: number
  wx: number; wy: number; wz: number
  hx: number; hy: number; hz: number
  /** Travel since it broke off, and the travel at which it is gone. */
  age: number
  life: number
  /** The player's own pieces, which can be wound back. */
  kept: boolean
  asleep: boolean
}

/** Longer edges are halved before cutting, or a long facet would fly off as a needle. */
const LONGEST_EDGE = 0.17
const GRAVITY = 7
const BOUNCE = 0.4
/** Slower than this against the floor it stops bouncing and lies down. */
const DEAD_BOUNCE = 0.55
const STEP = 0.03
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

/** How far below its middle a turned piece reaches. */
export function reach({ qx, qy, qz, qw, hx, hy, hz }: Shard) {
  return (
    Math.abs(2 * (qx * qy + qz * qw)) * hx +
    Math.abs(1 - 2 * (qx * qx + qz * qz)) * hy +
    Math.abs(2 * (qy * qz - qx * qw)) * hz
  )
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

/** Tips a piece toward lying on its broadest side. Returns the angle still to go. */
function lieDown(piece: Shard, share: number) {
  const { qx, qy, qz, qw, hx, hy, hz } = piece
  // Where the piece's thinnest axis points now.
  let ux = 2 * (qx * qy - qz * qw)
  let uy = 1 - 2 * (qx * qx + qz * qz)
  let uz = 2 * (qy * qz + qx * qw)
  if (hx <= hy && hx <= hz) {
    ux = 1 - 2 * (qy * qy + qz * qz)
    uy = 2 * (qx * qy + qz * qw)
    uz = 2 * (qx * qz - qy * qw)
  } else if (hz <= hy) {
    ux = 2 * (qx * qz + qy * qw)
    uy = 2 * (qy * qz - qx * qw)
    uz = 1 - 2 * (qx * qx + qy * qy)
  }
  const up = uy < 0 ? -1 : 1
  const angle = Math.atan2(Math.hypot(ux, uz), Math.abs(uy))
  turn(piece, -uz * up, 0, ux * up, angle * share)
  return angle * (1 - share)
}

function move(piece: Shard, travel: number) {
  piece.vy -= GRAVITY * travel
  piece.x += piece.vx * travel
  piece.y += piece.vy * travel
  piece.z += piece.vz * travel
  turn(piece, piece.wx, piece.wy, piece.wz, Math.hypot(piece.wx, piece.wy, piece.wz) * travel)
  const floor = reach(piece)
  if (piece.y > floor) return
  piece.y = floor
  if (piece.vy < -DEAD_BOUNCE) {
    piece.vy *= -BOUNCE
    piece.vx *= 0.65
    piece.vz *= 0.65
    piece.wx *= 0.6
    piece.wy *= 0.6
    piece.wz *= 0.6
    return
  }
  piece.vy = 0
  const slide = Math.exp(-6 * travel)
  const spin = Math.exp(-12 * travel)
  piece.vx *= slide
  piece.vz *= slide
  piece.wx *= spin
  piece.wy *= spin
  piece.wz *= spin
  const tilt = lieDown(piece, Math.min(1, travel * 9))
  piece.y = reach(piece)
  piece.asleep = tilt < 0.01 && Math.hypot(piece.vx, piece.vz) < 0.05 && Math.abs(piece.wy) < 0.2
}

/** A fixed ring of pieces. When it is full the oldest make way. */
export class Shards {
  readonly pieces: Shard[]
  private next = 0
  private kept: Shard[] = []
  private tape: Float32Array[] = []
  private untaped = 0
  private rewinding = false

  constructor(capacity: number) {
    this.pieces = Array.from({ length: capacity }, () => ({
      id: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0,
      hx: 0, hy: 0, hz: 0, age: 0, life: 0, kept: false, asleep: false,
    }))
  }

  /**
   * Breaks a body standing at x, y, z and turned by yaw. Every piece starts exactly where it sat.
   * The push is the way the blow came and how hard. Heft is 1 for a light body, less for a heavy one.
   */
  burst(
    cuts: Cut[], x: number, y: number, z: number, yaw: number, pushX: number, pushZ: number, heft: number,
    random: () => number, kept: boolean,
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
      const speed = (0.3 + random() * 1.2) * heft
      const blow = Math.min(1.3, push) * (0.3 + random() * 0.7) * heft
      const spin = (4 + random() * 8) * heft
      Object.assign(piece, {
        id,
        x: x + centre[0] * cos + centre[2] * sin,
        y: y + centre[1],
        z: z + centre[2] * cos - centre[0] * sin,
        vx: Math.sin(out) * speed + towardX * blow,
        vy: (1.4 + random() * 2.3) * heft,
        vz: Math.cos(out) * speed + towardZ * blow,
        qx: 0, qy: Math.sin(yaw / 2), qz: 0, qw: Math.cos(yaw / 2),
        wx: (random() - 0.5) * 2 * spin,
        wy: (random() - 0.5) * spin,
        wz: (random() - 0.5) * 2 * spin,
        hx: half[0], hy: half[1], hz: half[2],
        age: 0,
        life: kept ? Infinity : 3 + random() * 1.5,
        kept,
        asleep: false,
      })
      if (kept) this.kept.push(piece)
    }
    if (kept) this.tape = [this.frame()]
  }

  step(travel: number) {
    if (travel <= 0) return
    const steps = Math.ceil(travel / STEP)
    for (const piece of this.pieces) {
      if (piece.age >= piece.life || (this.rewinding && piece.kept)) continue
      piece.age += travel
      for (let i = 0; i < steps && !piece.asleep; i++) move(piece, travel / steps)
    }
    // Only movement is taped, so winding back never waits on pieces that were lying still.
    if (this.rewinding || this.tape.length >= TAPE_LENGTH || this.kept.every((piece) => piece.asleep)) return
    this.untaped += travel
    if (this.untaped < TAPE_STEP) return
    this.untaped = 0
    this.tape.push(this.frame())
  }

  /** Plays the kept pieces backwards: 0 is where they lie now, 1 is the body whole again. */
  rewind(progress: number) {
    if (!this.tape.length) return
    if (!this.rewinding) this.tape.push(this.frame())
    this.rewinding = true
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

  private frame() {
    const frame = new Float32Array(this.kept.length * 7)
    this.kept.forEach(({ x, y, z, qx, qy, qz, qw }, i) => frame.set([x, y, z, qx, qy, qz, qw], i * 7))
    return frame
  }
}
