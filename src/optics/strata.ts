import { settle } from "../hardware/turn";
import { dice, outline, type Control, type Shader } from "./shader";

// The plates are stacked along z around the origin. Every one is a regular polygon
// with bevelled edges, turned a little further than the one below it. A ray is
// followed from plate to plate, and what it meets last is a studio with lamps, all
// so far away that only its direction counts.
const FRAGMENT = `
precision highp float;

uniform vec2 uResolution;
uniform float uPhase;
uniform float uSides;
uniform float uPlates;
uniform float uTwist;
uniform float uBulge;
uniform float uSpread;
uniform float uIndex;
uniform float uLamp;
uniform float uColour;
uniform float uLength;
uniform float uStagger;
uniform float uScale;
uniform float uAngle;
uniform float uPitch;
uniform float uZoom;

const float TAU = 6.28318530718;
const float FOCAL = 5.0;
const float BLENDS = 5.0; // colours that are looked up between the three traced ones

struct Look { vec3 a; vec3 b; vec3 c; float glow; };

// Where a ray ended up: its direction, how much light it still carries, the light it
// collected on the way, and a number that tells apart the ways through the glass.
struct Way { vec3 d; float keep; vec3 light; float path; };

Look look;
float last; // number of the last plate
float pitch; // from one plate to the next
float thick; // half the thickness of one
float bevel;
float spin;
float slip; // how far each plate is moved sideways from the one before
float wide; // how far the sides are from the middle, so that all shapes look as large
vec2 turn; // from one plate to the next, as a cosine and a sine
vec2 side0; vec2 side1; vec2 side2; vec2 side3; vec2 side4; vec2 side5; vec2 side6; vec2 side7; // the ways they face
mat2 lampTurn;
mat3 toEye;

Look lookOf() {
  if (uColour < 0.5) return Look(vec3(0.20, 0.10, 1.0), vec3(1.0, 0.12, 0.62), vec3(0.10, 0.85, 1.0), 0.35); // dusk
  if (uColour < 1.5) return Look(vec3(0.05, 0.38, 1.0), vec3(0.10, 0.85, 0.90), vec3(1.0, 0.35, 0.60), 0.45); // ice
  if (uColour < 2.5) return Look(vec3(1.0, 0.10, 0.25), vec3(1.0, 0.45, 0.10), vec3(0.35, 0.20, 1.0), 0.40); // ember
  if (uColour < 3.5) return Look(vec3(0.02, 0.75, 0.38), vec3(0.32, 0.12, 1.0), vec3(1.0, 0.42, 0.75), 0.40); // aurora
  if (uColour < 4.5) return Look(vec3(0.55, 0.42, 1.0), vec3(0.95, 0.55, 0.95), vec3(0.45, 0.95, 0.95), 2.30); // lilac
  return Look(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.90, 0.80), vec3(0.95, 0.97, 1.0), 0.025); // clear
}

// How large plate i is. A ball is cut at the middle of each plate, and an hourglass
// is as wide as it gets at the first and the last one.
float sizeOf(float i) {
  float x = i - 0.5 * last;
  if (uBulge > 0.0) {
    x /= uPlates;
    return wide * mix(1.0, sqrt(1.0 - 4.0 * x * x), uBulge);
  }
  x /= max(last, 1.0);
  return wide * mix(1.0, 0.42 + 2.32 * x * x, -uBulge);
}

vec2 turned(vec2 v, vec2 by) {
  return vec2(by.x * v.x - by.y * v.y, by.y * v.x + by.x * v.y);
}

// One side and the bevel on it, for a ray inside that goes up. far and n are the
// nearest way out.
void leaveBy(vec2 side, vec3 p, vec3 d, float size, inout float far, inout vec3 n) {
  float h = size - dot(side, p.xy);
  float v = dot(side, d.xy);
  if (v > 0.0 && h < far * v) {
    far = h / v;
    n = vec3(side, 0.0);
  }
  v += d.z;
  h += thick - bevel - p.z;
  if (v > 0.0 && h < far * v) {
    far = h / v;
    n = vec3(side, 1.0);
  }
}

// The same with both bevels for a ray outside. near is where it is past all that
// face it, and far where it is past the first that doesn't.
void enterBy(vec2 side, vec3 p, vec3 d, float size, inout float near, inout float far, inout vec3 n) {
  float h = size - dot(side, p.xy);
  float v = dot(side, d.xy);
  float q = h / v;
  if (v > 0.0) far = min(far, q);
  else if (q > near) {
    near = q;
    n = vec3(side, 0.0);
  }
  h += thick - bevel;
  q = (h - p.z) / (v + d.z);
  if (v + d.z > 0.0) far = min(far, q);
  else if (q > near) {
    near = q;
    n = vec3(side, 1.0);
  }
  q = (h + p.z) / (v - d.z);
  if (v - d.z > 0.0) far = min(far, q);
  else if (q > near) {
    near = q;
    n = vec3(side, -1.0);
  }
}

// A lamp on a wall one unit away. x is its light, and y the haze around it.
vec2 lamp(vec2 p, vec2 size, float soft) {
  vec2 q = clamp((size - abs(p)) / soft * 0.5 + 0.5, 0.0, 1.0);
  q *= q * (3.0 - 2.0 * q);
  return vec2(q.x * q.y, 1.0 / (1.0 + 16.0 * dot(p, p)));
}

// The wall behind the glass, with a pool of light. The larger fall, the smaller it is.
vec3 backdrop(vec3 d, float fall) {
  vec2 v = d.xy - vec2(0.03, 0.02);
  vec3 c = mix(look.b, look.a, smoothstep(-0.25, 0.25, d.y + 0.5 * d.x));
  return look.glow * c * (0.02 + 0.5 * exp(-fall * dot(v, v))) + 0.0025;
}

// The coloured lamps stand just outside the picture, where the glass bends the light
// from. The two behind the camera only show as reflections.
vec3 studio(vec3 d, float soft) {
  vec3 col = backdrop(d, 3.0);
  vec2 p = lampTurn * d.xy / max(abs(d.z), 0.05);
  if (d.z < 0.0) {
    return col + (0.25 + 0.75 * look.c) * 2.6 * lamp(p - vec2(0.85, 0.95), vec2(0.6), soft).x
      + (0.35 + 0.65 * look.b) * 3.0 * lamp(p - vec2(-1.7, 0.4), vec2(0.25, 1.6), soft).x;
  }
  vec2 l = lamp(p - vec2(0.64, 0.15), vec2(0.14, 0.65), soft);
  col += (0.10 + 0.90 * look.c) * (2.6 * l.x + 0.10 * l.y);
  l = lamp(p - vec2(-0.76, -0.10), vec2(0.26, 0.62), soft);
  col += (0.05 + 0.95 * look.a) * (2.6 * l.x + 0.12 * l.y);
  l = lamp(p - vec2(0.05, 0.86), vec2(0.90, 0.17), soft);
  col += (0.08 + 0.92 * look.b) * (2.6 * l.x + 0.10 * l.y);
  l = lamp(p - vec2(0.12, -1.25), vec2(0.96, 0.16), soft);
  return col + vec3(1.0, 0.93, 0.86) * (2.2 * l.x + 0.05 * l.y);
}

// How much a face mirrors. c is the cosine of the angle outside the glass.
float mirror(float c, float index) {
  float r = (index - 1.0) / (index + 1.0);
  r *= r;
  c = 1.0 - c;
  float c2 = c * c;
  return r + (1.0 - r) * c2 * c2 * c;
}

// Follows one colour. False when it never meets the glass.
bool follow(vec3 p, vec3 d, float index, out Way way) {
  way = Way(d, 1.0, vec3(0.0), 0.0);
  // Skip to the cylinder around the whole stack.
  // It leans with the plates, so this is worked out as if they stood straight.
  vec2 lean = vec2(slip / pitch, 0.0);
  vec2 o2 = p.xy - lean * p.z;
  vec2 d2 = d.xy - lean * d.z;
  float a = max(dot(d2, d2), 1e-6);
  float b = dot(o2, d2);
  float reach = wide / cos(0.5 * TAU / uSides) + 0.5 * abs(slip) + 0.01;
  float q = b * b - a * (dot(o2, o2) - reach * reach);
  if (q < 0.0) return false;
  q = sqrt(q);
  float s = d.z > 0.0 ? 1.0 : -1.0;
  float end = 0.5 * last * pitch + thick + 0.001;
  float near = max((-b - q) / a, (-end - s * p.z) / abs(d.z));
  if (near > min((q - b) / a, (end - s * p.z) / abs(d.z))) return false;
  p += near * d;

  // From here on all is as seen from the plate, and mirrored so that the ray goes up.
  float i = clamp(floor(p.z / pitch + 0.5 * last + 0.5), 0.0, last);
  float t = spin + uTwist * (i / max(last, 1.0) - 0.5);
  vec2 facing = vec2(cos(t), sin(t));
  vec2 back = vec2(facing.x, -facing.y);
  p.x -= (i - 0.5 * last) * slip;
  p = vec3(turned(p.xy, back), s * (p.z - (i - 0.5 * last) * pitch));
  d = vec3(turned(d.xy, back), abs(d.z));
  float size = sizeOf(i);
  bool inside = false;
  float bounces = 0.0;
  float glass = 0.0;
  // Enough to pass by every plate there is and still go through a few.
  for (int k = 0; k < 44; k++) {
    float far = thick - p.z;
    vec3 n = vec3(0, 0, 1);
    bool on = false; // to the next plate
    float across = 0.0; // what gets into it, when both faces are flat
    vec3 within = d;
    if (inside) {
      far /= max(d.z, 1e-5);
      leaveBy(side0, p, d, size, far, n);
      leaveBy(side1, p, d, size, far, n);
      leaveBy(side2, p, d, size, far, n);
      if (uSides > 3.5) {
        leaveBy(side3, p, d, size, far, n);
        if (uSides > 4.5) leaveBy(side4, p, d, size, far, n);
        if (uSides > 5.5) leaveBy(side5, p, d, size, far, n);
        if (uSides > 6.5) leaveBy(side6, p, d, size, far, n);
        if (uSides > 7.5) leaveBy(side7, p, d, size, far, n);
      }
      far = max(far, 0.0);
      p += far * d;
      glass += far;
      bounces += 1.0;
    } else {
      far /= max(d.z, 1e-5);
      near = (-thick - p.z) / max(d.z, 1e-5);
      n = vec3(0, 0, -1);
      enterBy(side0, p, d, size, near, far, n);
      enterBy(side1, p, d, size, near, far, n);
      enterBy(side2, p, d, size, near, far, n);
      if (uSides > 3.5) {
        enterBy(side3, p, d, size, near, far, n);
        if (uSides > 4.5) enterBy(side4, p, d, size, near, far, n);
        if (uSides > 5.5) enterBy(side5, p, d, size, near, far, n);
        if (uSides > 6.5) enterBy(side6, p, d, size, near, far, n);
        if (uSides > 7.5) enterBy(side7, p, d, size, near, far, n);
      }
      on = near >= far || near < 0.0;
      if (!on) p += near * d;
    }
    if (!on) {
      bool flat_ = n.x == 0.0 && n.y == 0.0;
      way.path = fract(way.path * 1.618 + dot(n, vec3(0.137, 0.291, 0.411)) + 0.173 * i);
      if (n.z != 0.0 && !flat_) n *= 0.70710678;
      float c = dot(d, n);
      vec3 mirrored = d - 2.0 * c * n;
      float ratio = inside ? index : 1.0 / index;
      float o = 1.0 - ratio * ratio * (1.0 - c * c);
      if (o < 0.0) d = mirrored;
      else {
        o = sqrt(o);
        float r = mirror(inside ? o : -c, index);
        // Weak reflections from deep inside are left out.
        float seen = way.keep * r - (bounces > 0.0 ? 0.05 : 0.0);
        if (seen > 0.0) way.light += seen * studio(toEye * vec3(turned(mirrored.xy, facing), s * mirrored.z), 0.09 + 0.05 * bounces);
        way.keep *= 1.0 - r;
        d = ratio * d + ((inside ? o : -o) - ratio * c) * n;
        // Plates are convex, so what leaves one never comes back to it.
        on = inside;
        if (inside && flat_) across = 1.0 - r;
        inside = !inside;
      }
      if (d.z < 0.0) {
        s = -s;
        p.z = -p.z;
        d.z = -d.z;
      }
      if (way.keep < 0.08 || bounces > 4.5) break;
    }
    if (on) {
      i += s;
      if (i < 0.0 || i > last) break;
      vec2 by = vec2(turn.x, -s * turn.y);
      p = vec3(turned(p.xy - s * slip * vec2(facing.x, -facing.y), by), p.z - pitch);
      d.xy = turned(d.xy, by);
      facing = turned(facing, vec2(turn.x, s * turn.y));
      size = sizeOf(i);
      if (across > 0.0) {
        // Most light goes straight on into the next plate, in its old direction.
        vec2 to = p.xy - (thick + p.z) / max(d.z, 1e-5) * d.xy;
        float most = max(max(dot(to, side0), dot(to, side1)), dot(to, side2));
        // With fewer than eight, the last ones repeat the first.
        if (uSides > 3.5) most = max(most, max(max(dot(to, side3), dot(to, side4)), max(dot(to, side5), max(dot(to, side6), dot(to, side7)))));
        if (most < size - bevel) {
          p = vec3(to, -thick);
          d = vec3(turned(within.xy, by), within.z);
          way.keep *= across;
          way.path = fract(way.path + 0.739);
          inside = true;
        }
      }
    }
  }
  way.d = toEye * vec3(turned(d.xy, facing), s * d.z);
  way.keep *= exp(-0.10 * glass);
  return bounces > 0.0;
}

// How the eye sees a colour from red, x = 0, to violet, x = 1
vec3 spectrum(float x) {
  vec3 c = max(1.0 - abs(4.0 * x - vec3(0.75, 2.0, 3.25)) / 1.25, 0.0);
  c.r += 0.18 * smoothstep(0.8, 1.0, x);
  return c;
}

// The colour at a place in the picture, in pixels
vec3 picture(vec2 p) {
  bool tall = uResolution.y > uResolution.x;
  float pixel = 2.0 / min(uResolution.x, uResolution.y);
  vec2 screen = (p - 0.5 * uResolution) * pixel;
  // Upright pictures show the same one on its side.
  if (tall) screen = vec2(screen.y, -screen.x);

  look = lookOf();
  last = uPlates - 1.0;
  pitch = uLength / uPlates;
  thick = 0.47 * pitch;
  bevel = min(0.035, 0.35 * thick);
  spin = uPhase / uSides;
  wide = uScale * (1.1 - 0.75 / uSides);
  slip = uStagger / max(last, 1.0);
  float t = uTwist / max(last, 1.0);
  turn = vec2(cos(t), sin(t));
  t = TAU / uSides;
  side0 = vec2(1, 0);
  side1 = vec2(cos(t), sin(t));
  side2 = vec2(cos(2.0 * t), sin(2.0 * t));
  side3 = vec2(cos(3.0 * t), sin(3.0 * t));
  side4 = vec2(cos(4.0 * t), sin(4.0 * t));
  side5 = vec2(cos(5.0 * t), sin(5.0 * t));
  side6 = vec2(cos(6.0 * t), sin(6.0 * t));
  side7 = vec2(cos(7.0 * t), sin(7.0 * t));
  lampTurn = mat2(cos(uLamp), sin(uLamp), -sin(uLamp), cos(uLamp));
  vec3 axis = vec3(sin(uAngle) * cos(uPitch), cos(uAngle) * cos(uPitch), -sin(uPitch));
  vec3 level = vec3(cos(uAngle), -sin(uAngle), 0.0);
  toEye = mat3(level, cross(axis, level), axis);
  vec3 eye = vec3(0, 0, -9) * toEye;

  // Red and blue take their own ways. If these go through the same faces, so do all
  // the colours between them. Only if not, green needs a way too.
  // A short stack is seen from closer, or it would be lost in the picture, and a
  // long one from further away.
  float zoom = uZoom * mix(0.75, 1.0, smoothstep(1.0, 3.0, uLength)) * (1.0 + 0.5 * smoothstep(5.0, 15.0, uLength));
  vec3 d = normalize(vec3(screen * zoom, FOCAL)) * toEye;
  Way red; Way green; Way blue;
  bvec3 hit;
  hit.x = follow(eye, d, uIndex - 0.5 * uSpread, red);
  hit.z = follow(eye, d, uIndex + 0.5 * uSpread, blue);
  bool one = red.path == blue.path;
  if (one) {
    hit.y = hit.x;
    green = Way(0.5 * (red.d + blue.d), 0.5 * (red.keep + blue.keep), 0.5 * (red.light + blue.light), red.path);
  } else hit.y = follow(eye, d, uIndex, green);

  vec3 behind = backdrop(normalize(vec3(1.7 * screen, FOCAL)), 16.0);
  vec3 col = behind;
  if (any(hit)) {
    bool warm = red.path == green.path;
    bool cold = green.path == blue.path;
    float soft = 0.09 + 0.8 / BLENDS * ((warm ? distance(red.d, green.d) : 0.0) + (cold ? distance(green.d, blue.d) : 0.0));
    vec4 r = vec4(red.d, red.keep);
    vec4 g = vec4(green.d, green.keep);
    vec4 b = vec4(blue.d, blue.keep);
    vec3 sum = vec3(0.0);
    vec3 whole = vec3(0.0);
    for (float n = 0.5; n < BLENDS; n++) {
      float x = n / BLENDS;
      vec3 m = spectrum(x);
      whole += m;
      float t = 2.0 * x - 1.0;
      // A colour lies between green and the nearer end. If these two part ways, it
      // goes with one of them, and green's side continues what the other half does.
      vec4 v;
      if (t < 0.0) v = warm ? mix(g, r, -t) : t < -0.5 ? r : cold ? mix(g, b, t) : g;
      else v = cold ? mix(g, b, t) : t > 0.5 ? b : warm ? mix(g, r, -t) : g;
      if (v.w > 0.0) sum += m * v.w * studio(normalize(v.xyz), soft);
    }
    vec3 cover = vec3(hit);
    col = mix(behind, vec3(red.light.r, green.light.g, blue.light.b) + sum / whole, cover);
  }

  float peak = max(col.r, max(col.g, col.b)) + 1e-4;
  col = mix(1.0 - exp(-1.5 * col), col * (1.0 - exp(-1.5 * peak)) / peak, 0.4);
  return pow(col, vec3(1.0 / 2.2));
}
`;

