/** Turns a unit heading towards x, z by at most this many radians. */
export function turnTowards(mover: { dx: number; dz: number }, x: number, z: number, most: number) {
  const now = Math.atan2(mover.dx, mover.dz)
  const off = Math.atan2(x, z) - now
  const shortest = Math.atan2(Math.sin(off), Math.cos(off))
  const next = now + Math.max(-most, Math.min(most, shortest))
  mover.dx = Math.sin(next)
  mover.dz = Math.cos(next)
}
