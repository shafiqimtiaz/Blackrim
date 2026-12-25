import {
  DirectionalLight, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry,
  Scene, Vector3, WebGLRenderer,
} from 'three'
import { Actors } from './actors.ts'
import { Effects } from './effects.ts'
import { isBoss } from './enemies.ts'
import { palette } from './palette.ts'
import { Scenery } from './scenery.ts'
import { tuning } from './tuning.ts'
import type { GameEvent, Point, World } from './world.ts'

export class View {
  /** Screen pixels per cell at the player. */
  cellPixels = 1

  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera()
  private cameraBehind = 0
  private sun = new DirectionalLight(0xffffff, 1.6)
  private scenery = new Scenery(this.scene, this.sun)
  private actors: Actors
  private effects = new Effects(this.scene)
  private line: Mesh
  private point = new Vector3()
  private shake = 0
  private seenTravel = 0
  private seenStride = 0

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    Object.assign(this.sun.shadow.camera, { left: -4, right: 4, top: 6, bottom: -6, near: 1, far: 16 })
    this.scene.add(this.sun, this.sun.target)
    this.line = new Mesh(new PlaneGeometry(40, 0.12), new MeshBasicMaterial({ color: palette.player }))
    this.line.rotation.x = -Math.PI / 2
    this.scene.add(this.line)
    this.actors = new Actors(this.scene, world)
  }

  /** Draw calls and triangles of the last frame, shadows included. */
  get cost() {
    const { calls, triangles } = this.renderer.info.render
    return { calls, triangles }
  }

  resize(width: number, height: number) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(width, height, false)

    const { pitchDegrees, minFovDegrees, height: up, playerDownScreen, cellOfScreenWidth } = tuning.camera
    const pitch = MathUtils.degToRad(pitchDegrees)
    const widthInCells = 1 / cellOfScreenWidth
    const cameraToPlayer = up / Math.sin(pitch)
    const heightInCells = (widthInCells * height) / width
    const halfFov = Math.max(
      MathUtils.degToRad(minFovDegrees / 2),
      Math.atan(heightInCells / 2 / cameraToPlayer),
    )
    const aboveCentre = Math.atan((1 - 2 * playerDownScreen) * Math.tan(halfFov))
    const toPlayer = pitch - aboveCentre
    const depth = (up / Math.sin(toPlayer)) * Math.cos(aboveCentre)

    this.cameraBehind = up / Math.tan(toPlayer)
    this.cellPixels = height / (2 * depth * Math.tan(halfFov))
    this.camera.fov = MathUtils.radToDeg(halfFov * 2)
    this.camera.aspect = width / height
    this.camera.near = 0.5
    this.camera.far = 30
    this.camera.rotation.x = -pitch
    this.camera.updateProjectionMatrix()
  }

  /** Answers what just happened with light and movement. */
  show(events: GameEvent[], { player }: World) {
    for (const event of events) {
      switch (event.type) {
        case 'shoot':
          this.actors.kick()
          break
        case 'kill':
          this.addShake(isBoss(event.kind) ? 0.9 : 0.12)
          break
        case 'blast':
          this.addShake(event.radius > 3 ? 1 : 0.3)
          this.effects.ring(event, palette.ink, event.radius)
          break
        case 'weapon':
        case 'character':
        case 'shield':
          this.effects.ring(player, palette.player, 1.6)
          break
        case 'death':
          this.addShake(0.8)
      }
    }
  }

  /** The picture on screen now, for sharing. */
  snapshot(): Promise<Blob | null> {
    this.renderer.render(this.scene, this.camera)
    return new Promise((done) => this.renderer.domElement.toBlob(done))
  }

  private addShake(amount: number) {
    this.shake = Math.min(1, this.shake + amount)
  }

  /** Where a point is on screen, from 0 to 1. */
  project({ x, z }: Point, up: number) {
    this.point.set(x, up, z).project(this.camera)
    return { x: (this.point.x + 1) / 2, y: (1 - this.point.y) / 2 }
  }

  render(world: World, now: number, seconds: number) {
    const { player, travel, stride } = world
    const step = world.death ? seconds * 1.5 : Math.max(0, travel - this.seenTravel)
    const playerStep = Math.max(0, stride - this.seenStride)
    this.seenTravel = travel
    this.seenStride = stride
    this.shake = Math.max(0, this.shake - seconds * 3)
    const shake = this.shake ** 2 * 0.12
    this.camera.position.set(
      player.x + Math.sin(now * 91) * shake,
      tuning.camera.height,
      player.z + this.cameraBehind + Math.sin(now * 113) * shake,
    )
    this.sun.position.set(player.x - 2.5, 7, player.z + 1.5)
    this.sun.target.position.set(player.x, 0, player.z)
    this.sun.target.updateMatrixWorld()
    this.scenery.update(player, world.darknessZ, now)
    this.line.position.set(player.x, 0.006, world.waves.lineZ)
    this.actors.update(world, playerStep)
    this.effects.update(step)
    this.renderer.render(this.scene, this.camera)
  }
}
