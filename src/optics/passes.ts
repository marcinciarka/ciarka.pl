import { compileShader, linkProgram } from "../lib/shader";
import type { Lookup } from "./shader";

const VERTEX_SRC = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/** A program and its uniforms. Their locations are looked up once, because
 *  asking the driver for each of them every frame adds up. */
export function createProgram(gl: WebGLRenderingContext, fragment: string) {
  const program = linkProgram(
    gl,
    compileShader(gl, gl.VERTEX_SHADER, VERTEX_SRC),
    compileShader(gl, gl.FRAGMENT_SHADER, fragment),
    "aPosition",
  );
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    at: (name: string) => {
      let place = places.get(name);
      if (place === undefined) {
        place = gl.getUniformLocation(program, name);
        places.set(name, place);
      }
      return place;
    },
  };
}

/** A texture to draw on and to read from later. */
export function createTarget(
  gl: WebGLRenderingContext,
  filter: number = gl.NEAREST,
) {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const size of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
    gl.texParameteri(gl.TEXTURE_2D, size, filter);
  }
  // WebGL 1 needs these for sizes that are not powers of two.
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  }
  let width = 0;
  let height = 0;
  return {
    texture,
    bind: (w: number, h: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      if (w === width && h === height) return;
      width = w;
      height = h;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      const { TEXTURE_2D, RGBA, UNSIGNED_BYTE } = gl;
      gl.texImage2D(TEXTURE_2D, 0, RGBA, w, h, 0, RGBA, UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        TEXTURE_2D,
        texture,
        0,
      );
    },
    destroy: () => {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(framebuffer);
    },
  };
}

const LOOKUP_SIZE = 2048;

