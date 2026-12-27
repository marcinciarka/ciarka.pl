import { compileShader, linkProgram } from "../lib/shader";
import type { Shader } from "./shader";

const VERTEX_SRC = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

// Fills the canvas from the part that was drawn, reflected about its middle.
const REFLECT_SRC = `
precision highp float;
uniform sampler2D uPart;
uniform vec2 uPartSize;
uniform vec2 uResolution;
uniform vec2 uMirrored;
void main() {
  vec2 p = gl_FragCoord.xy;
  p = mix(p, min(p, uResolution - p), uMirrored);
  gl_FragColor = texture2D(uPart, p / uPartSize);
}
`;

export type Renderer = {
  /** Draws one frame at the canvas's current size. */
  draw: (uniforms: Record<string, number>, time: number) => void;
  destroy: () => void;
};

/** A program and its uniforms. Their locations are looked up once, because
 *  asking the driver for each of them every frame adds up. */
function createProgram(gl: WebGLRenderingContext, fragment: string) {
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

/** Somewhere to draw a part of the picture before it is reflected. */
function createPart(gl: WebGLRenderingContext) {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
    gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST);
  }
  // WebGL 1 needs these for sizes that are not powers of two.
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  }
  let width = 0;
  let height = 0;
  return {
    bind: (w: number, h: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      if (w === width && h === height) return;
      width = w;
      height = h;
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

/** Null when WebGL is missing or the shader does not compile. */
export function createRenderer(
  canvas: HTMLCanvasElement,
  shader: Shader,
): Renderer | null {
  // Depth and stencil would each add a full-size buffer that nothing uses.
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  let picture: ReturnType<typeof createProgram>;
  let reflect: ReturnType<typeof createProgram> | null = null;
  try {
    picture = createProgram(gl, shader.fragment);
    if (shader.symmetry) reflect = createProgram(gl, REFLECT_SRC);
  } catch (e) {
    console.error(e);
    return null;
  }
  const part = reflect && createPart(gl);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  // One triangle that covers the whole canvas.
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  return {
    draw: (uniforms, time) => {
      const { width, height } = canvas;
      gl.useProgram(picture.program);
      gl.uniform2f(picture.at("uResolution"), width, height);
      gl.uniform1f(
        picture.at("uPhase"),
        (time / shader.loopSeconds) * 2 * Math.PI,
      );
      for (const [name, value] of Object.entries(uniforms)) {
        gl.uniform1f(picture.at(name), value);
      }
      // The viewport keeps its full size, so a smaller target cuts out the
      // bottom left corner of the picture.
      gl.viewport(0, 0, width, height);
      const mirrored = shader.symmetry?.(uniforms);
      if (!mirrored || !reflect || !part) {
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return;
      }
      // The middle column of an odd width belongs to both halves.
      const partWidth = mirrored.x ? Math.ceil(width / 2) : width;
      const partHeight = mirrored.y ? Math.ceil(height / 2) : height;
      part.bind(partWidth, partHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(reflect.program);
      gl.uniform2f(reflect.at("uResolution"), width, height);
      gl.uniform2f(reflect.at("uPartSize"), partWidth, partHeight);
      gl.uniform2f(
        reflect.at("uMirrored"),
        Number(mirrored.x),
        Number(mirrored.y),
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy: () => {
      gl.deleteProgram(picture.program);
      if (reflect) gl.deleteProgram(reflect.program);
      part?.destroy();
      gl.deleteBuffer(buffer);
    },
  };
}
