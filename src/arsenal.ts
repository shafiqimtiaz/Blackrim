import { type Enemy, enemyStats } from './enemies.ts'
import type { CharacterKind } from './lobby.ts'
import { turnTowards } from './steer.ts'
import { tuning } from './tuning.ts'
import { overlaps, type Point, type World } from './world.ts'

export type WeaponKind = keyof typeof tuning.weapons
export const weaponKinds = Object.keys(tuning.weapons) as WeaponKind[]
export type BulletKind = keyof typeof tuning.bullets
export const bulletKinds = Object.keys(tuning.bullets) as BulletKind[]
export type Bullet = Point & {
  kind: BulletKind
  dx: number
  dz: number
  life: number
  /** -1 or 1 for one of a mirrored pair, else 0. */
  side: number
  /** Enemies it has already hit and flown on from. */
  struck: unknown[]
}
export type Helper = Point & { respawnIn: number }

/** -1, 0, 1 for three; -0.5, 0.5 for two. */
const spread = (index: number, count: number) => index - (count - 1) / 2

export function moveBullet(world: World, bullet: Bullet, travel: number) {
  const stats = tuning.bullets[bullet.kind]
  let speed = stats.speedX
  if (stats.turn) {
    const sight = bullet.kind === 'mine' ? tuning.mineSight : tuning.bulletRange
    const target = nearestEnemy(world, bullet, sight)
    if (target) turnTowards(bullet, target.x - bullet.x, target.z - bullet.z, stats.turn * travel)
    else if (bullet.kind === 'mine') speed = 0
  }
  if (stats.bend) {
    const heading = Math.atan2(bullet.dx, -bullet.dz) - bullet.side * stats.bend * travel
    bullet.dx = Math.sin(heading)
    bullet.dz = -Math.cos(heading)
  }
  if (stats.weave) {
    const flown = (stats.life - bullet.life) * stats.weaveRate
    const swing = Math.sin(flown + travel * stats.weaveRate) - Math.sin(flown)
    bullet.x += bullet.side * stats.weave * swing
  }
  bullet.x += bullet.dx * speed * travel
  bullet.z += bullet.dz * speed * travel
  bullet.life -= travel
  if (stats.lob && bullet.life <= 0) world.explode(bullet, stats.splash, stats.damage, stats.push)
  return bullet.life > 0 && Math.abs(bullet.z - world.player.z) < tuning.bulletRange
}

/** How big a bullet is right now. Most never change. */
export function bulletSize({ kind, life }: Bullet) {
  const stats = tuning.bullets[kind]
  if (!stats.widen && !stats.swell) return stats
  const flown = stats.life - life
  return { width: stats.width + stats.widen * flown, length: stats.length + stats.swell * flown }
}

/** Sends a shell on to the nearest enemy it hasn't hit yet. False once it is spent. */
export function ricochet(world: World, bullet: Bullet, hit: unknown) {
  bullet.struck.push(hit)
  const { bounces, life } = tuning.bullets[bullet.kind]
  if (bullet.struck.length > bounces) return false
  const next = nearestEnemy(world, bullet, tuning.bulletRange, bullet.struck)
  if (!next) return false
  const distance = Math.hypot(next.x - bullet.x, next.z - bullet.z) || 1
  bullet.dx = (next.x - bullet.x) / distance
  bullet.dz = (next.z - bullet.z) / distance
  bullet.life = life
  return true
}

function nearestEnemy(world: World, from: Point, within: number, except: unknown[] = []) {
  let nearest: Enemy | undefined
  let best = within
  world.enemies.some((enemy) => {
    const distance = Math.hypot(enemy.x - from.x, enemy.z - from.z)
    if (distance < best && !except.includes(enemy)) {
      best = distance
      nearest = enemy
    }
    return false
  })
  return nearest
}

/** Launches from the nose of whoever is firing: `back` moves it towards the tail. */
type Shoot = (kind: BulletKind, angle?: number, across?: number, back?: number) => Bullet

