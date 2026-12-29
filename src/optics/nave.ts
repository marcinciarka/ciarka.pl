import { settle } from "../hardware/turn";
import { dice, type Control, type Shader } from "./shader";

// Lengths are in metres. The window is in the wall z = 0, the hall runs towards
// +z where the camera stands, the floor is y = 0 and x = 0 is the middle.
const SHARED = `
precision highp float;

uniform vec2 uResolution;
uniform float uShape;
uniform float uDivisions;
uniform float uColour;
uniform float uSeed;

// The window picture covers a square of the end wall, this wide and with its
// middle this high.
const float SIDE = 12.0;
const float MIDDLE = 9.1;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// How far a place is inside a pointed arch, w to each side of x = 0 and with its
// sides upright below y = 0. The larger the radius, the steeper the point.
float pointed(float x, float y, float w, float radius) {
  return radius - length(vec2(abs(x) + radius - w, max(y, 0.0)));
}
`;

// The window from outside in: how much light of each colour it lets through. The
// alpha is 1 where there is glass and 0 where there is stone.
const WINDOW = `${SHARED}
const float TAU = 6.28318530718;
const float LEAD = 0.017;

// Pieces of glass of one scheme. Most windows have a ground colour that covers
// about half of it, and small bright pieces in between.
vec3 five(float k, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e) {
  return k < 0.34 ? a : k < 0.56 ? b : k < 0.74 ? c : k < 0.89 ? d : e;
}

vec3 dye(float k, float height) {
  vec3 ruby = vec3(0.78, 0.018, 0.03);
  vec3 gold = vec3(1.0, 0.56, 0.09);
  if (uColour < 0.5) return five(k, vec3(0.02, 0.09, 0.8), vec3(0.012, 0.2, 0.86),
    ruby, vec3(0.06, 0.32, 0.9), gold);
  if (uColour < 1.5) return five(k, vec3(1.0, 0.4, 0.035), vec3(1.0, 0.62, 0.14),
    vec3(0.8, 0.16, 0.02), vec3(1.0, 0.85, 0.5), vec3(0.55, 0.5, 0.06));
  if (uColour < 2.5) return five(k, vec3(0.01, 0.42, 0.44), vec3(0.015, 0.2, 0.62),
    vec3(0.02, 0.5, 0.2), vec3(0.3, 0.9, 0.8), vec3(0.75, 0.9, 0.25));
  if (uColour < 3.5) return five(k, ruby, vec3(0.62, 0.03, 0.34),
    vec3(0.26, 0.05, 0.7), vec3(1.0, 0.36, 0.34), gold);
  if (uColour < 4.5) return five(k, vec3(0.9, 0.93, 0.9), vec3(0.72, 0.86, 0.95),
    vec3(1.0, 0.86, 0.62), vec3(0.62, 0.82, 0.72), vec3(1.0, 0.5, 0.2));
  // From red at the bottom through gold and green to blue at the top
  float at = clamp(height + 0.22 * (k - 0.5), 0.0, 1.0) * 5.0;
  vec3 c = mix(ruby, vec3(1.0, 0.26, 0.03), smoothstep(0.0, 1.0, at));
  c = mix(c, vec3(1.0, 0.66, 0.1), smoothstep(1.0, 2.0, at));
  c = mix(c, vec3(0.08, 0.6, 0.3), smoothstep(2.0, 3.0, at));
  c = mix(c, vec3(0.02, 0.3, 0.85), smoothstep(3.0, 4.0, at));
  return mix(c, vec3(0.22, 0.07, 0.75), smoothstep(4.0, 5.0, at));
}

// Never quite the same twice: melted by hand, and thicker on one side.
// Most pieces of one opening share a colour, so that its beam has one too.
vec3 piece(vec2 cell, vec2 m, float ground) {
  float k = hash(cell + uSeed);
  k = k < 0.68 ? ground : fract(k * 7.13);
  float thick = 0.6 + 0.9 * hash(cell * 1.7 + 3.1 + uSeed);
  thick *= 0.85 + 0.3 * noise(m * 9.0);
  return pow(dye(k, (m.y + 5.5) / 11.0), vec3(thick)) * (0.62 + 0.38 * hash(cell + 9.4));
}

float line(float d) {
  return smoothstep(LEAD - 0.006, LEAD + 0.006, abs(d));
}

// One opening. d is how far inside it the place is, and q the place in it.
// Around the edge runs a border of short pieces, and diamonds fill the rest.
vec3 glaze(float d, vec2 q, vec2 m, float id, float size) {
  float border = 0.36 * size;
  float ground = hash(vec2(id, 4.7 + uSeed));
  vec3 col;
  float lead = line(d - border);
  if (d < border) {
    float along = (abs(q.x) > abs(q.y) ? q.y : q.x) / (0.62 * size);
    col = piece(vec2(floor(along) + 40.0 * id, 3.0), m, fract(ground + 0.45));
    lead *= line((fract(along) - 0.5) * 0.62 * size + 0.31 * size);
  } else {
    vec2 r = vec2(q.x + 0.62 * q.y, q.x - 0.62 * q.y) / size;
    vec2 cell = floor(r);
    vec2 f = abs(fract(r) - 0.5);
    col = piece(cell + 60.0 * id, m, ground);
    lead *= smoothstep(LEAD - 0.006, LEAD + 0.006, (0.5 - max(f.x, f.y)) * size * 0.8);
  }
  return col * lead * smoothstep(0.0, 0.03, d);
}

// A round opening: a small disc in the middle of rings of pieces
vec3 roundel(float d, vec2 q, vec2 m, float id, float radius) {
  float ground = hash(vec2(id, 4.7 + uSeed));
  float r = length(q);
  float ring = floor(r / radius * 3.0 + 0.35);
  float count = ring < 0.5 ? 1.0 : 6.0 * ring;
  float a = (atan(q.x, q.y) / TAU + 0.5) * count + 0.5 * ring;
  float k = floor(a);
  vec3 col = piece(vec2(mod(k, count) + 20.0 * ring, id), m, ring == 1.0 ? fract(ground + 0.4) : ground);
  float lead = line(r - (ring - 0.35) * radius / 3.0) * line(r - (ring + 0.65) * radius / 3.0);
  if (ring > 0.5) lead *= line((0.5 - abs(a - k - 0.5)) * TAU / count * r);
  return col * lead * smoothstep(0.0, 0.03, d);
}

// A petal: pieces across it, bent like the rim, and a strip along the edge
vec3 petalGlass(float d, vec2 q, vec2 m, float id, float size) {
  float ground = hash(vec2(id, 4.7 + uSeed));
  float up = length(q) / (1.5 * size);
  float k = floor(up);
  float half_ = step(0.0, q.x);
  bool rim = d < 0.42 * size;
  vec3 col = piece(vec2(k + 30.0 * half_, id + (rim ? 80.0 : 0.0)), m, rim ? fract(ground + 0.36) : ground);
  float lead = line(d - 0.42 * size) * line((up - k) * 1.5 * size) * line((up - k - 1.0) * 1.5 * size);
  if (!rim && mod(k, 2.0) < 0.5) lead *= line(q.x);
  return col * lead * smoothstep(0.0, 0.03, d);
}

void add(inout vec4 all, float d, vec2 q, vec2 m, float id, float size) {
  if (d > 0.0) all = vec4(glaze(d, q, m, id, size), smoothstep(0.0, 0.02, d));
}

// Round pictures one above the other, on a patterned ground
void lancet(inout vec4 all, vec2 m, vec2 foot, float w, float tall, float id) {
  vec2 q = m - foot;
  float d = min(pointed(q.x, q.y - tall, w, 2.0 * w), q.y);
  if (d <= 0.0) return;
  float rows = max(1.0, floor(uDivisions * (tall + w) / 11.0 + 0.5));
  float cell = (tall + 0.9 * w) / rows;
  float row = floor(q.y / cell);
  vec2 c = vec2(q.x, q.y - (row + 0.5) * cell);
  float big = min(0.74 * w, 0.43 * cell);
  // Four lobes for every other one
  float round_ = big - length(c);
  if (mod(row + id, 2.0) > 0.5) {
    vec2 b = abs(c);
    b = b.x > b.y ? b : b.yx;
    round_ = 0.62 * big - length(b - vec2(0.42 * big, 0.0));
  }
  float size = clamp(0.3 * w, 0.17, 0.42) * clamp(10.0 / uDivisions, 0.7, 1.9);
  if (row < rows && round_ > 0.0) {
    all = vec4(glaze(round_ + 0.001, c, m, id * 7.0 + row + 5.0, size * 0.8), 1.0);
    all.rgb *= line(round_ - 0.02);
  } else {
    all = vec4(glaze(d, q, m, id + 0.5, size), 1.0);
  }
  // Iron bars that hold the glass
  all.rgb *= smoothstep(0.018, 0.03, abs(q.y - (row + 0.5) * cell + 0.5 * cell));
  all *= smoothstep(0.0, 0.025, d);
}

void rose(inout vec4 all, vec2 m, float radius, float n) {
  float r = length(m);
  if (r > radius) return;
  float a = atan(m.x, m.y);
  float sector = TAU / n;
  float hub = 0.2 * radius;
  if (r < hub) all = vec4(roundel(hub - r, m, m, 1.0, hub), smoothstep(0.0, 0.02, hub - r));

  // Petals around the middle, rounded at the far end
  float i = floor(a / sector + 0.5);
  float b = a - i * sector;
  vec2 q = r * vec2(sin(b), cos(b));
  float tip = 0.6 * radius;
  float half_ = tan(0.5 * sector);
  float wide = min(tip * sin(0.5 * sector) * 0.86, 0.2 * radius);
  float petal = min(q.y * half_ * 0.93 - abs(q.x) * 1.0 - 0.03, q.y - hub - 0.12);
  petal = q.y > tip ? wide - length(q - vec2(0, tip)) : min(petal, 1.02 * wide - abs(q.x));
  if (petal > 0.0) all = vec4(petalGlass(petal, q, m, 2.0 + mod(mod(i + n, n), 4.0), 0.055 * radius), smoothstep(0.0, 0.02, petal));

  // Circles between their tips
  float j = floor(a / sector);
  float e = a - (j + 0.5) * sector;
  vec2 o = r * vec2(sin(e), cos(e));
  float ring = 0.83 * radius;
  float small = min(ring * sin(0.5 * sector) * 0.88, 0.145 * radius);
  o.y -= ring;
  float disc = small - length(o);
  if (disc > 0.0) all = vec4(roundel(disc, o, m, 30.0 + mod(mod(j + n, n), 2.0), small), smoothstep(0.0, 0.02, disc));

  // Small eyes along the rim
  vec2 y = q - vec2(0.0, 0.915 * radius);
  float eye = min(0.05 * radius, 0.32 * radius * sector);
  if (n < 13.0) add(all, eye - length(y), y, m, 60.0 + mod(i + n, n), 0.07 * radius);
}

void main() {
  vec2 m = (gl_FragCoord.xy / uResolution - 0.5) * SIDE;
  vec4 all = vec4(0.0);
  if (uShape < 0.5) {
    rose(all, m, 4.7, uDivisions);
  } else if (uShape < 1.5) {
    // Two arches and a small rose inside a large one
    float frame = min(pointed(m.x, m.y - 0.1, 3.3, 6.0), m.y + 5.6);
    if (frame > 0.0) {
      lancet(all, vec2(abs(m.x), m.y), vec2(1.62, -5.5), 1.45, 4.7, m.x > 0.0 ? 1.0 : 2.0);
      vec2 up = m - vec2(0.0, 2.55);
      rose(all, up, 1.62, uDivisions);
      float left = min(frame - 0.12, min(length(up) - 1.8,
        -pointed(abs(m.x) - 1.62, m.y + 0.8, 1.6, 3.2)));
      left = min(left - 0.05, m.y + 0.35);
      if (left > 0.0) add(all, left, m, m, 8.0, 0.4);
    }
  } else if (uShape < 2.5) {
    float side = abs(m.x) > 1.6 ? sign(m.x) : 0.0;
    lancet(all, m, vec2(3.05 * side, -5.4), side == 0.0 ? 1.3 : 1.12,
      side == 0.0 ? 8.3 : 6.6, 2.0 + side);
  } else if (uShape < 3.5) {
    // Narrow slits, lower towards the sides
    float i = clamp(floor(m.x / 1.22 + 0.5), -3.0, 3.0);
    vec2 q = m - vec2(1.22 * i, -5.4);
    float tall = 9.9 - 0.42 * i * i - 0.5 * hash(vec2(i, uSeed));
    float d = min(pointed(q.x, q.y - tall, 0.36, 0.5), q.y);
    float cell = 22.0 / uDivisions * 0.5;
    float up = q.y + 0.35 * q.x * (hash(vec2(floor(q.y / cell), i)) - 0.5);
    float k = floor(up / cell);
    if (d > 0.0) all = vec4(piece(vec2(k, i + 9.0), m, hash(vec2(i, uSeed))) * line(up - k * cell)
      * line(up - (k + 1.0) * cell) * smoothstep(0.0, 0.03, d), smoothstep(0.0, 0.02, d));
  } else if (uShape < 4.5) {
    // A cross from wall to wall
    vec2 q = m - vec2(0.0, 1.3);
    float d = max(min(0.42 - abs(q.x), 5.6 - abs(m.y)), min(0.42 - abs(q.y), 4.3 - abs(q.x)));
    float cell = 22.0 / uDivisions * 0.42;
    float upright = step(abs(q.x), abs(q.y));
    float along = mix(q.x, q.y, upright) / cell + 0.5;
    float k = floor(along);
    if (d > 0.0) all = vec4(piece(vec2(k, upright + 4.0), m, 0.1)
      * line((along - k) * cell) * line((along - k - 1.0) * cell)
      * smoothstep(0.0, 0.03, d), smoothstep(0.0, 0.02, d));
  } else {
    // Openings of all sizes, scattered over the wall
    float cell = 24.0 / uDivisions * 0.62;
    vec2 g = m / cell + vec2(0.0, 0.5 * mod(floor(m.x / cell), 2.0));
    vec2 id = floor(g);
    vec2 q = (g - id - 0.5) * cell;
    vec2 dice_ = vec2(hash(id + uSeed), hash(id * 1.3 + 7.7 + uSeed));
    vec2 size = cell * mix(vec2(0.1, 0.1), vec2(0.42, 0.44), dice_ * dice_);
    q -= (vec2(hash(id + 3.3), hash(id + 5.9)) - 0.5) * (0.92 * cell - 2.0 * size);
    float d = min(size.x - abs(q.x), size.y - abs(q.y));
    float inside = min(pointed(m.x, m.y - 0.6, 4.4, 5.8), m.y + 5.5);
    vec2 centre = m - q;
    if (min(pointed(centre.x, centre.y - 0.6, 4.0, 5.4), centre.y + 5.0) < 0.0) d = -1.0;
    if (inside > 0.0 && d > 0.0) {
      vec3 c = piece(id, m, hash(id + uSeed + 1.0));
      if (size.y > 0.5) c = mix(c, piece(id + 31.0, m, hash(id + uSeed + 2.0)), step(0.2 * size.y, q.y)) * line(q.y - 0.2 * size.y);
      all = vec4(c * smoothstep(0.0, 0.03, d), smoothstep(0.0, 0.02, d));
    }
  }
  gl_FragColor = all;
}
`;

