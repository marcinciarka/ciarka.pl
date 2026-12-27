import { settle } from "../hardware/turn";
import { dice, type Control, type Shader } from "./shader";

// Lengths are in planet radii. The rings lie in the plane y = 0, and the
// camera looks at the planet from (0, sin open, cos open) * distance.
const FRAGMENT = `
precision highp float;

uniform vec2 uResolution;
uniform float uPhase;
uniform float uSun;
uniform float uPath;
uniform float uOpen;
uniform float uDistance;
uniform float uRoll;
uniform float uX;
uniform float uY;
uniform float uStorm;
uniform float uHeat;
uniform float uDensity;
uniform float uPalette;
uniform float uSeed;
uniform float uDot;

const float TAU = 6.28318530718;
const float FOCAL = 2.2;
const vec3 RIGHT = vec3(1, 0, 0);
const float RING_EDGE = 2.32;
// The planet spins so fast that it is flatter from pole to pole. Stretched by
// this it is a sphere again, which is what the shader works with.
const vec3 ROUND = vec3(1.0, 1.08, 1.0);
// Eddies are this much flatter than round ones, because the wind blows along the
// bands. Round ones look like oil on water.
const vec3 WIND = vec3(1.0, 4.0, 1.0);
const float MOONLET = 0.009;

// The night side of each world glows in its own colour, its heat.
struct Palette {
  vec3 dark;
  vec3 mid;
  vec3 light;
  vec3 ice;
  vec3 dust;
  vec3 air;
  vec3 heat;
};

// The view of this pixel, set once at the start of main.
vec2 p; // place in the picture, with the planet in the middle
vec3 toward; // from the planet to the camera
vec3 up;
vec3 eye;
vec3 ray;
vec3 sun;
float angle; // the size of a pixel, in radians
float eclipse; // 1 when the sun is exactly behind the planet
Palette look;

Palette palette() {
  if (uPalette < 0.5) return Palette( // saffron
    vec3(0.23, 0.11, 0.06), vec3(0.58, 0.39, 0.25), vec3(0.92, 0.80, 0.62),
    vec3(1.0, 0.84, 0.66), vec3(0.80, 0.49, 0.32), vec3(1.0, 0.70, 0.38), vec3(1.0, 0.31, 0.06));
  if (uPalette < 1.5) return Palette( // glacier
    vec3(0.015, 0.07, 0.19), vec3(0.05, 0.26, 0.48), vec3(0.45, 0.76, 0.88),
    vec3(0.76, 0.90, 1.0), vec3(0.36, 0.54, 0.82), vec3(0.28, 0.62, 1.0), vec3(0.30, 0.22, 1.0));
  if (uPalette < 2.5) return Palette( // verdigris
    vec3(0.015, 0.10, 0.10), vec3(0.07, 0.33, 0.30), vec3(0.66, 0.78, 0.56),
    vec3(0.98, 0.93, 0.78), vec3(0.74, 0.54, 0.36), vec3(0.32, 0.88, 0.70), vec3(1.0, 0.70, 0.36));
  if (uPalette < 3.5) return Palette( // orchid
    vec3(0.075, 0.045, 0.070), vec3(0.25, 0.165, 0.195), vec3(0.68, 0.55, 0.49),
    vec3(0.96, 0.86, 0.86), vec3(0.56, 0.43, 0.50), vec3(0.84, 0.58, 0.70), vec3(0.80, 0.14, 0.11));
  if (uPalette < 4.5) return Palette( // basalt
    vec3(0.010, 0.011, 0.016), vec3(0.055, 0.055, 0.068), vec3(0.22, 0.21, 0.22),
    vec3(1.0, 0.80, 0.60), vec3(0.72, 0.41, 0.23), vec3(1.0, 0.48, 0.20), vec3(1.0, 0.24, 0.03));
  if (uPalette < 5.5) return Palette( // pearl
    vec3(0.17, 0.20, 0.25), vec3(0.42, 0.46, 0.50), vec3(0.84, 0.83, 0.79),
    vec3(0.90, 0.95, 1.0), vec3(0.50, 0.60, 0.75), vec3(0.62, 0.80, 1.0), vec3(0.16, 0.52, 1.0));
  return Palette( // rust
    vec3(0.16, 0.022, 0.018), vec3(0.50, 0.11, 0.055), vec3(0.92, 0.55, 0.33),
    vec3(1.0, 0.85, 0.76), vec3(0.74, 0.45, 0.36), vec3(1.0, 0.42, 0.28), vec3(1.0, 0.48, 0.10));
}

// 0 below an edge and 1 above it. soft is half the width of the change.
float edge(float at, float soft, float x) {
  return smoothstep(at - soft, at + soft, x);
}

// 1 for detail that can be seen and 0 before it would flicker. w is the size
// of a pixel in periods of the detail.
float visible(float w) {
  return 1.0 - smoothstep(0.2, 0.7, w);
}

vec2 rotate(vec2 v, float by) {
  float c = cos(by);
  float s = sin(by);
  return mat2(c, s, -s, c) * v;
}

float hash(float x) {
  x = fract(x * 0.1031);
  x *= x + 33.33;
  x *= x + x;
  return fract(x);
}

vec3 hash3(vec2 v) {
  vec3 q = fract(v.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}

float noise(float x) {
  float f = fract(x);
  return mix(hash(floor(x)), hash(floor(x) + 1.0), f * f * (3.0 - 2.0 * f));
}

vec4 shuffle(vec4 v) {
  return mod((34.0 * v + 1.0) * v, 289.0);
}

// Noise in space, its slope in xyz and its value in w.
vec4 noise3(vec3 v) {
  vec3 i = mod(floor(v), 289.0);
  vec3 f = fract(v);
  vec3 u = f * f * (3.0 - 2.0 * f);
  vec3 du = 6.0 * f * (1.0 - f);
  vec4 k = shuffle(shuffle(i.x + vec4(0, 1, 0, 1)) + i.y + vec4(0, 0, 1, 1)) + i.z;
  vec4 a = shuffle(k) / 289.0;
  vec4 b = shuffle(k + 1.0) / 289.0 - a;
  a += b * u.z;
  vec2 c = mix(a.xy, a.zw, u.y);
  vec2 d = mix(b.xy, b.zw, u.y);
  return vec4((c.y - c.x) * du.x, mix(a.z - a.x, a.w - a.y, u.x) * du.y,
    mix(d.x, d.y, u.x) * du.z, mix(c.x, c.y, u.x));
}

// How far a row of a pattern has moved along, in periods. It moves by a whole
// number of them in a loop, so that rows can slide past one another for ever.
float slide(float row, float speed) {
  return hash(row + 7.3) * 9.0 + speed * uPhase / TAU
    + 0.09 * sin(uPhase + 40.0 * hash(row));
}

// Which of n repeating cells x lies in. The half keeps a rounding error in mod
// from turning cell 0 into cell n.
float cellOf(float x, float n) {
  return floor(mod(floor(x) + 0.5, n));
}

float rowNoise(float row, float turn, vec2 cells, vec2 speeds) {
  float speed = floor(speeds.x + (speeds.y - speeds.x + 0.99) * hash(row + 3.1));
  float x = (turn * cells.y - slide(row, speed)) * cells.x;
  float f = fract(x);
  float a = hash3(vec2(cellOf(x, cells.x), row)).x;
  float b = hash3(vec2(cellOf(x + 1.0, cells.x), row)).x;
  return mix(a, b, f * f * (3.0 - 2.0 * f));
}

// Noise around a circle in sliding rows, y counting the rows. A period has
// cells.x cells, a turn has cells.y periods, and speeds are the slowest and
// the fastest in periods per loop.
float shear(float y, float turn, vec2 cells, vec2 speeds) {
  float row = floor(y);
  float f = y - row;
  return mix(rowNoise(row, turn, cells, speeds),
    rowNoise(row + 1.0, turn, cells, speeds), f * f * (3.0 - 2.0 * f));
}

float gapRadius() {
  return 1.93 + 0.1 * sin(uSeed * 3.1);
}

// Thin lines at random radii, in a share of the cells, averaged over width w.
float lines(float r, float cells, float width, float share, float w) {
  float x = r * cells + uSeed * 7.0;
  float h = hash(floor(x) + cells) / share;
  if (h > 1.0) return 0.0;
  float f = fract(x);
  float size = width * (0.4 + h);
  float soft = size + w;
  float d = (f - 0.35 - 0.3 * fract(h * 7.0)) / cells;
  // The parabola ends a line that has blurred beyond its cell.
  return exp(-d * d / (soft * soft)) * size / soft * min(1.0, 8.0 * f * (1.0 - f));
}

// Optical depth of the rings at radius r, averaged over the width w. A thin
// inner ring, a dense middle one, the gap, and a lighter outer one. The noise
// in it comes back as grain, and so do the brightest ringlets.
float ringDepth(float r, float w, out float grain, out float ringlets) {
  float e = min(1.7 * w, 0.3) + 0.0025;
  float lone = (r - 2.43) / (0.006 + w);
  grain = 0.0;
  ringlets = 0.0;
  // There is nothing to work out inside and outside of the rings.
  if ((r < 1.2 - e || r > RING_EDGE + e) && abs(lone) > 4.0) return 0.0;
  float gap = gapRadius();
  float depth = 0.12 * edge(1.27, 0.07 + e, r)
    + 1.25 * edge(1.48 + 0.06 * sin(uSeed * 1.7), 0.03 + e, r);
  depth *= 1.0 - 0.72 * edge(gap, 0.02 + e, r);
  // Cubed, because even a tenth of this depth looks solid. Half of a pixel that
  // is half covered has to be see-through, or the edge has steps.
  float solid = (1.0 - edge(RING_EDGE, e, r))
    * (1.0 - 0.86 * edge(gap - 0.035, e, r) * (1.0 - edge(gap + 0.035, e, r)));
  depth *= solid * solid * solid;
  // Grooves in some places and smooth haze in others
  float rough = 0.27 + 1.08 * noise(r * 9.0 + uSeed);
  float f = 7.0;
  float a = 1.0;
  for (int i = 0; i < 8; i++) {
    float seen = visible(w * f);
    if (seen <= 0.0) break;
    grain += a * seen * (noise(r * f + uSeed * 7.0) - 0.5);
    f *= 2.35;
    a = rough;
  }
  depth *= exp(0.95 * grain) * (1.0 - 0.93 * lines(r, 9.0, 0.006, 0.45, w));
  ringlets = lines(r, 15.0, 0.0022, 0.4, w) * (1.0 - exp(-9.0 * depth));
  depth += 0.2 * exp(-lone * lone) * 0.006 / (0.006 + w);
  return depth * pow(uDensity, 1.5);
}

// The light the rings send here, and in clear the share of what is behind them
// that they let through.
vec3 rings(float toRing, out float clear) {
  clear = 1.0;
  if (toRing <= 0.0) return vec3(0.0);
  vec3 q = eye + ray * toRing;
  float r = length(q);
  float slant = abs(ray.y);
  float steep = dot(q.xz / r, normalize(ray.xz)) / slant;
  steep *= steep;
  // The width of a pixel on the rings, from the planet outwards. Nearly edge-on
  // it is taken wider, because there the lines are steps apart.
  float w = toRing * angle * sqrt(1.0 + steep * (1.0 + min(0.002 * steep * steep, 5.0)));
  if (r < 1.07 || r > 2.65) return vec3(0.0);
  float grain;
  float ringlets;
  float depth = ringDepth(r, w, grain, ringlets);
  if (depth == 0.0) return vec3(0.0);

  float turn = atan(q.x, q.z);
  float gap = gapRadius();

  // Streaks and clumps of ice that slide along their orbits
  float streaks = visible(w * 36.0) * (shear(r * 36.0, turn / TAU, vec2(4, 6), vec2(1, 2)) - 0.5);
  float clumps = 0.0;
  if (w < 0.0017) {
    clumps = shear(r * 520.0, turn / TAU, vec2(9, 16), vec2(2, 4));
    clumps = visible(w * 400.0) * (clumps * clumps * clumps - 0.25);
  }
  depth *= exp(0.5 * streaks + 0.3 * clumps);
  // Spokes: smudges of dust that hang over the middle ring
  float a = turn - uPhase / 6.0 + uSeed;
  float spokes = 0.5 * sin(6.0 * a + r * 8.0) + 0.3 * sin(18.0 * a - r * 7.0 + 1.0)
    + 0.25 * sin(30.0 * a + r * 15.0 + 2.0);
  spokes = smoothstep(0.15, 0.95, spokes) * edge(1.56, 0.06, r) * (1.0 - edge(gap - 0.09, 0.05, r));

  float opaque = 1.0 - exp(-0.9 * depth / max(slant, 0.22));
  clear = exp(-1.7 * depth / max(slant, 0.1));
  // A star is far brighter than the picture can show, and so is its remainder.
  clear *= smoothstep(0.0, 0.25, clear);

  // Boulders shine back towards the sun, and turn dark when it is behind them.
  // From the unlit side, only thin rings let their light through.
  float facing = dot(ray, sun); // 1 when looking into the sun
  float behind = smoothstep(0.1, 1.0, facing);
  float boulders = mix(0.56, 0.20, behind) + 0.15 * pow(max(-facing, 0.0), 8.0);
  // Packed solid, the rings shine like a polished plate.
  boulders += 0.45 * behind * smoothstep(1.0, 3.0, uDensity);
  float sunny = edge(0.0, 0.05, sun.y * sign(eye.y));
  boulders *= opaque * mix(2.3 * exp(-1.1 * depth), 1.0, sunny);
  // Dust shines forward, past the sun. Too much of it hides its own light.
  float glare = pow(max(facing, 0.0), 4.0);
  glare = 0.02 + 2.6 * glare / (1.0 + glare);
  float dust = 7.0 * depth * exp(1.0 - 7.0 * depth) * glare;

  // The rings grow brighter up to the gap. The outer one is brightest next to it.
  float outwards = edge(gap - 0.25, 0.25, r);
  float beyond = edge(gap, 0.03, r) * (1.0 - 1.7 * smoothstep(gap, RING_EDGE + 0.05, r));
  vec3 tint = mix(look.dust, look.ice, clamp(0.45 + 0.45 * outwards + 0.5 * grain, 0.0, 1.0));
  float shine = clamp(1.0 + 0.65 * grain, 0.35, 1.6) * (0.55 + 0.5 * outwards);
  vec3 light = tint * boulders * 1.9 * (shine + 1.1 * ringlets)
    * (1.0 + streaks + 0.6 * clumps) * (1.0 - 0.5 * spokes)
    + mix(look.air, vec3(1.0), 0.32) * (dust * exp(1.3 * grain) + 1.2 * ringlets * glare)
    * (1.0 + 1.2 * streaks + clumps);
  light *= 1.0 + 0.6 * beyond;

  // Five moonlets keep the gap clear. In a loop each one moves on to the place
  // of the next. This is the nearest one, and first its shadow.
  float first = uPhase / 5.0 + uSeed;
  float at = first + floor((turn - first) / TAU * 5.0 + 0.5) * TAU / 5.0;
  vec3 moonlet = gap * vec3(sin(at), 0.0, cos(at));
  vec2 away = -normalize(sun.xz);
  vec2 d = q.xz - moonlet.xz;
  float down = dot(d, away);
  float aside = abs(d.x * away.y - d.y * away.x);
  float reach = min(MOONLET / max(abs(sun.y), 0.03), 0.3);
  float soft = 0.25 * MOONLET + w + 0.03 * max(down, 0.0);
  light *= 1.0 - 0.8 * (1.0 - edge(MOONLET, soft, aside))
    * smoothstep(-MOONLET, MOONLET, down) * (1.0 - smoothstep(0.3 * reach, reach, down));

  // The shadow of the globe, with a warm edge where its air bends the light
  float ahead = dot(q, normalize(sun * ROUND));
  float day = 1.0;
  if (ahead < 0.0) {
    float blur = 0.012 - ahead * 0.012 + w;
    day = smoothstep(1.0 - blur, 1.0 + 2.0 * blur, sqrt(max(r * r - ahead * ahead, 0.0)));
    light *= mix(look.dust * day, vec3(day), day);
  }
  light += tint * opaque * shine * (0.004 + 0.61 * uHeat * pow(r, -6.0) * look.heat);

  // The moonlet itself. Like the sun, it is drawn round, because perspective
  // would stretch it into an egg.
  vec3 m = moonlet - eye;
  float size = max(MOONLET, toRing * angle * 1.1);
  vec2 n = (p * dot(m, -toward) / FOCAL - vec2(m.x, dot(m, up))) / size;
  float n2 = dot(n, n);
  float disc = (1.0 - edge(1.0, 0.15, sqrt(n2))) * MOONLET / size;
  if (disc > 0.0) {
    vec3 normal = n.x * RIGHT + n.y * up + sqrt(max(1.0 - n2, 0.0)) * toward;
    float sunlit = dot(normal, sun);
    // The edges of the gap light its night side, but not its poles.
    light = mix(light, look.ice * day * (0.05 + 0.13 * dot(normal.xz, normal.xz) + 1.5 * max(sunlit, 0.0)), disc);
    clear *= 1.0 - disc;
  }
  return light;
}

// Carries the clouds along a turbulent flow with eddies of 1 / f. The flow runs
// around the hills of a noise, so it never piles up and no two eddies are alike.
// Time moves on a circle through the noise, which closes the loop. pace is the
// size of that circle: small where the clouds hardly move.
void stir(inout vec3 n, inout float grow, float f, float amount, float pace) {
  vec3 at = n * f * WIND + 11.0 * uSeed + f
    + pace * vec3(cos(uPhase), sin(uPhase + f), sin(uPhase));
  n = normalize(n + amount / f * cross(n, noise3(at).xyz * WIND));
  grow *= 1.0 + 2.4 * amount;
}

// One octave of the bands, around 0. It fades out before the width w of a pixel
// reaches its detail.
float octave(float y, float f, float shift, float w) {
  return (noise(y * f + shift) - 0.5) * visible(w * f);
}

// Wisps of cloud, around 0, drawn out along the wind by the ratio of f.
float wisps(vec3 n, vec2 f, float w) {
  float seen = visible(w * f.y);
  return seen > 0.0 ? seen * (noise3(n * f.xyx + 5.0 * uSeed + f.y).w - 0.5) : 0.0;
}

// The height of the clouds at a point n of the globe, 0 to 1. foot is the size
// of a pixel there, in radians. Also returns soft, the height without its finest
// detail, and busy, which is 0 in calm areas and 1 in stormy ones.
float clouds(vec3 n, float foot, out float soft, out float busy) {
  // The poles stay calm, and so does half of the rest, or less in a big storm.
  float calm = edge(0.5, 0.3, length(n.xz));
  busy = smoothstep(0.42, 0.72, noise3(n * vec3(1.1, 7.0, 1.1) + 7.0 * uSeed).w + 0.3 * (uStorm - 0.5));

  // The great storm is an oval, and each planet has its own.
  vec4 kind = vec4(hash(uSeed * 71.0), hash(uSeed * 37.0 + 5.0), hash(uSeed * 53.0 + 9.0), hash(uSeed * 97.0 + 2.0));
  float side = sin(uSeed * 2.0);
  float tall = mix(0.09, 0.19, kind.y) * sqrt(uStorm);
  float lat = 0.2 * (sign(side) + side);
  vec2 e = vec2(atan(n.x, n.z) - 0.38 * sin(uSeed * 5.0) - 0.02 * sin(uPhase), asin(clamp(n.y, -1.0, 1.0)) - lat)
    / (tall * vec2(mix(1.5, 2.4, kind.x), 1.0) + 1e-4);
  e += 0.1 * sin(2.3 * e.yx + 9.0 * kind.xz);
  // Its wake is stormy too, on the side the wind blows to.
  float wake = exp(-e.y * e.y * 0.5) * smoothstep(0.0, 1.5, e.x * sign(side)) * (1.0 - smoothstep(2.0, 6.0, e.x * sign(side)));
  busy = max(busy, wake * smoothstep(0.0, 0.3, uStorm));
  // The storm itself turns as one, and only its rim frays.
  busy *= smoothstep(0.7, 1.6, length(e));

  float rough = uStorm * calm * mix(0.12, 1.0, busy);
  float pace = mix(0.2, 1.4, busy);
  float grow = 1.0;
  stir(n, grow, 3.0, 0.07 * uStorm * calm, 0.2);
  stir(n, grow, 8.0, 0.02 * calm + 0.16 * rough, pace);
  // Fine cloud is only carried by the wide eddies. Folded into the small ones
  // as well, it would look like marbled ink.
  vec3 fine = n;
  float w = foot * grow;
  stir(n, grow, 17.0, 0.02 * calm + 0.19 * rough, pace);
  stir(n, grow, 41.0, visible(41.0 * w) * (0.02 * calm + 0.21 * rough), pace);
  float wide = foot * grow;

  // Bands flow around the oval like water around a stone.
  float y = asin(clamp(n.y, -1.0, 1.0));
  float r2 = dot(e, e);
  float spot = 1.0 - smoothstep(0.6, 1.25, r2);
  y -= (y - lat) * min(1.0 / max(r2, 1e-3), 1.0) * exp(-0.12 * max(r2 - 1.0, 0.0));

  // Like Saturn's north pole, both have a hexagon.
  float cap = 0.25 * TAU - abs(y);
  float six = cap;
  if (cap < 0.62) {
    float facet = 6.0 * atan(n.x, n.z) - uPhase;
    six *= mix(1.012 - 0.058 * cos(facet) - 0.014 * cos(2.0 * facet), 1.0, smoothstep(0.42, 0.62, cap));
  }
  y = sign(y) * (0.25 * TAU - six) * 17.0;

  // Wide bands by latitude alone. Their finest lines only survive where it is calm.
  float still = 1.0 - rough;
  float row = 17.0 * wide;
  float broad = 0.5 * octave(y, 0.33, uSeed * 3.0, row) + 0.31 * octave(y, 0.95, 31.0, row);
  float third = octave(y, 2.7, 77.0, row);
  float wisp = wisps(n, vec2(7.0, 42.0), wide);
  soft = broad + 0.10 * third + 0.10 * wisp;
  float sharp = broad + 0.13 * third + still * (0.07 * octave(y, 6.3, 5.0, row) + 0.05 * octave(y, 15.0, 0.0, row))
    + mix(0.10, 0.18, busy) * wisp
    + mix(0.06, 0.15, busy) * wisps(n, vec2(24.0, 80.0), wide)
    + mix(0.04, 0.14, busy) * wisps(fine, vec2(50.0, 110.0), w)
    + mix(0.03, 0.12, busy) * wisps(fine, vec2(120.0, 230.0), w)
    + mix(0.02, 0.10, busy) * wisps(fine, vec2(290.0, 480.0), w);

  // Inside the oval lies a plain cloud, only faintly wound up.
  if (spot > 0.0) {
    vec2 coil = rotate(e, side * mix(0.8, 2.6, kind.z) * (1.0 - sqrt(r2)));
    float inside = 0.4 * (kind.w - 0.5) + 0.6 * broad;
    float f = 1.6;
    float a = 0.17;
    for (int i = 0; i < 5; i++) {
      float seen = visible(3.0 * f * foot / (tall + 1e-4));
      if (seen <= 0.0) break;
      inside += a * seen * (noise3(vec3(f * coil * vec2(1.0, 1.5), 90.0 * kind.x + f)).w - 0.5);
      if (i == 0) soft = mix(soft, inside, spot);
      f *= 2.6;
      a *= 0.8;
    }
    sharp = mix(sharp, inside + 0.3 * (sharp - broad), spot);
  }

  // The poles are plain: a soft cap and a bright jet along the hexagon
  float polar = 1.0 - edge(0.42, 0.06, six);
  float jet = (six - 0.42) / 0.05;
  vec2 x = mix(3.4 * vec2(sharp, soft), vec2(0.5 * sin(six * 14.0)), 0.8 * polar) + 0.9 * exp(-jet * jet);
  // More contrast, but the darkest and the brightest bands keep their detail.
  x = 0.5 + 0.5 * x / sqrt(1.0 + x * x);
  soft = x.y;
  return x.x;
}

// q is a point on the globe, stretched to a sphere.
vec3 globe(vec3 q, float foot) {
  vec3 n = normalize(q * ROUND);
  float view = max(-dot(n, ray), 0.02);
  float noon = dot(n, sun); // 1 where the sun is overhead
  foot /= view;
  float soft;
  float busy;
  float high = clouds(q, foot, soft, busy);
  vec3 body = mix(mix(look.dark, look.mid, smoothstep(0.05, 0.5, high)),
    look.light, smoothstep(0.5, 0.95, high));
  // A pale haze lies over the calm areas, and the deep ones are left clear.
  float haze = (1.0 - smoothstep(0.25, 0.65, busy)) * smoothstep(0.1, 0.8, soft);
  body = mix(body, mix(look.mid, look.light, 0.75), 0.45 * haze);

  // Another chemistry in every band, so that the hue is not tied to the height
  float pigment = noise(n.y * 7.0 + 3.0 * uSeed) - 0.5 + 0.6 * (soft - high);
  body *= 1.0 + pigment * vec3(0.34, -0.04, -0.60);
  // Towards the limb we look through ever more haze.
  float limb = 1.0 - view;
  body = mix(body, mix(look.mid, look.light, 0.6), 0.75 * limb * limb * limb);

  // Clouds scatter sunlight in all directions, so a crescent is bright up to the
  // limb, and a full disc darkens towards it. Dusk is long and red, and tall
  // clouds catch the last of it.
  float height = noon + 0.10 * (high - 0.5);
  float day = max(height, 0.0) / (max(height, 0.0) + 0.55 * view + 0.10) * smoothstep(-0.02, 0.22, height);
  vec3 light = 1.9 * day * mix(1.0, 0.25 + 0.85 * view, max(-dot(ray, sun), 0.0))
    * mix(look.air * vec3(1.0, 0.8, 0.7), vec3(1.0), smoothstep(0.0, 0.4, noon));
  q /= ROUND;
  float toShade = -q.y / (abs(sun.y) > 1e-4 ? sun.y : 1e-4);
  if (toShade > 0.0 && day > 0.0) {
    float grain;
    float ringlets;
    float w = foot / max(abs(sun.y), 0.06) + 0.004 + toShade * 0.012;
    light *= exp(-1.5 * ringDepth(length(q + sun * toShade), w, grain, ringlets));
  }
  // Ringshine: the lit face of the rings shines on the night side.
  float upper = n.y * clamp(sun.y * 8.0, -1.0, 1.0);
  float shine = smoothstep(-0.25, 0.35, upper) * (1.0 - 0.6 * smoothstep(0.3, 1.0, upper))
    * (0.4 + 0.6 * smoothstep(-1.0, 0.4, dot(normalize(n.xz), normalize(sun.xz))));
  light += 0.07 * shine * look.air * look.air;
  vec3 col = body * light;

  // Embers under the clouds, warmed by the day. They glow through the dusk and
  // die down into the night. The deepest gaps glow white.
  float night = (1.0 - edge(0.06, 0.16, noon)) * exp(mix(7.0, 2.6, uHeat) * min(noon + 0.05, 0.0));
  float gaps = 1.0 - mix(soft, high, 0.6);
  gaps *= gaps * gaps;
  col += 1.1 * uHeat * night * (0.3 + 0.7 * view) * gaps * (0.25 + 1.7 * busy * busy)
    * (look.heat * 2.0 + 5.0 * gaps * gaps * busy * (look.heat + 0.12));
  // The dark eye in the middle of each hexagon
  col *= 1.0 - 0.7 * smoothstep(0.99, 1.0, abs(n.y));
  float rim = pow(1.0 - view, 3.5) * smoothstep(-0.30 - 0.5 * eclipse, 0.4, noon);
  return col + look.air * rim * (0.35 + 1.7 * eclipse);
}

vec3 stars(vec2 screen, float pixel) {
  vec2 field = screen * 34.0;
  vec3 h = hash3(floor(field) + floor(uSeed * 9.0));
  if (h.x < 0.86) return vec3(0.0);
  vec2 d = fract(field) - 0.2 - 0.6 * h.yz;
  float size = max(pixel * 27.0, 0.02);
  float bright = 0.05 + 1.3 * pow((h.x - 0.86) / 0.14, 6.0);
  return bright * min(1.0, 0.035 / size) * exp(-dot(d, d) / (size * size))
    * mix(vec3(1.0, 0.8, 0.65), vec3(0.7, 0.84, 1.0), h.y)
    * (0.8 + 0.2 * sin(uPhase + h.x * 900.0));
}

void main() {
  // A tall picture comes closer and tips the rings up, to fill its height.
  bool tall = uResolution.y > uResolution.x;
  float pixel = (tall ? 1.7 : 2.0) / min(uResolution.x, uResolution.y);
  vec2 screen = (gl_FragCoord.xy - 0.5 * uResolution) * pixel;
  p = screen - vec2(uX * 0.5625 * uResolution.x / uResolution.y, uY);
  p = rotate(p, -uRoll - (tall ? 0.7 : 0.0));
  angle = pixel / FOCAL;
  toward = vec3(0.0, sin(uOpen), cos(uOpen));
  up = vec3(0.0, toward.z, -toward.y);
  eye = uDistance * toward;
  ray = normalize(p.x * RIGHT + p.y * up - FOCAL * toward);
  // The sun moves on a circle that starts behind the camera and passes exactly
  // behind the planet, whatever the other knobs say.
  float around = uSun + 0.05 * sin(uPhase);
  sun = cos(around) * toward + sin(around) * (cos(uPath) * RIGHT + sin(uPath) * up);
  eclipse = pow(max(-dot(toward, sun), 0.0), 4.0);
  look = palette();

  vec3 from = eye * ROUND;
  vec3 into = ray * ROUND;
  float stretch = length(into);
  into /= stretch;
  float b = dot(from, into);
  float miss = sqrt(max(dot(from, from) - b * b, 0.0));
  float height = max(miss - 1.0, 0.0);
  float cover = smoothstep(-b * angle, b * angle, miss - 1.0);
  float toGlobe = -b - sqrt(max(1.0 - miss * miss, 0.0)); // stretched too

  // The sun is hidden when the line to it from the camera meets the globe.
  vec3 col = stars(screen, pixel);
  vec3 sunward = normalize(sun * ROUND);
  float shows = smoothstep(0.985, 1.03, length(from - sunward * min(dot(from, sunward), 0.0)));
  float depth = -dot(sun, toward);
  float off = depth > 0.0 ? length(p / FOCAL - vec2(sun.x, dot(sun, up)) / depth) : 9.0;
  col += shows * 4.0 * (1.0 - edge(0.01, 0.001 + angle, off)) * vec3(1.0, 0.97, 0.90);
  vec3 flare = shows * (mix(look.air, vec3(1.0, 0.95, 0.85), 0.6) * 0.00035 / (off * off + 0.0003)
    + look.air * (0.10 * exp(-16.0 * off) + 0.045 * exp(-3.5 * off)));

  // The rings are behind the globe in one half and in front of it in the other.
  float toRing = abs(ray.y) > 1e-6 ? -eye.y / ray.y : -1.0;
  bool inFront = toRing * stretch < toGlobe;
  float clear;
  vec3 ringLight = rings(cover < 1.0 || inFront ? toRing : -1.0, clear);
  // Close to edge-on they fade into a line.
  float blade = smoothstep(0.0, 0.025, abs(uOpen));
  ringLight *= blade;
  clear = mix(1.0, clear, blade);
  if (!inFront) col = col * clear + ringLight;

  // Air beyond the limb. With the sun behind, it lights up all the way round.
  float lit = smoothstep(-0.30 - 0.55 * eclipse, 0.35 - 0.3 * eclipse, dot(normalize((from - into * b) * ROUND), sun));
  // Through the rings it fades twice as fast, or it looks like a scratch on them.
  if (inFront) lit *= clear;
  col += (1.0 - cover) * lit * (0.3 + 3.7 * eclipse) * (0.14 * look.air * exp(-height * 38.0)
    + 1.2 * mix(look.air, vec3(1.0), 0.5) * exp(-height * 330.0));

  // A pale blue dot
  vec3 home = ray - normalize(2.375 * vec3(sin(uDot), 0.0, cos(uDot)) - eye);
  float size = max(angle * 0.9, 0.0007);
  col += smoothstep(0.45, 0.75, -cos(uSun)) * (1.0 - cover) * vec3(0.68, 1.05, 1.5)
    * exp(-dot(home, home) / (size * size));

  // The globe is the most work, so not where dense rings hide it.
  if (cover > 0.0 && !(inFront && clear < 0.004)) {
    col = mix(col, globe(normalize(from + into * toGlobe), toGlobe * angle), cover);
  }
  if (inFront) col = col * clear + ringLight;
  float width = max(0.8 * pixel, 0.0016);
  float reach = uDistance * abs(p.x) / length(vec2(p.x, FOCAL));
  float line = (1.0 - blade) * exp(-p.y * p.y / (width * width)) * (1.0 - edge(RING_EDGE, 0.02, reach));
  col = mix(col, look.ice * (reach > 1.0 ? 1.0 : 0.3 + 0.7 * edge(0.0, 0.3, -depth)), line);
  col = 1.0 - exp(-1.7 * (col + flare));
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  gl_FragColor = vec4(col + (grain - 0.5) * 0.01, 1.0);
}
`;

