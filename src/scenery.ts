import {
  type BufferGeometry, Color, DirectionalLight, HemisphereLight, MathUtils, Object3D, type Scene, Vector3,
} from 'three'
import { regions } from './palette.ts'
import { Troop } from './rig.ts'
import { assemble, ball, boulder, gem, hull, part, plate } from './shape.ts'
import { createGas, createGate, createGrid, createHole, createStars, DENTS, RIPPLES } from './space.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'
import type { WorldKind } from './worlds.ts'

/** One region turns into the next over this many cells. */
const BLEND_CELLS = 10
/** And over this many the next one's wrecks and rocks come into sight. */
const APPEAR_CELLS = 3
/** Cells of travel a ripple lasts. */
const RIPPLE_TRAVEL = 2.2

/** Where the run is: the dark, the light, the clouds and wrecks below, the grid, the stars, the gate and the hole. */
export class Scenery {
  private background = new Color()
  private sky = new HemisphereLight(0xffffff, 0, 1.5)
  /** The hole lights everything from behind. */
  private glare = new DirectionalLight(0xffb27d, 3.2)
  private gas = createGas()
  private grid = createGrid()
  private hole = createHole()
  private stars = createStars()
  private gate = createGate()
  private drift: Drift
  private color = new Color()
  private blasts = Array.from({ length: RIPPLES }, () => ({ x: 0, z: 0, born: -Infinity, strength: 0 }))
  private nextBlast = 0
  private travel = 0

  constructor(scene: Scene) {
    scene.background = this.background
    this.drift = new Drift(scene)
    scene.add(
      this.sky, this.glare, this.glare.target, this.gas.mesh, this.grid.mesh, this.hole.mesh, this.stars.mesh, this.gate,
    )
  }

  /** A burst sends a wave through the grid. */
  ripple({ x, z }: { x: number; z: number }, radius: number) {
    Object.assign(this.blasts[this.nextBlast], { x, z, born: this.travel, strength: Math.min(1, 0.3 + radius * 0.25) })
    this.nextBlast = (this.nextBlast + 1) % RIPPLES
  }

  /** A new run's travel starts over, so the last one's waves would come back. */
  calm() {
    for (const blast of this.blasts) blast.born = -Infinity
  }

  update(world: World, seconds: number) {
    const { player, rimZ, waves, death } = world
    const { radius } = tuning.hole
    this.travel = world.travel
    this.light(world)
    this.glare.target.position.set(player.x, 0, player.z)
    this.glare.position.set(player.x + 2, 4, player.z + 9)
    this.gas.mesh.position.set(player.x, -11, player.z)
    this.drift.update(world)
    this.grid.follow(player.x, player.z)
    this.grid.uniforms.hole.value.set(player.x, rimZ + radius, radius, 0)
    this.dent(world)
    this.blasts.forEach(({ x, z, born, strength }, i) => {
      const age = world.travel - born
      const left = age >= 0 ? Math.max(0, 1 - age / RIPPLE_TRAVEL) : 0
      this.grid.uniforms.ripples.value[i].set(x, z, age, strength * left)
    })
    this.hole.mesh.position.set(player.x, 0.5, rimZ + radius)
    // After a fall it stands behind the wreck, so the wreck's own halos are drawn over it.
    this.hole.mesh.renderOrder = death ? 1 : 5
    this.hole.uniforms.time.value = seconds % 1000
    // It burns hotter with what it pays.
    const { heat } = this.hole.uniforms
    heat.value += ((death ? 0.6 : Math.sqrt((world.multiplier - 1) / 4)) - heat.value) * 0.12
    this.stars.uniforms.centre.value.set(player.x, 0, player.z)
    this.stars.uniforms.hole.value.set(player.x, rimZ + radius, radius, 0)
    this.gate.position.set(player.x - (player.x % 0.9), 0.02, waves.lineZ)
  }

  /** Gravity wells and heavy bodies press into the grid. */
  private dent({ bullets, enemies, boss }: World) {
    const { value: dents } = this.grid.uniforms.dents
    let used = 0
    const press = (x: number, z: number, depth: number, width: number) => used < DENTS && dents[used++].set(x, z, depth, width)
    if (boss) press(boss.x, boss.z, 1, 1.2)
    for (let i = 0; i < bullets.count; i++) {
      const { kind, x, z } = bullets.items[i]
      if (tuning.bullets[kind].pull) press(x, z, 1.2, 0.8)
    }
    for (let i = 0; i < enemies.count; i++) {
      const { kind, x, z } = enemies.items[i]
      if (kind in tuning.enemies && tuning.enemies[kind as keyof typeof tuning.enemies].mass >= 6) press(x, z, 0.6, 0.7)
    }
    while (used < DENTS) dents[used++].set(0, 0, 0, 1)
  }

