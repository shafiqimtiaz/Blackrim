import { type ColorRepresentation, Mesh, MeshBasicMaterial, RingGeometry, type Scene } from 'three'
import type { Point } from './world.ts'

const RINGS = 6
const RING_TRAVEL = 0.7

/** Everything that flies off, flashes or spreads. It runs on travel, so it hangs in the air when time stops. */
export class Effects {
  private rings: { mesh: Mesh<RingGeometry, MeshBasicMaterial>; age: number; radius: number }[] = []
  private nextRing = 0

  constructor(scene: Scene) {
    for (let i = 0; i < RINGS; i++) {
      const material = new MeshBasicMaterial({ transparent: true, depthWrite: false })
      const mesh = new Mesh(new RingGeometry(0.88, 1, 9).rotateX(-Math.PI / 2), material)
      mesh.position.y = 0.04
      this.rings.push({ mesh, age: RING_TRAVEL, radius: 0 })
      scene.add(mesh)
    }
  }

  /** A wave that spreads over the floor from a point. */
  ring({ x, z }: Point, color: ColorRepresentation, radius: number) {
    const ring = this.rings[this.nextRing]
    this.nextRing = (this.nextRing + 1) % RINGS
    ring.age = 0
    ring.radius = radius
    ring.mesh.position.x = x
    ring.mesh.position.z = z
    ring.mesh.material.color.set(color)
  }

  update(step: number) {
    for (const ring of this.rings) {
      ring.age = Math.min(RING_TRAVEL, ring.age + step)
      const spread = ring.age / RING_TRAVEL
      ring.mesh.visible = spread < 1
      ring.mesh.scale.setScalar(Math.max(0.01, ring.radius * (1 - (1 - spread) ** 2)))
      ring.mesh.material.opacity = 0.75 * (1 - spread)
    }
  }
}
