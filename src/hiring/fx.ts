// The game's effects layer. The 160x90 canvas that scene.ts paints stays the
// source of truth: every frame it is uploaded as a texture and drawn again on
// #fx at screen resolution, with glow, an aurora sky and the hit and fail
// effects on top. Every effect is worked out once per game pixel and its
// ramps are cut into dithered steps, so the result still reads as pixel art.
// main.ts reports events (fx.hit, fx.fail, ...) and calls fx.draw once per
// frame from its own loop.
//
// Without WebGL, after a lost context, or with ?nofx in the URL, #fx stays
// hidden and the plain canvas shows exactly as it did before this file.

import { compileShader, linkProgram } from "../lib/shader";
import { BEAT_MS, NOTES, multiplier } from "./course";
import { HIT_X, HIT_Y, VIEW_H, VIEW_W } from "./scene";
import { GROUND } from "./scenery";

// ---- Tuning -----------------------------------------------------------------
// Strengths are shares of full brightness unless they say otherwise.

/** Glow around bright pixels at ×1, and how much more at the top multiplier. */
const GLOW = 0.55;
const GLOW_HEAT = 0.55;
/** Pixels darker than this get no glow, so props stay flat. */
const GLOW_FROM = 0.45;
/** Aurora over the dark sky at ×1, and how much more at the top multiplier. */
const SKY = 0.16;
const SKY_HEAT = 0.16;
/** Extra colour saturation at the top multiplier. */
const SATURATION_HEAT = 0.3;
const VIGNETTE = 0.35;
/** Extra darkening of the plain ground along the bottom edge. */
const VIGNETTE_GROUND = 0.25;
/** Rows at the top and bottom over which the picture dissolves into the
 *  page. PAGE in the shader is the page colour in hiring.css. */
const EDGE_ROWS = 9;
/** Ramps are cut into steps this big and dithered between them: the light
 *  added to the sky, the glow, and the vignette. Bigger is chunkier. */
const LIGHT_STEP = 0.03;
const GLOW_STEP = 0.08;
const SHADE_STEP = 0.06;
/** Background lift on each beat in the first round, and added per round. */
const BEAT_PULSE = 0.02;
const BEAT_PULSE_ROUND = 0.005;

/** Per grade, OK, GREAT, PERFECT: how far the shockwave travels in game
 *  pixels, its brightness and the number of sparks. It is a one-pixel ring
 *  that breaks up into a dither as it fades, and it starts RING_FROM out from
 *  the target, so it never sits on the man. Nothing during play moves or
 *  bends the picture: the target and the notes have to stay put. */
const RING_FROM = 7;
const RING_RADIUS = [16, 24, 36];
const RING_STRENGTH = [0.45, 0.7, 1];
const SPARKS = [3, 6, 12];
const RING_MS = 380;
const SPARK_MS = 450;
/** PERFECT adds this much white over the whole picture. Additive, so the man
 *  stays the brightest thing on screen, and at most one flash per
 *  FLASH_GAP_MS, which keeps it under three a second. */
const FLASH = 0.09;
const FLASH_MS = 110;
const FLASH_GAP_MS = 340;

/** The fail hit: how long it lasts, shake and colour split in game pixels,
 *  the glitch, and the cold grey it settles into. */
const FAIL_MS = 700;
const FAIL_SHAKE = 3;
const FAIL_SPLIT = 2.5;
const FAIL_GLITCH = 1;
const FAIL_GREY = 0.85;
const FAIL_DIM = 0.3;

const COMBO_MS = 520;
const OFFER_MS = 1400;
const SCENE_MS = 380;

const TOP_MULTIPLIER = multiplier(NOTES.length - 1);

// ---- Envelopes (pure, tested in fx.test.ts) ---------------------------------

/** 1 at the moment of an event, easing out to 0 after `ms`. 0 outside that. */
export const fade = (since: number, ms: number) =>
  since >= 0 && since < ms ? (1 - since / ms) ** 2 : 0;