const PALETTES = [
  "saffron",
  "glacier",
  "verdigris",
  "orchid",
  "basalt",
  "pearl",
  "rust",
];

const DEGREE = Math.PI / 180;
const degrees = (v: number) => `${Math.round(v / DEGREE)}°`;
const share = {
  min: 0,
  max: 1,
  step: 0.01,
  format: (v: number) => `${Math.round(v * 100)}%`,
};

const controls: Control[] = [
  {
    name: "sun",
    uniform: "uSun",
    min: 0,
    max: 360 * DEGREE,
    step: DEGREE,
    minor: 10 * DEGREE,
    major: 90 * DEGREE,
    endless: true,
    format: degrees,
  },
  {
    name: "open",
    uniform: "uOpen",
    min: -60 * DEGREE,
    max: 60 * DEGREE,
    step: DEGREE / 2,
    minor: 5 * DEGREE,
    major: 30 * DEGREE,
    format: degrees,
  },
  {
    name: "distance",
    uniform: "uDistance",
    min: 1.7,
    max: 5,
    step: 0.01,
    minor: 0.1,
    major: 0.5,
    format: (v) => v.toFixed(2),
  },
  {
    name: "roll",
    uniform: "uRoll",
    min: -90 * DEGREE,
    max: 90 * DEGREE,
    step: DEGREE,
    minor: 5 * DEGREE,
    major: 45 * DEGREE,
    format: degrees,
  },
  { name: "heat", uniform: "uHeat", ...share },
  {
    name: "density",
    uniform: "uDensity",
    min: 0.05,
    max: 3,
    step: 0.01,
    log: true,
    format: (v) => v.toFixed(2),
  },
  { name: "storm", uniform: "uStorm", ...share },
  {
    name: "palette",
    uniform: "uPalette",
    min: 0,
    max: PALETTES.length - 1,
    step: 1,
    format: (v) => PALETTES[v],
    preview: "picture",
  },
];

