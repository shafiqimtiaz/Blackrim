import {
  ACESFilmicToneMapping, MathUtils, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3,
  WebGLRenderer,
} from 'three'
import { Actors } from './actors.ts'
import { Effects } from './effects.ts'
import { isBoss } from './enemies.ts'
import { Glows } from './glows.ts'
import { behaviourColor, palette } from './palette.ts'
import { Scenery } from './scenery.ts'
import { tuning } from './tuning.ts'
import type { GameEvent, Point, SparkKind, World } from './world.ts'

/** Seconds to swoop down to the wreck, and to fly back up. */
const SWOOP_SECONDS = 1.2
const RISE_SECONDS = 0.8
const LOW_PITCH = MathUtils.degToRad(19)
const LOW_AWAY = 4
const LOW_LOOK = 0.35
const LOW_FOV = 64
/** Frame time to stay under. Slower than this and the picture is drawn with fewer pixels. */
const SLOW_FRAME = 1 / 50

const sparkColor = (from: SparkKind) =>
  from === 'shot' ? behaviourColor.shoots : from === 'ice' ? palette.ice : palette.accent

/**
 * After a fall, wrecks fly on in real time, slow almost to a stop while still in the air, settle a few seconds
 * later and then lie there for good, so that a late share still shows them.
 */
function fallPace(seconds: number) {
  const slowing = MathUtils.smoothstep(seconds, 0.1, 0.5)
  const settling = MathUtils.smoothstep(seconds, 5, 6) - MathUtils.smoothstep(seconds, 7.5, 8.5)
  return MathUtils.lerp(MathUtils.lerp(1.5, 0.025, slowing), 0.6, settling) * (1 - MathUtils.smoothstep(seconds, 7.5, 8.5))
}

