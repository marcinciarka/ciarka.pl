import { download, stampedName, type ExportSize } from "../lib/exportImage";
import { encodeLoop } from "../lib/exportVideo";
import { createRenderer } from "./renderer";
import type { Shader } from "./shader";

export type Picture = {
  shader: Shader;
  seed: number;
  uniforms: Record<string, number>;
  time: number;
};

// Twice the aurora's rate: these move much faster.
export const VIDEO_FPS = 60;

/** Frames in one full loop at a speed given in octaves. */
export function videoFrames(loopSeconds: number, speed: number): number {
  return Math.round((loopSeconds / 2 ** speed) * VIDEO_FPS);
}

/** An off-screen renderer of an exact size, or an error for the reader. */
function openRenderer({ width, height }: ExportSize, shader: Shader) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const renderer = createRenderer(canvas, shader);
  const gl = canvas.getContext("webgl");
  // Frees the GPU memory now; browsers also cap the number of live contexts.
  const destroy = () => gl?.getExtension("WEBGL_lose_context")?.loseContext();
  // A browser may silently hand back a smaller drawing buffer than asked for
  // when the GPU cannot fit it; that would export the wrong size.
  if (
    !renderer ||
    gl?.drawingBufferWidth !== width ||
    gl.drawingBufferHeight !== height
  ) {
    destroy();
    throw new Error(`This device can't render ${width} × ${height}.`);
  }
  return { canvas, draw: renderer.draw, destroy };
}

/** Downloads the moment on screen, redrawn at `size`. */
export async function exportPng(
  { shader, seed, uniforms, time }: Picture,
  size: ExportSize,
): Promise<void> {
  const { canvas, draw, destroy } = openRenderer(size, shader);
  try {
    draw(uniforms, time, true);
    // Same task as the draw: the buffer is cleared once the browser composites.
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!blob) throw new Error("The browser could not encode the image.");
    const slug = `${shader.id}-${seed}-t${time.toFixed(3)}`;
    download(blob, stampedName(slug, size, new Date(), "png"));
  } finally {
    destroy();
  }
}

/** Downloads one full loop as a video that starts on the moment on screen. The
 *  animation repeats exactly, so the last frame leads straight into the first. */
export async function exportMp4(
  { shader, seed, uniforms, time }: Picture,
  size: ExportSize,
  speed: number,
  onProgress: (done: number) => void,
): Promise<void> {
  const frames = videoFrames(shader.loopSeconds, speed);
  const open = () => {
    const { canvas, draw, destroy } = openRenderer(size, shader);
    return {
      canvas,
      destroy,
      draw: (i: number) =>
        draw(uniforms, time + (i / frames) * shader.loopSeconds, true),
    };
  };
  const blob = await encodeLoop(size, VIDEO_FPS, frames, open, onProgress);
  const slug = `${shader.id}-${seed}`;
  download(blob, stampedName(slug, size, new Date(), "mp4"));
}