const DEGREE = Math.PI / 180;
const degrees = (v: number) => `${Math.round(v / DEGREE)}°`;
const percent = (v: number) => `${Math.round(v * 100)}%`;
const COLOURS = ["dusk", "ice", "ember", "aurora", "lilac", "clear"];

const SHAPE = "shape";
const PLACE = "size & position";
const GLASS = "glass";

const controls: Control[] = [
  {
    name: "sides",
    set: SHAPE,
    uniform: "uSides",
    min: 3,
    max: 8,
    step: 1,
    format: String,
    // A plate from above, with its bevel
    preview: (n) =>
      outline(Array(n).fill(46)) + outline(Array(n).fill(n < 5 ? 26 : 32)),
  },
  {
    name: "plates",
    set: SHAPE,
    uniform: "uPlates",
    min: 2,
    max: 30,
    step: 1,
    format: String,
  },
  {
    // Of the last plate against the first
    name: "twist",
    set: SHAPE,
    uniform: "uTwist",
    min: -180 * DEGREE,
    max: 180 * DEGREE,
    step: DEGREE,
    minor: 10 * DEGREE,
    major: 90 * DEGREE,
    format: degrees,
  },
  {
    // How far the last plate is moved sideways from the first
    name: "stagger",
    set: SHAPE,
    uniform: "uStagger",
    min: -4,
    max: 4,
    step: 0.05,
    minor: 0.2,
    major: 1,
    format: (v) => v.toFixed(2),
  },
  {
    // Of the plates. The bulge comes on top.
    name: "size",
    set: PLACE,
    uniform: "uScale",
    min: 0.4,
    max: 1.8,
    step: 0.01,
    minor: 0.05,
    major: 0.2,
    format: percent,
  },
  {
    // An hourglass below 0 and a ball above
    name: "bulge",
    set: PLACE,
    uniform: "uBulge",
    min: -1,
    max: 1,
    step: 0.01,
    minor: 0.05,
    major: 0.5,
    format: percent,
  },
  {
    name: "length",
    set: PLACE,
    uniform: "uLength",
    min: 1,
    max: 15,
    step: 0.05,
    log: true,
    format: (v) => v.toFixed(2),
  },
  {
    // Which way the stack points, clockwise from up
    name: "angle",
    set: PLACE,
    uniform: "uAngle",
    min: 0,
    max: 360 * DEGREE,
    step: DEGREE,
    minor: 10 * DEGREE,
    major: 90 * DEGREE,
    endless: true,
    format: degrees,
  },
  {
    // From the side at 0. Either way brings one end closer.
    name: "tilt",
    set: PLACE,
    uniform: "uPitch",
    min: -90 * DEGREE,
    max: 90 * DEGREE,
    step: DEGREE,
    minor: 5 * DEGREE,
    major: 30 * DEGREE,
    format: degrees,
  },
  {
    // Water is at 1.33, window glass at 1.52 and sapphire at 1.77.
    name: "refraction",
    set: GLASS,
    uniform: "uIndex",
    min: 1.1,
    max: 1.8,
    step: 0.01,
    minor: 0.02,
    major: 0.1,
    format: (v) => v.toFixed(2),
  },
  {
    name: "dispersion",
    set: GLASS,
    uniform: "uSpread",
    min: 0,
    max: 0.2,
    step: 0.002,
    format: (v) => percent(v * 5),
  },
  {
    name: "colour",
    set: GLASS,
    uniform: "uColour",
    min: 0,
    max: 5,
    step: 1,
    format: (v) => COLOURS[v],
    preview: "picture",
  },
];

