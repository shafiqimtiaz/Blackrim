import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LineSegments, Mesh, PlaneGeometry,
  Points, ShaderMaterial, Vector3, Vector4,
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
/** Blasts that can run through the grid at once. */
export const RIPPLES = 4
/** Stars repeat in a square of this size round the player. */
const SKY = 40

const noise = /* glsl */ `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  /* Value noise. It repeats across x every "round", so it can be wrapped round a circle. */
  float noise(vec2 p, float round) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    float a = mod(i.x, round);
    float b = mod(i.x + 1.0, round);
    return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x),
      mix(hash(vec2(a, i.y + 1.0)), hash(vec2(b, i.y + 1.0)), f.x), f.y);
  }
`

/** The fabric of space: thin lines that sink towards whatever is heavy and shake when something bursts. */
export function createGrid() {
  const points: number[] = []
  const [low, high] = [-HALF_WIDTH / CELL, HALF_WIDTH / CELL].map(Math.round)
  const [far, near] = [-AHEAD / CELL, BEHIND / CELL].map(Math.round)
  const fine = 4
  for (let i = low; i <= high; i++) {
    for (let j = far * fine; j < near * fine; j++) points.push(i * CELL, 0, (j / fine) * CELL, i * CELL, 0, ((j + 1) / fine) * CELL)
  }
  for (let j = far; j <= near; j++) {
    for (let i = low * fine; i < high * fine; i++) points.push((i / fine) * CELL, 0, j * CELL, ((i + 1) / fine) * CELL, 0, j * CELL)
  }
  const uniforms = {
    color: { value: new Color() },
    hot: { value: new Color(palette.flame) },
    /** The middle of the hole, and its radius. */
    hole: { value: new Vector4() },
    /** Each a spot, how deep, and how wide. */
    dents: { value: Array.from({ length: DENTS }, () => new Vector4()) },
    /** Each a spot, how far it has travelled, and how strong. */
    ripples: { value: Array.from({ length: RIPPLES }, () => new Vector4()) },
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
        uniform vec4 ripples[${RIPPLES}];
        varying float gap;
        varying float heat;
        varying float wave;
        varying vec2 spot;
        void main() {
          vec3 at = (modelMatrix * vec4(position, 1.0)).xyz;
          spot = position.xz;
          float away = distance(at.xz, hole.xy);
          gap = max(0.0, away - hole.z);
          at.y = ${DEPTH} - 1.8 * exp(-gap * 0.8);
          at.xz = mix(at.xz, hole.xy, 0.36 * exp(-gap * 0.85));
          heat = 0.0;
          for (int i = 0; i < ${DENTS}; i++) {
            float near = exp(-pow(distance(at.xz, dents[i].xy) / max(0.01, dents[i].w), 2.0));
            at.y -= dents[i].z * near;
            at.xz = mix(at.xz, dents[i].xy, min(0.6, dents[i].z * near * 0.45));
            heat += dents[i].z * near;
          }
          wave = 0.0;
          for (int i = 0; i < ${RIPPLES}; i++) {
            vec2 out_ = at.xz - ripples[i].xy;
            float from = length(out_);
            float front = from - ripples[i].z * 4.0;
            float crest = ripples[i].w * exp(-front * front * 7.0);
            at.xz += out_ / max(0.01, from) * crest * 0.22;
            at.y += crest * 0.4;
            wave += crest;
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        uniform vec3 hot;
        varying float gap;
        varying float heat;
        varying float wave;
        varying vec2 spot;
        void main() {
          vec3 shade = mix(hot, color, smoothstep(0.1, 2.2, gap) * (1.0 - clamp(heat * 0.8, 0.0, 1.0)));
          shade = mix(shade, vec3(1.0, 0.86, 0.66), clamp(wave, 0.0, 0.8));
          float fade = smoothstep(${AHEAD}.0, 5.0, -spot.y) * smoothstep(${HALF_WIDTH}.0, 3.0, abs(spot.x));
          gl_FragColor = vec4(shade, fade * (0.3 + 0.55 * min(1.0, wave) + 0.15 * min(1.0, heat)));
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

/**
 * The black hole: a black disc with a burning rim and gas that spirals into it. It runs on real time.
 * Seen from above it lies flat. When the camera comes down it stands up to face it, as a ball would, and a thin
 * ring of light leans round its middle.
 */
export function createHole() {
  const { radius } = tuning.hole
  const reach = radius + 2.2
  const uniforms = {
    time: { value: 0 },
    heat: { value: 0 },
    rim: { value: new Color(palette.rim) },
    flame: { value: new Color(palette.flame) },
  }
  const mesh = new Mesh(
    new PlaneGeometry(reach * 2, reach * 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 spot;
        varying float stand;
        void main() {
          spot = position.xy;
          // How far down the camera looks: 1 is straight down.
          stand = smoothstep(0.85, 0.45, viewMatrix[1][2]);
          vec4 flat_ = modelViewMatrix * vec4(position.x, 0.0, position.y, 1.0);
          // Upright it keeps one place and size on screen, however far off the hole is.
          vec4 upright = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          upright.xy = vec2(upright.x * 0.4, -0.09 * upright.z);
          upright.xy += vec2(-position.x, position.y) * -0.079 * upright.z;
          gl_Position = projectionMatrix * mix(flat_, upright, stand);
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform float heat;
        uniform vec3 rim;
        uniform vec3 flame;
        varying vec2 spot;
        varying float stand;
        ${noise}
        /* Fine threads of gas wound into a spiral. "turn" runs once round, "out" is the way from the rim. */
        float threads(float turn, float out_) {
          float wound = turn + out_ * 0.075 + time * 0.022;
          float sum = 0.0;
          float weight = 0.55;
          float round = 9.0;
          float fine = 2.6;
          for (int i = 0; i < 3; i++) {
            float n = noise(vec2(wound * round, out_ * fine + time * 0.3 * float(i + 1)), round);
            sum += weight * (1.0 - abs(2.0 * n - 1.0));
            weight *= 0.62;
            round *= 2.0;
            fine *= 1.9;
          }
          return sum / 1.1;
        }
        void main() {
          float away = length(spot);
          float gap = away - ${radius.toFixed(2)};
          float turn = atan(spot.y, spot.x) / 6.2831853;
          float edge = fwidth(gap);
          float dark = smoothstep(edge, -edge, gap);
          float hot = 1.0 + heat * 0.8;
          float out_ = max(0.0, gap);

          float strands = threads(turn, out_);
          float bright = strands * strands * strands * strands;
          float fall = exp(-out_ * (2.3 - heat * 0.6)) * smoothstep(1.9, 0.6, gap);
          // Parted from the rim by a thin dark lane, so the rim stays crisp.
          float gas = fall * (0.1 + 1.9 * bright) * smoothstep(0.04, 0.26, out_) * hot;
          float line = exp(-abs(gap - 0.04) / (0.022 + 0.014 * heat)) * 1.7;
          float halo = exp(-out_ * 6.0) * 0.34 * hot;
          // A second arc of light bent round the hole, brightest where it faces the ship.
          float lean = 0.5 - 0.5 * spot.y / max(away, 0.01);
          float arc = exp(-abs(gap - 0.36 - 0.07 * lean) / 0.017) * smoothstep(0.35, 1.0, lean) * 0.55 * hot;

          float light = gas + halo + line + arc;
          vec3 lit = mix(flame, rim, heat * 0.55);
          vec3 color = mix(lit * 0.75, lit, smoothstep(0.05, 0.4, light));
          color = mix(color, rim, smoothstep(0.35, 1.0, light));
          color = mix(color, vec3(1.0, 0.97, 0.9), smoothstep(1.2, 2.2, light));
          float cover = clamp(light, 0.0, 1.0) * (1.0 - dark);

          // Inside the black, a hair of light that has gone all the way round.
          float inner = exp(-abs(gap + 0.09) / 0.012) * 0.3 * hot;
          vec3 black = rim * inner;
          vec3 total = mix(color * cover, black, dark);
          float alpha = max(cover, dark);

          if (stand > 0.0) {
            // The ring round the middle, leaning, seen nearly edge on. Its far half is behind the hole.
            vec2 lie = mat2(0.985, -0.17, 0.17, 0.985) * spot;
            vec2 oval = vec2(lie.x, lie.y * 5.0);
            float wide = length(oval) - ${radius.toFixed(2)} * 1.4;
            float seen = max(smoothstep(0.1, -0.1, lie.y), 1.0 - dark);
            float grain = threads(atan(oval.y, oval.x) / 6.2831853, max(0.0, wide + 0.4) * 0.8);
            float band = (exp(-abs(wide) * 4.0) * (0.25 + 1.5 * grain * grain * grain) + exp(-abs(wide + 0.25) * 22.0))
              * smoothstep(1.5, 0.5, abs(wide)) * seen * stand * hot;
            total = total * (1.0 - clamp(band, 0.0, 1.0)) + mix(flame, rim, clamp(band - 0.2, 0.0, 1.0)) * min(band, 1.0);
            alpha = max(alpha, min(band, 1.0));
          }

          if (alpha <= 0.002) discard;
          // Premultiplied, and dithered against banding.
          gl_FragColor = vec4(total / alpha, alpha);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        }`,
    }),
  )
  mesh.position.y = 0.5
  mesh.frustumCulled = false
  return { mesh, uniforms }
}

/** Three layers of stars at different depths. Those seen near the hole are drawn out into short arcs round it. */
export function createStars() {
  const at: number[] = []
  const looks: number[] = []
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // How deep, how many, how big in cells, how bright.
  for (const [depth, count, size, glow] of [[-2.6, 90, 0.035, 0.75], [-7, 380, 0.04, 0.6], [-15, 800, 0.055, 0.42]]) {
    for (let i = 0; i < count; i++) {
      at.push(next() * SKY, depth - next() * 2, next() * SKY)
      const bright = next() > 0.95
      looks.push(size * (bright ? 2.2 : 0.7 + next() * 0.6), bright ? 1 : glow * (0.5 + next() * 0.5), next())
    }
  }
  const uniforms = { centre: { value: new Vector3() }, hole: { value: new Vector4() }, scale: { value: 1 } }
  const mesh = new Points(
    new BufferGeometry()
      .setAttribute('position', new Float32BufferAttribute(at, 3))
      .setAttribute('look', new Float32BufferAttribute(looks, 3)),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        uniform vec3 centre;
        uniform vec4 hole;
        uniform float scale;
        attribute vec3 look;
        varying vec3 color;
        varying vec3 smear;
        varying float thick;
        void main() {
          vec3 at = position;
          at.xz = centre.xz + mod(position.xz - centre.xz, ${SKY}.0) - ${SKY / 2}.0;
          // With the camera down, half of them rise to be its sky.
          float stand = smoothstep(0.85, 0.45, viewMatrix[1][2]);
          at.y = mix(at.y, 1.0 - at.y, stand * step(0.5, look.z));
          vec4 seen = viewMatrix * vec4(at, 1.0);
          gl_Position = projectionMatrix * seen;

          // Where the line of sight to it passes the hole.
          vec3 ray = at - cameraPosition;
          vec2 past = cameraPosition.xz - ray.xz * cameraPosition.y / min(ray.y, -0.1) - hole.xy;
          float away = length(past);
          float pull = (1.0 - stand) * smoothstep(2.4, 0.3, away - hole.z);
          vec4 along = projectionMatrix * viewMatrix * vec4(at + vec3(-past.y, 0.0, past.x) / away * 0.3, 1.0);
          vec2 way = (along.xy / along.w - gl_Position.xy / gl_Position.w)
            * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
          float dot_ = max(1.2, look.x * scale * projectionMatrix[1][1] / -seen.z);
          gl_PointSize = dot_ * (1.0 + pull * 5.0);
          smear = vec3(normalize(way + 1e-5), pull);
          thick = dot_ / gl_PointSize;
          color = mix(vec3(0.72, 0.8, 1.0), vec3(1.0, 0.86, 0.68), max(pull, step(0.8, look.z))) * look.y * (1.0 - 0.6 * pull);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 color;
        varying vec3 smear;
        varying float thick;
        void main() {
          vec2 p = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
          float u = dot(p, smear.xy);
          float v = dot(p, vec2(-smear.y, smear.x)) - u * u * 0.3 * smear.z;
          float light = smoothstep(thick, thick * 0.3, abs(v)) * smoothstep(1.0, max(0.0, thick - 0.4), abs(u));
          if (light <= 0.0) discard;
          gl_FragColor = vec4(color, light);
          #include <colorspace_fragment>
        }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.onBeforeRender = (renderer) => (uniforms.scale.value = renderer.domElement.height / 2)
  return { mesh, uniforms }
}

/** Clouds far below everything, in the region's two tints. In a nebula they draw out into veils. */
export function createGas() {
  const uniforms = {
    dark: { value: new Color() },
    one: { value: new Color() },
    other: { value: new Color() },
    veil: { value: 0 },
  }
  const mesh = new Mesh(
    new PlaneGeometry(44, 56).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      depthWrite: false,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 spot;
        void main() {
          vec4 at = modelMatrix * vec4(position, 1.0);
          spot = at.xz;
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 dark;
        uniform vec3 one;
        uniform vec3 other;
        uniform float veil;
        varying vec2 spot;
        ${noise}
        float cloud(vec2 p) {
          return noise(p, 289.0) * 0.57 + noise(p * 2.1 + 17.0, 289.0) * 0.29 + noise(p * 4.3 + 41.0, 289.0) * 0.14;
        }
        void main() {
          vec2 p = spot * 0.24;
          float thick = cloud(p);
          float tint = cloud(p * 0.7 + thick + 9.0);
          vec3 color = mix(dark, one, smoothstep(0.38, 0.75, thick));
          color = mix(color, other, smoothstep(0.45, 0.72, tint) * smoothstep(0.3, 0.6, thick));
          if (veil > 0.0) {
            float fold = cloud(vec2(p.x * 2.2 + thick * 2.6, p.y * 0.7));
            float ribbon = pow(1.0 - abs(2.0 * fold - 1.0), 7.0);
            color += mix(one, other, smoothstep(0.4, 0.6, thick)) * ribbon * veil;
          }
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        }`,
    }),
  )
  mesh.position.y = -11
  mesh.renderOrder = -1
  mesh.frustumCulled = false
  return { mesh, uniforms }
}

/** The line to cross: a thin bright thread with a beacon every so often and chevrons pointing over it. */
export function createGate() {
  const mesh = new Mesh(
    new PlaneGeometry(14, 0.8).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { color: { value: new Color(palette.accent) } },
      vertexShader: /* glsl */ `
        varying vec2 spot;
        void main() {
          spot = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        varying vec2 spot;
        void main() {
          // Across to the nearest beacon, and along: below 0 is the far side.
          float x = abs(mod(spot.x, 0.9) - 0.45);
          float z = spot.y;
          float line = smoothstep(0.022, 0.008, abs(z));
          float glow = exp(-abs(z) * 11.0) * 0.3;
          float beacon = smoothstep(0.012, -0.006, x * 2.0 + abs(z) - 0.11);
          float halo = exp(-length(vec2(x, z)) * 13.0) * 0.6;
          float from = abs(mod(spot.x + 0.45, 0.9) - 0.45);
          float chevron = smoothstep(0.022, 0.006, abs(z - from * 0.55 - 0.14)) * step(from, 0.14) * 0.5;
          float light = (line + glow + beacon + halo + chevron) * smoothstep(0.4, 0.25, abs(z));
          gl_FragColor = vec4(mix(color, vec3(1.0, 0.9, 0.75), clamp(line * 0.45 + beacon * 0.8, 0.0, 1.0)), min(1.0, light));
          #include <colorspace_fragment>
        }`,
    }),
  )
  mesh.position.y = 0.02
  mesh.frustumCulled = false
  return mesh
}