  private light(world: World) {
    const { borders, player, route } = world
    // What lies past a border is only known once it is crossed, so the change begins there.
    const crossed = world.stretchAt(player.z)
    const blend = crossed ? MathUtils.smoothstep(borders[crossed - 1] - player.z, 0, BLEND_CELLS) : 1
    const before = route[Math.min(Math.max(0, crossed - 1), route.length - 1)]
    const after = world.regionAt(player.z)
    const [from, to] = [regions[before], regions[after]]
    const mix = (target: Color, a: number, b: number) => target.set(a).lerp(this.color.set(b), blend)
    mix(this.background, from.void, to.void)
    mix(this.gas.uniforms.dark.value, from.void, to.void)
    mix(this.gas.uniforms.one.value, from.gas[0], to.gas[0])
    mix(this.gas.uniforms.other.value, from.gas[1], to.gas[1])
    this.gas.uniforms.veil.value = MathUtils.lerp(Number(before === 'nebula'), Number(after === 'nebula'), blend)
    mix(this.grid.uniforms.color.value, from.grid, to.grid)
    mix(this.sky.color, from.sky, to.sky)
    mix(this.sky.groundColor, from.under, to.under)
  }
}

type Sort = {
  shape: BufferGeometry
  region: WorldKind
  /** It lies in a square this wide, if at all. */
  cell: number
  chance: number
  depth: number
  size: number
  /** How far it may be turned from lying along the run, in radians. */
  turn: number
}

/** Dim things far below that belong to each region. They stay where they are, so they pass only as you travel. */
class Drift {
  private sorts: (Sort & { troop: Troop })[]
  private dummy = new Object3D()
  private tint = new Color()

  constructor(scene: Scene) {
    const any = Math.PI
    const sorts: Sort[] = [
      { shape: planet(), region: 'drift', cell: 14, chance: 0.6, depth: -6.5, size: 1.7, turn: 0.3 },
      { shape: rock(), region: 'belt', cell: 2.2, chance: 0.55, depth: -3.8, size: 1, turn: any },
      { shape: dust(), region: 'belt', cell: 1.7, chance: 0.5, depth: -3, size: 1, turn: any },
      { shape: brokenHull(), region: 'graveyard', cell: 3.4, chance: 0.65, depth: -4, size: 1.15, turn: any },
      { shape: brokenWing(), region: 'graveyard', cell: 2.6, chance: 0.45, depth: -3.4, size: 0.9, turn: any },
      { shape: spires(), region: 'hive', cell: 2.8, chance: 0.65, depth: -4.2, size: 1, turn: any },
      { shape: fallingLight(), region: 'rim', cell: 1.3, chance: 0.45, depth: -3.5, size: 1, turn: 0.06 },
    ]
    this.sorts = sorts.map((sort) => ({ ...sort, troop: new Troop(scene, sort.shape, 80) }))
  }

  update(world: World) {
    const { x, z } = world.player
    const { dummy } = this
    this.sorts.forEach(({ troop, region, cell, chance, depth, size, turn }, kind) => {
      troop.clear()
      for (let i = Math.floor((x - 7) / cell); i <= (x + 7) / cell; i++) {
        for (let j = Math.floor((z - 18) / cell); j <= (z + 13) / cell; j++) {
          if (world.regionAt(j * cell) !== region || chanceAt(i, j, kind) > chance) continue
          // Past a border nothing shows until it is crossed, then it comes up out of the dark.
          const past = world.stretchAt(j * cell)
          const shown = past ? MathUtils.clamp((world.borders[past - 1] - z) / APPEAR_CELLS, 0, 1) : 1
          if (!shown) continue
          const roll = (which: number) => chanceAt(i, j, kind + 7 * which)
          dummy.position.set((i + roll(1)) * cell, depth - roll(2) * 1.5, (j + roll(3)) * cell)
          dummy.rotation.set((roll(4) - 0.5) * Math.min(turn, 0.7), (roll(5) - 0.5) * 2 * turn, (roll(6) - 0.5) * Math.min(turn, 0.7))
          dummy.scale.setScalar(size * (0.55 + roll(7) * 0.75))
          dummy.updateMatrix()
          troop.add(dummy.matrix, this.tint.setScalar((0.65 + roll(8) * 0.35) * shown))
        }
      }
      troop.flush()
    })
  }
}