/** Background lift `t` ms into the course, peaking on every beat. */
export const beatPulse = (t: number, round: number) =>
  t < 0
    ? 0
    : Math.exp(-((t % BEAT_MS) / BEAT_MS) * 6) *
      (BEAT_PULSE + Math.max(0, round) * BEAT_PULSE_ROUND);

/** When the last PERFECT flash started, after a PERFECT at `now`. */
export const nextFlash = (now: number, last: number) =>
  now - last >= FLASH_GAP_MS ? now : last;

// ---- Shaders ----------------------------------------------------------------

const f = (n: number) => n.toFixed(4);

const VERTEX = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// Glow runs at half the game's resolution, 80x45, in two blur passes. Each
// cell averages a 2x2 block, so a one-pixel line never falls between samples.
const GLOW_X = `
precision mediump float;
uniform sampler2D uTex;
varying vec2 vUv;
const vec2 PX = vec2(${f(1 / VIEW_W)}, ${f(1 / VIEW_H)});
vec3 bright(vec2 uv) {
  vec3 c = texture2D(uTex, uv).rgb;
  return c * smoothstep(${f(GLOW_FROM)}, 0.85, dot(c, vec3(0.299, 0.587, 0.114)));
}
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -4; i <= 4; i++) {
    float k = float(i);
    float w = exp(-k * k / 8.0);
    vec2 uv = vUv + vec2(k * 2.0 * PX.x, 0.0);
    sum += w * 0.25 * (bright(uv - PX * 0.5) + bright(uv + PX * 0.5) +
      bright(uv + PX * vec2(0.5, -0.5)) + bright(uv + PX * vec2(-0.5, 0.5)));
    total += w;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}`;

const GLOW_Y = `
precision mediump float;
uniform sampler2D uTex;
varying vec2 vUv;
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -4; i <= 4; i++) {
    float k = float(i);
    float w = exp(-k * k / 8.0);
    sum += w * texture2D(uTex, vUv + vec2(0.0, k / ${f(VIEW_H / 2)})).rgb;
    total += w;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}`;

// The final picture. highp where the phone has it: the hash below breaks in
// mediump. Positions are in game pixels with y down, as in scene.ts.
const FINAL = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uGame;
uniform sampler2D uPrev;
uniform sampler2D uGlow;
uniform float uTime;
uniform float uGlowGain;
uniform float uHeat;
uniform float uPulse;
uniform vec2 uShake;
uniform float uSplit;
uniform vec2 uGlitch;    // strength, seed
uniform vec2 uRing;      // radius, strength
uniform vec3 uRingColor;
uniform vec3 uSpark;     // age in seconds, count, seed
uniform vec3 uFlash;
uniform vec3 uCombo;     // progress, strength, seed
uniform float uFail;
uniform float uOffer;
uniform float uScene;    // share of pixels still showing the previous scene
uniform float uShown;    // share of the picture's width the screen shows
varying vec2 vUv;

const vec2 VIEW = vec2(${f(VIEW_W)}, ${f(VIEW_H)});
const vec2 HIT = vec2(${f(HIT_X)}, ${f(HIT_Y)});
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
const vec3 AURORA_1 = vec3(0.208, 0.878, 0.761);
const vec3 AURORA_2 = vec3(0.486, 0.424, 0.965);
const vec3 EMBER = vec3(1.0, 0.706, 0.329);
const vec3 PAGE = vec3(0.008, 0.012, 0.024);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

// A 4x4 ordered dither, 0 to 1, fixed to the game's pixel grid.
float bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x / 2.0 + a.y * a.y * 0.75);
}
float bayer(vec2 a) {
  return bayer2(0.5 * a) * 0.25 + bayer2(a);
}
vec3 steps(vec3 v, float size, float dither) {
  return floor(v / size + dither) * size;
}

