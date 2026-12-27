import { dice, type Shader } from "./shader";

const FRAGMENT = `
precision highp float;

uniform vec2 uResolution;
uniform float uPhase;
uniform float uTwist;
uniform float uBend;
uniform float uWidth;
uniform float uScale;
uniform float uThreads;
uniform float uHue;
uniform float uSheen;
uniform float uTilt;
uniform float uOffset;
uniform float uPitch;
uniform float uSpectrum;

const float TAU = 6.28318530718;

// An angle as its cosine and sine. Adding a second angle to one of these
// takes no further trigonometry.
vec2 spin(float angle) {
  return vec2(cos(angle), sin(angle));
}

vec2 add(vec2 a, vec2 b) {
  return vec2(a.x * b.x - a.y * b.y, a.y * b.x + a.x * b.y);
}

// Glass, not a screen: pure green leans to mint and pure blue to azure, so
// that any two hues can lie next to each other.
vec3 dye(float hue) {
  vec3 lag = TAU * vec3(0.0, 0.33, 0.67);
  vec2 h = spin(TAU * (hue + uHue));
  vec3 c = 0.5 + 0.5 * (h.x * cos(lag) + h.y * sin(lag));
  c = 0.038 + 0.962 * c * c * c;
  float green = max(0.0, c.g - max(c.r, c.b));
  float blue = max(0.0, c.b - max(c.r, c.g));
  return c + green * vec3(0.05, -0.28, 0.4) + blue * vec3(0.06, 0.17, 0.0);
}

// Where along a ribbon the second colour shows. None without a spectrum.
float accent(float x) {
  return smoothstep(0.35, 0.83, cos(x)) * min(1.0, 2.0 * uSpectrum);
}

float cube(float x) {
  return x * x * x;
}

// A moving reflection along a strand. The fibres themselves stay threaded
// through the same cross-section as the ribbon flexes. The caller knows the
// angle around that cross-section both as a number and as a spin.
vec3 silk(float x, float a, vec2 once, float pixel, float hue, float layer, float travel) {
  vec2 twice = add(once, once);
  vec2 thrice = add(twice, once);
  vec2 sway = add(thrice, spin(layer + x));
  float weave = a + 0.16 * sway.y;
  float q = weave * uThreads / TAU;
  float span = pixel * (1.0 + 0.48 * sway.x);
  float width = span * uThreads / TAU;
  float line = abs(fract(q + 0.5) - 0.5);
  float size = max(width * 0.58, 0.083);
  float thread = exp(-line * line / (size * size)) * 0.083 / size;
  thread = mix(thread, 0.15, smoothstep(0.36, 0.84, width));

  // When several fibres share a pixel, keep their combined light in
  // smaller bundles. Filter these too to avoid flicker at the folds.
  float groups = floor(sqrt(uThreads) * 2.9);
  float resolved = 1.0 - smoothstep(1.0, 3.0, span * groups);
  float bundle = cos(weave * groups) * resolved;
  float fibre = cos(weave * floor(uThreads * 0.38));
  fibre = mix(fibre, bundle, smoothstep(0.25, 0.75, width));
  fibre = 0.55 + 0.45 * fibre;
  if (uThreads > 200.0) {
    float fine = floor(uThreads / 6.0);
    float detail = smoothstep(200.0, 650.0, uThreads)
      * (1.0 - smoothstep(0.7, 2.5, span * fine));
    thread *= 1.0 + detail * 0.82 * cos(weave * fine + 1.8 * sin(weave * 13.0));
  }
  // A fixed weave coordinate follows the same strand along the ribbon.
  // Stagger the peaks so only part of each bundle lights up at a time.
  float wave = travel + 0.9 * sin(3.0 * weave) + 0.55 * bundle;
  float peak = 0.5 + 0.5 * cos(wave);
  float crest = cube(peak) * peak * peak;
  float trail = cube(0.5 + 0.5 * cos(wave + 0.95));
  float n = 0.5 + 0.5 * add(twice, spin(layer)).x;
  float dim = cube(cube(1.0 - n));
  float band = cube(n) * n * n + 0.28 * dim * dim;
  vec3 colour = dye(hue + uSpectrum * (0.068 * add(once, spin(layer)).x
    + 0.03 * add(thrice, thrice).y));
  float gold = accent(1.7 * x - layer + uOffset + 0.46 * once.y);
  if (gold > 0.0) colour = mix(colour, dye(0.103 + 0.024 * thrice.y), gold);
  thread *= (0.4 + 2.5 * fibre * fibre) * (0.21 + (0.75 + 1.4 * uSheen) * crest + 0.69 * trail);
  vec3 light = colour * (0.15 + 2.1 * thread) * (0.17 + band + 0.47 * trail);
  // At 0 the fibres are matte, and at 1 the wave turns them white-hot.
  light += 1.7 * uSheen * uSheen * (colour + 0.54) * (0.11 + 1.35 * thread)
    * (0.36 + band) * crest * crest;
  return light;
}

// A small independent drift keeps the grains suspended within each cell.
float dust(vec2 uv, float size, float pixel) {
  vec2 id = floor(uv);
  vec3 q = fract(id.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  vec3 h = fract((q.xxy + q.yzz) * q.zyx);
  vec2 v = fract(uv) - 0.5 - 0.56 * (h.xy - 0.5);
  float width = max(pixel * 0.72, size);
  // Most of a cell is too far from its grain to catch any of its light,
  // wherever within 0.156 the grain has drifted to.
  float reach = max(3.8 * width, 0.22) + 0.156;
  if (dot(v, v) > reach * reach) return 0.0;
  v += 0.11 * sin(uPhase + TAU * h.yz);
  float d = dot(v, v);
  float shine = 0.54 + 0.46 * cos(uPhase + 31.0 * h.x);
  return shine * h.z * cube(h.z) * (size / width * exp(-d / (width * width))
    + 0.044 * exp(-d * 155.0));
}

vec3 ribbon(vec2 p, vec2 dx, float pixel, float layer, vec2 screen) {
  float x = p.x;
  float flow = uPhase + layer;
  float travel = 5.5 * x - uPhase + 2.6 * layer;
  float pulse = 0.5 + 0.5 * cos(travel);
  pulse *= pulse;
  float rest = x * uTwist + uOffset + 1.18 * layer;
  float turn = rest + 0.16 * sin(flow + x * 1.4);
  float sweep = uPitch * x + uOffset + layer * 1.6;
  vec2 restFold = spin(3.7 * x - layer);
  vec2 fold = add(restFold, spin(0.14 * cos(flow)));
  float centre = uBend * (0.7 * sin(sweep) + 0.28 * fold.x)
    + 0.036 * cos(x * 2.7 + flow);
  // Project an elliptical bundle. Viewed edge-on it narrows to a waist,
  // but keeps enough thickness to see the threads pass over one another.
  vec2 facing = spin(turn);
  vec2 axes = vec2(facing.x, 0.19 * facing.y);
  float size = length(axes);
  float scale = uWidth * (1.0 - 0.26 * layer);
  float radius = size * scale;
  float y = p.y - centre;
  float edge = abs(y) - radius;
  float hue = 0.54 + uSpectrum * (0.12 * sin(x * 2.2 + layer + uOffset)
    + 0.09 * add(facing, spin(0.33 * sin(flow))).x + 0.19 * layer);
  vec3 tint = mix(dye(hue), dye(0.103), accent(1.7 * x - layer + uOffset));
  float glow = exp(-abs(edge) * 9.0);
  vec3 light = tint * (0.063 * glow
    + 0.059 * exp(-abs(y) * 2.4));
  // Project one pixel onto the local edge normal. Steep folds need
  // a wider filter than horizontal ones, especially on a small canvas.
  float bend = uBend * (0.7 * uPitch * cos(sweep) - 1.036 * fold.y)
    - 0.0972 * sin(x * 2.7 + flow);
  float twist = uTwist + 0.224 * cos(flow + x * 1.4);
  float dr = (0.19 * 0.19 - 1.0) * scale * twist * facing.x * facing.y / size;
  float v = clamp(y / radius, -1.0, 1.0);
  vec2 normal = vec2(0, 1) - (bend + v * dr) * dx;
  float blur = pixel * max(1.0, length(normal)) + layer * 0.002;
  if (edge < blur) {
    // Solve y = a cos(t) + b sin(t) for the front and back of the bundle.
    float angle = atan(axes.y, axes.x);
    float delta = acos(v);
    float depth = sqrt(max(0.0, 1.0 - v * v));
    float slope = radius * depth;
    float tangent = bend + dr * v + 0.19 * twist * slope / dot(axes, axes);
    float footprint = (pixel * max(1.0, length(vec2(0, 1) - tangent * dx))
      + layer * 0.002) / max(pixel, slope);
    vec3 front = silk(x, angle + delta, add(axes / size, vec2(v, depth)),
      footprint, hue, layer, travel);
    vec3 back = silk(x, angle - delta, add(axes / size, vec2(v, -depth)),
      footprint * 2.5, hue, layer, travel);
    float fresnel = 0.42 + 0.15 / (slope + 0.066);
    light += fresnel * (front + 0.27 * back) * (1.0 - smoothstep(-blur, blur, edge));
  }
  light += tint * (0.28 + 1.15 * pulse) * (0.46 * exp(-abs(edge) / blur)
    + 0.064 * exp(-abs(edge) * 77.0));
  // Let the wave illuminate dust beyond the silhouette as well as over
  // the bright threads. Outside that pool the particles disappear.
  float spill = pulse * (edge > 0.0 ? glow : 1.0);
  light += (tint + 0.35) * spill * 0.034;
  // The white glint sets the intensity, but each ribbon dyes its own dust.
  float lit = length(light) * 3.0 + spill * 3.4 - 0.03;
  if (lit <= 0.0) return light;
  // Measure local displacement from the resting fold. Dust follows a
  // fraction of that motion along the normal, independently at crossings.
  float restRadius = length(vec2(cos(rest), 0.19 * sin(rest))) * scale;
  float restCentre = uBend * (0.7 * sin(sweep) + 0.28 * restFold.x);
  float lift = centre - restCentre + v * (radius - restRadius);
  vec2 drift = uScale * lift * normal / (1.0 + dot(normal, normal));
  vec2 field = screen + layer * 5.7;
  float px = pixel * uScale;
  float specks = dust((field - drift) * 37.0, 0.032, px * 37.0)
    + 0.8 * dust((field - 0.7 * drift) * 23.0, 0.034, px * 23.0)
    + 0.32 * dust((field - 0.4 * drift) * 11.0, 0.037, px * 11.0);
  return light + specks * tint * lit;
}

void main() {
  float pixel = 2.0 / min(uResolution.x, uResolution.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) * pixel;
  float tilt = uTilt;
  if (uResolution.y > uResolution.x) tilt += 0.25 * TAU;
  float c = cos(tilt);
  float s = sin(tilt);
  p = mat2(c, -s, s, c) * p;
  vec2 screen = p;
  p /= uScale;
  pixel /= uScale;
  float arc = 1.45 * p.x + uOffset;
  vec2 dx = vec2(1.0 + 0.783 * p.y * cos(arc), 0.54 * sin(arc) + 0.5 * p.y);
  p.x += 0.54 * p.y * sin(arc) + 0.25 * p.y * p.y;
  vec3 light = ribbon(p, dx, pixel, 0.0, screen)
    + 0.37 * ribbon(p, dx, pixel, 1.0, screen);
  vec3 field = vec3(0.006, 0.008, 0.019) + 0.055 * dye(0.57)
    * exp(-dot(p - 0.6, p - 0.6)) + 0.027 * dye(0.09) * exp(-dot(p + 0.6, p + 0.6));
  vec2 uv = gl_FragCoord.xy / uResolution - 0.5;
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  vec3 col = 1.0 - exp(-2.2 * (field + light * exp(-4.2 * dot(uv, uv))));
  gl_FragColor = vec4(col + (grain - 0.5) * 0.01, 1.0);
}
`;

