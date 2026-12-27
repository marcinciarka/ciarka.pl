import { createFrameRenderer, renderStill } from "./aurora";
import { currentFrameState, getSeed } from "./skyStore";
import type { AuroraSeed } from "./seed";
import {
  download,
  stampedName,
  type ExportKind,
  type ExportSize,
} from "./exportImage";
import { encodeLoop } from "./exportVideo";

// Mild: the sky is soft by design, so this mostly crisps the dust and the
// curtain edges. Higher values start to ring around the stars.
const SHARPEN_AMOUNT = 0.35;
// Pixels within this many levels of their neighbours' average are left
// alone, so the export dither is not amplified (that bloats the PNG) and
// only real detail like the dust gets sharpened.
const SHARPEN_THRESHOLD = 6;

// ciarka.pl-aurora-<seed>-<w>x<h>-YYYY-MM-DD-HHMMSS.<ext>, local time. The
// seed is the aurora's id (the same number the ?seed= link takes). The size
// and the seconds keep two exports of the same sky apart.
export function exportFileName(
  seed: AuroraSeed,
  size: { width: number; height: number },
  date: Date,
  ext: string,
): string {
  return stampedName(`aurora-${seed}`, size, date, ext);
}

// Unsharp mask with a 3x3 cross Laplacian over RGBA pixels: each colour
// channel moves away from the average of its four neighbours by `amount`,
// unless the Laplacian is within `threshold` (fine noise stays untouched).
// Flat areas and straight gradients are unchanged. Alpha and the 1px border
// are copied as they are. Returns a new array.
export function sharpen(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
  threshold = 0,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(src);
  const row = width * 4;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const k = i + c;
        const v = src[k];
        const lap =
          4 * v - src[k - 4] - src[k + 4] - src[k - row] - src[k + row];
        if (Math.abs(lap) > threshold) out[k] = v + amount * lap;
      }
    }
  }
  return out;
}

async function exportImage(size: ExportSize): Promise<void> {
  const seed = getSeed();
  const frame = currentFrameState();
  if (!frame) throw new Error("The sky is changing. Try again in a moment.");
  const canvas = renderStill(seed, size.width, size.height, frame);
  if (!canvas) {
    throw new Error(`This device can't render ${size.width} × ${size.height}.`);
  }
  const ctx = canvas.getContext("2d")!;
  const img = ctx.getImageData(0, 0, size.width, size.height);
  img.data.set(
    sharpen(
      img.data,
      size.width,
      size.height,
      SHARPEN_AMOUNT,
      SHARPEN_THRESHOLD,
    ),
  );
  ctx.putImageData(img, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("The browser could not encode the image.");
  download(blob, exportFileName(seed, size, new Date(), "png"));
}

// The video is a seamless loop that only ever moves forward. The clip plays
// LOOP_SECONDS of the sky, starting on the frame on screen. Over the last
// LOOP_OVERLAP seconds it fades in the sky LOOP_SECONDS earlier, so the clip
// ends on the moment just before its first frame and the cut back to the
// start continues the motion.
const LOOP_SECONDS = 20;
const LOOP_OVERLAP = 3;
const VIDEO_FPS = 30;

// Frame `i` of the loop: its time offset from the start, and how much of the
// sky LOOP_SECONDS earlier is mixed in (smoothstep from 0 up to 1 over the
// overlap, reaching 1 exactly where the loop wraps).
export function loopFrame(i: number): { offset: number; earlier: number } {
  const offset = i / VIDEO_FPS;
  const p = Math.max(
    0,
    (offset - (LOOP_SECONDS - LOOP_OVERLAP)) / LOOP_OVERLAP,
  );
  return { offset, earlier: p * p * (3 - 2 * p) };
}

export const LOOP_FRAMES = LOOP_SECONDS * VIDEO_FPS;

async function exportVideo(
  size: ExportSize,
  onProgress: (done: number) => void,
): Promise<void> {
  const { width, height } = size;
  // Read when the frames start, together with the sky they belong to.
  let seed = getSeed();
  const open = () => {
    seed = getSeed();
    const frame = currentFrameState();
    if (!frame) throw new Error("The sky is changing. Try again in a moment.");
    // No dither: compression throws it away and it only costs bitrate.
    const renderer = createFrameRenderer(
      seed,
      width,
      height,
      frame.scrollWarp,
      { dither: false },
    );
    if (!renderer) {
      throw new Error(`This device can't render ${width} × ${height}.`);
    }
    return {
      canvas: renderer.canvas,
      destroy: renderer.destroy,
      draw: (i: number) => {
        const { offset, earlier } = loopFrame(i);
        const time = frame.time + offset;
        renderer.draw(
          time,
          earlier > 0
            ? { time: time - LOOP_SECONDS, amount: earlier }
            : undefined,
        );
      },
    };
  };
  const blob = await encodeLoop(size, VIDEO_FPS, LOOP_FRAMES, open, onProgress);
  download(blob, exportFileName(seed, size, new Date(), "mp4"));
}

// Entry point for the theatre export dialog. Rejects with a message meant
// for the reader when the export cannot be made. `onProgress` gets 0..1
// while a video renders.
export async function exportAurora(
  kind: ExportKind,
  size: ExportSize,
  onProgress: (done: number) => void = () => {},
): Promise<void> {
  if (kind === "image") return exportImage(size);
  return exportVideo(size, onProgress);
}