export const ringshine: Shader = {
  id: "ringshine",
  name: "Ringshine",
  alt: "A ringed giant planet lit from behind, its night side glowing faintly",
  loopSeconds: 60,
  startTime: 3,
  fragment: FRAGMENT,
  variation: (seed) => {
    if (!seed) {
      return {
        uSun: 132 * DEGREE,
        uPath: 0.7,
        uOpen: 15 * DEGREE,
        uDistance: 3.1,
        uRoll: 19 * DEGREE,
        uX: -0.5,
        uY: -0.05,
        uStorm: 0.5,
        uHeat: 0.42,
        uDensity: 1,
        uPalette: 0,
        uSeed: 4.2,
        uDot: 1.9,
      };
    }
    const { between } = dice(seed);
    const chance = (share: number) => between(0, 1) < share;
    const either = () => (chance(0.5) ? 1 : -1);
    // The planet stands to one side. The sun is behind it on the other, so
    // that the bright limb and most of the rings face the open sky.
    const side = either();
    const distance = chance(0.3)
      ? between(1.75, 2.4)
      : chance(0.8)
        ? between(2.6, 4)
        : between(4, 4.8);
    const sun = (chance(0.6) ? between(120, 163) : between(65, 115)) * DEGREE;
    const open = either() * between(5, 28) * DEGREE;
    // How high the sun stands over the rings, mostly on the side we see.
    const height =
      Math.sign(open) * (chance(0.8) ? 1 : -1) * between(0.15, 0.42);
    const path =
      (height - Math.cos(sun) * Math.sin(open)) /
      (Math.sin(sun) * Math.cos(open));
    const look: Record<string, number> = {
      uSun: side * sun,
      uPath: side * Math.asin(Math.max(-0.95, Math.min(path, 0.95))),
      uOpen: open,
      uDistance: distance,
      uRoll: between(-32, 32) * DEGREE,
      uX: -side * between(0.25, distance < 2.5 ? 0.95 : 0.7),
      uY: between(-0.3, 0.3),
      uStorm: between(0.2, 1),
      uHeat: 0.3 + 0.7 * between(0.35, 1) ** 2,
      uDensity: 0.4 * 5 ** between(0, 1),
      uPalette: [0, 0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6][
        Math.floor(between(0, 15))
      ],
      uSeed: between(0, 50),
      uDot: side * between(1.7, 2.05),
    };
    for (const control of controls) {
      look[control.uniform] = settle(look[control.uniform], control);
    }
    return look;
  },
  controls,
};
