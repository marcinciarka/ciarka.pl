import { dice, type Shader } from "./shader";

const FRAGMENT = `
precision highp float;

uniform vec2 uResolution;
uniform float uPhase;
uniform float uPolariser;
uniform float uThickness;
uniform float uPlate;
uniform float uLead;
uniform float uGrowth;
uniform float uTwist;
uniform float uScale;
uniform float uStretch;
uniform float uWaist;
uniform float uFlow;
uniform float uAxis;
uniform float uFocusX;
uniform float uFocusY;
uniform float uOtherX;
uniform float uOtherY;
uniform float uMelt;

const float PI = 3.14159265359;
// Of needles, in half a crystal.
const float BUNDLES = 6.0;
// Of red, green and blue light, in micrometres like the film.
const vec3 WAVELENGTHS = vec3(0.640, 0.535, 0.450);
const float THICKEST = 0.82;

vec3 hash3(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}

// Whole numbers in and out, so that neighbouring cells of the noise agree on
// the corner they share to the last bit.
vec4 shuffle(vec4 v) {
  return mod((34.0 * v + 1.0) * v, 289.0);
}

// Smooth noise around 0, and its slope along x.
vec2 noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  i = mod(i, 289.0);
  vec4 q = shuffle(i.x + vec4(0.0, 1.0, 0.0, 1.0));
  q = shuffle(q + i.y + vec4(0.0, 0.0, 1.0, 1.0)) / 289.0;
  float v = f.y * f.y * (3.0 - 2.0 * f.y);
  vec2 ends = mix(q.xy, q.zw, v);
  return vec2(mix(ends.x, ends.y, f.x * f.x * (3.0 - 2.0 * f.x)) - 0.5,
    (ends.y - ends.x) * 6.0 * f.x * (1.0 - f.x));
}

// How far ahead of the rest each part of a growing crystal is. It depends only
// on the direction: long waves bow the border and end the bundles unevenly.
// Needles add a fine comb, as long as a tooth is wider than a few pixels.
float front(vec2 v, float id, float pixel) {
  vec2 u = normalize(v);
  vec2 bow = sin(5.0 * u + 40.0 * id);
  vec2 uneven = sin(14.0 * u.yx + 70.0 * id);
  float tooth = length(v) / 140.0;
  return 0.05 * bow.x * bow.y + 0.09 * length(v) * noise(30.0 * u + 23.0 * id).x + 0.007 * uneven.x * uneven.y
    + smoothstep(3.0, 7.0, tooth / pixel) * tooth * noise(140.0 * u + 61.0 * id).x;
}

// Three random traits of a bundle, around 0.
vec3 traits(float h) {
  return fract(h * vec3(17.3, 31.7, 53.1)) - 0.5;
}

// Brings a direction back through the flow.
vec2 straighten(vec2 t, vec3 bend) {
  t.y -= bend.z * t.x;
  t.x -= bend.y * t.y;
  t.y -= bend.x * t.x;
  return t;
}

// The same for a gradient.
vec2 straightenGradient(vec2 g, vec3 bend) {
  g.x += bend.z * g.y;
  g.y += bend.y * g.x;
  g.x += bend.x * g.y;
  return g;
}

// The light of one crystal, given its place relative to this pixel and its
// number. young is how long ago the crystal reached this pixel, below 0 where it
// has not yet. The film is thickest where the dome is 1.
vec3 silk(vec3 crystal, float gap, float young, float dome, vec3 bend, float ratio, float pixel) {
  vec2 v = crystal.xy;
  float id = abs(crystal.z);
  float hand = sign(crystal.z);

  // Needles follow the hyperbolas between two foci: a round fan when these
  // coincide, and a sheaf tied at the waist when they are apart. In complex
  // numbers a needle points along sqrt(z^2 - waist^2).
  float waist = 0.92 * uWaist * id * (ratio - 1.0 / ratio);
  vec2 z = v.yx;
  vec2 e = vec2(z.x * z.x - z.y * z.y - waist * waist, 2.0 * z.x * z.y);
  float large = sqrt(0.5 * (length(e) + abs(e.x))) + 1e-5;
  float small = 0.5 * e.y / large;
  vec2 dir = e.x > 0.0 ? vec2(large, small) : vec2(small, large);
  if (dot(dir, z) < 0.0) dir = -dir;
  vec2 w = z + dir;
  float side = w.y < 0.0 ? -1.0 : 1.0;
  // Which needle this is, and how far along it from the waist. Both halves
  // of the crystal count alike, so needles run on through the waist.
  float angle = atan(abs(w.y), w.x);
  float r = 0.5 * side * (length(w) - waist * waist / length(w));
  float loose = r * r / (0.1 + r * r);
  float spread = log(1.0 + 10.0 * r * r);
  // Beyond a focus the halves meet again, so there nothing may depend on
  // which of them this is.
  float inside = w.y / length(w);
  float along = abs(r) * (0.7 + 1.3 * inside);

  // The direction as seen on the screen, and the width of one radian there.
  vec2 t = straighten(dir.yx * vec2(ratio, 1.0 / ratio), bend);
  float arc = dot(dir, dir) / length(t) + 1e-4;
  t = normalize(t);

  // Needles come in bundles, each lying over the next. Outside the waist
  // the bundles wander, splay and differ from each other. The logarithm keeps
  // the angle between an edge and the needles small at any distance.
  float key = floor(997.0 * id);
  float x = angle / PI * BUNDLES;
  float n = min(floor(x), BUNDLES - 1.0);
  vec3 k = n + vec3(-1.0, 0.0, 1.0);
  vec3 h = fract(0.1031 * (k + key) + 0.37);
  h = fract(h * (h + 33.33) * 7.13);
  vec3 edges = k + 0.3 + 0.4 * h + 0.16 * sin(0.6 * side * spread + 40.0 * h);
  // The first and the last one reach over into the other half.
  if (n < 0.5) edges.y = -edges.z;
  else if (n < 1.5) edges.x = -edges.y;
  if (n > BUNDLES - 1.5) edges.z = 2.0 * BUNDLES - edges.y;
  // On the edge a pixel belongs a little to both. Only the needles cannot be
  // mixed, so they fade out there.
  float from = (x - edges.y) * arc * PI / BUNDLES;
  float over = clamp(0.5 + from / (1.6 * pixel), 0.0, 1.0);
  vec3 below = traits(h.x);
  vec3 above = traits(h.y);
  vec3 trait = mix(below, above, over);
  vec2 across = clamp((x - edges.xy) / (edges.yz - edges.xy), 0.0, 1.0);
  float turn = 0.32 * trait.x * loose;
  float splay = 0.32 * (from < 0.0 ? below.x : above.x);
  float needle = angle + 0.5 * abs(inside) * splay * spread;

  // Fine needles on coarser ones. Where the coarse ones lie low the fine
  // ones fade out, which leaves patches of plain silk.
  float f = 0.0;
  float slope = 0.0;
  float hair = 0.0;
  float comb = 0.0;
  float count = 12.0;
  float rough = abs(2.0 * over - 1.0);
  float resolved = rough;
  for (int i = 0; i < 5; i++) {
    float size = PI * arc / count;
    float sharp = 1.0 - smoothstep(0.35, 0.85, pixel / size);
    float amount = sharp * rough / (1.0 + 5.0 * size * size);
    if (amount > 0.02) {
      float level = float(i);
      vec2 n = noise(vec2(needle * count / PI + key,
        along / ratio * (0.8 + 0.5 * level) + key + 9.0 * level));
      float fine = (1.0 - smoothstep(0.003, 0.007, size));
      hair = max(hair, amount * n.x * fine);
      amount *= size / (size + 0.009) + 0.22 * fine;
      f += amount * n.x;
      comb += sharp * n.x * (0.5 + 0.25 * level);
      slope += amount * n.y;
    }
    rough = resolved * clamp(0.75 + 0.9 * f, 0.25, 1.3);
    count *= 4.0;
  }

  // Between crossed polarisers a needle is dark when it lies along either of
  // them. The film also twists with the distance, and more in a long sheaf,
  // because its needles are parallel and would all go dark at once.
  // Needles that twist as they grow go dark again and again, in rings.
  float twist = 34.0 * uTwist * uTwist * abs(r) * (1.0 + 0.5 * (id - 0.5));
  float spin = 2.0 * turn + (0.44 + 0.5 * uTwist) * f + 0.9 * loose * trait.y + 3.0 * (id - 0.5)
    + hand * (ratio * abs(r) + twist - 2.0 * uPolariser - uPhase);
  float wave = 2.0 * t.x * t.y * cos(spin) + (t.x * t.x - t.y * t.y) * sin(spin);

  // A growing crystal ends in needles, some bundles ahead of the others. It is
  // thinnest there, so its colours run from the rim to the middle.
  float tip = young + 0.15 * comb + 0.14 * loose * trait.y + 0.05 * f;
  float feather = 0.012 + 2.0 * pixel;
  float rim = 1.0 - 0.75 * exp(-7.0 * max(tip, 0.0));

  // The colour comes from the thickness of the film. The plate adds to it in
  // two quarters of a fan and takes away in the others. After one wavelength
  // the colours would come back as neon, so the film stops short of that.
  // Thick films differ more between crystals, to bring several hues together.
  float thick = smoothstep(0.35, 0.6, uThickness);
  float film = uThickness * (0.3 + 0.95 * dome) * (1.0 + mix(0.28, 0.8, thick) * (id - 0.5))
    * (1.0 + mix(0.18, 0.4, thick) * loose * trait.z)
    + 0.1 * f * (0.35 + uThickness);
  film = film * rim + min(1.0, 4.0 * uThickness) * uPlate * (0.3 - 0.1 * uPlate) * wave;
  // A tanh, which WebGL 1 does not have.
  float e2 = exp(-2.0 / THICKEST * abs(film));
  film = THICKEST * (1.0 - e2) / (1.0 + e2);
  vec3 tint = sin(PI * film / WAVELENGTHS);
  tint *= tint;
  // The eye sees little of a pure blue, so that one leans to azure.
  tint += max(0.0, tint.b - max(tint.r, tint.g)) * vec3(0.05, 0.22, 0.25);
  // Straw rather than olive.
  tint += max(0.0, min(tint.r, tint.g) - tint.b) * vec3(0.03, -0.055, 0.0);
  // Thin films let little light through, and thick ones little but blue.
  tint *= 1.0 + 0.8 * (1.0 - smoothstep(0.08, 0.25, film)) + 0.7 * thick * (1.0 - min(tint.r, tint.g));

  // The melt around it is dark, apart from the light that the crystal spills.
  float grown = smoothstep(-0.5 * feather, 0.5 * feather, tip);
  float halo = 0.20 * exp(min(young, 0.0) * 5.0) + 0.10 * exp(min(young, 0.0) * 1.6);
  vec3 melt = halo * (0.35 * tint + vec3(0.03, 0.055, 0.10));
  if (grown <= 0.0) return melt;

  // A lamp rakes over the relief and sways a little.
  float lamp = 0.7 + uAxis + 0.35 * sin(uPhase);
  vec2 ray = vec2(cos(lamp), sin(lamp));
  float relief = side * dot(vec2(-t.y, t.x), ray)
    * (1.5 * slope + 1.4 * (mix(across.x, across.y, over) - 0.5))
    - 0.8 * loose * dot(t, ray) * exp(-22.0 * gap);
  float shade = exp(0.75 * clamp(relief, -1.7, 1.0));
  float body = (0.45 + 0.9 * clamp(0.5 + f, 0.0, 1.4)) * shade;

  // Each bundle throws a shadow on the next.
  float shadow = 1.0 - 0.75 * loose * (0.67 + 0.65 * trait.z) * over * exp(-9.0 * across.y);

  vec3 col = tint * wave * wave * body * shadow;
  float glint = max(relief, 0.0);
  col += 0.1 * glint * glint * (0.25 + tint) * dome;
  // Single hairs flash as the light turns.
  float flash = 0.5 + 0.5 * cos(7.0 * abs(r) + 9.0 * f - 2.0 * uPhase + 6.0 * trait.y);
  col += 14.0 * hair * hair * hair * flash * flash * (0.2 + tint) * (0.2 + wave * wave);
  col *= 1.0 - 0.55 * exp(-gap / (0.003 + pixel));
  // What little gets through where it should be dark.
  col += vec3(0.014, 0.019, 0.032) * body;

  // The rim is brightest, where it is still growing.
  col *= 1.0 + 1.3 * exp(-max(tip, 0.0) * 14.0);
  return mix(melt, col, grown);
}

void main() {
  float pixel = 2.0 / min(uResolution.x, uResolution.y);
  vec2 screen = (gl_FragCoord.xy - 0.5 * uResolution) * pixel;
  if (uResolution.y > uResolution.x) screen = vec2(screen.y, -screen.x);
  vec2 focus = vec2(uFocusX, uFocusY);
  float c = cos(uAxis);
  float s = sin(uAxis);
  // Growth space: the first crystal at the origin, its long axis along x.
  vec2 p = mat2(c, -s, s, c) * (screen - focus) * uScale;
  pixel *= uScale;

  // The melt flows in three shears. Unlike a free displacement they never
  // fold the plane, and a direction can be brought back exactly. Each wave is
  // shorter and weaker, and no multiple of another, so the bends never repeat.
  const vec3 WAVES = vec3(1.5, 2.1, 3.3);
  vec3 start = uMelt * vec3(1.0, 2.0, 3.0);
  vec3 rest = sin(start);
  vec3 bend = uFlow * (0.6 + 0.8 * uFlow) * vec3(1.0, 0.46, 0.27);
  vec3 size = bend / WAVES;
  float a = WAVES.x * p.x + start.x;
  p.y += size.x * (sin(a) - rest.x);
  bend.x *= cos(a);
  a = WAVES.y * p.y + start.y;
  p.x += size.y * (sin(a) - rest.y);
  bend.y *= cos(a);
  a = WAVES.z * p.x + start.z;
  p.y += size.z * (sin(a) - rest.z);
  bend.z *= cos(a);

  float ratio = exp2(1.3 * uStretch);
  p *= vec2(1.0 / ratio, ratio);

  // A point belongs to the crystal that reached it first. Two of them
  // started long before the others. The third number tells crystals apart,
  // and is negative for the only one that turns the other way.
  float lead = uLead * (0.9 + 1.1 * uLead * uLead);
  vec2 other = vec2(uOtherX, uOtherY);
  vec3 one = vec3(p, 0.5);
  vec3 two = vec3(p - other, -0.2);
  float first = length(one.xy) - lead;
  float second = length(two.xy) - 0.55 * lead;
  if (second < first) {
    vec3 v = one;
    one = two;
    two = v;
    float d = first;
    first = second;
    second = d;
  }
  float third = 9.0;
  // How far the growth has come. Everything later than this is still liquid.
  float until = mix(0.3 - lead, 1.45, pow(uGrowth, 1.8)) + 0.04 * sin(uPhase);
  // The small ones never get far into those two.
  if (first > -0.25) {
    vec2 cell = floor(p);
    // How far away each column and each row of cells is, squared. A crystal
    // starts within 0.38 of the middle of its cell.
    vec3 columns = max(abs(p.x - cell.x - vec3(-0.5, 0.5, 1.5)) - 0.38, 0.0);
    vec3 rows = max(abs(p.y - cell.y - vec3(-0.5, 0.5, 1.5)) - 0.38, 0.0);
    columns *= columns;
    rows *= rows;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      // Most cells are too far away for their crystal to be the nearest or
      // to end close by, or to make a corner of three.
      float near = min(first + 0.3, second + 0.12);
      if (columns[i + 1] + rows[j + 1] > near * near) continue;
      vec2 at = cell + vec2(float(i), float(j));
      vec3 h = hash3(at + uMelt);
      // Not on the rim of its cell, or a nearer one could hide two cells away.
      at += 0.12 + 0.76 * h.xy;
      float late = 0.55 * h.z * h.z;
      vec3 v = vec3(p - at, fract(7.0 * h.x + 3.0 * h.y));
      float d = length(v.xy) + late;
      if (d >= second) {
        third = min(third, d);
        continue;
      }
      // One that starts right where a large one arrives gets no room to grow.
      float room = min(length(at) - lead, length(at - other) - 0.55 * lead);
      if (room < late + 0.2) continue;
      if (d < first) {
        third = second;
        second = first;
        two = one;
        first = d;
        one = v;
      } else {
        third = second;
        second = d;
        two = v;
      }
    }
  }
  // Where two fronts meet, the border bows and their needles interlock, but
  // not in a corner that belongs to three.
  float gap = second - first;
  vec2 across = normalize(one.xy) - normalize(two.xy);
  if (gap < 0.25) {
    gap += 0.25 * dot(across, across) * (1.0 - gap / 0.25)
      * smoothstep(0.0, 0.12, third - second)
      * (front(two.xy, two.z, pixel) - front(one.xy, one.z, pixel));
    if (gap < 0.0) {
      vec3 v = one;
      one = two;
      two = v;
      gap = -gap;
      first = second;
    }
  }
  // Film and light are strongest near the main crystal, a little towards the
  // middle. A crystal outside the picture leaves its light inside.
  vec2 off = screen - 0.65 * focus / max(1.0, 1.2 * length(focus));
  float far = dot(off, off);
  float dome = exp(-0.42 * far);
  vec3 col = silk(one, gap, until - first, dome, bend, ratio, pixel);
  // The border runs through this pixel, so it shows some of both.
  float steep = length(straightenGradient(across * vec2(1.0 / ratio, ratio), bend));
  float reach = gap / (0.8 * pixel * steep + 1e-5);
  if (reach < 1.0) {
    col = mix(silk(two, gap, until - first, dome, bend, ratio, pixel), col, 0.5 + 0.5 * reach);
  }

  // The light shrinks with the main crystal, so that zooming out does not
  // bring up a crowd around it.
  float pool = exp(-(0.3 + 0.2 * uScale * uScale * uScale) * far);
  col *= 0.06 + 0.8 * pool * (0.45 + 0.55 * pool);
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
  // Roll off by the strongest channel as well as each on its own. The first
  // alone looks flat, and the second alone turns every highlight white.
  float peak = max(col.r, max(col.g, col.b)) + 1e-4;
  col = mix(1.0 - exp(-1.6 * col), col * (1.0 - exp(-1.6 * peak)) / peak, 0.3);
  gl_FragColor = vec4(col + (grain - 0.5) * 0.01, 1.0);
}
`;