export const filament: Shader = {
  id: "filament",
  name: "Filament",
  alt: "Ribbons of fine luminous fibres twisting over one another in the dark",
  loopSeconds: 14,
  startTime: 1.5,
  fragment: FRAGMENT,
  variation: (seed) => {
    const { between, whole } = dice(seed);
    return {
      uTwist: seed ? whole(11, 44) / 10 : 2.3,
      uBend: seed ? whole(20, 72) / 100 : 0.41,
      uWidth: seed ? whole(25, 68) / 100 : 0.51,
      uThreads: seed ? Math.round(between(7, 42) ** 2) : 164,
      uHue: seed ? whole(0, 99) / 100 : 0,
      uSheen: seed ? whole(20, 95) / 100 : 0.85,
      uTilt: seed ? between(-0.65, 0.65) : 0.16,
      uOffset: seed ? between(0, Math.PI * 2) : 0.55,
      uPitch: seed ? between(1.3, 3.8) : 2.5,
      uSpectrum: seed ? whole(10, 160) / 100 : 0.5,
      uScale: seed ? whole(72, 152) / 100 : 1,
    };
  },
  controls: [
    {
      name: "scale",
      uniform: "uScale",
      min: 0.4,
      max: 2.5,
      step: 0.01,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      name: "twist",
      uniform: "uTwist",
      min: 0,
      max: 6,
      step: 0.01,
      format: (v) => v.toFixed(2),
    },
    {
      name: "bend",
      uniform: "uBend",
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      name: "width",
      uniform: "uWidth",
      min: 0.1,
      max: 0.9,
      step: 0.01,
      format: (v) => v.toFixed(2),
    },
    {
      // Ten more matter when there are twenty, and not when there are a thousand.
      name: "threads",
      uniform: "uThreads",
      min: 10,
      max: 2000,
      step: 1,
      log: true,
      format: String,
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
      name: "spectrum",
      uniform: "uSpectrum",
      min: 0,
      max: 2,
      step: 0.01,
      format: (v) => v.toFixed(2),
    },
    {
      name: "sheen",
      uniform: "uSheen",
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => `${Math.round(v * 100)}%`,
    },
  ],
};