// A bare piece of stone, which the blocks are cut from. It repeats at its edges.
// Red and green tell which way the surface leans, blue how light the stone is and
// alpha how high it stands out.
const STONE = `
precision highp float;
uniform vec2 uResolution;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Noise with this many cells from edge to edge
float cells(vec2 u, vec2 n) {
  vec2 q = u * n;
  vec2 i = floor(q);
  vec2 f = fract(q);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 a = mod(i, n) + n.x * 1.37;
  vec2 b = mod(i + 1.0, n) + n.x * 1.37;
  return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x),
    mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
}

// Holes of different sizes, at most one in each cell
float pits(vec2 u, float n, float share) {
  vec2 q = u * n;
  vec2 i = mod(floor(q), n);
  vec2 at = vec2(hash(i + 3.1), hash(i + 8.7)) * 0.4 + 0.3;
  float big = mix(0.08, 0.28, pow(hash(i + 5.3), 3.0));
  float d = length((fract(q) - at) * vec2(1.0, 0.7 + 0.6 * hash(i + 1.9)));
  d += 0.12 * (cells(u, vec2(n * 4.0)) - 0.5);
  return step(hash(i + 12.0), share) * smoothstep(big, 0.4 * big, d);
}

// How high the stone is, and how light
vec2 stone(vec2 u) {
  vec2 bent = u + 0.02 * vec2(cells(u, vec2(7.0)), cells(u + 0.31, vec2(7.0)));
  float broad = 0.6 * cells(bent, vec2(5.0)) + 0.4 * cells(bent, vec2(12.0));
  float middle = 0.6 * cells(bent, vec2(27.0)) + 0.4 * cells(bent, vec2(58.0));
  float fine = 0.55 * cells(u, vec2(125.0)) + 0.45 * cells(u, vec2(260.0));
  float grit = cells(u, vec2(540.0));

  // Strokes of the chisel, where they have not worn off
  float left = smoothstep(0.35, 0.7, cells(u + 0.17, vec2(4.0)));
  float strokes = cells(bent + vec2(0.0, 0.012 * sin(6.28318 * 3.0 * u.x)), vec2(16.0, 120.0));

  float holes = max(pits(bent, 14.0, 0.35), max(0.7 * pits(bent + 0.4, 37.0, 0.4), 0.5 * pits(u + 0.7, 90.0, 0.45)));

  // Cracks follow a contour line of a slow noise, for part of its length.
  float line = abs(0.7 * cells(bent + 0.5, vec2(3.0)) + 0.3 * cells(bent, vec2(17.0)) - 0.5);
  float crack = smoothstep(0.009, 0.002, line) * smoothstep(0.55, 0.7, cells(u + 0.63, vec2(3.0)));

  float high = 0.5 * broad + 0.28 * middle + 0.09 * fine + 0.02 * grit
    + 0.10 * left * strokes - 0.16 * holes - 0.2 * crack;
  float light = 0.62 + 0.42 * (broad - 0.5) + 0.34 * (middle - 0.5) + 0.3 * (fine - 0.5)
    + 0.16 * (grit - 0.5) + 0.10 * left * (strokes - 0.5) - 0.3 * holes - 0.4 * crack;
  // Shells and grains of quartz
  light += 0.22 * pits(u + 0.23, 61.0, 0.12);
  return vec2(high, light);
}

void main() {
  vec2 u = gl_FragCoord.xy / uResolution;
  float e = 1.0 / uResolution.x;
  vec2 here = stone(u);
  vec2 lean = vec2(here.x - stone(u + vec2(e, 0)).x, here.x - stone(u + vec2(0, e)).x);
  gl_FragColor = vec4(clamp(0.5 + 9.0 * lean, 0.0, 1.0), clamp(here.y, 0.0, 1.0), clamp(here.x + 0.05, 0.0, 1.0));
}
`;

