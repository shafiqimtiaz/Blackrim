import {
  BufferGeometry, CircleGeometry, Color, ConeGeometry, Float32BufferAttribute, Group, InstancedMesh,
  Mesh, MeshBasicMaterial, Object3D,
} from 'three'
import { palette } from './palette.ts'

const COLUMN = 0.34
const COLUMNS = 80
const EMBERS = 22
const LAMPS = 9

/** A steady pseudo-random number from 0 to 1. */
const jitter = (i: number, salt: number) => {
  const n = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return n - Math.floor(n)
}

/**
 * The lights going out: a faceted bank of dark with a ragged edge at z = 0, a last warm flicker along its rim,
 * dying filaments, and lamps that pop as it reaches them. It runs on real time, so it is the one thing that
 * moves when everything else has stopped.
 */
export class Darkness {
  readonly group = new Group()
  private time = { value: 0 }
  private embers: InstancedMesh
  private lamps: InstancedMesh
  private dummy = new Object3D()
  private warm = new Color(palette.ember)
  private shade = new Color()

  constructor() {
    const material = new MeshBasicMaterial({ vertexColors: true, fog: false })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.time = this.time
      shader.vertexShader = 'uniform float time;\nattribute vec2 loose;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.z += loose.x * (sin(time * 2.3 + position.x * 4.1) * 0.09 + sin(time * 1.4 + position.x * 9.7) * 0.06);`)
        .replace('#include <color_vertex>', `#include <color_vertex>
          vColor.rgb *= 1.0 + loose.y * (0.45 * sin(time * 11.0 + position.x * 5.0) * sin(time * 3.7 + position.x * 1.9));`)
    }
    const edge = new Mesh(bank(), material)
    const filament = new ConeGeometry(0.01, 0.11, 3).rotateX(-Math.PI / 2)
    this.embers = new InstancedMesh(filament, new MeshBasicMaterial({ fog: false }), EMBERS)
    const light = new MeshBasicMaterial({ fog: false, vertexColors: true, transparent: true, depthWrite: false })
    this.lamps = new InstancedMesh(glow(), light, LAMPS)
    for (const mesh of [edge, this.embers, this.lamps]) mesh.frustumCulled = false
    this.group.add(edge, this.embers, this.lamps)
  }

  update(x: number, z: number, seconds: number) {
    this.group.position.set(x, 0, z)
    this.time.value = seconds % 1000
    this.rise(seconds)
    this.popLamps(x, seconds)
  }

  private rise(seconds: number) {
    for (let i = 0; i < EMBERS; i++) {
      const life = (seconds * (0.35 + jitter(i, 1) * 0.4) + jitter(i, 2)) % 1
      this.dummy.position.set((jitter(i, 3) - 0.5) * 6, 0.12 + life * 0.5, 1 - life * (0.3 + jitter(i, 4) * 0.45))
      this.dummy.rotation.set(0, Math.sin(seconds * 3 + i) * 1.6, 0)
      this.dummy.scale.setScalar(Math.sin(life * Math.PI))
      this.dummy.updateMatrix()
      this.embers.setMatrixAt(i, this.dummy.matrix)
      this.embers.setColorAt(i, this.shade.copy(this.warm).multiplyScalar(1.5 - life))
    }
    this.embers.instanceMatrix.needsUpdate = true
    this.embers.instanceColor!.needsUpdate = true
  }

  /** Little lamps just ahead of the edge burn, stutter, flare and are gone. */
  private popLamps(x: number, seconds: number) {
    for (let i = 0; i < LAMPS; i++) {
      const life = (seconds * 0.3 + i * 0.618) % 1
      // Each stays at its own spot on the floor while the player slides past.
      const spot = (i + 0.5) * 0.6 + jitter(i, 5) * 0.4
      const span = LAMPS * 0.6
      const across = ((((spot - x) % span) + span) % span) - span / 2
      const stutter = life > 0.6 && Math.sin(life * 140) < 0 ? 0.35 : 1
      const size = life < 0.82 ? stutter : life < 0.9 ? 1.8 : 0
      this.dummy.position.set(across, 0.09, -0.12 - jitter(i, 6) * 0.22)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.setScalar(size)
      this.dummy.updateMatrix()
      this.lamps.setMatrixAt(i, this.dummy.matrix)
      this.lamps.setColorAt(i, this.shade.copy(this.warm).multiplyScalar(life > 0.82 ? 2 : 1.2))
    }
    this.lamps.instanceMatrix.needsUpdate = true
    this.lamps.instanceColor!.needsUpdate = true
  }
}

