import { dice, outline, type Shader } from "./shader";

// Two mirrors fold the plane into one wedge. Each turn grows the entire
// pattern by one layer, so every motif takes the place of its neighbour.
const FRAGMENT = `
precision highp float;

uniform vec2 uResolution;
uniform float uPhase;
uniform float uMirrors;
uniform float uShape;
uniform float uGrowth;
uniform float uTilt;
uniform float uHue;
uniform float uHueStep;
uniform float uSoftness;
uniform float uCrossings;

const float PI = 3.14159265359;
const int LAYERS = 9;
// Past this distance from its centre, in its own size, a motif adds nothing.
const float REACH = 1.05;

// Saturated edges, with a pale centre where several threads meet. Pure green
// outshines every other hue on a screen, so it leans to mint. Takes the cosine
// of each channel's angle.
vec3 vivid(vec3 wave) {
  vec3 colour = 0.5 + 0.5 * wave;
  colour = 0.048 + 0.952 * colour * colour;
  float green = max(0.0, colour.g - max(colour.r, colour.b));
  return colour + green * vec3(0.06, -0.3, 0.42);
}

// The angle of each channel on the colour wheel, for a hue in turns.
vec3 channels(float h) {
  return 2.0 * PI * (h - vec3(0.0, 0.33, 0.67));
}

vec3 neon(float h) {
  return vivid(cos(channels(h)));
}

// Keep the finest lines visible when their width falls below a pixel.
float thread(float d, float pixel) {
  float width = max(pixel * 0.7, 0.0045);
  d = abs(d);
  // The glow and the wide halo share one exponential: glow = halo^4.
  float halo = exp(-d * 11.0);
  float glow = halo * halo;
  return 1.65 * exp(-d / width) * sqrt(0.0045 / width)
    + 0.31 * glow * glow + 0.045 * halo;
}

// Spread the light of selected threads into ribbons, leaving the fine
// outlines on the petals and beads untouched.
float ribbon(float d, float pixel, float softness) {
  float width = 0.012 + 0.048 * softness;
  float haze = exp(-d * d / (width * width)) * (0.018 / width);
  return mix(thread(d, pixel), haze, smoothstep(0.0, 0.9, softness));
}

float sparkle(vec2 p) {
  p = abs(p);
  return 2.3 * exp(-length(p) * 82.0) + 0.42 * exp(-min(p.x, p.y) * 180.0
    - max(p.x, p.y) * 18.0);
}

// Reshape the folded motif as a unit so the glints stay on the petals.
// All four outlines have the same radius along the local axes.
vec2 shape(vec2 p) {
  p = abs(p);
  if (uShape == 0.0) return p;
  float r = length(p);
  if (r == 0.0) return p;
  float major = max(p.x, p.y);
  float minor = min(p.x, p.y);
  float square = major;
  float diamond = major + minor;
  float star = diamond + 0.85 * minor * (2.0 - minor / major);
  float radius = mix(r, square, min(uShape, 1.0));
  radius = mix(radius, diamond, clamp(uShape - 1.0, 0.0, 1.0));
  radius = mix(radius, star, max(uShape - 2.0, 0.0));
  return p * (radius / r);
}

void main() {
  float pixel = 2.0 / min(uResolution.x, uResolution.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) * pixel;
  float r = length(p);
  float a = r > 0.0 ? atan(p.y, p.x) : 0.0;
  float wedge = PI / uMirrors;
  a = abs(mod(a + wedge, 2.0 * wedge) - wedge);
  p = r * vec2(cos(a), sin(a));

  float turn = uPhase / (2.0 * PI);
  // Rock each motif around its own centre without rotating the whole field.
  float tilt = uTilt + 0.14 * cos(uPhase);
  float c = cos(tilt);
  float s = sin(tilt);
  mat2 spin = mat2(c, s, -s, c);
  // With few mirrors the wedge is wide. Bring the motifs in until they still
  // meet at its edges, or the picture falls apart into islands.
  float centre = min(0.83, 0.415 / sin(wedge));
  // Zoomed in to match, or the whole figure would shrink.
  p *= pow(centre / 0.83, 0.4);
  pixel *= pow(centre / 0.83, 0.4);
  vec3 light = vec3(0.0);
  float sum = 0.0;
  float strongest = 0.0;
  // Zero keeps the natural additive light. Reserve extra glow for the top end.
  float boost = uCrossings * uCrossings * uCrossings;
  float gain = uCrossings + 0.6 * boost;
  // The scale of a layer, one power of the growth apart from the next.
  float zoom = pow(uGrowth, turn - 5.0);
  float quarter = pow(uGrowth, -0.25);
  float smallest = pow(uGrowth, -float(LAYERS));
  // The hoops and the petals shift from this hue by the same angle, one each
  // way, so one sine and cosine of that angle colours both.
  vec3 hue = channels(uHue + 0.81);
  vec3 hueCos = cos(hue);
  vec3 hueSin = sin(hue);
  for (int i = 0; i < LAYERS; i++) {
    // At the opening frame (a quarter turn), keep the original composition.
    // Recycle each layer where the squared fade reaches zero.
    float age = float(i) - 1.0 + turn;
    float recycled = step(float(LAYERS) - 1.25, age);
    float layer = age - 0.25 - recycled * float(LAYERS);
    float size = zoom * quarter * mix(1.0, smallest, recycled);
    float fade = sin(PI * (layer + 1.5) / float(LAYERS));
    vec2 q = shape(spin * (p / size - vec2(centre, 0.0)));
    vec3 bright = vec3(0.0);
    float width = pixel / size;
    // Motifs of only a few pixels would flicker as they grow, so they fade in.
    float clear = 1.0 - smoothstep(0.015, 0.055, width);
    if (clear > 0.0 && dot(q, q) < REACH * REACH) {
      float hoop = length(q - vec2(0.14, 0.0)) - 0.38;
      float petal = length(q + vec2(0.0, 0.17)) - 0.32;
      float bead = length(q - vec2(0.0, 0.36)) - 0.075;
      float shift = 0.56 * PI * cos(2.0 * PI * layer * uHueStep
        + 2.8 * q.x - 2.1 * q.y);
      float gleam = 0.75 + 0.25 * cos(12.0 * q.x + uPhase + layer);
      // Vary the focus along each hoop so its edges emerge from the haze.
      float soft = uSoftness * (0.72 + 0.28 * cos(10.0 * q.y + layer));
      float glint = 0.5 + 0.5 * cos(18.0 * q.x - uPhase + layer);
      glint *= glint;
      glint *= glint;
      glint *= glint;
      float outline = thread(petal, width);
      float ring = ribbon(hoop, width, soft);
      float dotLight = 0.75 * thread(bead, width);
      vec3 along = hueCos * cos(shift);
      vec3 across = hueSin * sin(shift);
      vec3 glass = vivid(along - across) * ring
        + vivid(along + across) * (outline + dotLight);
      glass += vec3(1.0, 0.9, 0.78) * glint * glint * uSoftness * outline;
      glass += sparkle(q - vec2(0.271, 0.0)) * vec3(1.0, 0.86, 0.66) * (1.0 + gain);
      float weight = gleam * fade * fade * clear;
      light += glass * weight;
      bright = vec3(ring, outline, dotLight) * weight;
    }

    // The finer threads zoom at the same rate, a quarter layer ahead.
    float envelope = sin(PI * (age + 1.0) / float(LAYERS));
    vec2 v = shape(spin * (p / zoom - vec2(centre, 0.0)));
    float trace = 0.0;
    clear = 1.0 - smoothstep(0.015, 0.055, pixel / zoom);
    if (clear > 0.0 && dot(v, v) < REACH * REACH) {
      float echo = length(v - vec2(0.1, 0.0)) - 0.42;
      trace = 0.39 * ribbon(echo, pixel / zoom, uSoftness) * envelope * envelope * clear;
      light += neon(uHue + 0.57 + 0.055 * sin(age)) * trace;
    }
    zoom *= uGrowth;

    // Ignore faint halos. Count each strand once, regardless of its colour.
    vec4 strands = max(vec4(bright, trace) - 0.04, 0.0);
    sum += dot(strands, vec4(1.0));
    strongest = max(strongest, max(max(strands.x, strands.y), max(strands.z, strands.w)));
  }

  // Tightly spaced layers pile up, so each of them gives less light.
  light *= min(1.1, pow((uGrowth - 1.0) / 0.9, 0.6));

  // Subtract the brightest strand so a single line never triggers the boost.
  float overlap = smoothstep(0.0, 0.5 - 0.1 * boost, sum - strongest);
  light += gain * overlap * (0.65 * light + vec3(0.48, 0.45, 0.41));

  vec3 sky = vec3(0.005, 0.008, 0.022)
    + 0.075 * neon(uHue + 0.62) * exp(-1.6 * r * r)
    + 0.048 * neon(uHue + 0.05) * exp(-3.0 * (r - 1.1) * (r - 1.1));
  // Measured to the corner, so a wide screen is filled to its sides.
  float corner = length(uResolution) / min(uResolution.x, uResolution.y);
  float vignette = 1.0 - 0.88 * smoothstep(0.4, 1.0, r / corner);
  // Dither the dark gradients without introducing animated noise.
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  vec3 colour = 1.0 - exp(-2.2 * (sky + light * vignette));
  gl_FragColor = vec4(colour + (grain - 0.5) / 255.0, 1.0);
}
`;

