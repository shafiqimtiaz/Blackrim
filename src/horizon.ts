import { BackSide, Color, CylinderGeometry, Mesh, ShaderMaterial } from 'three'
import { rooms } from './palette.ts'
import type { Point } from './world.ts'
import { type WorldKind, worldKinds } from './worlds.ts'

const RADIUS = 10.5
const HEIGHT = 9

// The far side of each room at night, seen only when the camera is down after a fall. One drum round the player,
// painted by the shader: `u` is cells along the wall, `v` is cells above the floor.
const paint = /* glsl */ `
uniform int room;
uniform vec3 haze;
uniform vec3 glow;
varying vec3 at;

float chance(float n) { return fract(sin(n * 91.7) * 43758.5453); }
float inside(float d) { return 1.0 - smoothstep(-0.02, 0.02, d); }
float rect(vec2 p, vec2 half_) { vec2 d = abs(p) - half_; return max(d.x, d.y); }
// The middle of the nearest repeat, so there is always one in view.
float every(float u, float span) { return mod(u, span) - span * 0.5; }

void main() {
  float u = atan(at.x, -at.z) * ${RADIUS.toFixed(1)};
  float v = at.y;
  vec3 wall = haze * mix(1.0, 0.45, smoothstep(0.0, 4.5, v));
  vec3 dark = haze * 0.42;
  vec3 mid = haze * 0.66;
  vec3 color = wall;

  if (room == 0) {
    // A tall window with the moon in it, a wardrobe and the end of a bed.
    vec2 pane = vec2(every(u - 3.0, 9.0), v - 2.0);
    color = mix(color, glow * 0.85, inside(rect(pane, vec2(0.95, 1.35))));
    color = mix(color, wall, inside(min(abs(pane.x), abs(abs(pane.y) - 0.45)) - 0.05) * inside(rect(pane, vec2(0.95, 1.35))));
    color = mix(color, mid, inside(abs(abs(pane.x) - 1.2) - 0.22) * step(v, 3.6));
    color = mix(color, dark, inside(rect(vec2(every(u + 1.6, 9.0), v - 1.2), vec2(0.8, 1.2))));
    color = mix(color, dark, inside(rect(vec2(every(u - 7.2, 9.0), v - 0.35), vec2(1.4, 0.35))));
  } else if (room == 1) {
    // Cupboards over a counter, and the lit cooker hood.
    float door = floor(u / 1.3);
    color = mix(color, mid, step(v, 1.0) * step(abs(fract(u / 1.3) - 0.5), 0.46));
    color = mix(color, dark, inside(abs(v - 1.05) - 0.07));
    color = mix(color, mid, inside(rect(vec2(fract(u / 1.3) - 0.5, v - 2.75), vec2(0.46, 0.65))) * step(0.3, chance(door)));
    float hood = every(u - 1.0, 8.0);
    color = mix(color, dark, inside(max(abs(hood) - 1.1 + (v - 1.9) * 0.9, abs(v - 2.3) - 0.45)));
    color = mix(color, glow, (1.0 - smoothstep(0.2, 1.4, length(vec2(hood * 0.8, v - 1.6)))) * 0.75);
  } else if (room == 2) {
    // Tiles to shoulder height, a round mirror, the side of the bath.
    vec2 tile = abs(fract(vec2(u, v) / 0.5) - 0.5);
    color = mix(color, haze * 1.25, step(v, 1.9) * step(0.45, max(tile.x, tile.y)));
    vec2 mirror = vec2(every(u - 1.5, 7.0), v - 2.7);
    color = mix(color, dark, inside(length(mirror) - 0.85));
    color = mix(color, glow * (0.6 + 0.25 * step(0.1, mirror.x + mirror.y)), inside(length(mirror) - 0.72));
    vec2 bath = vec2(every(u + 2.0, 7.0), v - 0.55);
    color = mix(color, glow * 0.7, inside(rect(bath, vec2(1.7 - 0.5 * step(bath.y, -0.2), 0.45))));
    color = mix(color, dark, inside(abs(v - 1.02) - 0.08) * inside(abs(bath.x) - 1.85));
  } else if (room == 3) {
    // Stars, the moon, far bushes and a picket fence.
    vec2 cell = floor(vec2(u, v) / 0.45);
    float star = length(fract(vec2(u, v) / 0.45) - 0.5);
    color = mix(color, glow, step(star, 0.08) * step(0.86, chance(cell.x + cell.y * 37.0)) * step(1.6, v));
    color = mix(color, glow * 1.1, inside(length(vec2(every(u - 2.0, 12.0), v - 2.8)) - 0.45));
    color = mix(color, mid, step(v, 1.3 + 0.35 * sin(u * 1.3) + 0.2 * sin(u * 3.7)));
    float picket = abs(fract(u / 0.34) - 0.5) * 0.34;
    color = mix(color, dark, inside(max(picket - 0.1, v + picket * 1.6 - 1.05)));
  } else if (room == 4) {
    // Rafters under the roof, the round window, stacked boxes.
    float beam = abs(abs(every(u, 6.0)) - (v - 0.4) * 0.9);
    color = mix(color, dark, inside(beam - 0.1) * step(1.5, v));
    vec2 round_ = vec2(every(u - 3.0, 12.0), v - 2.1);
    color = mix(color, dark, inside(length(round_) - 1.0));
    color = mix(color, glow, inside(length(round_) - 0.86) * (1.0 - inside(min(abs(round_.x), abs(round_.y)) - 0.05)));
    float stack = floor(u / 1.4);
    color = mix(color, mid, inside(rect(vec2((fract(u / 1.4) - 0.5) * 1.4, v), vec2(0.6, 0.3 + chance(stack) * 0.9))));
  } else {
    // A shelf and a wall of clocks round the clockmaker's lamp.
    float n = floor(u / 1.6);
    vec2 dial = vec2((fract(u / 1.6) - 0.5) * 1.6, v - 1.9 - chance(n) * 0.9);
    float size = 0.34 + 0.24 * chance(n + 5.0);
    color = mix(color, dark, inside(length(dial) - size));
    color = mix(color, haze * 1.3, inside(length(dial) - size + 0.09));
    float hand = chance(n + 9.0) * 6.28;
    vec2 turned = mat2(cos(hand), sin(hand), -sin(hand), cos(hand)) * dial;
    color = mix(color, dark, inside(rect(turned - vec2(0.0, size * 0.3), vec2(0.025, size * 0.35))));
    color = mix(color, mid, inside(abs(v - 0.9) - 0.1));
    color = mix(color, dark, step(v, 0.8) * step(0.38, abs(fract(u / 2.2) - 0.5)));
    color = mix(color, glow, (1.0 - smoothstep(0.1, 1.8, length(vec2(every(u - 2.0, 8.0), v - 1.3)))) * 0.6);
  }
  // It rises out of the same haze the floor fades into.
  gl_FragColor = vec4(mix(haze, color, smoothstep(0.0, 0.5, v)), 1.0);
  #include <colorspace_fragment>
}
`

export function createHorizon() {
  const uniforms = { room: { value: 0 }, haze: { value: new Color() }, glow: { value: new Color() } }
  const drum = new CylinderGeometry(RADIUS, RADIUS, HEIGHT, 48, 1, true).translate(0, HEIGHT / 2, 0)
  const material = new ShaderMaterial({
    uniforms,
    side: BackSide,
    vertexShader: /* glsl */ `
      varying vec3 at;
      void main() {
        at = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: paint,
  })
  const mesh = new Mesh(drum, material)
  return {
    mesh,
    show(kind: WorldKind, { x, z }: Point, haze: Color, visible: boolean) {
      mesh.visible = visible
      mesh.position.set(x, 0, z)
      uniforms.room.value = worldKinds.indexOf(kind)
      uniforms.haze.value.copy(haze)
      uniforms.glow.value.set(rooms[kind].light)
    },
  }
}