/** A pool of lamplight, fading to nothing at its edge. */
function glow() {
  const disc = new CircleGeometry(0.19, 10).rotateX(-Math.PI / 2)
  const count = disc.getAttribute('position').count
  // The first corner of a circle is its middle.
  const colors = Array.from({ length: count }, (_, i) => [1, 1, 1, i ? 0 : 0.85]).flat()
  return disc.setAttribute('color', new Float32BufferAttribute(colors, 4))
}

/** One mesh of triangles, each its own shade. `loose` is how much a corner stirs, and how much it flickers. */
function bank() {
  const at: number[] = []
  const colors: number[] = []
  const loose: number[] = []
  type Corner = [x: number, y: number, z: number, stirs: number, flickers?: number]
  const shade = new Color()
  const face = (color: number, light: number, ...corners: Corner[]) => {
    shade.set(color).multiplyScalar(light)
    for (const [x, y, z, stirs, flickers = 0] of corners) {
      at.push(x, y, z)
      colors.push(shade.r, shade.g, shade.b)
      loose.push(stirs, flickers)
    }
  }
  // Flat on the floor, so the low camera after a fall never looks under it or cuts it open.
  const rows: [z: number, y: number, stirs: number][] = [[0.2, 0.04, 1], [0.7, 0.07, 0.7], [1.6, 0.08, 0.3], [3.2, 0.08, 0], [16, 0.08, 0]]
  const corner = (column: number, row: number): Corner => {
    const [z, y, stirs] = rows[row]
    const seed = column * 7 + row
    const rough = row < 4 ? 1 : 0
    return [
      (column - COLUMNS / 2) * COLUMN + (jitter(seed, 1) - 0.5) * 0.2 * rough,
      y + (jitter(seed, 2) - 0.5) * 0.02 * rough,
      z + (jitter(seed, 3) - 0.5) * (row ? 0.5 : 0.34) * rough,
      stirs,
    ]
  }
  for (let c = 0; c < COLUMNS; c++) {
    for (let r = 0; r + 1 < rows.length; r++) {
      const [a, b, d, e] = [corner(c, r), corner(c + 1, r), corner(c, r + 1), corner(c + 1, r + 1)]
      face(palette.darkness, 0.8 + jitter(c * 9 + r, 4) * (r < 2 ? 1.5 : 0.4), a, d, b)
      face(palette.darkness, 0.8 + jitter(c * 9 + r, 5) * (r < 2 ? 1.5 : 0.4), b, d, e)
    }
    // The rim: what is left of the light, thin and uneven.
    const [a, b] = [corner(c, 0), corner(c + 1, 0)]
    const glow = 0.25 + jitter(c, 6) * 0.75
    const lip = ([x, y, z, stirs]: Corner, back: number): Corner => [x, y + 0.012, z + back, stirs, 1]
    face(palette.ember, glow, lip(a, 0), lip(a, 0.08), lip(b, 0))
    face(palette.ember, glow, lip(b, 0), lip(a, 0.08), lip(b, 0.08))
    // Splinters of dusk that reach ahead of the edge.
    const reach = 0.25 + jitter(c, 7) * 0.45
    const middle = (a[0] + b[0]) / 2 + (jitter(c, 8) - 0.5) * 0.2
    face(palette.darknessBack, 0.8 + jitter(c, 9) * 0.6,
      [a[0], 0.03, 0.45, 0.5], [b[0], 0.03, 0.45, 0.5], [middle, 0.03, 0.3 - reach, 1.8])
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(at, 3))
    .setAttribute('color', new Float32BufferAttribute(colors, 3))
    .setAttribute('loose', new Float32BufferAttribute(loose, 2))
}
