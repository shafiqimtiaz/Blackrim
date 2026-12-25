import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  RingGeometry,
  Scene,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tuning } from './tuning.ts'
import type { CrateKind, Enemy, PieceFrom, World } from './world.ts'

// Colour tells you behaviour instantly:
// coral = chaser, amber = flanker, plum = armored tank, rose = shooter, teal = you.
const palette = {
  player: 0x13848e,
  playerTrim: 0x82cfc8,
  brass: 0x62707c,
  ink: 0x202d37,
  chaser: 0xf0603f,
  chaserTrim: 0x822515,
  flanker: 0xe89e1f,
  flankerTrim: 0x8a4f09,
  tank: 0x6b4d7c,
  tankTrim: 0x3b2747,
  shooter: 0xd9386b,
  shooterTrim: 0x731837,
  boss: 0xb92e3b,
  bossTrim: 0x241d26,
  bossCrown: 0xf2b134,
  enemyBullet: 0xff2f6d,
  pierceBullet: 0x0ca7c9,
  spread: 0x11aa84,
  rapid: 0x2b82d9,
  pierce: 0x0ea5c6,
  shield: 0x22b573,
  bomb: 0xf59e0b,
  darknessFront: 0x14111d,
  darknessBack: 0x221c30,
  flash: 0xffffff,
}

type Biome = {
  floor: Color
  mark: Color
  propA: Color
  propB: Color
  hemiGround: Color
  sun: Color
  bgCss: string
}

const biomes: Biome[] = [
  {
    floor: new Color(0xede8df),
    mark: new Color(0xcfc6b6),
    propA: new Color(0xc5baa5),
    propB: new Color(0x9fb098),
    hemiGround: new Color(0xd8cfc0),
    sun: new Color(0xfffbf2),
    bgCss: '#ede8df',
  },
  {
    floor: new Color(0xdde8db),
    mark: new Color(0xb2c8b0),
    propA: new Color(0xa7bfa4),
    propB: new Color(0x82a384),
    hemiGround: new Color(0xc4d4c1),
    sun: new Color(0xf8fff6),
    bgCss: '#dde8db',
  },
  {
    floor: new Color(0xf0e0cb),
    mark: new Color(0xd2b796),
    propA: new Color(0xc8ab86),
    propB: new Color(0xb39069),
    hemiGround: new Color(0xd9c1a5),
    sun: new Color(0xfff3de),
    bgCss: '#f0e0cb',
  },
  {
    floor: new Color(0xdde4ed),
    mark: new Color(0xb2c0d1),
    propA: new Color(0xa9b8ca),
    propB: new Color(0x8497ae),
    hemiGround: new Color(0xc3cedb),
    sun: new Color(0xf2f8ff),
    bgCss: '#dde4ed',
  },
]

const pieceColor: Record<PieceFrom, Color> = {
  player: new Color(palette.player),
  chaser: new Color(palette.chaser),
  flanker: new Color(palette.flanker),
  tank: new Color(palette.tank),
  shooter: new Color(palette.shooter),
  boss: new Color(palette.boss),
  bullet: new Color(palette.ink),
  crate: new Color(0xffffff),
  shield: new Color(palette.shield),
  bomb: new Color(palette.bomb),
}

export const crateColorHex: Record<CrateKind, number> = {
  spread: palette.spread,
  rapid: palette.rapid,
  pierce: palette.pierce,
  shield: palette.shield,
  bomb: palette.bomb,
}

const crateColorObj: Record<CrateKind, Color> = {
  spread: new Color(palette.spread),
  rapid: new Color(palette.rapid),
  pierce: new Color(palette.pierce),
  shield: new Color(palette.shield),
  bomb: new Color(palette.bomb),
}

const MARK_SPACING = 1.5
const MARK_REACH = 7
const PROP_SPACING = 2.0
const PROP_REACH = 6
const SPIKES_FRONT = 30
const SPIKES_BACK = 22
const EMBERS = 18

type Shockwave = {
  mesh: Mesh
  mat: MeshBasicMaterial
  age: number
  duration: number
  maxRadius: number
}

function part(geometry: BufferGeometry, color: number, x: number, y: number, z: number) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  flat.computeVertexNormals()
  flat.translate(x, y, z)
  const { r, g, b } = new Color(color)
  const count = flat.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r
    colors[i * 3 + 1] = g
    colors[i * 3 + 2] = b
  }
  flat.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return flat
}