// The hall itself, and where the camera looks
const GEOMETRY = `
uniform float uLength;
uniform float uBay;
uniform float uX;
uniform float uEye;

const float A = 5.0;      // half the width of the nave
const float THICK = 1.3;  // of the wall with the arches
const float OUTER = 11.0; // where the aisles end
const float LOW = 5.6;    // where the arches to the aisles begin
const float HIGH = 10.4;  // where the vault begins
const float PIER = 0.85;  // half the width of what is left between two arches

// Inside an arch to an aisle, z metres from its middle
float archRadius; // set once for each pixel
// On the way to the stone, details that are still far off are left out, and the
// distance is a safe guess. The shade in corners needs the exact one.
bool hurry = true;
float opening(float z, float y) {
  return pointed(z, y - LOW, 0.5 * uBay - PIER, archRadius);
}

// A round slab, with the distances past its rim and past its top or bottom
float slab(float out_, float over) {
  return length(max(vec2(out_, over), 0.0)) + min(max(out_, over), 0.0) - 0.012;
}

// Adds a capital and a base to a column. r is how far its side is.
float turned(float r, vec3 p) {
  float y = p.y;
  if (hurry && r > 0.3) return r - 0.2;
  float top = y > 0.5 * (LOW + HIGH) ? y - HIGH : y - LOW;
  float bell = clamp((top + 0.62) / 0.55, 0.0, 1.0);
  float d = r;
  if (top < 0.0 && top > -0.62) {
    // Two rows of leaves, bent outwards at their tips
    float row = fract(bell * 2.0);
    float leaf = abs(sin(15.0 * (p.x + p.z) + 1.57 * floor(bell * 2.0)) * sin(15.0 * (p.x - p.z) + 1.57 * floor(bell * 2.0)));
    d = r - 0.085 * bell * bell - 0.05 * sqrt(leaf) * row * row * smoothstep(1.0, 0.86, row);
  }
  d = min(d, slab(r - 0.14, abs(top - 0.035) - 0.065));
  d = min(d, length(vec2(r + 0.01, top + 0.66)) - 0.05);
  if (y < 1.5) {
    d = min(d, slab(r - 0.18, y - 0.33));
    d = min(d, length(vec2(r - 0.05, y - 0.44)) - 0.1);
    d = min(d, length(vec2(r - 0.015, y - 0.68)) - 0.075);
  }
  return d;
}

// A row of small arches on slender columns in front of the end wall
float dado(vec3 p) {
  float x = abs(mod(p.x + 0.6, 1.2) - 0.6);
  float arch = pointed(0.6 - x, p.y - 1.75, 0.5, 0.78);
  float d = max(max(p.z - 0.09, arch), p.y - 3.0);
  d = min(d, length(vec2(arch, p.z - 0.1)) - 0.05);
  d = min(d, length(vec2(x, p.z - 0.13)) - 0.05 + 10.0 * max(0.0, p.y - 1.75));
  d = min(d, slab(length(vec2(x, p.z - 0.13)) - 0.09, abs(p.y - 1.72) - 0.05));
  d = min(d, slab(length(vec2(x, p.z - 0.13)) - 0.1, p.y - 0.5));
  d = min(d, slab(p.z - 0.24, p.y - 0.4));
  return min(d, min(length(vec2(p.z - 0.05, p.y - 3.02)) - 0.12, length(vec2(p.z - 0.05, p.y - 2.86)) - 0.06));
}

bool column; // whether the last distance was to a column or a rib

// Metres to the nearest stone, apart from the floor and the end wall. Every part
// is a room cut out of rock, and the largest of the distances into them counts.
float map(vec3 p) {
  float x = abs(p.x);
  float z = abs(mod(p.z + 0.5 * uBay, uBay) - 0.5 * uBay); // from a pier
  float middle = 0.5 * uBay - z;
  float up = p.y - HIGH;
  float nave = pointed(x, up, A, 1.35 * A);
  // The vault that crosses it, just as high
  float w = 0.5 * uBay;
  float across = min(pointed(middle, up * w / A, w, 1.35 * w), min(A + 0.45 - x, up + 0.4));
  float arch = opening(middle, p.y);
  float aisle = 0.5 * (OUTER - A - THICK);
  float beside = pointed(x - OUTER + aisle, p.y - LOW, aisle, 1.3 * aisle);
  float d = max(max(nave, across), max(beside, min(arch, OUTER - 1.0 - x)));

  d = min(d, p.z > 1.0 ? p.z - 0.3 : dado(p));

  // None of the details below stands out more than this. The shade in corners does
  // not ask for more than 0.9 metres.
  if (d > (hurry ? 0.5 : 1.4)) return d - 0.43;

  // Slender columns up the wall that go on as ribs of the vault
  float rib = min(length(vec2(nave - 0.06, z)) - 0.17, length(vec2(nave, z - 0.27)) - 0.09);
  if (up > 0.0) rib = min(rib, length(vec2(nave, across)) - 0.12);
  // Rolls along the edge of the arches, and a ledge above them
  float roll = min(length(vec2(arch, x - A - 0.03)) - 0.1, length(vec2(arch - 0.1, x - A - 0.42)) - 0.12);
  roll = min(roll, length(vec2(arch, x - A - THICK)) - 0.12);
  // and ribs under the vault of the aisles, on columns against their walls
  roll = min(roll, length(vec2(beside, z)) - 0.15);
  float ledge = min(length(vec2(nave, p.y - HIGH + 1.15)) - 0.1, length(vec2(nave, p.y - HIGH + 1.33)) - 0.06);
  // A bench along the walls
  ledge = min(ledge, slab(OUTER - 0.38 - x, p.y - 0.48));
  float round_ = turned(min(rib, roll), p);
  column = round_ < min(d, ledge);
  return min(d, min(round_, ledge));
}

// What does not depend on the place
void build() {
  // The arches are never as high as the ledge above them, however wide.
  float w = 0.5 * uBay - PIER;
  float high = min(1.94 * w, 3.35);
  archRadius = 0.5 * (high * high + w * w) / w;
}

vec3 rayAt(vec2 pixel) {
  vec2 view = (pixel - 0.5 * uResolution) / uResolution.y;
  float tall = clamp(uResolution.y / uResolution.x, 0.5, 2.2);
  view *= mix(1.0, 1.22, smoothstep(1.0, 2.0, tall));
  // The camera stays level and the lens is shifted up, which keeps every column
  // upright, as in photographs of buildings.
  return vec3(view.x - uX / uLength * 0.72, view.y + 0.2, -0.86);
}
`;

