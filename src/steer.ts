// The pieces packs are steered with. enemies.ts says which kind uses which.

type Spot = { x: number; z: number }
type Mover = Spot & { dx: number; dz: number }

/** Turns a unit heading towards x, z by at most this many radians. */
export function turnTowards(mover: { dx: number; dz: number }, x: number, z: number, most: number) {
  const now = Math.atan2(mover.dx, mover.dz)
  const off = Math.atan2(x, z) - now
  const shortest = Math.atan2(Math.sin(off), Math.cos(off))
  const next = now + Math.max(-most, Math.min(most, shortest))
  mover.dx = Math.sin(next)
  mover.dz = Math.cos(next)
}

/** Moves at most `most` towards a spot, facing the way it goes, without overshooting. */
export function seek(mover: Mover, x: number, z: number, most: number) {
  const distance = Math.hypot(x - mover.x, z - mover.z)
  if (distance < 0.02) return
  mover.dx = (x - mover.x) / distance
  mover.dz = (z - mover.z) / distance
  const step = Math.min(most, distance)
  mover.x += mover.dx * step
  mover.z += mover.dz * step
}

/** Goes round an ellipse about a centre, or makes for it from wherever it is. */
export function circle(mover: Mover, centre: Spot, across: number, deep: number, turn: number, most: number) {
  const angle = Math.atan2((mover.x - centre.x) / across, (mover.z - centre.z) / deep) + turn
  seek(mover, centre.x + Math.sin(angle) * across, centre.z + Math.cos(angle) * deep, most)
}

/** Comes down the screen, swaying across as it goes and facing its path. */
export function sway(mover: Mover, age: number, travel: number, speed: number, across: number, perCell: number) {
  const x = across * (Math.sin(age * perCell) - Math.sin((age - travel) * perCell))
  const z = speed * travel
  mover.x += x
  mover.z += z
  const length = Math.hypot(x, z)
  if (!length) return
  mover.dx = x / length
  mover.dz = z / length
}

/** A place in a formation: across it, and how far behind the front. */
export type Place = { x: number; back: number }

/** Slot 0 leads, the others fall in behind it on alternate sides. */
export function vee(slot: number, across: number, back: number): Place {
  const row = Math.ceil(slot / 2)
  return { x: (slot % 2 ? -row : row) * across, back: row * back }
}

/** A tight round bunch, the same shape however many are in it. */
export function ball(slot: number, spacing: number): Place {
  const radius = spacing * 0.65 * Math.sqrt(slot)
  return { x: Math.sin(slot * 2.4) * radius, back: Math.cos(slot * 2.4) * radius }
}

/** Ranks of `wide`, centred. */
export function ranks(slot: number, wide: number, across: number, back: number): Place {
  return { x: ((slot % wide) - (wide - 1) / 2) * across, back: Math.floor(slot / wide) * back }
}