function createFloorTexture(): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fcfcfc'
  ctx.fillRect(0, 0, size, size)

  // Fine matte plaster/paper grain so the diorama floor feels tactile up close.
  let seed = 1337
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 0.6 + rand() * 1.4
    const shade = rand() < 0.5 ? 242 : 255
    const alpha = 0.14 + rand() * 0.18
    ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 5},${alpha})`
    ctx.fillRect(x, y, r, r)
  }
  const tex = new CanvasTexture(canvas)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.repeat.set(16, 16)
  return tex
}

function hashCell(cx: number, cz: number): number {
  let n = (Math.imul(cx, 374761393) + Math.imul(cz, 668265263)) >>> 0
  n = (n ^ (n >>> 13)) >>> 0
  n = Math.imul(n, 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

const painted = new MeshLambertMaterial({ vertexColors: true })

export class View {
  /** Screen pixels per cell at the player. */
  cellPixels = 1

  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera()
  private cameraBehind = 0
  private viewWidth = 1
  private viewHeight = 1

  private sun = new DirectionalLight(0xfffbf2, 1.55)
  private hemi = new HemisphereLight(0xffffff, 0xd8cfc0, 1.45)
  private fog = new Fog(0xede8df, 6.2, 11.5)
  private floorMat: MeshLambertMaterial
  private markMat = new MeshBasicMaterial({ color: 0xcfc6b6 })
  private propMatA = new MeshLambertMaterial({ color: 0xdbd2c2 })
  private propMatB = new MeshLambertMaterial({ color: 0xc6d0be })

  private marks: InstancedMesh
  private propStones: InstancedMesh
  private propTufts: InstancedMesh
  private lastPropCellX = NaN
  private lastPropCellZ = NaN

  private runner = new Group()
  private runnerTilt = new Group()
  private feet: Mesh[] = []
  private key!: Mesh
  private wingLeft!: Mesh
  private wingRight!: Mesh
  private muzzleFlash!: Mesh
  private muzzleTimer = 0
  private shieldRing!: Mesh

  private bulletsNormal: InstancedMesh
  private bulletsPierce: InstancedMesh
  private enemyBullets: InstancedMesh
  private enemyBulletHalos: InstancedMesh

  private chasers: InstancedMesh
  private flankers: InstancedMesh
  private tanks: InstancedMesh
  private shooters: InstancedMesh
  private bosses: InstancedMesh
  private flashBoxes: InstancedMesh
  private bossBarBg: Mesh
  private bossBarFill: Mesh

  private crates: InstancedMesh
  private crateRings: InstancedMesh
  private debris: InstancedMesh

  private darkness = new Group()
  private spikesFront: InstancedMesh
  private spikesBack: InstancedMesh
  private embers: InstancedMesh

  private rings: Shockwave[] = []
  private shake = 0
  private lookX = 0
  private lookZ = 0
  private dummy = new Object3D()
  private tempColor = new Color()
  private tempVec = new Vector3()

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.scene.background = new Color(biomes[0].floor)
    this.scene.fog = this.fog

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.bias = -0.0005
    Object.assign(this.sun.shadow.camera, { left: -7, right: 7, top: 8, bottom: -7, near: 1, far: 20 })
    this.scene.add(this.sun, this.sun.target, this.hemi)

    const floorTex = createFloorTexture()
    this.floorMat = new MeshLambertMaterial({ color: biomes[0].floor, map: floorTex })
    const floor = new Mesh(new PlaneGeometry(56, 56), this.floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.sun.target.add(floor)

    this.marks = this.createMarks()
    const props = this.createProps()
    this.propStones = props.stones
    this.propTufts = props.tufts

    this.buildRunner()

    const box = (w: number, h: number, l: number) => new BoxGeometry(w, h, l)

    // 1. Chaser (coral horned cube)
    const ch = tuning.enemy.chaser
    this.chasers = this.instanced(
      mergeGeometries([
        part(box(ch.width * 0.9, 0.24, ch.length * 0.8), palette.chaser, 0, 0.16, 0),
        part(new ConeGeometry(0.065, 0.17, 4), palette.chaserTrim, -0.12, 0.35, 0.03),
        part(new ConeGeometry(0.065, 0.17, 4), palette.chaserTrim, 0.12, 0.35, 0.03),
        part(box(0.24, 0.05, 0.03), palette.chaserTrim, 0, 0.2, ch.length * 0.41),
        part(box(0.06, 0.06, 0.03), palette.flash, -0.08, 0.24, ch.length * 0.41),
        part(box(0.06, 0.06, 0.03), palette.flash, 0.08, 0.24, ch.length * 0.41),
      ]),
      painted,
      world.enemies.items.length,
    )

    // 2. Flanker (amber sleek swept-wing dart)
    const fl = tuning.enemy.flanker
    this.flankers = this.instanced(
      mergeGeometries([
        part(box(fl.width * 0.56, 0.16, fl.length * 0.92), palette.flanker, 0, 0.22, 0),
        part(box(fl.width * 1.15, 0.07, fl.length * 0.38), palette.flanker, 0, 0.2, -0.06),
        part(box(0.06, 0.18, 0.18), palette.flankerTrim, 0, 0.33, -0.12),
        part(box(0.14, 0.06, 0.08), palette.flankerTrim, 0, 0.22, fl.length * 0.48),
      ]),
      painted,
      world.enemies.items.length,
    )

    // 3. Tank (plum chunky armored beetle)
    const tk = tuning.enemy.tank
    this.tanks = this.instanced(
      mergeGeometries([
        part(box(tk.width * 0.94, 0.28, tk.length * 0.88), palette.tank, 0, 0.16, 0),
        part(box(tk.width * 0.72, 0.14, tk.length * 0.64), palette.tankTrim, 0, 0.34, -0.02),
        part(box(0.1, 0.1, 0.1), palette.tankTrim, -0.22, 0.32, 0.18),
        part(box(0.1, 0.1, 0.1), palette.tankTrim, 0.22, 0.32, 0.18),
        part(box(0.32, 0.06, 0.04), palette.flash, 0, 0.21, tk.length * 0.45),
      ]),
      painted,
      world.enemies.items.length,
    )

    // 4. Shooter (rose-crimson turret critter with barrel)
    const sh = tuning.enemy.shooter
    this.shooters = this.instanced(
      mergeGeometries([
        part(box(sh.width * 0.86, 0.26, sh.length * 0.82), palette.shooter, 0, 0.16, 0),
        part(box(0.24, 0.16, 0.24), palette.shooterTrim, 0, 0.34, 0),
        part(box(0.12, 0.1, 0.26), palette.ink, 0, 0.23, sh.length * 0.44),
        part(new OctahedronGeometry(0.08), palette.enemyBullet, 0, 0.45, 0.02),
      ]),
      painted,
      world.enemies.items.length,
    )

    // 5. Boss (towering crowned colossus)
    const bs = tuning.boss
    this.bosses = this.instanced(
      mergeGeometries([
        part(box(bs.width * 0.9, 0.46, bs.length * 0.82), palette.boss, 0, 0.26, 0),
        part(box(bs.width * 1.12, 0.26, bs.length * 0.56), palette.bossTrim, 0, 0.34, -0.05),
        part(new ConeGeometry(0.14, 0.34, 4), palette.bossCrown, -0.26, 0.64, 0.06),
        part(new ConeGeometry(0.18, 0.42, 4), palette.bossCrown, 0, 0.68, 0.08),
        part(new ConeGeometry(0.14, 0.34, 4), palette.bossCrown, 0.26, 0.64, 0.06),
        part(box(0.16, 0.1, 0.06), palette.flash, -0.22, 0.3, bs.length * 0.43),
        part(box(0.16, 0.1, 0.06), palette.flash, 0.22, 0.3, bs.length * 0.43),
        part(box(0.18, 0.12, 0.28), palette.ink, 0, 0.2, bs.length * 0.48),
      ]),
      painted,
      4,
    )

    // White flash shell for multi-HP impact punch.
    this.flashBoxes = new InstancedMesh(
      box(1, 1, 1),
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 }),
      world.enemies.items.length,
    )
    this.flashBoxes.frustumCulled = false
    this.scene.add(this.flashBoxes)

    // Diegetic 3D boss HP bar floating above the boss.
    this.bossBarBg = new Mesh(new PlaneGeometry(1.15, 0.12).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: palette.ink }))
    this.bossBarFill = new Mesh(
      new PlaneGeometry(1.07, 0.075).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: palette.enemyBullet }),
    )
    this.bossBarBg.visible = false
    this.bossBarFill.visible = false
    this.scene.add(this.bossBarBg, this.bossBarFill)

    // Player bullets
    const bCfg = tuning.bullet
    this.bulletsNormal = this.instanced(
      box(bCfg.width, bCfg.width, bCfg.length),
      new MeshLambertMaterial({ color: palette.ink }),
      world.bullets.items.length,
    )
    this.bulletsPierce = this.instanced(
      box(bCfg.pierceWidth, bCfg.pierceWidth * 0.7, bCfg.pierceLength),
      new MeshBasicMaterial({ color: palette.pierceBullet }),
      world.bullets.items.length,
    )
    this.bulletsPierce.castShadow = false

    // Enemy bullets (bold magenta diamonds + crisp white halo rings)
    this.enemyBullets = this.instanced(
      new OctahedronGeometry(tuning.enemyBullet.size * 0.52),
      new MeshBasicMaterial({ color: palette.enemyBullet }),
      world.enemyBullets.items.length,
    )
    this.enemyBullets.castShadow = false
    this.enemyBulletHalos = new InstancedMesh(
      new RingGeometry(tuning.enemyBullet.size * 0.62, tuning.enemyBullet.size * 0.84, 16).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }),
      world.enemyBullets.items.length,
    )
    this.enemyBulletHalos.frustumCulled = false
    this.scene.add(this.enemyBulletHalos)

    // Weapon Crates (hovering toy cube + ground pulsing ring)
    this.crates = this.instanced(
      box(0.38, 0.38, 0.38),
      new MeshLambertMaterial({ color: 0xffffff }),
      world.crates.items.length,
    )
    this.crates.setColorAt(0, crateColorObj.spread)
    this.crates.instanceColor!.setUsage(DynamicDrawUsage)

    this.crateRings = new InstancedMesh(
      new RingGeometry(0.28, 0.35, 20).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 }),
      world.crates.items.length,
    )
    this.crateRings.setColorAt(0, crateColorObj.spread)
    this.crateRings.instanceColor!.setUsage(DynamicDrawUsage)
    this.crateRings.frustumCulled = false
    this.scene.add(this.crateRings)

    // Debris confetti
    this.debris = this.instanced(box(1, 1, 1), new MeshLambertMaterial({ color: 0xffffff }), world.debris.items.length)
    this.debris.setColorAt(0, pieceColor.chaser)
    this.debris.instanceColor!.setUsage(DynamicDrawUsage)

    // Two-layer spiky darkness wall + floating embers
    const shadeFront = new MeshBasicMaterial({ color: palette.darknessFront, fog: false })
    const shadeBack = new MeshBasicMaterial({ color: palette.darknessBack, fog: false })
    const mass = new Mesh(new BoxGeometry(36, 0.7, 16), shadeFront)
    mass.position.set(0, 0.35, 8.55)
    this.spikesFront = new InstancedMesh(new ConeGeometry(0.38, 1, 4).rotateX(-Math.PI / 2), shadeFront, SPIKES_FRONT)
    this.spikesFront.frustumCulled = false
    this.spikesBack = new InstancedMesh(new ConeGeometry(0.55, 1.3, 4).rotateX(-Math.PI / 2), shadeBack, SPIKES_BACK)
    this.spikesBack.frustumCulled = false
    this.embers = new InstancedMesh(
      box(0.09, 0.09, 0.09),
      new MeshBasicMaterial({ color: 0x3b2d52, fog: false, transparent: true, opacity: 0.75 }),
      EMBERS,
    )
    this.embers.frustumCulled = false
    this.darkness.add(mass, this.spikesBack, this.spikesFront, this.embers)
    this.scene.add(this.darkness)
  }

  private buildRunner() {
    const { width, length } = tuning.player
    const box = (w: number, h: number, l: number) => new BoxGeometry(w, h, l)
    const body = new Mesh(
      mergeGeometries([
        part(box(width * 0.84, 0.22, length * 0.64), palette.player, 0, 0.2, 0.04),
        part(box(width * 0.7, 0.2, length * 0.36), palette.playerTrim, 0, 0.26, -length * 0.32),
        part(box(0.055, 0.065, 0.025), palette.ink, -0.065, 0.3, -length * 0.51),
        part(box(0.055, 0.065, 0.025), palette.ink, 0.065, 0.3, -length * 0.51),
        part(box(0.08, 0.06, 0.14), palette.ink, 0, 0.22, -length * 0.56),
      ]),
      painted,
    )
    this.key = new Mesh(
      mergeGeometries([
        part(box(0.045, 0.18, 0.045), palette.brass, 0, 0, 0),
        part(new TorusGeometry(0.075, 0.024, 4, 10).rotateX(Math.PI / 2), palette.brass, -0.085, 0.1, 0),
        part(new TorusGeometry(0.075, 0.024, 4, 10).rotateX(Math.PI / 2), palette.brass, 0.085, 0.1, 0),
      ]),
      painted,
    )
    this.key.position.set(0, 0.36, 0.09)

    // Side weapon pods appear visually when a temporary weapon is active.
    const podGeo = box(0.09, 0.09, 0.28)
    this.wingLeft = new Mesh(podGeo, new MeshLambertMaterial({ color: palette.spread }))
    this.wingRight = new Mesh(podGeo, new MeshLambertMaterial({ color: palette.spread }))
    this.wingLeft.position.set(-width * 0.56, 0.22, -0.04)
    this.wingRight.position.set(width * 0.56, 0.22, -0.04)
    this.wingLeft.visible = false
    this.wingRight.visible = false

    for (const side of [-1, 1]) {
      const foot = new Mesh(part(box(0.13, 0.085, 0.22), palette.ink, 0, 0.042, 0), painted)
      foot.position.x = side * width * 0.37
      this.feet.push(foot)
    }

    this.muzzleFlash = new Mesh(
      new OctahedronGeometry(0.11),
      new MeshBasicMaterial({ color: 0xfff8dc }),
    )
    this.muzzleFlash.position.set(0, 0.23, -length * 0.64)
    this.muzzleFlash.visible = false

    this.shieldRing = new Mesh(
      new TorusGeometry(0.46, 0.038, 6, 12).rotateX(Math.PI / 2),
      new MeshBasicMaterial({ color: palette.shield, transparent: true, opacity: 0.72 }),
    )
    this.shieldRing.position.set(0, 0.22, 0)
    this.shieldRing.visible = false

    this.runnerTilt.add(body, this.key, this.wingLeft, this.wingRight, this.muzzleFlash, ...this.feet)
    this.runner.add(this.runnerTilt, this.shieldRing)
    for (const mesh of [body, this.key, this.wingLeft, this.wingRight, ...this.feet]) mesh.castShadow = true
    this.scene.add(this.runner)
  }

  addShake(amount: number) {
    this.shake = Math.min(0.45, this.shake + amount)
  }

  triggerMuzzle(color = 0xfff8dc) {
    this.muzzleTimer = 0.055
    ;(this.muzzleFlash.material as MeshBasicMaterial).color.setHex(color)
  }

  triggerRing(x: number, z: number, color: number, maxRadius: number, duration = 0.36) {
    const mat = new MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
    const mesh = new Mesh(new RingGeometry(0.78, 1, 28).rotateX(-Math.PI / 2), mat)
    mesh.position.set(x, 0.04, z)
    mesh.scale.setScalar(0.15)
    this.scene.add(mesh)
    this.rings.push({ mesh, mat, age: 0, duration, maxRadius })
  }

  project(x: number, y: number, z: number): { x: number; y: number } {
    this.tempVec.set(x, y, z).project(this.camera)
    return {
      x: (this.tempVec.x * 0.5 + 0.5) * this.viewWidth,
      y: (-this.tempVec.y * 0.5 + 0.5) * this.viewHeight,
    }
  }

  resize(width: number, height: number) {
    this.viewWidth = width
    this.viewHeight = height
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
    this.camera.far = 36
    this.camera.rotation.x = -pitch
    this.camera.updateProjectionMatrix()

    // Widen shadow frustum slightly on wide desktop viewports so shadows never clip.
    const halfShadowX = Math.max(5, Math.min(12, (width / this.cellPixels) * 0.65))
    this.sun.shadow.camera.left = -halfShadowX
    this.sun.shadow.camera.right = halfShadowX
    this.sun.shadow.camera.updateProjectionMatrix()
  }

  render(world: World, seconds: number, dt: number) {
    const { player, travel } = world
    this.applyBiome(world.distance)

    // Smooth micro look-ahead & damped impact screen shake.
    const targetLookX = world.death ? 0 : MathUtils.clamp(world.playerVx * 0.045, -0.25, 0.25)
    const targetLookZ = world.death ? 0 : MathUtils.clamp(world.playerVz * 0.035, -0.28, 0.14)
    const k = Math.min(1, dt * 8)
    this.lookX = MathUtils.lerp(this.lookX, targetLookX, k)
    this.lookZ = MathUtils.lerp(this.lookZ, targetLookZ, k)

    this.shake = Math.max(0, this.shake - dt * 1.9)
    const shakeAmt = this.shake * this.shake * 0.48
    const sx = (Math.random() * 2 - 1) * shakeAmt
    const sz = (Math.random() * 2 - 1) * shakeAmt

    this.camera.position.set(player.x + this.lookX + sx, tuning.camera.height, player.z + this.cameraBehind + this.lookZ + sz)
    this.sun.position.set(player.x - 3.2, 8.2, player.z + 2.0)
    this.sun.target.position.set(player.x, 0, player.z)
    this.sun.target.updateMatrixWorld()

    this.marks.position.set(
      Math.round(player.x / MARK_SPACING) * MARK_SPACING,
      0,
      Math.round(player.z / MARK_SPACING) * MARK_SPACING,
    )
    this.updateProps(player.x, player.z)

    // Player runner pose: wind-up spin, stride, bank tilt, recoil, shield ring, muzzle flash.
    this.runner.visible = !world.death
    const bob = world.started ? Math.abs(Math.sin(travel * 9.5)) * 0.035 : Math.sin(seconds * 3.2) * 0.015
    this.runner.position.set(player.x, bob, player.z)
    const bankZ = MathUtils.clamp(-world.playerVx * 0.055, -0.28, 0.28)
    const leanX = MathUtils.clamp(world.playerVz * 0.035, -0.18, 0.18) + world.recoil * 0.09
    this.runnerTilt.rotation.set(leanX, 0, bankZ)
    const squash = 1 + world.recoil * 0.08
    this.runnerTilt.scale.set(squash, 1 - world.recoil * 0.06, 1 - world.recoil * 0.08)
    this.key.rotation.y = -(travel * 5.6 + seconds * (world.started ? 0.15 : 1.1))
    this.feet.forEach((foot, i) => {
      foot.position.z = Math.sin(travel * 9.5 + i * Math.PI) * 0.17
    })

    const weapon = world.weapon
    const hasSidePods = weapon !== 'normal'
    this.wingLeft.visible = hasSidePods
    this.wingRight.visible = hasSidePods
    if (weapon !== 'normal') {
      const podColor = crateColorHex[weapon]
      ;(this.wingLeft.material as MeshLambertMaterial).color.setHex(podColor)
      ;(this.wingRight.material as MeshLambertMaterial).color.setHex(podColor)
      const podScale = world.weaponTier >= 2 ? 1.25 : 1.0
      this.wingLeft.scale.setScalar(podScale)
      this.wingRight.scale.setScalar(podScale)
    }

    this.shieldRing.visible = world.shield && !world.death
    if (this.shieldRing.visible) {
      this.shieldRing.rotation.z = seconds * 2.4
      const pulse = 1 + Math.sin(seconds * 6) * 0.05
      this.shieldRing.scale.setScalar(pulse)
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt
      this.muzzleFlash.visible = !world.death
      this.muzzleFlash.scale.setScalar(0.8 + (this.muzzleTimer / 0.055) * 0.9)
      this.muzzleFlash.rotation.y = seconds * 25
    } else {
      this.muzzleFlash.visible = false
    }

    // Bullets split into crisp normal vs luminous pierce
    this.renderBullets(world)
    this.renderEnemyBullets(world, seconds)
    this.renderEnemies(world)
    this.renderCrates(world, seconds)
    this.renderDebris(world)
    this.renderDarkness(world, seconds)
    this.renderRings(dt)

    this.renderer.render(this.scene, this.camera)
  }

  private applyBiome(distance: number) {
    const span = tuning.biomeDistance
    const blendSpan = 12
    const idx = Math.floor(distance / span) % biomes.length
    const nextIdx = (idx + 1) % biomes.length
    const into = distance % span
    const t = into > span - blendSpan ? (into - (span - blendSpan)) / blendSpan : 0

    const a = biomes[idx]
    const b = biomes[nextIdx]
    const smooth = t * t * (3 - 2 * t)

    this.tempColor.copy(a.floor).lerp(b.floor, smooth)
    ;(this.scene.background as Color).copy(this.tempColor)
    this.fog.color.copy(this.tempColor)
    this.floorMat.color.copy(this.tempColor)

    this.markMat.color.copy(a.mark).lerp(b.mark, smooth)
    this.propMatA.color.copy(a.propA).lerp(b.propA, smooth)
    this.propMatB.color.copy(a.propB).lerp(b.propB, smooth)
    this.hemi.groundColor.copy(a.hemiGround).lerp(b.hemiGround, smooth)
    this.sun.color.copy(a.sun).lerp(b.sun, smooth)
  }

  private renderBullets(world: World) {
    let nCount = 0
    let pCount = 0
    for (let i = 0; i < world.bullets.count; i++) {
      const b = world.bullets.items[i]
      const angle = Math.atan2(b.vx, -b.vz)
      this.dummy.position.set(b.x, 0.22, b.z)
      this.dummy.rotation.set(0, -angle, 0)
      this.dummy.scale.setScalar(1)
      this.dummy.updateMatrix()
      if (b.pierce) {
        this.bulletsPierce.setMatrixAt(pCount++, this.dummy.matrix)
      } else {
        this.bulletsNormal.setMatrixAt(nCount++, this.dummy.matrix)
      }
    }
    this.bulletsNormal.count = nCount
    this.bulletsNormal.instanceMatrix.needsUpdate = true
    this.bulletsPierce.count = pCount
    this.bulletsPierce.instanceMatrix.needsUpdate = true
  }

  private renderEnemyBullets(world: World, seconds: number) {
    const count = world.enemyBullets.count
    for (let i = 0; i < count; i++) {
      const eb = world.enemyBullets.items[i]
      this.dummy.position.set(eb.x, 0.23, eb.z)
      this.dummy.rotation.set(seconds * 3, seconds * 4 + i, 0)
      this.dummy.scale.setScalar(1 + Math.sin(seconds * 9 + i) * 0.1)
      this.dummy.updateMatrix()
      this.enemyBullets.setMatrixAt(i, this.dummy.matrix)

      this.dummy.position.set(eb.x, 0.04, eb.z)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.setScalar(1 + Math.sin(seconds * 7 + i) * 0.15)
      this.dummy.updateMatrix()
      this.enemyBulletHalos.setMatrixAt(i, this.dummy.matrix)
    }
    this.enemyBullets.count = count
    this.enemyBullets.instanceMatrix.needsUpdate = true
    this.enemyBulletHalos.count = count
    this.enemyBulletHalos.instanceMatrix.needsUpdate = true
  }

  private renderEnemies(world: World) {
    let chN = 0
    let flN = 0
    let tkN = 0
    let shN = 0
    let bsN = 0
    let flashN = 0
    let activeBoss: Enemy | null = null

    for (let i = 0; i < world.enemies.count; i++) {
      const e = world.enemies.items[i]
      const hop = Math.abs(Math.sin(e.z * 5.8 + e.phase)) * (e.kind === 'tank' ? 0.04 : e.kind === 'boss' ? 0.05 : 0.09)
      const teleScale = 1 + e.telegraph * 0.18
      const hitPop = 1 + e.flash * 0.14
      const scale = teleScale * hitPop

      this.dummy.position.set(e.x, hop, e.z)
      if (e.kind === 'flanker') {
        const bank = Math.cos(e.z * tuning.enemy.flanker.freq + e.phase) * 0.35
        this.dummy.rotation.set(0, -bank * 0.6, bank)
      } else {
        this.dummy.rotation.set(0, 0, 0)
      }
      this.dummy.scale.setScalar(scale)
      this.dummy.updateMatrix()

      if (e.kind === 'chaser') this.chasers.setMatrixAt(chN++, this.dummy.matrix)
      else if (e.kind === 'flanker') this.flankers.setMatrixAt(flN++, this.dummy.matrix)
      else if (e.kind === 'tank') this.tanks.setMatrixAt(tkN++, this.dummy.matrix)
      else if (e.kind === 'shooter') this.shooters.setMatrixAt(shN++, this.dummy.matrix)
      else {
        this.bosses.setMatrixAt(bsN++, this.dummy.matrix)
        activeBoss = e
      }

      if (e.flash > 0.2) {
        this.dummy.position.set(e.x, hop + (e.kind === 'boss' ? 0.32 : 0.19), e.z)
        this.dummy.rotation.set(0, 0, 0)
        this.dummy.scale.set(e.width * 1.05, e.kind === 'boss' ? 0.56 : 0.34, e.length * 1.05)
        this.dummy.updateMatrix()
        this.flashBoxes.setMatrixAt(flashN++, this.dummy.matrix)
      }
    }

    this.chasers.count = chN
    this.flankers.count = flN
    this.tanks.count = tkN
    this.shooters.count = shN
    this.bosses.count = bsN
    this.flashBoxes.count = flashN

    this.chasers.instanceMatrix.needsUpdate = true
    this.flankers.instanceMatrix.needsUpdate = true
    this.tanks.instanceMatrix.needsUpdate = true
    this.shooters.instanceMatrix.needsUpdate = true
    this.bosses.instanceMatrix.needsUpdate = true
    this.flashBoxes.instanceMatrix.needsUpdate = true

    if (activeBoss) {
      const ratio = Math.max(0.01, activeBoss.hp / activeBoss.maxHp)
      this.bossBarBg.visible = true
      this.bossBarFill.visible = true
      this.bossBarBg.position.set(activeBoss.x, 0.88, activeBoss.z - 0.15)
      this.bossBarFill.position.set(activeBoss.x - (1.07 * (1 - ratio)) / 2, 0.89, activeBoss.z - 0.15)
      this.bossBarFill.scale.set(ratio, 1, 1)
    } else {
      this.bossBarBg.visible = false
      this.bossBarFill.visible = false
    }
  }

  private renderCrates(world: World, seconds: number) {
    const count = world.crates.count
    for (let i = 0; i < count; i++) {
      const c = world.crates.items[i]
      const y = 0.27 + Math.sin(seconds * 3.8 + c.bob) * 0.06
      this.dummy.position.set(c.x, y, c.z)
      this.dummy.rotation.set(0.25, seconds * 1.7 + c.bob, 0.25)
      this.dummy.scale.setScalar(1)
      this.dummy.updateMatrix()
      this.crates.setMatrixAt(i, this.dummy.matrix)
      this.crates.setColorAt(i, crateColorObj[c.kind])

      const ringPulse = 0.92 + Math.sin(seconds * 5.2 + c.bob) * 0.18
      this.dummy.position.set(c.x, 0.025, c.z)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.setScalar(ringPulse)
      this.dummy.updateMatrix()
      this.crateRings.setMatrixAt(i, this.dummy.matrix)
      this.crateRings.setColorAt(i, crateColorObj[c.kind])
    }
    this.crates.count = count
    this.crateRings.count = count
    this.crates.instanceMatrix.needsUpdate = true
    this.crateRings.instanceMatrix.needsUpdate = true
    if (this.crates.instanceColor) this.crates.instanceColor.needsUpdate = true
    if (this.crateRings.instanceColor) this.crateRings.instanceColor.needsUpdate = true
  }

  private renderDebris(world: World) {
    const count = world.debris.count
    for (let i = 0; i < count; i++) {
      const p = world.debris.items[i]
      const fadeStart = p.maxLife * 0.35
      const scale = p.size * Math.min(1, p.life / Math.max(0.01, fadeStart))
      this.dummy.position.set(p.x, p.y, p.z)
      if (p.y > 0.05) {
        this.dummy.rotation.set(p.life * p.vz * 6, p.life * 5, p.life * p.vx * 6)
      } else {
        this.dummy.rotation.set(0, p.maxLife * 9 + i, 0)
      }
      this.dummy.scale.setScalar(Math.max(0.001, scale))
      this.dummy.updateMatrix()
      this.debris.setMatrixAt(i, this.dummy.matrix)
      this.debris.setColorAt(i, pieceColor[p.from])
    }
    this.debris.count = count
    this.debris.instanceMatrix.needsUpdate = true
    if (this.debris.instanceColor) this.debris.instanceColor.needsUpdate = true
  }

  private renderDarkness(world: World, seconds: number) {
    // Real time, not travel: the darkness stays menacingly alive in a frozen world.
    this.darkness.position.set(world.player.x, 0, world.darknessZ)
    for (let i = 0; i < SPIKES_FRONT; i++) {
      const len = 0.62 + 0.28 * Math.sin(seconds * 2.4 + i * 2.1) + 0.16 * Math.sin(seconds * 4.1 + i * 5.3)
      this.dummy.position.set((i - (SPIKES_FRONT - 1) / 2) * 0.48, 0.34, 0.65 - len / 2)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.set(1, 1, len)
      this.dummy.updateMatrix()
      this.spikesFront.setMatrixAt(i, this.dummy.matrix)
    }
    for (let i = 0; i < SPIKES_BACK; i++) {
      const len = 0.78 + 0.3 * Math.sin(seconds * 1.9 + i * 2.9 + 1.2) + 0.18 * Math.sin(seconds * 3.1 + i * 4.1)
      this.dummy.position.set((i - (SPIKES_BACK - 1) / 2) * 0.66, 0.56, 0.85 - len / 2)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.set(1, 1, len)
      this.dummy.updateMatrix()
      this.spikesBack.setMatrixAt(i, this.dummy.matrix)
    }
    for (let i = 0; i < EMBERS; i++) {
      const cycle = (seconds * 0.55 + i * 0.37) % 1
      const x = ((i - (EMBERS - 1) / 2) * 0.62) + Math.sin(seconds * 1.8 + i * 3.1) * 0.22
      const y = 0.2 + cycle * 1.25
      const z = 0.45 - cycle * 0.55
      const s = Math.sin(cycle * Math.PI) * 1.25
      this.dummy.position.set(x, y, z)
      this.dummy.rotation.set(seconds * 1.7 + i, seconds * 2.1, 0)
      this.dummy.scale.setScalar(Math.max(0.01, s))
      this.dummy.updateMatrix()
      this.embers.setMatrixAt(i, this.dummy.matrix)
    }
    this.spikesFront.instanceMatrix.needsUpdate = true
    this.spikesBack.instanceMatrix.needsUpdate = true
    this.embers.instanceMatrix.needsUpdate = true
  }

  private renderRings(dt: number) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]
      r.age += dt
      const t = r.age / r.duration
      if (t >= 1) {
        this.scene.remove(r.mesh)
        r.mesh.geometry.dispose()
        r.mat.dispose()
        this.rings.splice(i, 1)
        continue
      }
      const ease = 1 - Math.pow(1 - t, 3)
      r.mesh.scale.setScalar(0.18 + ease * r.maxRadius)
      r.mat.opacity = (1 - t) * 0.82
    }
  }

  private updateProps(px: number, pz: number) {
    const cx0 = Math.round(px / PROP_SPACING)
    const cz0 = Math.round(pz / PROP_SPACING)
    if (cx0 === this.lastPropCellX && cz0 === this.lastPropCellZ) return
    this.lastPropCellX = cx0
    this.lastPropCellZ = cz0

    let stoneCount = 0
    let tuftCount = 0
    for (let dz = -PROP_REACH; dz <= PROP_REACH; dz++) {
      for (let dx = -PROP_REACH; dx <= PROP_REACH; dx++) {
        const gx = cx0 + dx
        const gz = cz0 + dz
        // Leave the player's starting spot clear for an inviting start frame.
        if (gx === 0 && gz === 0) continue
        const h = hashCell(gx, gz)
        if (h < 0.72) continue
        const ox = (hashCell(gx + 17, gz - 3) - 0.5) * 0.9
        const oz = (hashCell(gx - 9, gz + 23) - 0.5) * 0.9
        const scale = 0.78 + hashCell(gx + 5, gz + 11) * 0.68
        const wx = gx * PROP_SPACING + ox
        const wz = gz * PROP_SPACING + oz
        this.dummy.rotation.set(0, h * Math.PI * 2, 0)
        if (h < 0.86) {
          this.dummy.position.set(wx, 0.08 * scale, wz)
          this.dummy.scale.set(scale, scale * 0.85, scale * 0.9)
          this.dummy.updateMatrix()
          this.propStones.setMatrixAt(stoneCount++, this.dummy.matrix)
        } else {
          this.dummy.position.set(wx, 0.22 * scale, wz)
          this.dummy.scale.set(scale, scale, scale)
          this.dummy.updateMatrix()
          this.propTufts.setMatrixAt(tuftCount++, this.dummy.matrix)
        }
      }
    }
    this.propStones.count = stoneCount
    this.propTufts.count = tuftCount
    this.propStones.instanceMatrix.needsUpdate = true
    this.propTufts.instanceMatrix.needsUpdate = true
  }

  private instanced(
    geometry: BufferGeometry,
    material: MeshLambertMaterial | MeshBasicMaterial,
    capacity: number,
  ) {
    const mesh = new InstancedMesh(geometry, material, capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = true
    this.scene.add(mesh)
    return mesh
  }

  private createMarks() {
    const across = MARK_REACH * 2 + 1
    const marks = new InstancedMesh(
      new PlaneGeometry(0.055, 0.22).rotateX(-Math.PI / 2),
      this.markMat,
      across * across,
    )
    const matrix = new Matrix4()
    for (let i = 0; i < across * across; i++) {
      const column = (i % across) - MARK_REACH
      const row = Math.floor(i / across) - MARK_REACH
      matrix.makeTranslation(column * MARK_SPACING, 0.005, row * MARK_SPACING)
      marks.setMatrixAt(i, matrix)
    }
    marks.frustumCulled = false
    this.scene.add(marks)
    return marks
  }

  private createProps() {
    const cap = (PROP_REACH * 2 + 1) * (PROP_REACH * 2 + 1)
    const stones = new InstancedMesh(new BoxGeometry(0.28, 0.16, 0.24), this.propMatA, cap)
    stones.castShadow = true
    stones.receiveShadow = true
    stones.frustumCulled = false
    const tufts = new InstancedMesh(new ConeGeometry(0.16, 0.44, 5), this.propMatB, cap)
    tufts.castShadow = true
    tufts.receiveShadow = true
    tufts.frustumCulled = false
    this.scene.add(stones, tufts)
    return { stones, tufts }
  }
}