const EVERY = 8;

const MARCH = `
// How far all rays in a square of 8 by 8 pixels can go before one of them could
// meet stone
float clear(vec2 middle) {
  vec3 ro = vec3(uX, uEye, uLength);
  vec3 rd = normalize(rayAt(middle));
  // Half of the square's diagonal and a pixel more, one metre away
  float wide = (0.71 * EVERY + 1.0) * 1.3 / (uResolution.y * 0.86);
  float t = 0.3;
  for (int i = 0; i < 90; i++) {
    float room = map(ro + rd * t) - wide * t;
    if (room < 0.002 * t) break;
    t += room;
    if (t > 60.0) break;
  }
  return max(0.0, t - 0.01);
}

// Whether a ray meets stone before its end, and how far away. It starts at t.
bool meets(vec3 ro, vec3 rd, float end, inout float t) {
  for (int i = 0; i < 90; i++) {
    float d = map(ro + rd * t);
    if (d < 0.0008 * t) return true;
    t += d;
    if (t > end) break;
  }
  return false;
}

// Which way the stone at p faces, seen from t metres away
vec3 normalAt(vec3 p, float t) {
  vec2 e = vec2(1, -1) * (0.002 + 0.5 * t / (uResolution.y * 0.86));
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx)
    + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}
`.replaceAll("EVERY", EVERY.toFixed(1));

// While the light moves, the stone stays, so these two are seldom redrawn.
const START = `${SHARED}${GEOMETRY}${MARCH}
void main() {
  build();
  float steps = clear(gl_FragCoord.xy * EVERY) * 4.0;
  gl_FragColor = vec4(floor(steps) / 255.0, fract(steps), 0.0, 1.0);
}
`.replaceAll("EVERY", EVERY.toFixed(1));

// The stone in each pixel: how far it is, on a scale where a step is always the
// same share of the distance, whether it is a column, and which way it faces, as a
// place on an unfolded octahedron. All 0 where the ray meets none.
const STONES = `${SHARED}${GEOMETRY}${MARCH}
void main() {
  build();
  vec3 ro = vec3(uX, uEye, uLength);
  vec3 rd = normalize(rayAt(gl_FragCoord.xy));
  float t = clear((floor(gl_FragCoord.xy / EVERY) + 0.5) * EVERY);
  float end = min(rd.y < 0.0 ? -ro.y / rd.y : 1e4, -ro.z / rd.z);
  gl_FragColor = vec4(0.0);
  // The exact distances, so that rays side by side end equally close to the stone
  hurry = false;
  if (!meets(ro, rd, end, t)) return;
  vec3 n = normalAt(ro + rd * t, t);
  float far = floor(clamp(log2(t * 4.0) / 8.0, 0.0, 1.0) * 32766.0 + 1.5);
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  vec2 flat_ = n.z > 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
  gl_FragColor = vec4(floor(far / 256.0) + (column ? 128.0 : 0.0), mod(far, 256.0), flat_ * 127.0 + 128.0) / 255.0;
}
`.replaceAll("EVERY", EVERY.toFixed(1));

