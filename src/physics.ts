import { type Enemy, enemyStats, isBoss } from './enemies.ts'
import { tuning } from './tuning.ts'
import { type Obstacle, overlaps, type Point, type Shot, type World } from './world.ts'

// What pulls, bounces and shoves. It all runs on the player's travel, so it stops when they do.
// Speeds are in cells per cell travelled. A body's own way of moving comes on top.

/** A moving body, as a collision sees it. */
type Body = Point & { vx: number; vz: number; mass: number }

/** How hard the black hole pulls at a spot, and which way. Nothing far off, strong at the rim. */
export function fall(world: World, at: Point): Point {
  const { radius, pull, reach } = tuning.hole
  const x = world.player.x - at.x
  const z = world.rimZ + radius - at.z
  const distance = Math.hypot(x, z) || 1
  const gap = Math.max(0, distance - radius)
  if (gap > reach * 4) return { x: 0, z: 0 }
  const force = pull * Math.exp(-gap / reach)
  return { x: (x / distance) * force, z: (z / distance) * force }
}

/** Whether the hole has it, or it has fallen past on one side, beyond the edge of the screen. */
export function swallowed(world: World, at: Point) {
  const { radius, sideDrop } = tuning.hole
  const below = at.z - world.rimZ
  return below > sideDrop || Math.hypot(at.x - world.player.x, below - radius) < radius
}

/** Bends a flight without changing its speed. */
export function bend(mover: { dx: number; dz: number }, speed: number, by: Point, travel: number) {
  if (!speed) return
  const x = mover.dx * speed + by.x * travel
  const z = mover.dz * speed + by.z * travel
  const length = Math.hypot(x, z)
  if (!length) return
  mover.dx = x / length
  mover.dz = z / length
}

type Loose = Enemy | Obstacle | Shot
/** Calls `move` with everything within reach that isn't a boss, where it lies from there, and its mass. */
function around(world: World, at: Point, radius: number, move: (body: Loose, x: number, z: number, mass: number) => void) {
  const visit = (body: Loose, mass: number) => {
    const [x, z] = [body.x - at.x, body.z - at.z]
    if (Math.hypot(x, z) < radius) move(body, x, z, mass)
  }
  world.enemies.each((enemy) => !isBoss(enemy.kind) && visit(enemy, tuning.enemies[enemy.kind].mass))
  world.obstacles.each((rock) => visit(rock, rock.mass))
  world.shots.each((shot) => visit(shot, 1))
}

/** Throws everything loose away from a blast, less the further it is. */
export function shove(world: World, at: Point, radius: number, strength: number) {
  around(world, at, radius, (body, x, z, mass) => {
    const distance = Math.hypot(x, z) || 1
    const force = (strength * (1 - distance / radius)) / distance / mass
    if ('pushX' in body) {
      body.pushX += x * force
      body.pushZ += z * force
    } else {
      body.vx += x * force
      body.vz += z * force
    }
  })
}

/** Draws everything loose towards a spot. It loses no time getting there, so nothing is flung out the other side. */
export function gather(world: World, at: Point, radius: number, share: number) {
  around(world, at, radius, (body, x, z, mass) => {
    const step = Math.min(1, share / mass)
    body.x -= x * step
    body.z -= z * step
  })
}

/** Takes the closing speed out of two bodies that touch, by their masses. Returns how fast they met. */
function bounce(a: Body, b: Body) {
  const x = b.x - a.x
  const z = b.z - a.z
  const distance = Math.hypot(x, z) || 1
  const [nx, nz] = [x / distance, z / distance]
  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz
  if (closing <= 0) return 0
  const impulse = ((1 + tuning.collide.bounce) * closing) / (1 / a.mass + 1 / b.mass)
  a.vx -= (impulse / a.mass) * nx
  a.vz -= (impulse / a.mass) * nz
  b.vx += (impulse / b.mass) * nx
  b.vz += (impulse / b.mass) * nz
  return closing
}

