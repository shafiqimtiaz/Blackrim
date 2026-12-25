import { enemyStats, isBoss } from './enemies.ts'
import { tuning } from './tuning.ts'
import { overlaps, type Point, type World } from './world.ts'

// The twists that follow where the player has flown.

/** A rock on a line behind the player. */
export type Moon = Point & { vx: number; vz: number; kills: number; rest: number }

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** How many points of the path that many cells are. */
export const pointsIn = (cells: number) => Math.round(cells / tuning.twists.lasso.step)

/** Adds where the player now is to its path, and closes the lasso if that makes a loop. */
export function layTrail(world: World) {
  const { trail, player } = world
  const { step, length } = tuning.twists.lasso
  if (trail.length && apart(player, trail[trail.length - 1]) < step) return
  trail.push({ ...player })
  if (trail.length > pointsIn(length)) trail.shift()
  if (world.twists.has('lasso')) closeLoop(world)
}

function closeLoop(world: World) {
  const { trail, player } = world
  const { near, area } = tuning.twists.lasso
  // Back past the newest points, which are near only because they are new.
  for (let i = trail.length - 1 - pointsIn(near * 3); i >= 0; i--) {
    if (apart(player, trail[i]) >= near) continue
    const loop = trail.slice(i)
    // Flying up and straight back closes nothing.
    if (areaOf(loop) < area) continue
    trail.length = 0
    world.events.push({ type: 'lasso', points: loop })
    return drop(world, loop)
  }
}

function areaOf(loop: Point[]) {
  return Math.abs(loop.reduce((sum, a, i) => {
    const b = loop[(i + 1) % loop.length]
    return sum + a.x * b.z - b.x * a.z
  }, 0)) / 2
}

function inside({ x, z }: Point, loop: Point[]) {
  let within = false
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length]
    if (a.z > z !== b.z > z && x < a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x)) within = !within
  })
  return within
}

/** Everything loose and light inside the loop goes down the hole. */
function drop(world: World, loop: Point[]) {
  const { mass } = tuning.twists.lasso
  world.enemies.filter((enemy) => {
    if (isBoss(enemy.kind) || tuning.enemies[enemy.kind].mass > mass || !inside(enemy, loop)) return true
    return world.swallow(enemy)
  })
  world.obstacles.filter((rock) => rock.mass > mass || !inside(rock, loop) || world.swallow(rock))
  world.shots.filter((shot) => {
    if (!inside(shot, loop)) return true
    world.events.push({ type: 'spark', x: shot.x, z: shot.z, from: 'player' })
    return false
  })
}

/** Whatever touches the newest stretch of the path freezes. */
export function freezeOnTrail(world: World) {
  const { length, gap, width, freeze } = tuning.twists.coldTrail
  const { trail } = world
  const ice = trail.slice(Math.max(0, trail.length - pointsIn(length)), Math.max(0, trail.length - pointsIn(gap)))
  const patch = { width, length: width }
  world.enemies.each((enemy) => {
    if (enemy.frozen <= 0 && ice.some((at) => overlaps(at, patch, enemy, enemyStats[enemy.kind]))) {
      world.freeze(enemy, freeze)
    }
  })
}

export function moonSize({ kills }: Moon) {
  const { size, grow, most } = tuning.twists.moon
  return size * Math.min(most, 1 + kills * grow)
}

/** Sprung to a spot behind the player, on the world's travel, and it breaks what it swings into. */
export function moveMoon(world: World, travel: number) {
  const { line, pull, drag, damage, every } = tuning.twists.moon
  const { player } = world
  const moon = (world.moon ??= { x: player.x, z: player.z + line, vx: 0, vz: 0, kills: 0, rest: 0 })
  const slow = Math.exp(-drag * travel)
  moon.vx = (moon.vx + (player.x - moon.x) * pull * travel) * slow
  moon.vz = (moon.vz + (player.z + line - moon.z) * pull * travel) * slow
  moon.x += moon.vx * travel
  moon.z += moon.vz * travel
  const stretch = (line * 1.5) / (apart(moon, player) || 1)
  if (stretch < 1) {
    moon.x = player.x + (moon.x - player.x) * stretch
    moon.z = player.z + (moon.z - player.z) * stretch
  }
  moon.rest -= travel
  if (moon.rest > 0) return
  const size = { width: moonSize(moon), length: moonSize(moon) }
  const target =
    world.enemies.find((enemy) => overlaps(moon, size, enemy, enemyStats[enemy.kind])) ??
    world.obstacles.find((rock) => overlaps(moon, size, rock, tuning.obstacles[rock.kind]))
  if (!target) return
  moon.rest = every
  world.events.push({ type: 'spark', x: moon.x, z: moon.z, from: 'player' })
  world.damage(target, damage, { x: moon.vx, z: moon.vz })
}