/** Draws one of a shader's `lookups` and keeps it in a texture unit of its own. */
export function createLookup(
  gl: WebGLRenderingContext,
  lookup: Lookup,
  unit: number,
) {
  const { fragment, every } =
    typeof lookup === "string" ? { fragment: lookup, every: 0 } : lookup;
  // Lets the main shader choose which of the smaller copies it reads.
  gl.getExtension("EXT_shader_texture_lod");
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  const made = createProgram(gl, fragment);
  const { TEXTURE_2D } = gl;
  gl.activeTexture(gl.TEXTURE0 + unit);
  const target = createTarget(gl, every ? gl.NEAREST : gl.LINEAR);
  if (!every) {
    gl.texParameteri(
      TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    // For surfaces seen at a slant. Only reads that give a direction use it.
    if (sharp)
      gl.texParameteri(TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  gl.activeTexture(gl.TEXTURE0);
  let drawn = "";
  return {
    unit,
    draw: (
      uniforms: Record<string, number>,
      canvas: { width: number; height: number },
    ) => {
      const used = Object.entries(uniforms).filter(([name]) => made.at(name));
      const full = every
        ? [canvas.width, canvas.height]
        : [LOOKUP_SIZE, LOOKUP_SIZE];
      const look = JSON.stringify([full, used]);
      if (look === drawn) return;
      drawn = look;
      const [width, height] = full.map((n) => Math.ceil(n / (every || 1)));
      gl.activeTexture(gl.TEXTURE0 + unit);
      target.bind(width, height);
      gl.viewport(0, 0, width, height);
      gl.useProgram(made.program);
      gl.uniform2f(made.at("uResolution"), full[0], full[1]);
      for (const [name, value] of used) gl.uniform1f(made.at(name), value);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(TEXTURE_2D, target.texture);
      if (!every) gl.generateMipmap(TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    destroy: () => {
      gl.deleteProgram(made.program);
      target.destroy();
    },
  };
}

// A little noise, or the darkest gradients would show as bands.
const GRAIN = `
float grain(vec2 p) {
  return fract(52.982 * fract(dot(p, vec2(0.06711, 0.00584)))) - 0.5;
}
`;

const LIGHT = `
float lightOf(vec3 c) {
  return dot(c, vec3(0.3, 0.55, 0.15));
}
`;

// The brightness goes along in the alpha, for the search below.
const FIRST = `${GRAIN}${LIGHT}
void main() {
  vec3 col = picture(gl_FragCoord.xy);
  gl_FragColor = vec4(col + 0.008 * grain(gl_FragCoord.xy), lightOf(col));
}
`;

// What is on the screen at last: the picture with its glow
const LAST = `
uniform sampler2D uFirst;
uniform sampler2D uGlow;
void show(vec3 col, vec2 p, vec2 size) {
  vec3 glow = 0.4 * texture2D(uGlow, p / size).rgb;
  col += glow * (1.0 - col);
  gl_FragColor = vec4(col + 0.004 * grain(p + 7.0), 1.0);
}
`;

// For stills and exports, which can take longer: wherever a pixel differs from one
// beside it, the picture is worked out for seven more places in that pixel.
const FINE = `${GRAIN}${LAST}
vec3 first(float x, float y) {
  return texture2D(uFirst, (gl_FragCoord.xy + vec2(x, y)) / uResolution).rgb;
}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec3 col = first(0.0, 0.0);
  vec3 most = max(
    max(abs(first(1.0, 0.0) - col), abs(first(-1.0, 0.0) - col)),
    max(abs(first(0.0, 1.0) - col), abs(first(0.0, -1.0) - col)));
  if (max(most.r, max(most.g, most.b)) > 0.03) {
    for (int i = 0; i < 7; i++) {
      float a = 2.4 * float(i) + 0.5;
      col += picture(p + 0.52 * sqrt((float(i) + 1.0) / 7.5) * vec2(cos(a), sin(a)));
    }
    col /= 8.0;
  }
  show(col, p, uResolution);
}
`;

// Smooths the stairs of slanted edges, after FXAA by Timothy Lottes. It follows an
// edge both ways to where the stair ends. From how far these are, it knows how much
// of this pixel belongs to the other side, and takes that much of the colour there.
// So only pixels on an edge change, and everything else stays sharp.
const SECOND = `
precision highp float;
uniform vec2 uSize;
${GRAIN}${LAST}
float light(vec2 p) {
  return texture2D(uFirst, p / uSize).a;
}
void main() {
  vec2 p = gl_FragCoord.xy;
  float m = light(p);
  float n = light(p + vec2(0, 1));
  float s = light(p - vec2(0, 1));
  float e = light(p + vec2(1, 0));
  float w = light(p - vec2(1, 0));
  float most = max(m, max(max(n, s), max(e, w)));
  float range = most - min(m, min(min(n, s), min(e, w)));
  vec2 at = p;
  if (range > max(0.02, 0.06 * most)) {
    float ne = light(p + vec2(1, 1));
    float nw = light(p + vec2(-1, 1));
    float se = light(p + vec2(1, -1));
    float sw = light(p + vec2(-1, -1));
    float level = abs(nw + sw - 2.0 * w) + 2.0 * abs(n + s - 2.0 * m) + abs(ne + se - 2.0 * e);
    float upright = abs(nw + ne - 2.0 * n) + 2.0 * abs(w + e - 2.0 * m) + abs(sw + se - 2.0 * s);
    bool flat_ = level >= upright;
    // The edge is between this pixel and the neighbour that differs more.
    float up = flat_ ? n : e;
    float down = flat_ ? s : w;
    float side = abs(up - m) >= abs(down - m) ? 1.0 : -1.0;
    float other = side > 0.0 ? up : down;
    vec2 over = flat_ ? vec2(0, side) : vec2(side, 0);
    vec2 along = flat_ ? vec2(1, 0) : vec2(0, 1);
    float middle = 0.5 * (m + other);
    float enough = 0.25 * abs(other - m);
    vec2 start = p + 0.5 * over;
    float a = 0.0;
    float b = 0.0;
    float endA = 0.0;
    float endB = 0.0;
    float stride = 1.0;
    for (int i = 0; i < 12; i++) {
      if (abs(endA) < enough) {
        a += stride;
        endA = light(start - a * along) - middle;
      }
      if (abs(endB) < enough) {
        b += stride;
        endB = light(start + b * along) - middle;
      }
      if (abs(endA) >= enough && abs(endB) >= enough) break;
      if (i > 3) stride = i > 8 ? 6.0 : 2.0;
    }
    // Only the pixels on one side of the stair change.
    float share = 0.0;
    float end = a < b ? endA : endB;
    if ((m < middle) != (end < 0.0)) share = 0.5 - min(a, b) / (a + b);
    // Steps of a single pixel have no length to go by, but stand out from around.
    float around = (2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0;
    float lone = smoothstep(0.0, 1.0, min(abs(around - m) / range, 1.0));
    at += max(share, 0.7 * lone * lone) * over;
  }
  show(texture2D(uFirst, at / uSize).rgb, p, uSize);
}
`;

// Averages the four corners of what one pixel covers. The first time, only what is
// bright stays.
const SHRINK = `
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uSize;
uniform vec2 uCell;
uniform float uBright;
vec3 look(vec2 at) {
  vec3 c = texture2D(uFrom, (gl_FragCoord.xy + at) / uSize * uCell).rgb;
  return uBright > 0.5 ? c * smoothstep(0.6, 1.0, max(c.r, max(c.g, c.b))) : c;
}
void main() {
  gl_FragColor = vec4(0.25 * (look(vec2(-0.25)) + look(vec2(0.25)) + look(vec2(0.25, -0.25)) + look(vec2(-0.25, 0.25))), 1.0);
}
`;

const BLUR = `
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uSize;
uniform vec2 uAlong;
void main() {
  vec3 sum = vec3(0.0);
  float all = 0.0;
  for (int i = -12; i <= 12; i++) {
    float x = float(i);
    float w = exp(-0.022 * x * x);
    sum += w * texture2D(uFrom, (gl_FragCoord.xy + x * uAlong) / uSize).rgb;
    all += w;
  }
  gl_FragColor = vec4(sum / all, 1.0);
}
`;

/** Draws a picture with smooth edges and a glow around its brightest parts. */
export function createPolish(gl: WebGLRenderingContext, fragment: string) {
  const first = createProgram(gl, fragment + FIRST);
  const quick = createProgram(gl, SECOND);
  // Made when it is first needed.
  let slow: ReturnType<typeof createProgram> | null = null;
  const shrink = createProgram(gl, SHRINK);
  const blur = createProgram(gl, BLUR);
  const [whole, half, small, other] = [0, 1, 2, 3].map(() =>
    createTarget(gl, gl.LINEAR),
  );
  const cover = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  return {
    /** `use` turns a program on and sets the picture's own uniforms. */
    draw: (
      width: number,
      height: number,
      fine: boolean,
      use: (program: ReturnType<typeof createProgram>) => void,
    ) => {
      const onto = (target: typeof whole, w: number, h: number) => {
        target.bind(w, h);
        gl.viewport(0, 0, w, h);
      };
      gl.activeTexture(gl.TEXTURE0);
      onto(whole, width, height);
      use(first);
      cover();

      // The glow is worked out at the same size for any picture, so that it looks
      // the same: first about 540 pixels along the short side, then 135.
      const by = Math.max(1, Math.round(Math.min(width, height) / 540));
      const w1 = Math.ceil(width / by);
      const h1 = Math.ceil(height / by);
      const w2 = Math.ceil(w1 / 4);
      const h2 = Math.ceil(h1 / 4);
      gl.useProgram(shrink.program);
      onto(half, w1, h1);
      gl.bindTexture(gl.TEXTURE_2D, whole.texture);
      gl.uniform2f(shrink.at("uSize"), width, height);
      gl.uniform2f(shrink.at("uCell"), by, by);
      gl.uniform1f(shrink.at("uBright"), 1);
      cover();
      onto(small, w2, h2);
      gl.bindTexture(gl.TEXTURE_2D, half.texture);
      gl.uniform2f(shrink.at("uSize"), w1, h1);
      gl.uniform2f(shrink.at("uCell"), 4, 4);
      gl.uniform1f(shrink.at("uBright"), 0);
      cover();
      gl.useProgram(blur.program);
      gl.uniform2f(blur.at("uSize"), w2, h2);
      onto(other, w2, h2);
      gl.bindTexture(gl.TEXTURE_2D, small.texture);
      gl.uniform2f(blur.at("uAlong"), 1, 0);
      cover();
      onto(small, w2, h2);
      gl.bindTexture(gl.TEXTURE_2D, other.texture);
      gl.uniform2f(blur.at("uAlong"), 0, 1);
      cover();

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      if (fine) slow ??= createProgram(gl, fragment + FINE);
      const second = fine && slow ? slow : quick;
      use(second);
      gl.uniform2f(second.at("uSize"), width, height);
      gl.bindTexture(gl.TEXTURE_2D, whole.texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, small.texture);
      gl.uniform1i(second.at("uGlow"), 1);
      cover();
    },
    destroy: () => {
      for (const made of [first, quick, slow, shrink, blur]) {
        if (made) gl.deleteProgram(made.program);
      }
      for (const target of [whole, half, small, other]) target.destroy();
    },
  };
}