float band(float d, float width) {
  d /= width;
  return exp(-d * d);
}

// Two slow curtains, aurora-1 over aurora-2, with fine vertical rays. Sines
// only, so it costs a phone little.
vec3 aurora(vec2 uv, float t) {
  float bend = sin(uv.x * 2.3 - t * 0.3) * 1.5;
  float rays = 0.6 + 0.4 * sin(uv.x * 41.0 + sin(uv.x * 9.0 + t * 0.5) * 3.0);
  float high = band(uv.y - 0.2 - 0.07 * sin(uv.x * 5.0 + t * 0.4 + bend), 0.09);
  float low = band(uv.y - 0.4 - 0.08 * sin(uv.x * 3.1 - t * 0.25 + bend * 0.6), 0.13);
  return AURORA_1 * high * rays + AURORA_2 * low * (0.7 + 0.3 * rays);
}

void main() {
  // One answer per game pixel, taken at its centre.
  vec2 cell = floor(vec2(vUv.x, 1.0 - vUv.y) * VIEW);
  vec2 at = cell + 0.5;
  vec2 uv = at / VIEW;
  float dither = bayer(cell);
  vec2 gp = at + uShake;

  // Fail: slices of the picture jump sideways, by whole pixels.
  float slice = floor(at.y / 4.0);
  gp.x += floor(uGlitch.x * step(0.6, hash(vec2(slice, uGlitch.y))) *
    (hash(vec2(uGlitch.y, slice)) - 0.5) * 20.0 + 0.5);

  // Hit: a ring out from the target, thinning into a dither as it fades.
  float dist = length(at - HIT);
  float ring = step(abs(dist - uRing.x), 0.8) * step(${f(RING_FROM)}, dist) *
    float(uRing.y * 1.5 > dither);

  vec3 col = vec3(
    texture2D(uGame, (gp + vec2(uSplit, 0.0)) / VIEW).r,
    texture2D(uGame, gp / VIEW).g,
    texture2D(uGame, (gp - vec2(uSplit, 0.0)) / VIEW).b);
  if (hash(cell + 0.37) < uScene) col = texture2D(uPrev, gp / VIEW).rgb;

  // Light is added to dark pixels only, so it never washes over the man, the
  // notes or the props.
  float dark = 1.0 - smoothstep(0.08, 0.22, dot(col, LUMA));
  float sky = 1.0 - smoothstep(${f(GROUND - 8)}, ${f(GROUND)}, at.y);
  vec3 light = aurora(uv, uTime) * ${f(SKY)} * (1.0 + ${f(SKY_HEAT / SKY)} * uHeat + uPulse * 8.0) * sky;
  light += mix(AURORA_2, AURORA_1, uv.x) * uPulse;

  // Multiplier up: speed lines out of the man and an aurora sweep.
  if (uCombo.y > 0.0) {
    vec2 q = at - HIT;
    float r = length(q);
    float spoke = step(0.8, hash(vec2(floor(atan(q.y, q.x) * 24.0), uCombo.z)));
    float front = uCombo.x * 200.0;
    float lines = spoke * smoothstep(front - 40.0, front, r) * (1.0 - smoothstep(front, front + 3.0, r));
    float sweep = band(uv.x + uv.y * 0.35 - uCombo.x * 1.7 + 0.25, 0.09);
    light += (mix(AURORA_1, AURORA_2, hash(vec2(uCombo.z, floor(r)))) * lines * 0.5 +
      mix(AURORA_1, AURORA_2, uv.y) * sweep * 0.5) * uCombo.y;
  }

  // Offer: warm rays rising behind the man and gold sparkles drifting up,
  // one game pixel each.
  if (uOffer > 0.0) {
    vec2 q = at - vec2(${f(HIT_X)}, ${f(GROUND + 4)});
    float ang = atan(q.x, -q.y);
    float rays = pow(0.5 + 0.5 * sin(ang * 13.0 + uTime * 0.7), 6.0) *
      (1.0 - smoothstep(0.6, 1.5, abs(ang))) * exp(-length(q) / 80.0) * smoothstep(6.0, 24.0, length(q));
    vec2 p = floor(at) + vec2(0.0, floor(uTime * 14.0));
    vec2 cell = floor(p / 6.0);
    vec2 spot = floor(vec2(hash(cell), hash(cell + 9.1)) * 6.0);
    float sparkle = step(0.8, hash(cell + 3.3)) *
      step(length(p - cell * 6.0 - spot), 0.1) *
      (0.6 + 0.4 * sin(uTime * 7.0 + hash(cell) * 40.0));
    light += (EMBER * rays * 0.6 + mix(EMBER, vec3(1.0), 0.4) * sparkle) * uOffer;
  }
  col += steps(light * dark, ${f(LIGHT_STEP)}, dither);

  // The ring itself, and sparks thrown up out of the hit box.
  col += uRingColor * ring * 0.8;
  if (uSpark.y > 0.0) {
    for (int i = 0; i < 12; i++) {
      float k = float(i);
      if (k >= uSpark.y) break;
      float a = 6.2832 * hash(vec2(k, uSpark.z));
      float speed = 30.0 + 50.0 * hash(vec2(uSpark.z, k));
      vec2 p = HIT + vec2(cos(a), sin(a)) * (${f(RING_FROM)} + speed * uSpark.x) +
        vec2(0.0, 90.0 * uSpark.x * uSpark.x);
      if (floor(p) == floor(at)) col += uRingColor * (1.0 - uSpark.x / ${f(SPARK_MS / 1000)});
    }
  }

  // Glow, warmer once the offer is in.
  col += steps(texture2D(uGlow, gp / VIEW).rgb * uGlowGain *
    mix(vec3(1.0), EMBER * 1.4, uOffer * 0.7), ${f(GLOW_STEP)}, dither);

  float l = dot(col, LUMA);
  col = mix(vec3(l), col, 1.0 + ${f(SATURATION_HEAT)} * uHeat);
  // Fail: drained to a cold grey-red and dimmed.
  col = mix(col, l * vec3(1.05, 0.8, 0.84), uFail * ${f(FAIL_GREY)});
  col *= 1.0 - uFail * ${f(FAIL_DIM)};
  col += uFlash;

  vec2 v = (vec2(uv.x / uShown, uv.y) - 0.5) * vec2(1.3, 1.6);
  float shade = ${f(VIGNETTE)} * smoothstep(0.3, 1.1, dot(v, v)) +
    ${f(VIGNETTE_GROUND)} * smoothstep(${f((GROUND + 6) / VIEW_H)}, 1.0, uv.y);
  col *= 1.0 - floor(shade / ${f(SHADE_STEP)} + dither) * ${f(SHADE_STEP)};
  // The band melts into the page above and below it, in dithered steps, so
  // it has no edge.
  float edge = max(1.0 - at.y / ${f(EDGE_ROWS)}, 1.0 - (VIEW.y - at.y) / ${f(EDGE_ROWS)});
  if (edge > dither) col = PAGE;
  gl_FragColor = vec4(col, 1.0);
}`;

const UNIFORMS = [
  "uTime",
  "uGlowGain",
  "uHeat",
  "uPulse",
  "uShake",
  "uSplit",
  "uGlitch",
  "uRing",
  "uRingColor",
  "uSpark",
  "uFlash",
  "uCombo",
  "uFail",
  "uOffer",
  "uScene",
  "uShown",
] as const;

/** Ring and spark colour per grade: text, aurora-1, ember. */
const GRADE_COLOR = [
  [0.914, 0.933, 0.969],
  [0.208, 0.878, 0.761],
  [1, 0.706, 0.329],
];

// Texture units, bound once at setup and never moved.
const GAME_UNIT = 0;
const PREV_UNIT = 1;
const GLOW_X_UNIT = 2;
const GLOW_UNIT = 3;

type Gl = WebGLRenderingContext;

function setup(gl: Gl) {
  try {
    const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX);
    const program = (source: string, samplers: Record<string, number>) => {
      const p = linkProgram(
        gl,
        vertex,
        compileShader(gl, gl.FRAGMENT_SHADER, source),
        "aPos",
      );
      gl.useProgram(p);
      for (const name in samplers) {
        gl.uniform1i(gl.getUniformLocation(p, name), samplers[name]);
      }
      return p;
    };
    const texture = (unit: number, filter: number, w: number, h: number) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        w,
        h,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      return t;
    };
    const target = (t: WebGLTexture | null) => {
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        t,
        0,
      );
      return fb;
    };

    // Nearest filtering keeps the game's pixels sharp. The glow is blurred
    // smoothly here and cut into steps when it is drawn.
    texture(GAME_UNIT, gl.NEAREST, VIEW_W, VIEW_H);
    texture(PREV_UNIT, gl.NEAREST, VIEW_W, VIEW_H);
    const glowX = target(
      texture(GLOW_X_UNIT, gl.LINEAR, VIEW_W / 2, VIEW_H / 2),
    );
    const glow = target(texture(GLOW_UNIT, gl.LINEAR, VIEW_W / 2, VIEW_H / 2));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0 + GAME_UNIT);

    // One triangle that covers the screen.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const final = program(FINAL, {
      uGame: GAME_UNIT,
      uPrev: PREV_UNIT,
      uGlow: GLOW_UNIT,
    });
    const u = Object.fromEntries(
      UNIFORMS.map((name) => [name, gl.getUniformLocation(final, name)]),
    ) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
    return {
      glowXProgram: program(GLOW_X, { uTex: GAME_UNIT }),
      glowYProgram: program(GLOW_Y, { uTex: GLOW_X_UNIT }),
      final,
      glowX,
      glow,
      u,
    };
  } catch (error) {
    console.warn("Game effects are off:", error);
    return null;
  }
}

/** Something with a course clock: main.ts passes its Course. */
type Beat = { startedAt: number; stage: number };

export function initFx(source: HTMLCanvasElement, out: HTMLCanvasElement) {
  const stage = out.parentElement!;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const gl = new URLSearchParams(location.search).has("nofx")
    ? null
    : out.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
      });
  let res = gl && setup(gl);
  stage.classList.toggle("has-fx", !!res);

  if (gl) {
    out.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      res = null;
      stage.classList.remove("has-fx");
    });
    out.addEventListener("webglcontextrestored", () => {
      res = setup(gl);
      stage.classList.toggle("has-fx", !!res);
    });
  }

  // #fx is hidden until it works, so size it after the game canvas, which
  // always has a layout. Applied in draw, so the cleared buffer is never shown.
  let width = 0;
  let height = 0;
  // The stage crops the picture on its right, by an amount that depends on
  // the screen. The vignette is centred on the part that shows.
  let shown = 1;
  const sizes = new ResizeObserver(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.round(source.clientWidth * dpr);
    height = Math.round(source.clientHeight * dpr);
    shown = Math.min(1, stage.clientWidth / (source.clientWidth || 1));
  });
  sizes.observe(source);
  sizes.observe(stage);

  let hitAt = -Infinity;
  let grade = 0;
  let seed = 0;
  let flashAt = -Infinity;
  let comboAt = -Infinity;
  let failAt = -Infinity;
  let offerAt = -Infinity;
  let sceneAt = -Infinity;
  let heat = 0;
  let heatTarget = 0;

  return {
    hit(g: number) {
      const now = performance.now();
      hitAt = now;
      grade = g;
      seed = Math.random() * 100;
      if (g === 2) flashAt = nextFlash(now, flashAt);
    },
    combo(by: number) {
      comboAt = performance.now();
      heatTarget = (by - 1) / (TOP_MULTIPLIER - 1);
    },
    fail() {
      failAt = performance.now();
    },
    offer() {
      offerAt = performance.now();
    },
    /** A new scene: the old picture dissolves and the run's effects reset. */
    scene() {
      sceneAt = performance.now();
      hitAt = comboAt = failAt = offerAt = -Infinity;
      heatTarget = 0;
      if (!res || !gl) return;
      gl.activeTexture(gl.TEXTURE0 + PREV_UNIT);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source,
      );
      gl.activeTexture(gl.TEXTURE0 + GAME_UNIT);
    },
    draw(now: number, beat: Beat | null) {
      if (!res || !gl || !width) return;
      if (out.width !== width || out.height !== height) {
        out.width = width;
        out.height = height;
      }
      const motion = still.matches ? 0 : 1;
      const { u } = res;

      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source,
      );
      gl.viewport(0, 0, VIEW_W / 2, VIEW_H / 2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, res.glowX);
      gl.useProgram(res.glowXProgram);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, res.glow);
      gl.useProgram(res.glowYProgram);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.useProgram(res.final);

      heat += (heatTarget - heat) * 0.05;
      const failed = failAt > -Infinity;
      const offered = offerAt > -Infinity;
      const fail = failed ? Math.min(1, (now - failAt) / 250) : 0;
      const offer = offered ? Math.min(1, (now - offerAt) / OFFER_MS) : 0;
      const failHit = fade(now - failAt, FAIL_MS) * motion;
      const sinceHit = now - hitAt;
      const ring = sinceHit < RING_MS ? sinceHit / RING_MS : 1;
      const combo = (now - comboAt) / COMBO_MS;
      const color = GRADE_COLOR[grade];

      // A still screen keeps the sky at one moment.
      gl.uniform1f(u.uTime, motion ? (now / 1000) % 1000 : 7);
      gl.uniform1f(u.uGlowGain, GLOW + GLOW_HEAT * heat + offer * 0.6);
      gl.uniform1f(u.uHeat, heat);
      gl.uniform1f(u.uShown, shown);
      gl.uniform1f(
        u.uPulse,
        beat && !failed && !offered
          ? beatPulse(now - beat.startedAt, beat.stage) * motion
          : 0,
      );
      gl.uniform2f(
        u.uShake,
        Math.round((Math.random() * 2 - 1) * FAIL_SHAKE * failHit),
        Math.round((Math.random() * 2 - 1) * FAIL_SHAKE * 0.6 * failHit),
      );
      gl.uniform1f(u.uSplit, Math.round(FAIL_SPLIT * failHit));
      gl.uniform2f(u.uGlitch, FAIL_GLITCH * failHit, Math.floor(now / 50) % 97);
      gl.uniform2f(
        u.uRing,
        RING_FROM + (RING_RADIUS[grade] - RING_FROM) * (1 - (1 - ring) ** 3),
        RING_STRENGTH[grade] * (1 - ring) ** 2 * motion,
      );
      gl.uniform3f(u.uRingColor, color[0], color[1], color[2]);
      gl.uniform3f(
        u.uSpark,
        sinceHit / 1000,
        sinceHit < SPARK_MS ? SPARKS[grade] * motion : 0,
        seed,
      );
      const white = FLASH * fade(now - flashAt, FLASH_MS) * motion;
      const red = 0.22 * fade(now - failAt, 220) * motion;
      gl.uniform3f(u.uFlash, white + red, white, white + red * 0.1);
      gl.uniform3f(
        u.uCombo,
        combo,
        combo < 1 ? (1 - combo) * motion : 0,
        comboAt % 89,
      );
      gl.uniform1f(u.uFail, fail);
      gl.uniform1f(u.uOffer, offer * (2 - offer));
      gl.uniform1f(u.uScene, fade(now - sceneAt, SCENE_MS) * motion);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
