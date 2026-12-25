import {
  BufferGeometry, Color, Float32BufferAttribute, LineSegments, Mesh, PlaneGeometry, Points, PointsMaterial,
  ShaderMaterial, Vector4,
} from 'three'
import { palette } from './palette.ts'
import { tuning } from './tuning.ts'

const CELL = 0.7
/** The grid hangs this far under the ships. */
const DEPTH = -0.75
const HALF_WIDTH = 6
const AHEAD = 11
const BEHIND = 5
/** Gravity wells that can bend the grid at once, on top of the hole. */
export const DENTS = 6

/** The fabric of space: thin lines that sink towards whatever is heavy. */
export function createGrid() {
  const points: number[] = []
  const [low, high] = [-HALF_WIDTH / CELL, HALF_WIDTH / CELL].map(Math.round)
  const [far, near] = [-AHEAD / CELL, BEHIND / CELL].map(Math.round)
  const fine = 3
  for (let i = low; i <= high; i++) {
    for (let j = far * fine; j < near * fine; j++) points.push(i * CELL, 0, (j / fine) * CELL, i * CELL, 0, ((j + 1) / fine) * CELL)
  }
  for (let j = far; j <= near; j++) {
    for (let i = low * fine; i < high * fine; i++) points.push((i / fine) * CELL, 0, j * CELL, ((i + 1) / fine) * CELL, 0, j * CELL)
  }
  const uniforms = {
    color: { value: new Color() },
    hot: { value: new Color(palette.flame) },
    /** The middle of the hole. */
    hole: { value: new Vector4() },
    /** Each a spot, how deep, and how wide. */
    dents: { value: Array.from({ length: DENTS }, () => new Vector4()) },
  }
  const mesh = new LineSegments(
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: /* glsl */ `
        uniform vec4 hole;
        uniform vec4 dents[${DENTS}];
        varying float gap;
        varying float heat;
        varying vec2 spot;
        void main() {
          vec3 at = (modelMatrix * vec4(position, 1.0)).xyz;
          spot = position.xz;
          float away = distance(at.xz, hole.xy);
          gap = max(0.0, away - hole.z);
          at.y = ${DEPTH} - 1.6 * exp(-gap * 0.8);
          at.xz = mix(at.xz, hole.xy, 0.32 * exp(-gap * 0.9));
          heat = 0.0;
          for (int i = 0; i < ${DENTS}; i++) {
            float near = exp(-pow(distance(at.xz, dents[i].xy) / max(0.01, dents[i].w), 2.0));
            at.y -= dents[i].z * near;
            heat += dents[i].z * near;
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        uniform vec3 hot;
        varying float gap;
        varying float heat;
        varying vec2 spot;
        void main() {
          vec3 shade = mix(hot, color, smoothstep(0.1, 2.4, gap) * (1.0 - clamp(heat, 0.0, 1.0)));
          float fade = smoothstep(${AHEAD}.0, 5.0, -spot.y) * smoothstep(${HALF_WIDTH}.0, 3.0, abs(spot.x));
          gl_FragColor = vec4(shade, 0.42 * fade);
          #include <colorspace_fragment>
        }`,
    }),
  )
  mesh.frustumCulled = false
  return {
    mesh,
    uniforms,
    /** Moves in whole cells, so the lines stay where they are in space. */
    follow(x: number, z: number) {
      mesh.position.set(Math.round(x / CELL) * CELL, 0, Math.round(z / CELL) * CELL)
      mesh.updateMatrixWorld()
    },
  }
}

/** The black hole: a smooth black disc with a burning rim and gas that swirls into it. It runs on real time. */
export function createHole() {
  const { radius } = tuning.hole
  const reach = radius + 4
  const time = { value: 0 }
  const mesh = new Mesh(
    new PlaneGeometry(reach * 2, reach * 2).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time, rim: { value: new Color(palette.rim) }, flame: { value: new Color(palette.flame) } },
      vertexShader: /* glsl */ `
        varying vec2 spot;
        void main() {
          spot = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform vec3 rim;
        uniform vec3 flame;
        varying vec2 spot;
        void main() {
          float away = length(spot);
          float gap = away - ${radius.toFixed(2)};
          float angle = atan(spot.y, spot.x);
          float swirl = 0.5 + 0.5 * sin(angle * 5.0 + away * 4.0 - time * 1.3);
          float fine = 0.5 + 0.5 * sin(angle * 13.0 - away * 8.0 + time * 1.9);
          float ring = exp(-abs(gap - 0.05) * 15.0) * 1.7;
          float gas = smoothstep(0.0, 0.18, gap) * exp(-gap * 1.25) * (0.42 + 0.38 * swirl + 0.2 * fine);
          gas *= smoothstep(4.0, 2.0, gap);
          vec3 color = mix(flame, rim, clamp(ring + gas * 0.4, 0.0, 1.0));
          float edge = fwidth(gap);
          float dark = smoothstep(edge, -edge, gap);
          gl_FragColor = vec4(mix(color, vec3(0.0), dark), max(dark, clamp(ring + gas, 0.0, 1.0)));
          #include <colorspace_fragment>
        }`,
    }),
  )
  mesh.position.y = 0.5
  mesh.renderOrder = 5
  mesh.frustumCulled = false
  return { mesh, time }
}

/** Far below, passing slower the deeper they lie. */
export function createStars() {
  const at: number[] = []
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 700; i++) at.push(next() * 40 - 20, -6 - next() * 7, next() * 40 - 20)
  const mesh = new Points(
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)),
    new PointsMaterial({ color: 0xdfe6ff, size: 0.045, fog: false }),
  )
  mesh.frustumCulled = false
  return mesh
}