const percent = (v: number) => `${Math.round(v * 100)}%`;

type Span = [min: number, max: number];

const SHAPES: {
  share: number;
  lead: Span;
  scale: Span;
  stretch: Span;
  flow: Span;
}[] = [
  // Silk that sweeps in from a crystal outside the picture.
  {
    share: 0.2,
    lead: [0.8, 1],
    scale: [0.6, 1],
    stretch: [0.1, 0.7],
    flow: [0.35, 0.95],
  },
  // One giant fan.
  {
    share: 0.26,
    lead: [0.63, 0.88],
    scale: [0.8, 1.4],
    stretch: [0, 0.38],
    flow: [0.2, 0.7],
  },
  // Long sheaves.
  {
    share: 0.2,
    lead: [0.25, 0.7],
    scale: [0.9, 1.4],
    stretch: [0.44, 0.83],
    flow: [0.15, 0.6],
  },
  // Combed waves.
  {
    share: 0.22,
    lead: [0.46, 0.8],
    scale: [0.8, 1.25],
    stretch: [0.22, 0.7],
    flow: [0.65, 1],
  },
  // Two large ones, close up.
  {
    share: 0.07,
    lead: [0.36, 0.64],
    scale: [0.55, 0.8],
    stretch: [0.1, 0.51],
    flow: [0.3, 0.8],
  },
  // Many small crystals around a large one.
  {
    share: 0.05,
    lead: [0.55, 0.77],
    scale: [1.2, 1.5],
    stretch: [0, 0.4],
    flow: [0.2, 0.7],
  },
];