export const strata: Shader = {
  id: "strata",
  name: "Strata",
  alt: "A twisted stack of clear glass plates that bends coloured light into rainbows",
  loopSeconds: 60,
  startTime: 3,
  fragment: FRAGMENT,
  polished: true,
  variation: (seed) => {
    if (!seed)
      return {
        uSides: 3,
        uPlates: 7,
        uTwist: 95 * DEGREE,
        uBulge: 0,
        uSpread: 0.08,
        uIndex: 1.46,
        uLamp: 70 * DEGREE,
        uColour: 0,
        uLength: 4.2,
        uStagger: 0,
        uScale: 1,
        uAngle: 308 * DEGREE,
        uPitch: 23 * DEGREE,
        uZoom: 1.05,
      };
    const { between, whole } = dice(seed);
    const sides = [3, 3, 3, 3, 3, 4, 4, 5, 6][whole(0, 8)];
    const side = between(0, 1) < 0.5 ? -1 : 1;
    const look: Record<string, number> = {
      uSides: sides,
      uPlates: between(0, 1) < 0.25 ? whole(13, 22) : whole(4, 12),
      uTwist: side * between(50, 170) * DEGREE,
      uBulge: between(-0.8, 0.5),
      uSpread: between(0.04, 0.12),
      uIndex: between(1.34, 1.6),
      uLamp: between(0, 360) * DEGREE,
      uColour: [0, 0, 1, 1, 2, 2, 3, 3, 4, 5][whole(0, 9)],
      uLength: between(2.4, 4.6),
      uAngle: between(0, 360) * DEGREE,
      uPitch: (between(0, 1) < 0.5 ? -1 : 1) * between(0.25, 0.75),
      uZoom: between(1.08, 1.45),
      uStagger: between(0, 1) < 0.4 ? between(-2.4, 2.4) : 0,
      uScale: between(0.85, 1.2),
    };
    for (const c of controls) look[c.uniform] = settle(look[c.uniform], c);
    return look;
  },
  controls,
};