const quills = 8
/** Each character's volley. `turn` swaps between -1 and 1. It returns one of its main bullets. */
const attacks: Record<CharacterKind, (shoot: Shoot, turn: number, twins: number) => Bullet> = {
  // Twin barrels line up with the hare's own gun, the others get them beside their attack.
  hare: (shoot, _, twins) => {
    let shot = shoot('gun', 0, spread(0, twins + 1) * 0.14)
    for (let i = 1; i <= twins; i++) shot = shoot('gun', 0, spread(i, twins + 1) * 0.14)
    return shot
  },
  tortoise: (shoot) => shoot('shell'),
  penguin: (shoot) => {
    shoot('ice', -0.06, -0.1)
    return shoot('ice', 0.06, 0.1)
  },
  hedgehog: (shoot) => {
    let quill = shoot('quill', 0, 0, tuning.player.length / 2)
    for (let i = 1; i < quills; i++) {
      quill = shoot('quill', (i / quills) * Math.PI * 2, 0, tuning.player.length / 2)
    }
    return quill
  },
  peacock: (shoot) => {
    for (const angle of [-0.61, -0.305, 0.305, 0.61]) shoot('feather', angle)
    return shoot('feather')
  },
  bear: (shoot) => shoot('claw'),
  mammoth: (shoot) => shoot('snowball'),
  narwhal: (shoot) => shoot('beam'),
  octopus: (shoot, turn) => shoot('homing', turn * 0.9, turn * 0.22, 0.2),
  crab: (shoot) => {
    shoot('pincer', -0.45, -0.3).side = -1
    const right = shoot('pincer', 0.45, 0.3)
    right.side = 1
    return right
  },
  anteater: (shoot) => shoot('tongue', 0, 0, -tuning.bullets.tongue.length / 2),
  stegosaur: (shoot, turn) => {
    if (turn < 0) return shoot('plate')
    shoot('plate', -Math.PI / 2, -0.2, 0.3)
    return shoot('plate', Math.PI / 2, 0.2, 0.3)
  },
  plesiosaur: (shoot) => {
    shoot('wave').side = -1
    const other = shoot('wave')
    other.side = 1
    return other
  },
  tyrannosaur: (shoot) => shoot('roar'),
  pteranodon: (shoot) => {
    shoot('gun')
    shoot('bomb', -0.25, -0.2)
    return shoot('bomb', 0.25, 0.2)
  },
  triceratops: (shoot) => {
    for (const across of [-0.5, 0.5]) shoot('gun', 0, across)
    return shoot('gun')
  },
}

/** Everything the player has picked up this run. Levels stack without a cap. */
export class Arsenal {
  levels = Object.fromEntries(weaponKinds.map((kind) => [kind, 0])) as Record<WeaponKind, number>
  guards: Point[] = []
  helpers: Helper[] = []
  private untilVolley = 0
  private volleys = 0
  private wait = Object.fromEntries(weaponKinds.map((kind) => [kind, 0])) as Record<WeaponKind, number>
  private spin = 0

  add(kind: WeaponKind, player: Point) {
    this.levels[kind]++
    if (kind === 'guard') this.guards.push({ ...player })
    if (kind === 'helper') this.helpers.push({ ...player, respawnIn: 0 })
  }

  /** Keeps the guards and helpers with the player. */
  follow(world: World, travel: number) {
    this.moveGuards(world, travel)
    this.moveHelpers(world, travel)
  }

  update(world: World, travel: number) {
    this.follow(world, travel)
    this.untilVolley -= travel
    if (this.untilVolley <= 0) {
      this.untilVolley += tuning.characters[world.character].every
      this.volleys++
      this.fireVolley(world, world.player)
      if (world.echo) this.fireVolley(world, world.echo)
    }
    for (const kind of weaponKinds) {
      const { every } = tuning.weapons[kind]
      if (!every || !this.levels[kind]) continue
      this.wait[kind] -= travel
      if (this.wait[kind] > 0) continue
      this.wait[kind] += every
      this.fire(world, kind, this.levels[kind])
    }
  }

