import { wrap } from "../hardware/turn";
import { dice, type Shader } from "./shader";

// White light through a small aperture. Every wavelength draws the same pattern
// at its own size, because longer waves bend further. Where the sizes line up
// the picture is white, and further out they drift apart into colours.
const FRAGMENT = `
precision highp float;

uniform vec2 uResolution;
uniform float uPhase;
uniform float uBlades;
uniform float uRings;
uniform float uSpread;
uniform float uLag;
uniform float uTilt;
uniform float uOffset;
uniform float uAspect;
uniform float uLobes;
uniform float uArc;
uniform float uHue;

// Rotate the spectrum around the grey axis so the white source stays white.
// Screens show pure green far brighter and harsher than glass does, so it leans
// to mint. Lifting the negative part softens the other primaries.
vec3 palette(vec3 light) {
  vec3 axis = vec3(0.57735027);
  float c = cos(uHue);
  vec3 turned = light * c + cross(axis, light) * sin(uHue)
    + axis * dot(axis, light) * (1.0 - c);
  float below = min(0.0, min(turned.r, min(turned.g, turned.b)));
  turned = max(vec3(0.0), turned - 0.5 * below);
  float green = max(0.0, turned.g - max(turned.r, turned.b));
  return turned + green * vec3(0.1, -0.22, 0.34);
}

// A small white bloom, a longer streak of scattered colour, and the hairline
// spikes that the blades of the aperture throw.
vec3 flare(vec2 p) {
  vec2 q = mat2(0.94, -0.342, 0.342, 0.94) * p;
  vec2 d = q * q;
  float r2 = d.x + d.y;
  // Even the spikes are far below one level of grey out there.
  if (r2 > 1.44) return vec3(0.0);
  float r = sqrt(r2);
  float core = 1.9 * exp(-900.0 * r2) + 0.3 * exp(-24.0 * r);
  float streak = exp(-24.0 * d.x - 2600.0 * d.y);
  float haze = exp(-13.0 * d.x - 115.0 * d.y);
  // Constant width: the sine of the angle to the nearest spike, times r.
  float a = r > 0.0 ? atan(q.y, q.x) : 0.0;
  float across = r * sin(0.5 * uBlades * a) * 2.0 / uBlades;
  float spikes = exp(-across * across * 60000.0 - 7.5 * r);
  vec3 tint = mix(vec3(1.0, 0.67, 0.35), vec3(0.29, 0.55, 1.0),
    smoothstep(-0.09, 0.09, q.x));
  tint = mix(vec3(1.0), tint, min(1.0, uSpread / 0.15));
  return vec3(core + 0.34 * spikes) + tint * (0.6 * streak + 0.2 * haze);
}

// How far the rings are pushed out at an angle: a slow drift that keeps them
// from looking drawn with a compass, and the lobes. Blend whole numbers of
// lobes. A fractional one would leave a seam where atan wraps.
float ringShape(float r, float a) {
  float drift = smoothstep(0.0, 1.4, r) * (0.16 * cos(a - 2.0)
    + 0.05 * sin(3.0 * a + 2.0 + 3.0 * r / (1.0 + r)));
  float n = floor(uLobes);
  float lobes = mix(cos(n * a + uLag), cos((n + 1.0) * a + uLag), fract(uLobes));
  float amount = min(1.0, uLobes);
  return drift * (1.0 - 0.5 * amount) + 0.21 * amount * lobes;
}

// Stationary pools of light behind the flare, fading into the corners.
vec3 backdrop(vec2 p) {
  vec2 q = p - vec2(0.65, 0.52);
  vec2 h = p + vec2(0.9, 0.48);
  vec3 sky = vec3(0.004, 0.006, 0.016)
    + vec3(0.012, 0.044, 0.095) * exp(-0.88 * dot(q, q))
    + vec3(0.068, 0.017, 0.035) * exp(-1.1 * dot(h, h));
  return mix(vec3(0.012), mix(sky, palette(sky), 0.6), min(1.0, uSpread / 0.15));
}

void main() {
  vec2 p = (2.0 * gl_FragCoord.xy - uResolution)
    / min(uResolution.x, uResolution.y);
  float c = cos(uTilt);
  float s = sin(uTilt);
  p = mat2(c, -s, s, c) * p - vec2(uOffset, -0.08);
  vec3 source = flare(p);
  vec3 sky = backdrop(p);
  p.y *= uAspect;
  float r = length(p);
  // atan(0, 0) is undefined, and an odd-sized canvas has a pixel there.
  float a = r > 0.0 ? atan(p.y, p.x) : 0.0;

  // The place among the rings: ring n peaks at n + 0.5.
  float scale = (1.0 + ringShape(r, a)) * uRings;
  float x = r * scale + 0.36;
  // How many rings the spectrum is smeared across. Levels off with distance,
  // or the outermost glints smear into each other.
  float smear = uSpread * r / (0.7 + r) * scale;
  float bias = 1.7 * sin(a + 2.0) + 0.8 * cos(2.0 * a - 2.0) + 2.0;

  // A ring is a Gaussian across x, and each colour channel responds to a
  // Gaussian range of wavelengths. Their product summed over the spectrum is
  // again a Gaussian, so no wavelength has to be sampled.
  // The focus is on the flare, and glints far from it soften.
  float sharp = 170.0 * max(1.0, 6.0 / uRings) * (1.5 - 0.75 * smoothstep(0.2, 2.2, r));
  vec3 response = vec3(24.0, 15.0, 24.0);
  vec3 blend = response / (sharp * smear * smear + response);
  vec3 width = sharp * blend;
  vec3 level = sqrt(blend);
  vec3 shift = smear * vec3(-0.32, 0.0, 0.32);

  vec3 light = vec3(0.0);
  float focus = 0.0;
  float reach = 0.42 * smear + 0.45;
  // Only the rings within reach, usually one or two, and never more than five.
  float first = max(1.0, max(floor(x) - 2.0, ceil(x - 0.5 - reach)));
  float last = min(floor(x) + 2.0, x - 0.5 + reach);
  for (int i = 0; i < 5; i++) {
    float ring = first + float(i);
    if (ring > last) break;
    float off = x - ring - 0.5;
    // Advance one glint spacing per loop. More glints on larger rings
    // limit their speed, and neighbouring rings turn in opposite directions.
    float glints = uBlades + 5.0 + 2.0 * ring;
    float lag = ring * uLag + 1.8 * sin(ring * 2.4);
    float direction = 1.0 - 2.0 * mod(ring, 2.0);
    float arc = pow(0.5 + 0.5 * cos(glints * a + lag + direction * uPhase), uArc);
    float glow = pow(0.5 + 0.5 * cos(bias - ring * uLag), 5.0);
    vec3 d = off + shift;
    light += arc * glow * (level * exp(-width * d * d)
      + 0.07 * exp(-sharp * 0.16 * off * off));
    // The white-hot heart of a glint, where the whole spectrum still overlaps.
    focus += arc * arc * arc * glow * exp(-sharp * 3.2 * off * off);
  }
  float falloff = (1.0 - 0.5 * smoothstep(0.65, 2.0, r)) / (0.55 + 0.45 * r);
  // The resting rings are hairlines with a trace of colour at their edges.
  vec3 edge = fract(x) - 0.5 + 0.22 * shift;
  vec3 hair = exp(-sharp * 1.7 * edge * edge) * smoothstep(0.9, 1.1, x);
  vec3 intensity = palette(falloff * (2.1 * light + 0.05 * hair) + source) + sky;
  intensity += 0.85 * falloff * focus * exp(-0.35 * r);
  // Static sub-level dither keeps the dark gradients smooth in 8-bit exports.
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  gl_FragColor = vec4(1.0 - exp(-2.6 * intensity) + (grain - 0.5) / 255.0, 1.0);
}
`;

