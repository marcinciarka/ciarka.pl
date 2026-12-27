import {
  createLookup,
  createPolish,
  createProgram,
  createTarget,
} from "./passes";
import type { Shader } from "./shader";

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
  /** Draws one frame at the canvas's current size. With `fine`, a `polished`
   *  shader takes several times as long, for better edges. */
  draw: (
    uniforms: Record<string, number>,
    time: number,
    fine?: boolean,
  ) => void;
  destroy: () => void;
};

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
  let picture: ReturnType<typeof createProgram> | null = null;
  let reflect: ReturnType<typeof createProgram> | null = null;
  let polish: ReturnType<typeof createPolish> | null = null;
  const lookups: [string, ReturnType<typeof createLookup>][] = [];
  try {
    // First, because it turns on what the main shader needs to compile.
    for (const [name, lookup] of Object.entries(shader.lookups ?? {})) {
      // The first two texture units are for the passes.
      lookups.push([name, createLookup(gl, lookup, 2 + lookups.length)]);
    }
    if (shader.polished) polish = createPolish(gl, shader.fragment);
    else picture = createProgram(gl, shader.fragment);
    if (shader.symmetry) reflect = createProgram(gl, REFLECT_SRC);
  } catch (e) {
    console.error(e);
    return null;
  }
  const part = reflect && createTarget(gl);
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
    draw: (uniforms, time, fine = false) => {
      const { width, height } = canvas;
      const use = ({ program, at }: ReturnType<typeof createProgram>) => {
        gl.useProgram(program);
        gl.uniform2f(at("uResolution"), width, height);
        gl.uniform1f(at("uPhase"), (time / shader.loopSeconds) * 2 * Math.PI);
        for (const [name, value] of Object.entries(uniforms)) {
          gl.uniform1f(at(name), value);
        }
        for (const [name, { unit }] of lookups) gl.uniform1i(at(name), unit);
      };
      for (const [, lookup] of lookups) lookup.draw(uniforms, canvas);
      if (!picture) {
        polish?.draw(width, height, fine, use);
        return;
      }
      use(picture);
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
      if (picture) gl.deleteProgram(picture.program);
      polish?.destroy();
      if (reflect) gl.deleteProgram(reflect.program);
      part?.destroy();
      for (const [, lookup] of lookups) lookup.destroy();
      gl.deleteBuffer(buffer);
    },
  };
}
