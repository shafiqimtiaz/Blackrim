import {
  AdditiveBlending, Color, type ColorRepresentation, DynamicDrawUsage, InstancedBufferAttribute, Mesh,
  InstancedBufferGeometry, PlaneGeometry, type Scene, ShaderMaterial,
} from 'three'

const CAPACITY = 900

/** Every soft halo on screen, in one draw call. Emptied at the start of each frame and filled by whoever glows. */
export class Glows {
  private mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private spots = new InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(DynamicDrawUsage)
  private tints = new InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(DynamicDrawUsage)
  private color = new Color()
  private count = 0

  /** An order of 6 or more draws over the hole's disc. */
  constructor(scene: Scene, order = 3) {
    const quad = new InstancedBufferGeometry()
    const plane = new PlaneGeometry(1, 1)
    quad.index = plane.index
    quad.setAttribute('position', plane.getAttribute('position'))
    quad.setAttribute('spot', this.spots)
    quad.setAttribute('tint', this.tints)
    this.mesh = new Mesh(quad, new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 spot;
        attribute vec3 tint;
        varying vec2 across;
        varying vec3 color;
        void main() {
          across = position.xy * 2.0;
          color = tint;
          vec4 at = modelViewMatrix * vec4(spot.xyz, 1.0);
          at.xy += position.xy * spot.w;
          gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 across;
        varying vec3 color;
        void main() {
          float near = max(0.0, 1.0 - length(across));
          gl_FragColor = vec4(color, near * near * (0.45 + 0.55 * near * near));
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    scene.add(this.mesh)
  }

  clear() {
    this.count = 0
  }

  /** The size is across, in cells. Strength dims it, or above 1 burns it out. */
  add(x: number, y: number, z: number, size: number, color: ColorRepresentation, strength = 1) {
    if (this.count === CAPACITY) return
    this.spots.setXYZW(this.count, x, y, z, size)
    this.color.set(color).multiplyScalar(strength)
    this.tints.setXYZ(this.count++, this.color.r, this.color.g, this.color.b)
  }

  flush() {
    this.mesh.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    this.spots.needsUpdate = true
    this.tints.needsUpdate = true
  }
}