  /** The character's own attack, from the player or from the echo. Stacked gun barrels come along. */
  private fireVolley(world: World, from: Point) {
    const shoot: Shoot = (kind, angle = 0, across = 0, back = 0) =>
      this.launch(world, kind, angle, across, back, from)
    const twins = this.levels.twin
    const main = attacks[world.character](shoot, this.volleys % 2 ? -1 : 1, twins)
    world.events.push({ type: 'shoot', bullet: main.kind })
    if (world.character !== 'hare') {
      for (let i = 0; i < twins; i++) shoot('gun', 0, (i % 2 ? -1 : 1) * (0.18 + Math.floor(i / 2) * 0.14))
    }
    for (let i = 1; i <= this.levels.extraLine; i++) {
      for (const side of [-1, 1]) shoot('gun', 0, side * i * 0.36)
    }
  }

  private fire(world: World, kind: WeaponKind, level: number) {
    if (kind === 'rocket' || kind === 'missile' || kind === 'beam' || kind === 'ice') {
      world.events.push({ type: 'shoot', bullet: kind })
    }
    for (let i = 0; i < level; i++) {
      const offset = spread(i, level)
      switch (kind) {
        case 'wide':
          for (const side of [-1, 1]) this.launch(world, 'gun', side * (i + 1) * 0.24)
          break
        case 'side':
          for (const side of [-1, 1]) this.launch(world, 'gun', side * (Math.PI / 2), 0, offset * 0.2)
          break
        case 'homing':
          this.launch(world, 'homing', offset * 0.5)
          break
        case 'missile':
          this.launch(world, 'missile', (i % 2 ? -1 : 1) * (0.9 + i * 0.15))
          break
        case 'rocket':
        case 'ice':
        case 'beam':
          this.launch(world, kind, 0, offset * 0.24)
          break
        case 'mine':
          this.launch(world, 'mine', 0, offset * 0.4, tuning.player.length)
          break
      }
    }
    if (kind === 'helper') {
      for (const helper of this.helpers) {
        if (helper.respawnIn <= 0) world.launch('gun', helper.x, helper.z, 0)
      }
    }
    if (kind === 'guard') this.guardsStrike(world)
  }

  private launch(world: World, kind: BulletKind, angle: number, across = 0, back = 0, from: Point = world.player) {
    return world.launch(kind, from.x + across, from.z - tuning.player.length / 2 + back, angle)
  }

  private moveGuards({ player }: World, travel: number) {
    const { orbit, spin } = tuning.guard
    this.spin += spin * travel
    this.guards.forEach((guard, i) => {
      const angle = this.spin + (i / this.guards.length) * Math.PI * 2
      guard.x = player.x + Math.sin(angle) * orbit
      guard.z = player.z + Math.cos(angle) * orbit
    })
  }

  private guardsStrike(world: World) {
    for (const guard of this.guards) {
      const enemy = world.enemies.find((e) => overlaps(guard, tuning.guard, e, enemyStats[e.kind]))
      if (enemy) world.damage(enemy, tuning.guard.damage)
    }
  }

  private moveHelpers(world: World, travel: number) {
    const { helper: size } = tuning
    this.helpers.forEach((helper, i) => {
      const side = i % 2 ? -1 : 1
      const follow = 1 - Math.exp(-travel * 6)
      helper.x += (world.player.x + side * size.beside * (1 + Math.floor(i / 2) * 0.7) - helper.x) * follow
      helper.z += (world.player.z + 0.15 - helper.z) * follow
      helper.respawnIn -= travel
      if (helper.respawnIn > 0) return
      const hit =
        world.enemies.some((enemy) => overlaps(helper, size, enemy, enemyStats[enemy.kind])) ||
        world.shots.some((shot) => overlaps(helper, size, shot, tuning.shot))
      if (!hit) return
      helper.respawnIn = size.respawnTravel
      world.events.push({ type: 'spark', x: helper.x, z: helper.z, from: 'player' })
    })
  }
}