export const diffraction: Shader = {
  id: "diffraction",
  name: "Diffraction",
  alt: "A soft white flare surrounded by rings of travelling coloured glints on a dark gradient",
  loopSeconds: 10,
  startTime: 3.2,
  fragment: FRAGMENT,
  variation: (seed) => {
    if (seed === 0) {
      return {
        uBlades: 4,
        uRings: 6,
        uSpread: 0.15,
        uLag: 0.7,
        uTilt: 0,
        uOffset: 0.18,
        uAspect: 1,
        uLobes: 0,
        uArc: 7,
        uHue: 0,
      };
    }
    const { between, whole } = dice(seed);
    // Either side of the natural spectrum, or its opposite. Between them lie
    // lime against purple.
    const hue = whole(0, 2) ? between(-1.4, 0.5) : between(2, 3.5);
    return {
      uBlades: 2 * whole(1, 5),
      uRings: between(3.5, 10),
      uSpread: between(0.08, 0.24),
      uLag: between(0.2, 2.6),
      uTilt: between(0, 2 * Math.PI),
      uOffset: between(-0.62, 0.62),
      uAspect: between(0.62, 1.65),
      uLobes: whole(0, 1) ? whole(3, 7) : 0,
      uArc: between(0.65, 3.6) ** 2,
      uHue: wrap(hue, 2 * Math.PI),
    };
  },
  controls: [
    {
      // 3 is a trefoil and 5 a five-pointed star. In between, one grows out of
      // the other.
      name: "lobes",
      uniform: "uLobes",
      min: 0,
      max: 8,
      step: 0.05,
      minor: 0.2,
      major: 1,
      format: (v) => v.toFixed(2),
    },
    {
      name: "rings",
      uniform: "uRings",
      min: 3,
      max: 12,
      step: 0.1,
      format: (v) => v.toFixed(1),
    },
    {
      // From long arcs to points of light.
      name: "sharpness",
      uniform: "uArc",
      min: 0.4,
      max: 20,
      step: 0.1,
      log: true,
      format: (v) => v.toFixed(1),
    },
    {
      // At 0 the light stays white.
      name: "dispersion",
      uniform: "uSpread",
      min: 0,
      max: 0.36,
      step: 0.0036,
      format: (v) => `${Math.round((v / 0.36) * 100)}%`,
    },
    {
      name: "hue",
      uniform: "uHue",
      min: 0,
      max: 2 * Math.PI,
      step: Math.PI / 180,
      minor: Math.PI / 18,
      major: Math.PI / 6,
      endless: true,
      format: (v) => `${Math.round((v / Math.PI) * 180)}°`,
    },
  ],
};
