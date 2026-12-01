import { createFrameRenderer, renderStill } from "./aurora";
import { currentFrameState, getSeed } from "./skyStore";
import type { AuroraSeed } from "./seed";

export type ExportKind = "image" | "video";
export type ExportSize = { label: string; width: number; height: number };

export const EXPORT_RESOLUTIONS: ExportSize[] = [
  { label: "Full HD", width: 1920, height: 1080 },
  { label: "QHD", width: 2560, height: 1440 },
  { label: "4K", width: 3840, height: 2160 },
  { label: "Square", width: 2048, height: 2048 },
  { label: "Phone", width: 1080, height: 1920 },
];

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
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
  const time = `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
  return `ciarka.pl-aurora-${seed}-${size.width}x${size.height}-${day}-${time}.${ext}`;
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

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // Deferred: revoking in the same task can cancel the download in Safari.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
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
// Fallback bitrate where the browser cannot encode by quantizer: about
// 50 Mbps at 4K and 12 Mbps at Full HD. High for this little motion, because
// the gradients band visibly at lower bitrates.
const VIDEO_BITS_PER_PIXEL = 0.2;
// H.264 quantizer, 0 (lossless) to 51. 16 left the stars soft; 10 keeps
// them crisp at roughly 1 MB per second of Full HD and 2 MB per second of
// 4K.
const VIDEO_QUANTIZER = 10;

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
  // Loaded on demand: the muxer is only needed by the few who export video.
  const {
    BufferTarget,
    CanvasSource,
    Mp4OutputFormat,
    Output,
    Quality,
    canEncodeVideo,
  } = await import("mediabunny");
  const { width, height } = size;
  // Constant quality (quantizer, like FFmpeg's CRF) where the browser
  // supports it: the hardware encoder ignored the bitrate on this slow
  // footage and spent a tenth of it, and the drop in quality from the
  // keyframe to the last frame showed up as a jump at the loop point. The
  // bitrate is the fallback where quantizers are not available.
  const quality = new Quality({
    quantizer: VIDEO_QUANTIZER,
    bitrate: Math.round(width * height * VIDEO_FPS * VIDEO_BITS_PER_PIXEL),
  });
  const config = { width, height, frameRate: VIDEO_FPS, quality };
  if (!(await canEncodeVideo("avc", config))) {
    throw new Error(`This browser can't encode ${width} × ${height} video.`);
  }

  const seed = getSeed();
  const frame = currentFrameState();
  if (!frame) throw new Error("The sky is changing. Try again in a moment.");
  // No dither: compression throws it away and it only costs bitrate.
  const renderer = createFrameRenderer(seed, width, height, frame.scrollWarp, {
    dither: false,
  });
  if (!renderer) {
    throw new Error(`This device can't render ${width} × ${height}.`);
  }

  const output = new Output({
    format: new Mp4OutputFormat(),
    target: new BufferTarget(),
  });
  try {
    const source = new CanvasSource(renderer.canvas, {
      codec: "avc",
      quality,
      // One keyframe, at the loop point: keyframes mid-clip caused visible
      // jumps (see the bitrate note above).
      keyFrameInterval: LOOP_SECONDS,
    });
    output.addVideoTrack(source, { frameRate: VIDEO_FPS });
    await output.start();
    for (let i = 0; i < LOOP_FRAMES; i++) {
      const { offset, earlier } = loopFrame(i);
      const time = frame.time + offset;
      renderer.draw(
        time,
        earlier > 0
          ? { time: time - LOOP_SECONDS, amount: earlier }
          : undefined,
      );
      await source.add(offset, 1 / VIDEO_FPS);
      onProgress((i + 1) / LOOP_FRAMES);
    }
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    renderer.destroy();
  }
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("The browser could not encode the video.");
  download(
    new Blob([buffer], { type: "video/mp4" }),
    exportFileName(seed, size, new Date(), "mp4"),
  );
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
