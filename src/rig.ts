import {
  type BufferGeometry, type Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type Matrix4,
  MeshDepthMaterial, MeshLambertMaterial, type Scene, type WebGLProgramParametersWithUniforms,
} from 'three'

export type Triple = [x: number, y: number, z: number]
/**
 * How one part of a body moves with travel. It turns about a joint, slides, or both, in a sine wave.
 * Because the wave runs on cells travelled, every leg and wing freezes when time does.
 */
export type Motion = {
  joint?: Triple
  /** The axis to turn about, as long as the widest angle in radians. */
  turn?: Triple
  slide?: Triple
  /** Where in the wave it starts, from 0 to 1. */
  phase?: number
  /** Waves per cell travelled, or whole turns for a spinning part. */
  rate?: number
  /** Goes round and round about the axis of `turn` instead of swinging: wheels, rotors, keys. */
  spin?: boolean
}

// The parts move in the vertex shader, so a herd of any size is one draw call and costs no script time.
const declare = /* glsl */ `
attribute vec3 joint;
attribute vec3 turn;
attribute vec3 slide;
attribute vec3 beat;
attribute vec2 pose;
vec3 rigged(vec3 at) {
  float cycle = 6.2831853 * (pose.x * beat.y + beat.x);
  float wave = sin(cycle) * pose.y;
  float widest = length(turn);
  if (widest > 0.0) {
    vec3 axis = turn / widest;
    // A spin follows the distance alone, so it stays where it stopped.
    float angle = beat.z > 0.5 ? cycle : widest * wave;
    vec3 arm = at - joint;
    at = joint + arm * cos(angle) + cross(axis, arm) * sin(angle) + axis * dot(axis, arm) * (1.0 - cos(angle));
  }
  return at + slide * wave;
}
`
function addRig(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader =
    declare + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = rigged(position);')
}

/** Flat facets in the colours painted on the model. */
export const faceted = new MeshLambertMaterial({ vertexColors: true, flatShading: true })
faceted.onBeforeCompile = addRig
const shadow = new MeshDepthMaterial()
shadow.onBeforeCompile = addRig

/** Every copy of one model on screen, drawn together. Call clear, then add for each, then flush. */
export class Troop {
  readonly mesh: InstancedMesh
  private pose: InstancedBufferAttribute

  constructor(scene: Scene, geometry: BufferGeometry, capacity: number) {
    const own = geometry.clone()
    this.pose = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage)
    own.setAttribute('pose', this.pose)
    this.mesh = new InstancedMesh(own, faceted, capacity)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
    this.mesh.customDepthMaterial = shadow
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false
    this.clear()
    scene.add(this.mesh)
  }

  clear() {
    this.mesh.count = 0
  }

  /** The stride is cells travelled, and the effort scales every motion: 0 stands still. */
  add(matrix: Matrix4, tint: Color, stride = 0, effort = 1) {
    const i = this.mesh.count
    if (i === this.pose.count) return
    this.mesh.setMatrixAt(i, matrix)
    this.mesh.setColorAt(i, tint)
    this.pose.setXY(i, stride, effort)
    this.mesh.count++
  }

  flush() {
    this.mesh.visible = this.mesh.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
    this.pose.needsUpdate = true
  }
}
