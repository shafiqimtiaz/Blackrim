import { Color, Mesh, MeshLambertMaterial, PlaneGeometry } from 'three'
import { palette, rooms } from './palette.ts'
import { tuning } from './tuning.ts'
import { worldKinds } from './worlds.ts'

const SIZE = 24

// One plane, one draw call. The shader picks the room from each pixel's own z, so two rooms meet at a sill on the
// exact line where the world changes, and the next floor comes in from the top of the screen.
const patterns = /* glsl */ `
uniform vec3 floors[6];
uniform vec3 seconds[6];
uniform vec3 seams[6];
uniform vec3 lights[6];
uniform vec3 wood;
uniform vec3 brass;
uniform float travel;
uniform float roomLength;
varying vec2 at;

float chance(vec2 cell) {
  return fract(sin(dot(mod(cell, 289.0), vec2(12.9898, 78.233))) * 43758.5453);
}
float grain(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(chance(cell), chance(cell + vec2(1, 0)), f.x),
    mix(chance(cell + vec2(0, 1)), chance(cell + vec2(1, 1)), f.x), f.y);
}
// 1 inside, 0 outside, with a soft pixel at the edge of a signed distance.
float inside(float d) { return 1.0 - smoothstep(-0.008, 0.008, d); }
float rect(vec2 p, vec2 half_) { vec2 d = abs(p) - half_; return max(d.x, d.y); }
// Where a cell of the given size is, from its middle.
vec2 within(vec2 p, vec2 size) { return mod(p, size) - size * 0.5; }

vec3 bedroom(vec2 p, vec3 a, vec3 b, vec3 line, vec3 light) {
  float column = floor(p.x / 0.46);
  float along = p.y + chance(vec2(column, 3.0)) * 2.6;
  vec3 color = a * (0.965 + 0.07 * chance(vec2(column, floor(along / 2.6))));
  float seam = min(abs(fract(p.x / 0.46 + 0.5) - 0.5) * 0.46, abs(fract(along / 2.6 + 0.5) - 0.5) * 2.6);
  color = mix(color, line, inside(seam - 0.009));
  // A rug runs off one side, with a woven border and a fringe at each end.
  vec2 rug = vec2(mod(p.x - 0.75, 6.4) - 2.1, mod(p.y + 2.0, 13.0) - 6.5);
  float edge = rect(rug, vec2(1.75, 3.9));
  float fringe = max(abs(rug.x) - 1.68, abs(abs(rug.y) - 4.03) - 0.13);
  color = mix(color, light, inside(fringe) * step(abs(fract(rug.x / 0.11) - 0.5), 0.2) * 0.8);
  vec3 woven = b * (0.98 + 0.04 * step(0.5, fract((rug.x + rug.y) * 4.0)));
  woven = mix(woven, light, inside(abs(edge + 0.22) - 0.04) * 0.55 + inside(abs(edge + 0.38) - 0.015) * 0.4);
  color = mix(color, woven, inside(edge));
  // Moonlight through a window: tall slanted panes across boards and rug alike.
  vec2 moon = within(vec2(p.x - p.y * 0.42, p.y) + vec2(1.0, 1.0), vec2(5.6, 7.5));
  float pane = rect(within(moon, vec2(0.62, 1.12)), vec2(0.27, 0.52));
  float lit = inside(max(rect(moon, vec2(0.62, 1.68)), pane));
  return mix(color, light, lit * 0.55);
}

vec3 kitchen(vec2 p, vec3 a, vec3 b, vec3 line, vec3 light) {
  vec2 tile = floor(p / 0.8);
  vec3 color = mix(a, b, mod(tile.x + tile.y, 2.0)) * (0.985 + 0.03 * chance(tile));
  vec2 grout = abs(fract(p / 0.8 + 0.5) - 0.5) * 0.8;
  color = mix(color, line, inside(min(grout.x, grout.y) - 0.007));
  // Spilled flour, thick in the middle and scattered at the edge.
  vec2 cell = floor(p / 4.2);
  vec2 spill = p - (cell + 0.25 + 0.5 * vec2(chance(cell), chance(cell + 7.0))) * 4.2;
  float reach = length(spill * vec2(1.0, 0.75)) - 0.55 - 0.5 * grain(p * 3.1);
  float flour = step(0.45, chance(cell + 2.0)) * (inside(reach * 0.2) * 0.85 + step(reach, 0.35) * step(0.72, grain(p * 17.0)) * 0.7);
  color = mix(color, vec3(0.93, 0.9, 0.83), clamp(flour, 0.0, 0.85));
  // The cooker hood's light.
  float hood = length(within(p + vec2(1.6, 0.0), vec2(5.4, 8.0)) * vec2(1.0, 0.8));
  return mix(color, light, (1.0 - smoothstep(0.4, 2.1, hood)) * 0.75);
}

vec3 bathroom(vec2 p, vec3 a, vec3 b, vec3 line, vec3 light) {
  vec2 tile = floor(p / 0.3);
  vec3 color = mix(a, b, step(0.86, chance(tile)));
  color = mix(color, a * 1.04, step(0.9, chance(tile + 11.0)));
  vec2 grout = abs(fract(p / 0.3 + 0.5) - 0.5) * 0.3;
  color = mix(color, line, inside(min(grout.x, grout.y) - 0.011));
  // Puddles. Their ripples spread only while time runs.
  vec2 cell = floor(p / 3.4);
  vec2 pool = p - (cell + 0.25 + 0.5 * vec2(chance(cell), chance(cell + 5.0))) * 3.4;
  float shore = length(pool * vec2(0.85, 1.1)) - 0.45 - 0.45 * grain(p * 1.9);
  float wet = inside(shore) * step(0.35, chance(cell + 9.0));
  float ripple = smoothstep(0.9, 1.0, sin(length(pool) * 22.0 - travel * 7.0));
  color = mix(color, color * vec3(0.86, 0.93, 0.98), wet);
  color = mix(color, light, wet * ripple * 0.45 + inside(abs(shore + 0.03) - 0.018) * step(0.35, chance(cell + 9.0)) * 0.8);
  float lamp = length(within(p + vec2(3.0, 4.0), vec2(6.0, 9.0)));
  return mix(color, light, (1.0 - smoothstep(0.3, 2.0, lamp)) * 0.5);
}

vec3 garden(vec2 p, vec3 a, vec3 b, vec3 line, vec3 light) {
  float moss = grain(p * 2.3) * 0.65 + grain(p * 7.0) * 0.35;
  vec3 color = mix(line, a, smoothstep(0.3, 0.5, moss));
  color = mix(color, a * 1.07, smoothstep(0.62, 0.72, moss));
  // An earth path that winds up the lawn, with flat stepping stones.
  float wind = sin(p.y * 0.42) * 0.8 + sin(p.y * 0.17) * 0.5;
  float side = abs(mod(p.x - wind + 3.5, 7.0) - 3.5) - 0.6 - 0.2 * grain(p * 4.0);
  vec3 earth = b * (0.97 + 0.06 * grain(p * 11.0));
  vec2 stone = within(p - vec2(wind, 0.0), vec2(7.0, 1.3));
  earth = mix(earth, b * 1.09, inside(length(stone * vec2(1.0, 1.4)) - 0.36 - 0.1 * grain(p * 6.0)));
  color = mix(color, earth, inside(side * 0.3));
  // Dew catching the moon.
  vec2 drop = within(p, vec2(0.55));
  vec2 cell = floor(p / 0.55);
  float dew = inside(length(drop - 0.16 * (vec2(chance(cell), chance(cell + 3.0)) - 0.5)) - 0.022);
  color = mix(color, light * 1.15, dew * step(0.8, chance(cell + 8.0)) * step(0.0, side));
  float moon = length(within(p + vec2(0.0, 2.0), vec2(5.0, 7.0)) * vec2(1.0, 0.7)) + grain(p * 1.5) * 0.5;
  return mix(color, light, (1.0 - smoothstep(0.8, 2.0, moon)) * 0.55);
}

vec3 attic(vec2 p, vec3 a, vec3 b, vec3 line, vec3 light) {
  float row = floor(p.y / 0.55);
  float along = p.x + chance(vec2(row, 1.0)) * 4.0;
  float board = floor(along / 3.1);
  vec3 color = mix(a, b, chance(vec2(board, row)));
  color *= 0.975 + 0.05 * grain(vec2(along * 1.3, p.y * 21.0));
  float gap = abs(fract(p.y / 0.55 + 0.5) - 0.5) * 0.55 - 0.012 - 0.008 * grain(vec2(along * 2.0, row));
  float end = abs(fract(along / 3.1 + 0.5) - 0.5) * 3.1;
  color = mix(color, line, inside(min(gap, end - 0.012)));
  // Nail heads by each board end.
  vec2 nail = vec2(end - 0.09, abs(fract(p.y / 0.55) - 0.5) * 0.55 - 0.15);
  color = mix(color, line, inside(length(nail) - 0.022));
  color = mix(color, light, smoothstep(0.55, 0.85, grain(p * 1.1)) * 0.12);
  // Light from a round window, crossed by its frame.
  vec2 moon = within(p + vec2(1.2, 3.0), vec2(5.6, 9.0));
  float window_ = length(moon * vec2(1.0, 0.82)) - 1.15;
  float frame = min(min(abs(moon.x), abs(moon.y)), abs(length(moon * vec2(1.0, 0.82)) - 0.55)) - 0.045;
  return mix(color, light, inside(window_) * (1.0 - inside(frame)) * 0.7);
}

vec3 workshop(vec2 p, vec3 a, vec3 b, vec3 line, vec3 light) {
  vec3 color = mix(a, b, smoothstep(0.3, 0.8, grain(p * 2.2)) * 0.5);
  vec2 fine = abs(fract(p / 0.4 + 0.5) - 0.5) * 0.4;
  vec2 bold = abs(fract(p / 2.0 + 0.5) - 0.5) * 2.0;
  color = mix(color, line, inside(min(fine.x, fine.y) - 0.004) * 0.6);
  color = mix(color, line, inside(min(bold.x, bold.y) - 0.012));
  // The clockmaker's drawings: dials with their hour ticks.
  vec2 cell = floor(p / 4.0);
  vec2 dial = within(p, vec2(4.0)) - (vec2(chance(cell), chance(cell + 4.0)) - 0.5) * 1.6;
  float round_ = length(dial);
  float ring = min(abs(round_ - 0.85), abs(round_ - 0.68)) - 0.01;
  float hour = abs(fract(atan(dial.y, dial.x) * 1.90986 + 0.5) - 0.5) * round_ * 0.52 - 0.012;
  float tick = max(hour, abs(round_ - 0.765) - 0.07);
  color = mix(color, line, inside(min(ring, tick)) * step(0.4, chance(cell + 1.0)));
  float lamp = length(within(p + vec2(3.4, 0.0), vec2(5.8, 7.0)));
  return mix(color, light, (1.0 - smoothstep(0.5, 2.3, lamp)) * 0.8);
}

vec3 floorAt(vec2 p) {
  float forward = max(0.0, -p.y);
  int room = int(mod(floor(forward / roomLength), 6.0));
  vec3 a = floors[room], b = seconds[room], line = seams[room], light = lights[room];
  vec3 color =
    room == 0 ? bedroom(p, a, b, line, light) :
    room == 1 ? kitchen(p, a, b, line, light) :
    room == 2 ? bathroom(p, a, b, line, light) :
    room == 3 ? garden(p, a, b, line, light) :
    room == 4 ? attic(p, a, b, line, light) : workshop(p, a, b, line, light);
  color *= 0.99 + 0.02 * grain(p * 26.0);
  // The doorway: a wooden sill with brass edges, and the next room's light spilling over it.
  float border = floor(forward / roomLength + 0.5) * roomLength;
  float past = forward - border;
  if (border > 0.0 && abs(past) < 1.4) {
    float sill = abs(past) - 0.3;
    color *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.3, sill)) * step(0.0, sill);
    color = mix(color, wood * (1.15 + 0.12 * grain(p * vec2(3.0, 24.0))), inside(sill));
    color = mix(color, brass, inside(abs(sill + 0.06) - 0.022));
    color = mix(color, brass, inside(length(vec2(mod(p.x, 0.9) - 0.45, past)) - 0.032));
  }
  return color;
}
`

export function createFloor() {
  const colors = (pick: 'floor' | 'second' | 'seam' | 'light') => ({
    value: worldKinds.map((kind) => new Color(rooms[kind][pick])),
  })
  const uniforms = {
    floors: colors('floor'),
    seconds: colors('second'),
    seams: colors('seam'),
    lights: colors('light'),
    wood: { value: new Color(palette.woodPale) },
    brass: { value: new Color(palette.brass) },
    travel: { value: 0 },
    roomLength: { value: tuning.worldEvery },
  }
  const material = new MeshLambertMaterial()
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'varying vec2 at;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nat = (modelMatrix * vec4(transformed, 1.0)).xz;',
    )
    shader.fragmentShader = patterns + shader.fragmentShader.replace(
      '#include <color_fragment>',
      'diffuseColor.rgb = floorAt(at);',
    )
  }
  const mesh = new Mesh(new PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), material)
  mesh.receiveShadow = true
  return { mesh, travel: uniforms.travel }
}