/** `shape` in the shader: how far out a point at distance 1 counts as, that many
 *  turns from an axis. */
function reach(shape: number, turns: number): number {
  const x = Math.abs(Math.cos(turns * 2 * Math.PI));
  const y = Math.abs(Math.sin(turns * 2 * Math.PI));
  const major = Math.max(x, y);
  const minor = Math.min(x, y);
  const diamond = major + minor;
  const star = diamond + 0.85 * minor * (2 - minor / major);
  const outlines = [1, major, diamond, star];
  const i = Math.min(Math.floor(shape), 2);
  return outlines[i] + (shape - i) * (outlines[i + 1] - outlines[i]);
}

export const kaleidoscope: Shader = {
  id: "kaleidoscope",
  name: "Kaleidoscope",
  alt: "Nested glowing neon hoops and threads, mirrored around the centre",
  loopSeconds: 12,
  startTime: 3,
  fragment: FRAGMENT,
  // The first mirror lies along the horizontal axis. An even number of them
  // puts one on the vertical axis too.
  symmetry: ({ uMirrors }) => ({ x: uMirrors % 2 === 0, y: true }),
  variation: (seed) => {
    if (seed === 0) {
      return {
        uMirrors: 6,
        uShape: 0,
        uGrowth: 1.9,
        uTilt: 0.4,
        uHue: 0,
        uHueStep: 0.21,
        uSoftness: 0.65,
        uCrossings: 0,
      };
    }
    const { between, whole } = dice(seed);
    const mirrors = whole(3, 10);
    return {
      uMirrors: mirrors,
      uShape: whole(0, 1) ? whole(0, 300) / 100 : 0,
      uGrowth: whole(150, 240) / 100,
      uTilt: between(0, Math.PI),
      uHue: between(0, 1),
      uHueStep: between(0.08, 0.45),
      uSoftness: whole(30, 90) / 100,
      // Few mirrors pile their threads up at the centre, which is bright enough.
      uCrossings: mirrors < 5 || whole(0, 2) ? 0 : whole(20, 70) / 100,
    };
  },
  controls: [
    {
      name: "mirrors",
      uniform: "uMirrors",
      min: 2,
      max: 12,
      step: 1,
      format: String,
      // A star with a point for each
      preview: (n) =>
        outline(Array.from({ length: 2 * n }, (_, i) => (i % 2 ? 18 : 46))),
    },
    {
      name: "shape",
      uniform: "uShape",
      min: 0,
      max: 3,
      step: 0.01,
      major: 1,
      format: (v) => ["circle", "square", "diamond", "star"][v] ?? v.toFixed(2),
      preview: (v) =>
        outline(Array.from({ length: 64 }, (_, i) => 44 / reach(v, i / 64))),
    },
    {
      // How much larger each layer is than the one inside it.
      name: "spacing",
      uniform: "uGrowth",
      min: 1.4,
      max: 2.6,
      step: 0.01,
      minor: 0.05,
      major: 0.2,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      // Endless: the figure looks the same after half a turn.
      name: "twist",
      uniform: "uTilt",
      min: 0,
      max: Math.PI,
      step: Math.PI / 180,
      minor: Math.PI / 36,
      major: Math.PI / 6,
      endless: true,
      format: (v) => `${Math.round((v / Math.PI) * 180)}°`,
    },
    {
      name: "hue",
      uniform: "uHue",
      min: 0,
      max: 1,
      step: 1 / 360,
      minor: 1 / 36,
      major: 1 / 12,
      endless: true,
      format: (v) => `${Math.round(v * 360)}°`,
    },
    {
      name: "softness",
      uniform: "uSoftness",
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      name: "crossings",
      uniform: "uCrossings",
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => `${Math.round(v * 100)}%`,
    },
  ],
};