const FRAGMENT = `#extension GL_EXT_shader_texture_lod : enable
${SHARED}${GEOMETRY}${MARCH}
uniform sampler2D uWindow;
uniform sampler2D uStone;
uniform sampler2D uStart;
uniform sampler2D uStones;
uniform float uPhase;
uniform float uHeight;
uniform float uSide;
uniform float uDust;
uniform float uWear;

const float TAU = 6.28318530718;


vec4 look(vec2 uv, float lod) {
#ifdef GL_EXT_shader_texture_lod
  return texture2DLodEXT(uWindow, uv, lod);
#else
  return texture2D(uWindow, uv, lod);
#endif
}

struct Found {
  float t;    // metres to the stone, or 0
  vec3 n;     // which way it faces
  bool shaft; // whether it is a column
};

// Looks up what the middle of a pixel shows.
Found found(vec2 pixel) {
  vec4 k = floor(texture2D(uStones, pixel / uResolution) * 255.0 + 0.5);
  Found o;
  o.shaft = k.x > 127.5;
  float far = 256.0 * (o.shaft ? k.x - 128.0 : k.x) + k.y;
  o.t = far > 0.0 ? 0.25 * exp2((far - 1.0) / 32766.0 * 8.0) : 0.0;
  vec2 flat_ = (k.zw - 128.0) / 127.0;
  vec3 n = vec3(flat_, 1.0 - abs(flat_.x) - abs(flat_.y));
  float under = max(0.0, -n.z);
  n.x += n.x < 0.0 ? under : -under;
  n.y += n.y < 0.0 ? under : -under;
  o.n = normalize(n);
  return o;
}

// What a ray meets. Exports also ask for places between the middles of pixels. If
// the four around such a place show one smooth surface, it is worked out from them,
// which is much faster than going there.
Found meet(vec2 pixel, vec3 ro, vec3 ray, float end) {
  vec2 corner = floor(pixel - 0.5) + 0.5;
  vec2 part = pixel - corner;
  Found o = found(corner);
  if (part.x + part.y <= 0.0) return o;
  vec3 at = rayAt(corner);
  float share = (1.0 - part.x) * (1.0 - part.y);
  // In perspective not the depth is even along a plane, but its inverse.
  float inverse = share * length(at) / max(o.t, 0.01);
  vec3 n = share * o.n;
  at *= o.t / length(at);
  bool same = true;
  for (int i = 1; i < 4; i++) {
    vec2 to = vec2(mod(float(i), 2.0), i < 2 ? 0.0 : 1.0);
    Found a = found(corner + to);
    vec3 other = rayAt(corner + to);
    float far = length(other);
    if (o.t <= 0.0) same = a.t <= 0.0;
    else same = a.t > 0.0 && a.shaft == o.shaft && dot(a.n, o.n) > 0.97
      && abs(dot(o.n, other * a.t / far - at)) < 0.001 * o.t;
    if (!same) break;
    vec2 sides = mix(1.0 - part, part, to);
    share = sides.x * sides.y;
    inverse += share * far / max(a.t, 0.01);
    n += share * a.n;
  }
  if (same) {
    if (o.t > 0.0) {
      o.t = min(length(ray) / inverse, end);
      o.n = normalize(n);
    }
    return o;
  }
  vec3 rd = normalize(ray);
  vec2 tile = (floor(pixel / EVERY) + 0.5) / ceil(uResolution / EVERY);
  vec2 begin = texture2D(uStart, tile).rg * 255.0;
  float t = 0.25 * begin.x + 0.25 / 255.0 * begin.y;
  o.t = 0.0;
  if (meets(ro, rd, end, t)) {
    o.t = t;
    o.n = normalAt(ro + rd * t, t);
    o.shaft = column;
  }
  return o;
}

// Which way the sunlight goes
vec3 sunlight() {
  float side = uSide + 0.045 * sin(uPhase);
  float h = uHeight + 0.02 * cos(uPhase);
  return vec3(sin(side) * cos(h), -sin(h), cos(side) * cos(h));
}

// Whether the wall with the arches lets the light through to a place behind it
float arcade(vec3 p, vec3 s) {
  float x = abs(p.x);
  if (x < A) return 1.0;
  float slope = max(abs(s.x), 0.001);
  float open = 1.0;
  for (int i = 0; i < 2; i++) {
    float back = (x - A - (i == 0 ? 0.0 : THICK)) / slope;
    if (back > 0.0) {
      vec3 q = p - s * back;
      float middle = mod(q.z, uBay) - 0.5 * uBay;
      open = min(open, smoothstep(-0.05, 0.12, opening(middle, q.y)));
    }
  }
  return open;
}

// Sunlight that arrives at a place, through the glass it has to pass. Softer the
// further it is from the window, because the sun is not a point.
vec3 sunAt(vec3 p, vec3 s, float blur) {
  vec2 uv = (p.xy - s.xy * (p.z / s.z) - vec2(0.0, MIDDLE)) / SIDE + 0.5;
  vec2 edge = smoothstep(vec2(0.0), vec2(0.03), uv) * smoothstep(vec2(1.0), vec2(0.97), uv);
  if (edge.x * edge.y <= 0.0) return vec3(0.0);
  blur = max(blur, 0.0065 * p.z / s.z);
  return look(uv, log2(blur * 2048.0 / SIDE)).rgb * edge.x * edge.y * arcade(p, s);
}

// The colours of the window averaged over an ellipse, in metres. The small copies
// of the picture are blurred too, but enlarged they show their squares, so this
// reads a copy several times finer in many places.
vec3 soft(vec2 at, vec2 size, float finest) {
  vec2 beyond = abs(at - vec2(0.0, MIDDLE)) - size;
  if (max(beyond.x, beyond.y) > 0.5 * SIDE) return vec3(0.0);
  float lod = log2(max(0.45 * sqrt(size.x * size.y), finest) * 2048.0 / SIDE);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 14; i++) {
    float turn = 2.39996 * float(i);
    vec2 off = sqrt((float(i) + 0.5) / 14.0) * vec2(cos(turn), sin(turn));
    vec2 uv = (at + off * size - vec2(0.0, MIDDLE)) / SIDE + 0.5;
    vec2 inside = step(abs(uv - 0.5), vec2(0.5));
    sum += look(uv, lod).rgb * inside.x * inside.y;
  }
  return sum / 14.0;
}

// The same as sunAt for a surface, where the picture of the window can be seen.
// The sun is a disc about half a degree wide, which sets how sharp it is. Here it
// is a third smaller, so that more of the window survives on the floor.
vec3 sunOn(vec3 p, vec3 s, float finest) {
  float open = arcade(p, s);
  if (open <= 0.0) return vec3(0.0);
  vec2 at = p.xy - s.xy * (p.z / s.z);
  float size = 0.0031 * p.z / s.z;
  return soft(at, vec2(size, size / s.z), finest) * open;
}

// Thicker and thinner air, which moves on by a whole wave in one loop
float drift(vec3 p) {
  return 0.5 + 0.45 * sin(0.9 * p.x + 0.7 * p.z + uPhase) * sin(1.3 * p.y - 0.4 * p.z - uPhase);
}

float dither(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// Seen from the window a line of sight is straight. This is where the stretch of it
// begins and ends that crosses the glass, or this share of the picture of it.
vec2 crossing(vec2 from, vec2 along, float share) {
  vec2 inv = 1.0 / (along + vec2(1e-5));
  vec2 a = (-0.5 * share * SIDE - from) * inv;
  vec2 b = (0.5 * share * SIDE - from) * inv;
  vec2 near2 = min(a, b);
  vec2 far2 = max(a, b);
  return vec2(max(0.0, max(near2.x, near2.y)), min(far2.x, far2.y));
}

// Light on the dust in the air along a line of sight
vec3 beams(vec3 ro, vec3 rd, float far, vec3 s, vec2 pixel) {
  vec2 along = rd.xy - s.xy * (rd.z / s.z);
  vec2 lit = crossing(ro.xy - s.xy * (ro.z / s.z) - vec2(0.0, MIDDLE), along, 0.96);
  float t0 = lit.x;
  float t1 = min(far, lit.y);
  if (t1 <= t0) return vec3(0.0);
  float stride = (t1 - t0) / float(STEPS);
  float blur = max(0.03, 0.85 * stride * length(along));
  vec3 sum = vec3(0.0);
  float t = t0 + stride * dither(pixel);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ro + rd * t;
    sum += sunAt(p, s, blur) * (0.55 + 0.9 * drift(p)) * exp(-0.018 * t) * smoothstep(0.0, 9.0, t);
    t += stride;
  }
  // Dust sends most light on nearly the way it came.
  float c = dot(rd, -s);
  float forward = 0.4 + 0.6 * pow(max(0.0, 0.5 + 0.5 * c), 6.0);
  return sum * stride * forward;
}

// Specks of dust. They are looked for in sheets one behind the other, but each has
// a depth of its own between two sheets, or every sheet would show a slice of the
// light with the shape of the window. A speck has the colour of the light it floats
// in, so in the dark there are none to see.
vec3 motes(vec3 ro, vec3 ray, float far, vec3 s, float cone) {
  vec3 sum = vec3(0.0);
  float each = length(ray) / -ray.z;
  vec2 lit = crossing(ro.xy - s.xy * (ro.z / s.z) - vec2(0.0, MIDDLE),
    (ray.xy - s.xy * (ray.z / s.z)) / length(ray), 1.0);
  far = min(far, lit.y);
  for (int i = 0; i < SHEETS; i++) {
    float layer = float(i);
    float deep = 2.2 + 1.7 * layer;
    if ((deep - 0.85) * each > far) break;
    if ((deep + 0.85) * each < lit.x) continue; // none of these is in the light
    vec3 p = ro + ray / -ray.z * deep;
    float size = 0.06 + 0.0038 * deep;
    // Air that moves in slow circles, another way in each sheet
    float way_ = uPhase * (mod(layer, 2.0) < 0.5 ? 1.0 : -1.0) + 2.4 * layer;
    vec2 moved = 7.3 * layer + 4.0 * vec2(cos(way_), sin(way_));
    vec2 q = p.xy / size + moved;
    vec2 cell = floor(q);
    vec2 id = cell + 131.0 * layer;
    float k = hash(id);
    if (k > 0.5 * uDust) continue;
    // Feet stir it up, so it is thickest over the floor. Every metre and a half
    // up there is about a third as much, so it has no edge.
    float own = deep + 1.7 * (hash(id + 71.0) - 0.5);
    float height = ro.y + ((cell.y + 0.5 - moved.y) * size - ro.y) * own / deep;
    float most = 0.5 * uDust * mix(0.03, 1.0, exp(-max(0.0, height) / 1.5));
    if (k > most) continue;
    vec2 at = vec2(hash(id + 17.0), hash(id + 53.0));
    vec2 way = vec2(sin(uPhase * 2.0 + 6.0 * at.y), cos(uPhase + 6.0 * at.x));
    vec2 off = (fract(q) - 0.5 - 0.5 * (at - 0.5) - 0.2 * way) * size;
    // Never narrower than a pixel, or they would flicker. They are dimmer instead.
    float real = mix(0.00024, 0.00055, at.y * at.y * at.y);
    float big = max(real, 1.1 * cone);
    float d = length(off) / (deep * big);
    if (d < 1.0 && own * each < far) {
      float turn = 0.65 + 0.35 * sin(4.0 * uPhase + 40.0 * at.x);
      float bright = 0.6 + 2.4 * at.x * at.x * at.x;
      sum += smoothstep(1.0, 0.1, d) * (1.0 - smoothstep(0.75 * most, most, k)) * turn * bright * real / big * sunAt(ro + ray / -ray.z * own, s, 0.05);
    }
  }
  return 0.4 * sum;
}

const float TILE = 2.6; // metres that the picture of the stone covers

struct Surface {
  vec2 lean;   // which way it leans, along both axes
  float light; // about 1
  float high;  // 0 at the bottom of holes and joints
  float mark;  // a different number for each block
};

// Stone cut into blocks. Each is a different part of the picture of the stone, so
// that nothing repeats, and some are cut in two. dx and dy tell how far the next
// pixels are.
Surface blocks(vec2 q, vec2 dx, vec2 dy, vec2 size, float gap, float pixel, float dirt) {
  float row = floor(q.y / size.y);
  q.x += size.x * (0.5 * mod(row, 2.0) + 0.3 * hash(vec2(row, 2.0)));
  vec2 cell = vec2(floor(q.x / size.x), row);
  vec2 at = q - cell * size;
  float cut = size.x * mix(0.35, 0.65, hash(cell + 21.0));
  if (hash(cell + 5.0) > 0.6) {
    if (at.x > cut) {
      at.x -= cut;
      size.x -= cut;
      cell.x += 0.37;
    } else size.x = cut;
  }
  vec2 from = at - 0.5 * size;
  vec2 rim = 0.5 * size - abs(from);

  vec2 pick = vec2(hash(cell + 11.0), hash(cell + 47.0));
  bool turn = pick.x > 0.5;
  vec2 uv = (turn ? at.yx : at) / TILE + pick;
  vec2 ux = (turn ? dx.yx : dx) / TILE;
  vec2 uy = (turn ? dy.yx : dy) / TILE;
#ifdef GL_EXT_shader_texture_lod
  vec4 stone = texture2DGradEXT(uStone, uv, ux, uy);
#else
  vec4 stone = texture2D(uStone, uv);
#endif
  Surface o;
  o.lean = stone.xy * 2.0 - 1.0;
  if (turn) o.lean = o.lean.yx;

  // The edges are worn round, and chipped where the stone is low.
  float d = min(rim.x, rim.y) - gap - 0.03 * max(0.0, 0.42 - stone.a);
  float soft_ = 0.004 + pixel;
  float joint = (1.0 - smoothstep(0.0, soft_, d)) * min(1.0, (gap + 0.004) / soft_);
  float round_ = smoothstep(0.022, 0.0, d) * min(1.0, 0.02 / soft_);
  o.lean += (rim.x < rim.y ? vec2(sign(from.x), 0.0) : vec2(0.0, sign(from.y))) * 0.55 * round_;
  // No two are laid quite alike.
  o.lean += 0.05 * (pick - 0.5);
  o.mark = pick.y;
  o.high = stone.a * (1.0 - joint);
  // Dirt gathers in what lies deep, and time makes the blocks less alike.
  o.light = mix(1.0, stone.b / 0.62, mix(0.5, 1.0, dirt))
    * (1.0 + mix(0.2, 0.4, dirt) * (pick.y - 0.5)) * (1.0 - mix(0.5, 0.72, dirt) * joint)
    * mix(1.0, 0.62 + 0.76 * smoothstep(0.15, 0.6, stone.a), dirt);
  return o;
}

// Large stains
float stains(vec2 q) {
  return 0.6 * noise(q * 0.7) + 0.4 * noise(q * 2.1 + 7.0);
}

vec3 film(vec3 c) {
  // Bright colours fade to white, as on film
  float most = max(c.r, max(c.g, c.b));
  c = mix(c, vec3(most), 0.35 * smoothstep(1.0, 8.0, most));
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}

vec3 picture(vec2 pixel) {
  build();
  hurry = false;
  vec3 ro = vec3(uX, uEye, uLength);
  vec3 ray = rayAt(pixel);
  vec3 rd = normalize(ray);
  float cone = 1.0 / (uResolution.y * 0.86);
  vec3 s = sunlight();

  float floor_ = rd.y < 0.0 ? -ro.y / rd.y : 1e4;
  float wall = -ro.z / rd.z;
  float end = min(floor_, wall);
  Found seen = meet(pixel, ro, ray, end);
  bool stone = seen.t > 0.0;
  float t = stone ? seen.t : end;
  vec3 p = ro + rd * t;
  float grain = cone * t;

  float cloud = 0.8 + 0.13 * sin(2.0 * uPhase + 1.0) + 0.07 * sin(3.0 * uPhase + 4.0);
  vec3 sun = 15.0 * cloud * vec3(1.0, 0.9, 0.76);
  vec4 mean4 = look(vec2(0.5), 11.0);
  // Grey stone takes some of the colour out of what it passes on.
  vec3 mean = mix(mean4.rgb, vec3(dot(mean4.rgb, vec3(0.3, 0.55, 0.15))), 0.5);
  // Set for the window, as a photographer would
  sun *= clamp(pow(0.055 / max(0.004, dot(mean, vec3(0.3, 0.55, 0.15))), 0.55), 0.45, 1.9);
  vec3 middle = vec3(0.0, MIDDLE, 0.0);

  bool end_ = !stone && wall < floor_;
  vec3 col = vec3(0.0);
  float bare = 1.0; // how much of the pixel is stone and not glass
  vec3 near = vec3(0.0); // light from the glass right next to it
  if (end_) {
    vec2 uv = (p.xy - vec2(0.0, MIDDLE)) / SIDE + 0.5;
    if (max(abs(uv.x - 0.5), abs(uv.y - 0.5)) < 0.5) {
      float glow = pow(max(0.0, dot(rd, -s)), 24.0);
      vec4 glass = look(uv, max(0.0, log2(grain * 2048.0 / SIDE)));
      col = glass.rgb * (0.85 + 3.2 * glow * cloud);
      bare = 1.0 - glass.a;
      // Cut at a slant next to the glass, where it is lit from the side
      float slant = 0.0;
      vec3 around = vec3(0.0);
      for (int i = 0; i < 6; i++) {
        if (bare <= 0.0) break; // all glass
        float turn = TAU * float(i) / 6.0;
        vec2 to = vec2(cos(turn), sin(turn));
        slant += look(uv + 0.013 * to, 4.0).a / 6.0;
        around += look(uv + 0.04 * to, 5.5).rgb / 6.0;
      }
      near = around * 1.1 * slant * slant;
    }
  }
  if (bare > 0.0) {
    vec3 n = end_ ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    bool shaft = false;
    if (stone) {
      n = seen.n;
      shaft = seen.shaft;
    }
    vec3 smooth_ = n; // without the marks in the stone
    // How far apart two pixels are on this surface
    float deep = t / length(ray) * cone;
    float facing_ = dot(n, ray);
    facing_ = facing_ < 0.0 ? min(facing_, -0.06) : max(facing_, 0.06);
    vec3 dx = (vec3(1, 0, 0) - ray * n.x / facing_) * deep * 0.86;
    vec3 dy = (vec3(0, 1, 0) - ray * n.y / facing_) * deep * 0.86;

    float shade;
    float gloss = 0.0;
    Surface o;
    if (stone || end_) {
      float spot;
      if (abs(n.y) > 0.75) {
        o = blocks(p.zx, dx.zx, dy.zx, vec2(0.9, 0.42), 0.003, grain, uWear);
        n += o.lean.x * vec3(0, 0, 1) + o.lean.y * vec3(1, 0, 0);
        spot = stains(p.zx);
      } else {
        // Seen from the side it faces most. Columns are round, so for them the two
        // sides are mixed, and they are cut into drums and not into blocks.
        vec2 size = shaft ? vec2(40.0, 1.15) : vec2(0.95, 0.44);
        float from = shaft ? 0.7 * hash(vec2(floor(p.z / uBay + 0.5), sign(p.x))) : 0.0;
        float side = shaft ? smoothstep(0.3, 0.7, abs(n.x)) : step(0.6, abs(n.x));
        o.lean = vec2(0.0);
        o.light = 0.0;
        o.high = 0.0;
        vec3 bump = vec3(0.0);
        if (side > 0.0) {
          Surface a = blocks(p.zy + vec2(17.0, from), dx.zy, dy.zy, size, 0.003, grain, uWear);
          bump += side * (a.lean.x * vec3(0, 0, 1) + a.lean.y * vec3(0, 1, 0));
          o.light += side * a.light;
          o.high += side * a.high;
        }
        if (side < 1.0) {
          Surface a = blocks(p.xy + vec2(17.0, from), dx.xy, dy.xy, size, 0.003, grain, uWear);
          bump += (1.0 - side) * (a.lean.x * vec3(1, 0, 0) + a.lean.y * vec3(0, 1, 0));
          o.light += (1.0 - side) * a.light;
          o.high += (1.0 - side) * a.high;
        }
        n += bump * (shaft ? 0.8 : 1.0);
        spot = stains(vec2(p.x + p.z, p.y));
        // Water that ran down
        spot = mix(spot, noise(vec2((p.x + p.z) * 4.0, p.y * 0.22)), 0.35);
      }
      n = normalize(n);
      shade = mix(0.88, 0.42, uWear) * o.light * mix(1.0, 0.45 + 1.1 * spot, uWear);
      // Damp at the foot of the walls, and soot in the vault
      shade *= mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 1.8, p.y + 1.5 * (spot - 0.5)), uWear);
      shade *= 1.0 - 0.35 * uWear * smoothstep(9.0, 16.0, p.y);
    } else {
      // Slabs, with darker bands along the columns and across from one to the next
      float x = abs(p.x);
      float z = mod(p.z + 0.5 * uBay, uBay) - 0.5 * uBay;
      float along = abs(x - 3.5) - 0.2;
      float over = max(abs(z) - 0.2, x - 3.3);
      float edge = min(abs(along), max(abs(abs(z) - 0.2), x - 3.3));
      bool band = min(along, over) < 0.0;
      if (along < 0.0) o = blocks(vec2(p.z, x - 3.3), dx.zx, dy.zx, vec2(1.1, 0.4), 0.004, grain, 1.0);
      else if (band) o = blocks(vec2(p.x, z + 0.2), dx.xz, dy.xz, vec2(1.1, 0.4), 0.004, grain, 1.0);
      else o = blocks(p.zx + 0.4, dx.zx, dy.zx, vec2(1.3, 0.85), 0.005, grain, 1.0);
      if (along < 0.0 || !band) o.lean = o.lean.yx;
      float line_ = (1.0 - smoothstep(0.004, 0.008 + grain, edge)) * min(1.0, 0.012 / (0.008 + grain));
      float r = stains(p.xz + 3.0);
      shade = 0.36 * o.light * (1.0 - 0.7 * line_) * (0.55 + 0.9 * r) * (band ? 0.5 : 1.0);
      // Feet polish what stands out, and most of all down the middle.
      float worn = 0.65 + 0.35 * smoothstep(3.2, 0.5, x + 1.5 * (r - 0.5));
      gloss = smoothstep(0.12, 0.5, o.high) * (0.6 + 0.4 * o.mark) * (1.0 - line_) * worn * (0.6 + 0.6 * r);
      n.xz += 0.35 * o.lean;
      n = normalize(n);
      // The mirror image sees less of the roughness.
      smooth_ = normalize(vec3(0.02 * o.lean.x, 1.0, 0.02 * o.lean.y));
    }
    vec3 light = vec3(0.0); // none on what faces away from the sun
    if (min(dot(n, -s), dot(smooth_, -s)) > 0.0)
      light = sunOn(p + smooth_ * 0.01, s, 0.5 * grain / max(0.15, abs(dot(smooth_, rd)))) * smoothstep(0.0, 0.12, dot(smooth_, -s));
    // Even the darkest glass lets a little white through.
    light = sun * mix(light, vec3(dot(light, vec3(0.3, 0.55, 0.15))), 0.07) * max(0.0, dot(n, -s));

    // Everything from here on is faint next to the glass. The picture is exposed
    // for the colours of the window, so what the sun does not reach goes nearly
    // black.
    vec3 fill = vec3(0.0);
    // What comes back from the bright patch on the floor
    float fall = MIDDLE / -s.y;
    vec3 patch_ = middle + s * fall;
    patch_.x = clamp(patch_.x, -A - 2.0, A + 2.0);
    vec3 to = patch_ - p;
    float far2 = dot(to, to);
    // The whole end with the window is in the dark, vault and arches too, because
    // all light goes away from it. It gets lighter towards where the sun lands.
    // Stone beside the beam gets some from the columns that stand in it.
    vec3 path = patch_ - middle;
    float beside_ = length(p - middle - path * clamp(dot(p - middle, path) / dot(path, path), 0.0, 1.0));
    float depth = clamp(min(1.05 * patch_.z, 0.72 * uLength), 6.0, 40.0);
    float reach = mix(0.07, 1.0, pow(smoothstep(-0.5, depth, p.z), 1.4))
      * mix(0.3, 1.0, exp(-max(0.0, beside_ - 4.0) / 6.0));
    vec3 warm = mean * vec3(1.0, 0.86, 0.68);
    fill += sun * warm * 6.0 * max(0.0, dot(n, to) / sqrt(far2) * 0.88 + 0.12) / (far2 + 14.0);
    // and from the sky, through the glass
    to = middle - p;
    far2 = dot(to, to);
    fill += mean * 30.0 * max(0.0, dot(n, to) / sqrt(far2) * 0.96 + 0.04) * (p.z + 1.0) / sqrt(far2) / (far2 + 20.0);
    // A little cold daylight from windows high up that are out of sight
    fill += vec3(0.004, 0.006, 0.009) * (0.45 + 0.4 * n.y + 0.35 * abs(n.x)) * (0.5 + 0.06 * p.y);
    // Corners get less of it.
    float open = 1.0;
    if (stone || end_) open = clamp(0.25 + 0.75 * map(p + n * 0.5) / 0.5, 0.0, 1.0);
    else open = clamp(map(p + vec3(0, 0.05, 0)) / 0.9, 0.15, 1.0);
    vec3 albedo = shade * mix(vec3(1.0, 0.93, 0.83), vec3(1.0, 0.96, 0.9), stone || end_ ? 1.0 - uWear : 0.0);
    col += bare * albedo * ((light + 1.25 * fill * reach) * mix(open, 1.0, 0.25) + near);

    if (gloss > 0.0) {
      // Worn smooth by feet, so the window shows in it.
      vec3 r = reflect(rd, smooth_);
      float k = -p.z / r.z;
      float facing = pow(1.0 - max(0.0, -rd.y), 5.0);
      // Rough stone smears it up and down more than sideways.
      col += soft((p + r * k).xy, vec2(0.05 + 0.006 * k, 0.12 + 0.022 * k), 0.0)
        * gloss * (0.03 + 0.6 * facing) * 4.0;
    }
  }

  float dust = uDust;
  col *= exp(-0.012 * dust * t);
  col += (0.002 + 0.0042 * dust) * sun * beams(ro, rd, t, s, pixel);
  // The air near the window glows.
  float b = dot(middle - ro, rd);
  float h = sqrt(max(0.5, dot(middle - ro, middle - ro) - b * b));
  col += mean * dust * 0.06 * (atan((t - b) / h) + atan(b / h)) / h;

  col += sun * motes(ro, ray, t, s, cone);

  vec2 view = (pixel - 0.5 * uResolution) / uResolution.y;
  float edge = length(view * vec2(0.62, 0.8));
  col *= 1.0 - 0.5 * smoothstep(0.25, 0.95, edge);
  return film(col);
}
`
  .replaceAll("STEPS", "8")
  .replaceAll("EVERY", EVERY.toFixed(1))
  .replaceAll("SHEETS", "11");