export class View {
  /** Screen pixels per cell at the player. */
  cellPixels = 1

  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera()
  private cameraBehind = 0
  private pitch = 0
  private fov = 60
  private scenery = new Scenery(this.scene)
  private glows = new Glows(this.scene)
  private actors: Actors
  private effects: Effects
  private cold: Mesh<PlaneGeometry, ShaderMaterial>
  private point = new Vector3()
  private target = new Vector3()
  private shake = 0
  private world: World
  private seenTravel = 0
  private seenStride = 0
  /** 0 is the view from above, 1 is down low beside a fallen player. */
  private low = 0
  private fallen: Point = { x: 0, z: 0 }
  private deadSeconds = 0
  private yaw = 0
  /** True from the fall until the player's pieces have broken off. */
  private breaking = false
  private rewound: number | null = null
  private width = 1
  private height = 1
  private sharpness = 2
  private frames = 0
  private frameSeconds = -2

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.world = world
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.actors = new Actors(this.scene, this.glows, world)
    this.effects = new Effects(this.scene, this.glows, (kind) => this.actors.shape(kind), this.actors.kinds)
    this.cold = coldLight()
    this.scene.add(this.cold)
    this.renderer.compile(this.scene, this.camera)
  }

  /** Draw calls and triangles of the last frame. */
  get cost() {
    const { calls, triangles } = this.renderer.info.render
    return { calls, triangles }
  }

  resize(width: number, height: number) {
    this.width = width
    this.height = height
    this.sharpen()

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
    this.pitch = pitch
    this.fov = MathUtils.radToDeg(halfFov * 2)
    this.camera.aspect = width / height
    this.camera.far = 30
  }

  /** Answers what just happened with light and movement. */
  show(events: GameEvent[], world: World) {
    this.follow(world)
    const { player, character, size } = world
    for (const event of events) {
      switch (event.type) {
        case 'shoot': {
          this.actors.kick(tuning.characters[character].every)
          const nose = size.length / 2 + 0.08
          this.effects.muzzle(player.x + Math.sin(world.aim) * nose, player.z - Math.cos(world.aim) * nose)
          break
        }
        case 'lasso':
          this.effects.loop(event.points)
          break
        case 'spark':
          this.effects.spark(event, sparkColor(event.from))
          break
        case 'break': {
          const own = this.breaking && event.kind === character
          if (own) this.breaking = false
          this.effects.shatter(event, own)
          break
        }
        case 'kill':
          if (isBoss(event.kind)) this.addShake(0.9)
          break
        case 'blast':
          this.addShake(event.radius > 3 ? 1 : 0.15)
          this.effects.blast(event, event.radius)
          this.scenery.ripple(event, event.radius)
          break
        case 'knock':
          this.effects.knock(event)
          break
        case 'swallow':
          this.effects.swallow(event, world)
          break
        case 'throwUp':
          this.addShake(0.5)
          this.effects.ring(event, palette.flame, 2.6)
          this.scenery.ripple(event, 2.6)
          break
        case 'close':
          this.effects.streak(event, player)
          break
        case 'charged':
          this.actors.flashClock()
          this.effects.ring(player, palette.rim, 1.1, true)
          break
        case 'stop':
          this.addShake(0.35)
          this.effects.ring(player, palette.ice, 4.5, true)
          this.effects.flash(player, 1.6)
          break
        case 'resume':
          this.effects.ring(player, palette.accent, 3)
          break
        case 'gate':
          this.addShake(0.35)
          this.effects.ring(player, palette.accent, 4.5, true)
          this.effects.flash(player, 1.6)
          break
        case 'prize':
          this.effects.ring(player, palette.rim, 3)
          break
        case 'weapon':
        case 'character':
        case 'shield':
        case 'twist':
          this.effects.ring(player, palette.accent, 1.6, true)
          break
        case 'combo':
          this.addShake(0.3)
          this.effects.ring(player, palette.accent, 2.8, true)
          this.effects.ring(player, palette.rim, 1.6, true)
          this.effects.flash(player, 1.2)
          break
        case 'death':
          this.addShake(0.8)
          this.breaking = true
          this.fallen = { x: player.x, z: player.z }
          break
        case 'revive':
          this.rewound = 0
          this.effects.ring(player, palette.rim, 2.2, true)
      }
    }
  }

  /** The picture on screen now, for sharing. */
  snapshot(): Promise<Blob | null> {
    this.renderer.render(this.scene, this.camera)
    return new Promise((done) => this.renderer.domElement.toBlob(done))
  }

  /** Where a point is on screen, from 0 to 1. */
  project({ x, z }: Point, up: number) {
    this.point.set(x, up, z).project(this.camera)
    return { x: (this.point.x + 1) / 2, y: (1 - this.point.y) / 2 }
  }

  render(world: World, now: number, seconds: number) {
    this.follow(world)
    const { travel, stride, death } = world
    this.deadSeconds = death ? this.deadSeconds + seconds : 0
    const step = death ? seconds * fallPace(this.deadSeconds) : Math.max(0, travel - this.seenTravel)
    const playerStep = Math.max(0, stride - this.seenStride)
    this.seenTravel = travel
    this.seenStride = stride
    if (this.rewound !== null) {
      this.rewound += seconds / RISE_SECONDS
      this.effects.rewind(this.rewound)
      if (this.rewound >= 1) this.rewound = null
    }
    this.watchPace(seconds)
    this.shake = Math.max(0, this.shake - seconds * 3)
    this.aim(world, now, seconds)

    this.scenery.update(world, now)
    this.glows.clear()
    this.actors.update(world, playerStep, seconds, death !== null || this.rewound !== null)
    this.effects.update(step, playerStep, world)
    this.glows.flush()

    const light = this.cold.material.uniforms.amount
    light.value += ((world.stopTravel > 0 ? 1 : 0) - light.value) * Math.min(1, seconds * 10)
    this.cold.visible = light.value > 0.01
    this.renderer.render(this.scene, this.camera)
  }

  /** A new run starts with clear space and the camera up. */
  private follow(world: World) {
    if (world === this.world) return
    this.world = world
    this.seenTravel = world.travel
    this.seenStride = world.stride
    this.rewound = null
    this.breaking = false
    this.low = 0
    this.effects.clear()
    this.scenery.calm()
  }

  private addShake(amount: number) {
    this.shake = Math.min(1, this.shake + amount)
  }

  /** From above while running. After a fall it swoops down beside the pieces and drifts slowly round them. */
  private aim({ player, death }: World, now: number, seconds: number) {
    // The crash itself is seen from above.
    const crashing = death && this.deadSeconds < tuning.restartDelaySeconds
    this.low = MathUtils.clamp(this.low + (crashing ? 0 : seconds / (death ? SWOOP_SECONDS : -RISE_SECONDS)), 0, 1)
    // It looks back past the wreck into the hole, which stands up to face it.
    if (death) this.yaw = Math.PI + 0.18 * Math.sin(Math.max(0, this.deadSeconds - 0.6) * 0.16)
    const down = MathUtils.smoothstep(this.low, 0, 1)
    const { height } = tuning.camera

    // The play camera, told as a spot in the plane and the way back from it.
    const shake = this.shake ** 2 * 0.12
    const above = height / Math.sin(this.pitch)
    this.target.set(player.x, 0, player.z + this.cameraBehind - height / Math.tan(this.pitch))
    this.point.set(this.fallen.x, LOW_LOOK, this.fallen.z + 0.8)
    this.target.lerp(this.point, down)
    const pitch = MathUtils.lerp(this.pitch, LOW_PITCH, down)
    const away = MathUtils.lerp(above, LOW_AWAY, down)
    const yaw = this.yaw * down
    this.camera.position.set(
      this.target.x + Math.sin(yaw) * Math.cos(pitch) * away,
      this.target.y + Math.sin(pitch) * away,
      this.target.z + Math.cos(yaw) * Math.cos(pitch) * away,
    )
    this.camera.rotation.set(-pitch, yaw, 0, 'YXZ')
    this.camera.position.x += Math.sin(now * 91) * shake
    this.camera.position.z += Math.sin(now * 113) * shake

    this.camera.fov = MathUtils.lerp(this.fov, Math.min(this.fov, LOW_FOV), down)
    // Down low, whatever stands right in front of the lens is cut away.
    this.camera.near = MathUtils.lerp(0.5, 1.4, down)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
  }

  private sharpen() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.sharpness))
    this.renderer.setSize(this.width, this.height, false)
  }

  /** Steps the pixel ratio down when a second of frames has run slow. */
  private watchPace(seconds: number) {
    this.frameSeconds += seconds
    if (this.frameSeconds < 0) return
    this.frames++
    if (this.frameSeconds < 1) return
    if (this.frameSeconds / this.frames > SLOW_FRAME && this.sharpness > 1.25) {
      this.sharpness -= 0.25
      this.sharpen()
    }
    this.frameSeconds = 0
    this.frames = 0
  }
}

/** A sheet over the whole screen that turns the light cold and pale while time is stopped. */
function coldLight() {
  const sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { amount: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 across;
      void main() {
        across = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float amount;
      varying vec2 across;
      void main() {
        float edge = smoothstep(0.55, 1.35, length(across));
        vec3 color = mix(vec3(0.62, 0.76, 1.0), vec3(0.16, 0.22, 0.48), edge);
        gl_FragColor = vec4(color, amount * mix(0.26, 0.6, edge));
      }`,
  }))
  sheet.frustumCulled = false
  sheet.renderOrder = 10
  sheet.visible = false
  return sheet
}
