import { dice, type Shader } from "./shader";

const skies = ["coral", "lagoon", "ember", "lilac", "polar", "rose", "honey"];

const FRAGMENT = `
precision highp float;

uniform vec2 uResolution;
uniform float uPhase;
uniform float uSky;
uniform float uSun;
uniform float uEclipse;
uniform float uHeight;
uniform float uPeaks;
uniform float uWaves;
uniform float uMist;
uniform float uOffset;
uniform float uTerrain;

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
    mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}

float haze(vec2 p) {
  float n = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 5; i++) {
    n += weight * noise(p);
    p = p * 2.12 + 15.5;
    weight *= 0.54;
  }
  return n;
}

float stars(vec2 p, float pixel) {
  vec2 cell = floor(p);
  float id = hash(cell);
  // Most places have no star.
  if (id <= 0.82) return 0.0;
  vec2 v = fract(p) - 0.2 - 0.6 * vec2(hash(cell + 1.2), hash(cell - 2.1));
  float d = dot(v, v);
  // Most stars are faint, and a few stand out.
  float bright = smoothstep(0.82, 1.0, id) + 1.6 * smoothstep(0.985, 1.0, id);
  float size = max(pixel, 0.016 + 0.006 * bright);
  float shine = 0.7 + 0.3 * sin(uPhase + 71.0 * id);
  return bright * shine
    * (exp(-d / (size * size)) * 0.02 / size + 0.12 * exp(-d * 125.0));
}

// A row of conifers: a random height for each, tapering to a point.
float trees(float x) {
  float cell = floor(x);
  float size = hash(vec2(cell, 7.3));
  float side = abs(fract(x) - 0.5) * 2.0;
  return (0.35 + 0.65 * size) * max(0.0, 1.0 - side * (1.1 + 0.5 * size));
}

// How far the ridge rises above y. Each successive one comes closer to the
// shore. Keep the pass under the sun open, even when changing the height of
// the surrounding peaks.
//
// Every octave only ever adds height, so stop as soon as the rest cannot change
// the answer: the point is already deeper than anything that is drawn at the edge,
// or out of reach of its blur.
float rise(float x, float y, float layer, float blur) {
  // The light on the crests goes this deep.
  float margin = max(blur, 0.016);
  float k = uTerrain + 17.31 * layer;
  float gap = abs(x + 0.09 * sin(k));
  float slope = smoothstep(0.0, 0.53 + 0.2 * sin(uTerrain), gap);
  float scale = uPeaks * (0.18 + slope);
  float inset = 0.029 - layer * 0.028 + 0.08 * scale
    + 0.03 * sin(x * 7.0 + k) * slope - y;
  float freq = 3.4 + layer * 0.62 + 1.65 * cos(uTerrain);
  float amp = 0.36 * scale;
  bool wooded = layer > 3.5;
  float above = wooded ? 0.026 : 0.0;
  for (int i = 0; i < 7; i++) {
    if (inset > margin || inset + 1.064 * amp + above < -blur) break;
    if (wooded && i > 4) break;
    inset += amp * abs(noise(vec2(x * freq, k)) - 0.5);
    freq *= 2.15;
    amp *= 0.53;
  }
  // Woods soften the outline of the nearest range, down to the waterline.
  if (wooded && inset < margin && inset + above > -blur) {
    inset += (0.015 * trees(x * 118.0) + 0.011 * trees(x * 187.0 + 0.4))
      * smoothstep(0.0, 0.016, inset + y);
  }
  return inset;
}

void main() {
  vec3 deep = vec3(0.033, 0.035, 0.125);
  vec3 dusk = vec3(0.345, 0.244, 0.56);
  vec3 sky = vec3(1.0, 0.39, 0.405);
  vec3 glow = vec3(1.0, 0.68, 0.28);
  if (uSky == 1.0) {
    deep = vec3(0.012, 0.075, 0.145);
    dusk = vec3(0.024, 0.355, 0.45);
    sky = vec3(0.37, 0.83, 0.76);
    glow = vec3(1.0, 0.81, 0.43);
  } else if (uSky == 2.0) {
    deep = vec3(0.085, 0.032, 0.102);
    dusk = vec3(0.49, 0.115, 0.23);
    sky = vec3(1.0, 0.32, 0.09);
    glow = vec3(1.0, 0.77, 0.33);
  } else if (uSky == 3.0) {
    deep = vec3(0.043, 0.023, 0.12);
    dusk = vec3(0.27, 0.17, 0.56);
    sky = vec3(0.74, 0.39, 0.97);
    glow = vec3(1.0, 0.6, 0.79);
  } else if (uSky == 4.0) {
    deep = vec3(0.008, 0.022, 0.085);
    dusk = vec3(0.053, 0.17, 0.37);
    sky = vec3(0.13, 0.46, 0.8);
    glow = vec3(0.46, 0.95, 1.0);
  } else if (uSky == 5.0) {
    deep = vec3(0.047, 0.042, 0.18);
    dusk = vec3(0.15, 0.27, 0.56);
    sky = vec3(0.96, 0.34, 0.62);
    glow = vec3(1.0, 0.65, 0.54);
  } else if (uSky == 6.0) {
    deep = vec3(0.012, 0.05, 0.1);
    dusk = vec3(0.13, 0.27, 0.36);
    sky = vec3(0.98, 0.56, 0.27);
    glow = vec3(1.0, 0.82, 0.44);
  }

  float pixel = 1.0 / min(uResolution.y, uResolution.x * 1.35);
  vec2 p = (gl_FragCoord.xy - uResolution * vec2(0.5, 0.40)) * pixel;
  p.x -= uOffset;
  float depth = max(-p.y, 0.0);
  vec2 orbit = vec2(cos(uPhase), sin(uPhase));

  // Mirror the same ridges in the lake. Foreshorten the ripples toward
  // the horizon and let each scale travel on its own closed path.
  float y = abs(p.y);
  float x = p.x;
  float ripple = 0.0;
  if (p.y < 0.0) {
    // Stronger waves are also longer.
    float stretch = mix(1.25, 0.75, uWaves);
    vec2 w = vec2(9.0 * x, 47.0 * log(1.0 + depth * 4.2)) * stretch + uTerrain;
    ripple = 0.52 * noise(w + 0.75 * orbit) + 0.31 * noise(w * 2.45 + 0.95 * orbit.yx);
    // Near the horizon the finest ripples are smaller than a pixel. Settle on
    // their average there, or they shimmer.
    float fine = 1.0 - smoothstep(0.35, 0.9, pixel * 1105.0 * stretch / (1.0 + depth * 4.2));
    ripple += 0.17 * (fine > 0.0 ? mix(0.5, noise(w * 5.6 + orbit * 1.3), fine) : 0.5) - 0.5;
    float slope = 1.45 * pow(uWaves, 1.6) * sqrt(depth);
    y = max(0.0, depth * mix(1.0, 0.28, uWaves) + ripple * slope * 2.25);
    x += slope * 0.75 * (noise(w * 1.5 - orbit) - 0.5);
  }

  float blur = pixel + min(depth * 0.52, uSun * 0.55) * uWaves;
  float night = smoothstep(0.0, 1.0, uEclipse);

  // The land, from the nearest range to the furthest, so everything hidden
  // behind one is skipped. Air between the ranges carries the colour of the
  // horizon. It never outshines the sky it takes that colour from.
  vec3 land = vec3(0.0);
  float open = 1.0;
  // No peak is taller than this.
  if (y - blur < 0.06 + 0.55 * uPeaks) {
    float mist = noise(vec2(x * 5.0 + uTerrain, y * 38.0) + orbit * 0.23);
    float light = exp(-abs(x) * 4.1);
    vec3 air = mix(0.6 * dusk + 0.44 * sky, 0.92 * dusk + 0.05 * sky, smoothstep(0.02, 0.36, y))
      + 0.34 * light * glow * exp(-4.0 * y);
    for (int i = 4; i >= 0; i--) {
      float layer = float(i);
      float inset = rise(x, y, layer, blur);
      float cover = smoothstep(-blur, blur, inset);
      if (cover <= 0.0) continue;
      float far = 1.0 - layer / 4.0;
      float veil = (0.12 + 0.8 * uMist) * (0.16 + 0.84 * far);
      // Fog gathers in the valleys and thins out as it climbs.
      float bank = exp(-max(0.0, y - 0.012 * mist) / (0.012 + 0.15 * uMist * (0.3 + far)));
      veil += uMist * (0.4 + 0.7 * mist) * bank * (0.5 + 0.5 * far);
      vec3 hill = mix(deep * 0.42, air, min(veil, 0.94));
      // The sun catches the crests of the ranges it stands behind.
      hill += 0.3 * light * glow * far * (1.0 - smoothstep(0.0, 0.016, inset));
      land += open * cover * hill;
      open *= 1.0 - cover;
      if (open < 0.004) break;
    }
  }
  land *= 1.0 - 0.65 * night;

  vec3 col = vec3(0.0);
  float disc = 0.0;
  if (open >= 0.004) {
    vec2 sun = vec2(x, y - uHeight);
    float d = length(sun);
    vec3 atmosphere = mix(sky, dusk, smoothstep(0.045, 0.37, y));
    atmosphere = mix(atmosphere, deep, smoothstep(0.22, 0.61, y));
    atmosphere += glow * (0.41 * exp(-4.3 * d) + 0.31 * exp(-2.8 * abs(x) - 14.0 * y));
    float daylight = 1.0 - 0.77 * night;
    atmosphere *= daylight;
    float edge = d - uSun;
    vec2 offset = vec2(1.6, 1.2) * uSun * (1.0 - uEclipse);
    float radius = 0.985 * uSun;
    float limb = length(sun - offset) - radius;
    float visible = uEclipse > 0.0 ? smoothstep(-blur, blur, limb) : 1.0;

    // Keep the same atmosphere across the moon. Fade the diffuse halo
    // gradually so it doesn't trace a second disc outside the crescent.
    float scatter = uEclipse > 0.0 ? smoothstep(0.0, 0.65 * uSun, limb) : 1.0;
    col = atmosphere + scatter * daylight * glow
      * (0.22 * exp(-46.0 * abs(edge)) + 0.14 * exp(-6.0 * abs(edge)));
    float dark = smoothstep(0.26, 0.51, y + 0.22 * night);
    if (p.y > 0.0 && dark > 0.0) {
      col += visible * dark * stars(p * 39.0, pixel * 39.0);
    }
    // Roll off the highlights in the sky before drawing the white disc.
    col = min(col, 0.8) + 0.2 * (1.0 - exp(-5.0 * max(col - 0.8, 0.0)));
    disc = visible * (1.0 - smoothstep(-blur, blur, edge));
    col = mix(col, vec3(1.0) - 0.13 * (1.0 - glow)
      * smoothstep(-uSun, uSun, -sun.y), disc);

    // Trace each ray from the sun's rim to this pixel. If that segment
    // passes behind the moon, the ray cannot reappear on the other side.
    float reach = max(edge, 0.0) / (0.045 + 0.65 * uSun);
    if (uEclipse > 0.0 && reach < 5.0) {
      vec2 ray = sun / max(d, pixel);
      float nearest = clamp(dot(offset, ray), uSun, max(d, uSun));
      float clearance = length(nearest * ray - offset) - radius;
      float lit = smoothstep(-0.035, 0.015, clearance / uSun);

      // Broad plumes flex while narrower streamers pulse outwards. Sample
      // the direction as a vector to keep the corona seamless at every angle.
      float plume = noise(ray * 5.0 + orbit * 0.65);
      float rays = noise(ray * 26.0 + orbit * 1.1 + plume)
        + 0.52 * noise(ray * 73.0 - orbit * 0.8);
      float pulse = 0.5 + 0.5 * cos(4.0 * reach - 2.0 * uPhase + 8.0 * plume);
      float stream = rays * rays * (0.35 + pulse) * exp(-reach * (3.4 - 2.2 * plume));
      float corona = 1.15 * exp(-reach * 8.0) + 0.58 * stream;
      col += (glow + 0.42) * lit * night * corona * (visible - disc);
    }

    // A single foreground cloud layer crosses the entire sky. Its colour
    // varies slowly with the sunlight, independent of either disc's outline.
    if (p.y > 0.0 && y < 0.57) {
      vec2 cloud = vec2(x * 3.5, y * 18.0 + sin(3.0 * x + uTerrain))
        + uTerrain + 0.13 * orbit;
      float wisps = smoothstep(0.43, 0.78, haze(cloud))
        * (1.0 - smoothstep(0.12, 0.57, y));
      vec3 vapour = mix(sky, dusk, smoothstep(0.09, 0.48, y))
        + sky * 0.74 + glow * 0.94 * exp(-5.0 * d);
      vapour *= 1.0 - 0.78 * night;
      col = mix(min(col, 1.0), min(vapour, 1.0), 0.48 * wisps);
    }
  }
  col = col * open + land;
  disc *= open;

  if (p.y < 0.0) {
    vec3 water = deep * 0.42 + dusk * 0.18 * exp(-4.0 * depth);
    col = mix(water, col, 0.83 * exp(-3.6 * depth));
    col += dusk * (ripple + 0.4) * 0.32 * uWaves;
    float beam = exp(-abs(x) / (0.031 + uSun * 0.32 + depth * 0.23));
    beam *= 1.0 - 0.58 * night;
    col += sky * beam * 0.4;
    col += (glow + 0.38) * beam * (disc * 1.35
      + 2.8 * uWaves * smoothstep(0.15, 0.34, ripple)) * exp(-1.7 * depth);
  }

  vec2 uv = gl_FragCoord.xy / uResolution - 0.5;
  float grain = hash(gl_FragCoord.xy);
  // The sun is the light source, so the corners darken around it.
  col *= 1.0 - 0.75 * dot(uv, uv) * (1.0 - disc);
  gl_FragColor = vec4(col + (grain - 0.5) * 0.009, 1.0);
}
`;