/** Drifts, falls and turns. False once the hole has it. */
export function moveObstacle(world: World, obstacle: Obstacle, travel: number) {
  const size = tuning.obstacles[obstacle.kind]
  const down = fall(world, obstacle)
  obstacle.tint -= travel
  obstacle.vx += down.x * travel
  obstacle.vz += down.z * travel
  obstacle.angle += obstacle.spin * travel
  const from = { x: obstacle.x, z: obstacle.z }
  obstacle.x += obstacle.vx * travel
  obstacle.z += obstacle.vz * travel
  if (overlaps(obstacle, size, world.player, world.size)) {
    // The ship doesn't give way: it bounces off.
    Object.assign(obstacle, from)
    bounce(obstacle, { ...world.player, vx: 0, vz: 0, mass: Infinity })
  }
  return !swallowed(world, obstacle)
}

/** A ship leaning on something loose gets it moving, the heavy ones slowly. */
export function lean(obstacle: Obstacle, x: number, z: number) {
  const share = tuning.collide.lean / obstacle.mass
  obstacle.vx += x * share
  obstacle.vz += z * share
}

/** Rocks knock each other and whatever flies into them, and a body thrown hard enough hurts the next. */
export function collide(world: World) {
  const { thrown, harm } = tuning.collide
  const { obstacles, enemies } = world
  for (let i = obstacles.count - 1; i >= 0; i--) {
    if (i >= obstacles.count) continue
    const rock = obstacles.items[i]
    const size = tuning.obstacles[rock.kind]
    for (let j = 0; j < i; j++) {
      const other = obstacles.items[j]
      if (overlaps(rock, size, other, tuning.obstacles[other.kind])) bounce(rock, other)
    }
    const enemy = enemies.find((enemy) => !enemy.slide && overlaps(rock, size, enemy, enemyStats[enemy.kind]))
    if (!enemy) continue
    if (isBoss(enemy.kind)) {
      world.damage(rock, rock.hits, { x: enemy.dx, z: enemy.dz })
      continue
    }
    const speed = Math.hypot(rock.vx, rock.vz)
    const met = bumpEnemy(enemy, (it) => bounce(rock, it))
    if (speed < thrown || !met) continue
    world.events.push({ type: 'knock', x: (rock.x + enemy.x) / 2, z: (rock.z + enemy.z) / 2, rock: true })
    world.damage(enemy, met * Math.min(harm, size.mass), { x: rock.vx, z: rock.vz })
    world.damage(rock, 1)
  }
  for (let i = enemies.count - 1; i >= 0; i--) {
    const enemy = enemies.items[i]
    if (i >= enemies.count || enemy.slide || isBoss(enemy.kind) || Math.hypot(enemy.pushX, enemy.pushZ) < thrown) continue
    const size = enemyStats[enemy.kind]
    const other = enemies.find((it) => it !== enemy && !it.slide && !isBoss(it.kind) && overlaps(enemy, size, it, enemyStats[it.kind]))
    if (!other) continue
    const met = bumpEnemy(enemy, (a) => bumpEnemy(other, (b) => bounce(a, b)))
    if (met < thrown) continue
    world.events.push({ type: 'knock', x: (enemy.x + other.x) / 2, z: (enemy.z + other.z) / 2 })
    const push = { x: enemy.pushX, z: enemy.pushZ }
    world.damage(other, 1, push)
    world.damage(enemy, 1)
  }
}

/** Lets an enemy take part in a collision: only what it is shoved with changes, not its own way of moving. */
function bumpEnemy(enemy: Enemy, meet: (body: Body) => number) {
  const { mass } = tuning.enemies[enemy.kind as keyof typeof tuning.enemies]
  const own = enemy.frozen > 0 ? 0 : enemy.speedX
  const body = { x: enemy.x, z: enemy.z, vx: enemy.pushX + enemy.dx * own, vz: enemy.pushZ + enemy.dz * own, mass }
  const met = meet(body)
  enemy.pushX = body.vx - enemy.dx * own
  enemy.pushZ = body.vz - enemy.dz * own
  return met
}