const DEGREE = Math.PI / 180;
const degrees = (v: number) => `${Math.round(v / DEGREE)}°`;
const percent = (v: number) => `${Math.round(v * 100)}%`;
const SHAPES = ["rose", "arch", "trio", "slits", "cross", "scatter"];
const COLOURS = ["cobalt", "honey", "lagoon", "garnet", "opal", "rainbow"];

const WINDOW_SET = "window";
const HALL = "hall";

const controls: Control[] = [
  {
    name: "shape",
    set: WINDOW_SET,
    uniform: "uShape",
    min: 0,
    max: 5,
    step: 1,
    format: (v) => SHAPES[v],
    preview: "picture",
  },
  {
    // Petals of the rose, and pieces of glass in the others
    name: "divisions",
    set: WINDOW_SET,
    uniform: "uDivisions",
    min: 4,
    max: 16,
    step: 1,
    format: String,
  },
  {
    name: "colour",
    set: WINDOW_SET,
    uniform: "uColour",
    min: 0,
    max: 5,
    step: 1,
    format: (v) => COLOURS[v],
    preview: "picture",
  },
  {
    name: "length",
    set: HALL,
    uniform: "uLength",
    min: 14,
    max: 34,
    step: 0.5,
    minor: 0.5,
    major: 5,
    format: (v) => `${v.toFixed(1)} m`,
  },
  {
    // From one column to the next
    name: "spacing",
    set: HALL,
    uniform: "uBay",
    min: 4,
    max: 7.5,
    step: 0.05,
    minor: 0.1,
    major: 0.5,
    format: (v) => `${v.toFixed(2)} m`,
  },
  {
    // From freshly cut stone to stains, soot and damp. The floor is always old.
    name: "wear",
    set: HALL,
    uniform: "uWear",
    min: 0,
    max: 1,
    step: 0.01,
    minor: 0.05,
    major: 0.5,
    format: percent,
  },
  {
    name: "altitude",
    uniform: "uHeight",
    min: 16 * DEGREE,
    max: 56 * DEGREE,
    step: 0.5 * DEGREE,
    minor: DEGREE,
    major: 10 * DEGREE,
    format: degrees,
  },
  {
    name: "direction",
    uniform: "uSide",
    min: -40 * DEGREE,
    max: 40 * DEGREE,
    step: 0.5 * DEGREE,
    minor: 2 * DEGREE,
    major: 10 * DEGREE,
    format: degrees,
  },
  {
    name: "dust",
    uniform: "uDust",
    min: 0.2,
    max: 2,
    step: 0.01,
    minor: 0.1,
    major: 0.5,
    format: percent,
  },
];