const FILMS: { share: number; thickness: Span; plate: Span }[] = [
  // Steel, pale gold and amber.
  { share: 0.1, thickness: [0.14, 0.21], plate: [0.2, 0.7] },
  { share: 0.24, thickness: [0.24, 0.31], plate: [0.2, 0.75] },
  { share: 0.18, thickness: [0.32, 0.4], plate: [0.2, 0.7] },
  // Ember and violet, blue, teal.
  { share: 0.2, thickness: [0.42, 0.55], plate: [0.3, 0.9] },
  { share: 0.18, thickness: [0.56, 0.72], plate: [0.4, 1] },
  { share: 0.1, thickness: [0.74, 0.88], plate: [0.5, 1] },
];

export const crystal: Shader = {
  id: "crystal",
  name: "Crystal",
  alt: "Crystals of fine needles glowing between crossed polarisers",
  loopSeconds: 40,
  startTime: 3,
  fragment: FRAGMENT,
  variation: (seed) => {
    if (seed === 0) {
      return {
        uPolariser: 0.694,
        uThickness: 0.576,
        uPlate: 0.983,
        uLead: 0.569,
        uGrowth: 0.615,
        uTwist: 0.566,
        uScale: 1.431,
        uStretch: 0.002,
        uWaist: 0.413,
        uFlow: 0.18,
        uAxis: -0.333,
        uFocusX: 0.156,
        uFocusY: -0.136,
        uOtherX: -1.882,
        uOtherY: 0.076,
        uMelt: 689,
      };
    }
    const { between, whole } = dice(seed);
    const pick = <T extends { share: number }>(options: T[]) => {
      let roll = between(0, 1);
      return options.find((o) => (roll -= o.share) < 0) ?? options[0];
    };
    const shape = pick(SHAPES);
    const film = pick(FILMS);
    const scale = between(...shape.scale);
    const sweeps = shape === SHAPES[0];
    // Most are still growing. Those look best round, and whole in the picture.
    const grows = !sweeps && between(0, 1) < 0.8;
    const growth = grows ? between(0.43, 0.71) : 1;
    const twist = between(0, 1) < 0.2 ? 0 : between(0.2, grows ? 0.75 : 0.45);
    const stretch = between(...shape.stretch) * (grows ? 0.45 : 1);
    // Never upright, where long sheaves look like curtains.
    const axis = between(-1.05, 1.05);
    const side = between(0, 1) < 0.5 ? -1 : 1;
    const above = sweeps && between(0, 1) < 0.5;
    let focusX = side * between(0.1, grows ? 0.7 : 0.9);
    let focusY = between(-0.45, 0.45) * (grows ? 0.6 : 1);
    if (above) focusY = Math.sign(focusY) * between(0.95, 1.3);
    else if (sweeps) focusX = side * between(1.65, 2.1);
    // The second crystal starts across the middle from the first. The shader
    // wants its place before the growth was stretched and turned.
    const x = -side * (sweeps ? between(1, 1.9) : between(0.95, 1.5));
    const y = between(-0.6, 0.6) - focusY;
    const cos = Math.cos(axis);
    const sin = Math.sin(axis);
    const ratio = 2 ** (1.3 * stretch);
    return {
      uPolariser: between(0, Math.PI),
      uThickness: between(...film.thickness),
      uPlate: between(...film.plate),
      uLead: between(...shape.lead),
      uGrowth: growth,
      uTwist: twist,
      uScale: scale,
      uStretch: stretch,
      uWaist: Math.max(0, between(-0.25, 2.2)),
      uFlow: between(...shape.flow) * (grows ? 0.6 : 1),
      uAxis: axis,
      uFocusX: focusX,
      uFocusY: focusY,
      uOtherX: ((x * cos + y * sin) * scale) / ratio,
      uOtherY: (y * cos - x * sin) * scale * ratio,
      uMelt: whole(0, 999),
    };
  },
  controls: [
    {
      name: "polariser",
      uniform: "uPolariser",
      min: 0,
      max: Math.PI,
      step: Math.PI / 180,
      minor: Math.PI / 36,
      major: Math.PI / 12,
      endless: true,
      format: (v) => `${Math.round((v * 180) / Math.PI)}°`,
    },
    {
      name: "thickness",
      uniform: "uThickness",
      min: 0.1,
      max: 1,
      step: 0.005,
      minor: 0.02,
      major: 0.1,
      format: (v) => `${Math.round(v * 1000)} nm`,
    },
    {
      name: "plate",
      uniform: "uPlate",
      min: 0,
      max: 1,
      step: 0.01,
      format: percent,
    },
    {
      name: "growth",
      uniform: "uGrowth",
      min: 0,
      max: 1,
      step: 0.01,
      format: percent,
    },
    {
      name: "twist",
      uniform: "uTwist",
      min: 0,
      max: 1,
      step: 0.01,
      format: percent,
    },
    {
      name: "scale",
      uniform: "uScale",
      min: 0.4,
      max: 1.6,
      step: 0.01,
      format: (v) => `${v.toFixed(2)}×`,
    },
    {
      name: "stretch",
      uniform: "uStretch",
      min: 0,
      max: 1,
      step: 0.01,
      format: percent,
    },
    {
      name: "flow",
      uniform: "uFlow",
      min: 0,
      max: 1,
      step: 0.01,
      format: percent,
    },
  ],
};