/** A number from 0 to 1 that is always the same for the same cell. */
function chanceAt(i: number, j: number, salt: number) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(salt + 1, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** A far world, black but for the edge the light catches. */
function planet() {
  const world = part(ball(1, 20), 0x000000, {}, 0.7)
  const normal = world.getAttribute('normal')
  const color = world.getAttribute('color')
  const light = new Vector3(0.7, -0.62, 0.35).normalize()
  const face = new Vector3()
  const paint = new Color()
  const rimLight = new Color(0xe89060)
  for (let i = 0; i < color.count; i++) {
    const lit = Math.max(0, face.fromBufferAttribute(normal, i).dot(light))
    paint.set(0x070910).lerp(rimLight, lit ** 4)
    color.setXYZ(i, paint.r, paint.g, paint.b)
  }
  return world
}

function rock() {
  const lump = boulder(0.45, 1)
  const at = lump.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    // By place, not by index, so shared corners stay together.
    const swell = 0.65 + 0.7 * chanceAt(Math.round(x * 50), Math.round(z * 50), Math.round(y * 50))
    at.setXYZ(i, x * swell * 1.25, y * swell, z * swell)
  }
  return part(lump, 0x2e241d)
}

const dust = () =>
  assemble(
    Array.from({ length: 9 }, (_, i) => {
      const [x, y, z, size] = [1, 2, 3, 4].map((salt) => chanceAt(i, salt, 3))
      return part(gem(0.03 + size * 0.07).translate((x - 0.5) * 1.6, (y - 0.5) * 0.5, (z - 0.5) * 1.6), 0x3a2c22, {}, 0.1)
    }),
  )

/** The fore half of a dead ship, torn off, with its ribs bare behind it. */
function brokenHull() {
  const metal = 0x1c2a2c
  const ribs = [-0.25, -0.55, -0.85].flatMap((z, i) => [
    part(hull([{ z: z - 0.05, width: 0.7 - i * 0.1, up: 0.03 }, { z: z + 0.05, width: 0.7 - i * 0.1, up: 0.03 }]), metal),
  ])
  return assemble([
    part(hull([
      { z: 0, width: 0.55, up: 0.2 }, { z: 0.35, width: 0.72, up: 0.16 }, { z: 0.9, width: 0.3, up: 0.1 },
      { z: 1.3, width: 0, up: 0 },
    ]), metal),
    part(hull([{ z: -1.15, width: 0, up: 0 }, { z: -0.8, width: 0.09, up: 0.08 }, { z: 0.05, width: 0.12, up: 0.1 }]), metal),
    part(plate([[0.25, 0], [0.75, -0.25], [0.5, 0.05], [0.68, 0.12], [0.3, 0.45]], 0.06), 0x223436),
    part(plate([[-0.26, 0.1], [-0.55, 0.05], [-0.3, 0.6]], 0.05), 0x223436),
    // One lamp still burning.
    part(gem(0.035).translate(0, 0.17, 0.4), 0x2f8f8a, {}, 1),
    ...ribs,
  ])
}

const brokenWing = () =>
  assemble([
    part(plate([[-0.7, -0.45], [0.15, -0.2], [0.75, 0.5], [0.2, 0.3], [0.05, 0.55], [-0.15, 0.2], [-0.45, 0.25], [-0.3, -0.05]], 0.14), 0x1a2628),
    part(hull([{ z: -0.5, width: 0, up: 0 }, { z: 0, width: 0.07, up: 0.09 }, { z: 0.5, width: 0, up: 0 }]).rotateY(0.9), 0x2a3c3e),
  ])

/** A growth of crystals leaning much the same way, their tips lit. */
function spires() {
  return assemble(
    [0, 1, 2, 3, 4].flatMap((i) => {
      const long = 0.6 + chanceAt(i, 1, 5) * 0.9
      const lean = (i - 2) * 0.33 + (chanceAt(i, 2, 5) - 0.5) * 0.3
      const shaft = hull([
        { z: 0, width: 0.16, up: 0.08 }, { z: long * 0.55, width: 0.22, up: 0.12 }, { z: long, width: 0, up: 0 },
      ])
      const tip = hull([{ z: long * 0.84, width: 0.05, up: 0.04 }, { z: long * 1.01, width: 0, up: 0 }])
      return [part(shaft, 0x351526, {}, 0.08), part(tip, 0x7a2258, {}, 0.7)]
        .map((piece) => piece.rotateX(-0.3).rotateY(lean).translate((i - 2) * 0.13, 0, chanceAt(i, 3, 5) * 0.2))
    }),
  )
}

/** A long thread of gold light on its way down to the hole. */
const fallingLight = () =>
  assemble([
    part(hull([{ z: -1.9, width: 0, up: 0 }, { z: 0.8, width: 0.028, up: 0.02 }, { z: 0.95, width: 0, up: 0 }]), 0x6a4c18, {}, 0.55),
  ])