export const nave: Shader = {
  id: "nave",
  name: "Nave",
  alt: "Coloured light falling through a stained-glass window into a dark stone hall",
  loopSeconds: 60,
  startTime: 3,
  fragment: FRAGMENT,
  lookups: {
    uWindow: WINDOW,
    uStone: STONE,
    uStart: { fragment: START, every: EVERY },
    uStones: { fragment: STONES, every: 1 },
  },
  polished: true,
  variation: (seed) => {
    const { between, whole } = dice(seed);
    const look: Record<string, number> = {
      uShape: [0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 5, 5][whole(0, 12)],
      uDivisions: whole(6, 14),
      uColour: whole(0, 5),
      uSeed: seed,
      uHeight: between(24, 42) * DEGREE,
      uSide: (between(0, 1) < 0.5 ? -1 : 1) * between(4, 26) * DEGREE,
      uDust: between(0.7, 1.3),
      uLength: between(16.5, 26),
      uBay: between(5, 7.5),
      uX: between(-2.6, 2.6),
      uEye: between(1.2, 2.4),
      uWear: between(0, 0.4),
    };
    // Where the light would shine into the camera, the hall is longer.
    look.uLength = Math.max(look.uLength, 10.5 / Math.tan(look.uHeight));
    if (!seed) {
      Object.assign(look, {
        uShape: 1,
        uDivisions: 11,
        uColour: 5,
        uSeed: 222,
        uHeight: 27 * DEGREE,
        uSide: 24 * DEGREE,
        uDust: 0.95,
        uLength: 17.5,
        uBay: 5.3,
        uX: -2.1,
        uEye: 1.7,
        uWear: 0.15,
      });
    }
    for (const c of controls) look[c.uniform] = settle(look[c.uniform], c);
    return look;
  },
  controls,
};