export const afterglow: Shader = {
  id: "afterglow",
  name: "Afterglow",
  alt: "A glowing sun above layers of mountains reflected in a rippling lake",
  loopSeconds: 16,
  startTime: 2,
  fragment: FRAGMENT,
  variation: (seed) => {
    const { between, whole } = dice(seed);
    return {
      uSky: seed ? whole(0, skies.length - 1) : 0,
      uSun: seed ? whole(4, 15) / 100 : 0.1,
      uHeight: seed ? whole(20, 78) * 0.004 : 0.168,
      uPeaks: seed ? whole(35, 92) / 100 : 0.66,
      uWaves: seed ? whole(22, 84) / 100 : 0.55,
      uMist: seed ? whole(26, 66) / 100 : 0.46,
      uOffset: seed ? between(-0.23, 0.23) : 0.1,
      uTerrain: seed ? between(0, 100) : 3.4,
      uEclipse:
        seed && whole(0, 2) === 0 ? Math.min(1, whole(55, 110) / 100) : 0,
    };
  },
  controls: [
    {
      name: "sky",
      uniform: "uSky",
      min: 0,
      max: skies.length - 1,
      step: 1,
      format: (v) => skies[v],
      preview: "picture",
    },
    {
      name: "sun",
      uniform: "uSun",
      min: 0.02,
      max: 0.2,
      step: 0.005,
      major: 0.05,
      format: (v) => (v * 100).toFixed(1),
    },
    {
      name: "eclipse",
      uniform: "uEclipse",
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      name: "altitude",
      uniform: "uHeight",
      min: 0,
      max: 0.4,
      step: 0.004,
      format: (v) => `${Math.round((v / 0.4) * 100)}%`,
    },
    {
      name: "peaks",
      uniform: "uPeaks",
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      name: "waves",
      uniform: "uWaves",
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      name: "mist",
      uniform: "uMist",
      min: 0,
      max: 1,
      step: 0.01,
      format: (v) => `${Math.round(v * 100)}%`,
    },
  ],
};
