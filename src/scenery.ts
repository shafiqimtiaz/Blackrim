import {
  Color, DirectionalLight, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, type Scene,
} from 'three'
import { palette, regions } from './palette.ts'
import { createGrid, createHole, createStars, DENTS } from './space.ts'
import { tuning } from './tuning.ts'
import type { World } from './world.ts'
import { worldKinds } from './worlds.ts'

/** One region turns into the next over this many cells. */
const BLEND_CELLS = 10

/** Where the run is: the dark, the light, the grid, the stars, the wave line and the hole. */
export class Scenery {
  private background = new Color()
  private sky = new HemisphereLight(0xffffff, 0, 1.5)
  /** The hole lights everything from behind. */
  private glare = new DirectionalLight(0xffb27d, 3.2)
  private grid = createGrid()
  private hole = createHole()
  private stars = createStars()
  private line = new Mesh(new PlaneGeometry(14, 0.03).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: palette.accent }))
  private color = new Color()

  constructor(scene: Scene) {
    scene.background = this.background
    scene.add(
      this.sky, this.glare, this.glare.target, this.grid.mesh, this.hole.mesh, this.stars, this.line,
    )
  }

  update(world: World, seconds: number) {
    const { player, rimZ, waves } = world
    const { radius } = tuning.hole
    this.light(player.z)
    this.glare.target.position.set(player.x, 0, player.z)
    this.glare.position.set(player.x + 2, 4, player.z + 9)
    this.grid.follow(player.x, player.z)
    this.grid.uniforms.hole.value.set(player.x, rimZ + radius, radius, 0)
    this.dent(world)
    this.hole.mesh.position.x = player.x
    this.hole.mesh.position.z = rimZ + radius
    this.hole.time.value = seconds % 1000
    this.stars.position.set(player.x * 0.9, 0, player.z * 0.9)
    this.line.position.set(player.x, 0.02, waves.lineZ)
  }

  /** Gravity wells and heavy bodies press into the grid. */
  private dent({ bullets, enemies, boss }: World) {
    const { value: dents } = this.grid.uniforms.dents
    let used = 0
    const press = (x: number, z: number, depth: number, width: number) => used < DENTS && dents[used++].set(x, z, depth, width)
    if (boss) press(boss.x, boss.z, 0.8, 1.1)
    for (let i = 0; i < bullets.count; i++) {
      const { kind, x, z } = bullets.items[i]
      if (tuning.bullets[kind].pull) press(x, z, 1.1, 0.7)
    }
    for (let i = 0; i < enemies.count; i++) {
      const { kind, x, z } = enemies.items[i]
      if (kind in tuning.enemies && tuning.enemies[kind as keyof typeof tuning.enemies].mass >= 6) press(x, z, 0.35, 0.7)
    }
    while (used < DENTS) dents[used++].set(0, 0, 0, 1)
  }

  private light(z: number) {
    const forward = Math.max(0, -z)
    const door = Math.max(1, Math.round(forward / tuning.worldEvery))
    const blend = MathUtils.smoothstep(forward - door * tuning.worldEvery, -BLEND_CELLS / 2, BLEND_CELLS / 2)
    const from = regions[worldKinds[(door - 1) % worldKinds.length]]
    const to = regions[worldKinds[door % worldKinds.length]]
    const mix = (target: Color, a: number, b: number) => target.set(a).lerp(this.color.set(b), blend)
    mix(this.background, from.void, to.void)
    mix(this.grid.uniforms.color.value, from.grid, to.grid)
    mix(this.sky.color, from.sky, to.sky)
    mix(this.sky.groundColor, from.under, to.under)
  }
}
