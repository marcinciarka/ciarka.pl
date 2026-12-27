import type { ExportSize } from "./exportImage";

// Fallback bitrate where the browser cannot encode by quantizer: about
// 50 Mbps at 4K and 12 Mbps at Full HD for 30 fps. High for this little
// motion, because the gradients band visibly at lower bitrates.
const BITS_PER_PIXEL = 0.2;
// H.264 quantizer, 0 (lossless) to 51. For the aurora, 16 left the stars soft;
// 10 keeps them crisp at roughly 1 MB per second of Full HD and 2 MB per
// second of 4K.
const QUANTIZER = 10;

export type FrameSource = {
  canvas: HTMLCanvasElement;
  draw: (frame: number) => void;
  destroy: () => void;
};

/** Encodes a clip meant to loop as MP4. `open` runs once the browser is known
 *  to support the size. Rejects with a message meant for the reader.
 *  `onProgress` gets 0..1. */
export async function encodeLoop(
  { width, height }: ExportSize,
  fps: number,
  frames: number,
  open: () => FrameSource,
  onProgress: (done: number) => void,
): Promise<Blob> {
  // Loaded on demand: the muxer is only needed by the few who export video.
  const {
    BufferTarget,
    CanvasSource,
    Mp4OutputFormat,
    Output,
    Quality,
    canEncodeVideo,
  } = await import("mediabunny");
  // Constant quality (quantizer, like FFmpeg's CRF) where the browser
  // supports it: the hardware encoder ignored the bitrate on the slow aurora
  // footage and spent a tenth of it, and the drop in quality from the
  // keyframe to the last frame showed up as a jump at the loop point. The
  // bitrate is the fallback where quantizers are not available.
  const quality = new Quality({
    quantizer: QUANTIZER,
    bitrate: Math.round(width * height * fps * BITS_PER_PIXEL),
  });
  const config = { width, height, frameRate: fps, quality };
  if (!(await canEncodeVideo("avc", config))) {
    throw new Error(`This browser can't encode ${width} × ${height} video.`);
  }

  const source = open();
  const output = new Output({
    format: new Mp4OutputFormat(),
    target: new BufferTarget(),
  });
  try {
    const track = new CanvasSource(source.canvas, {
      codec: "avc",
      quality,
      // One keyframe, at the loop point: keyframes mid-clip caused visible
      // jumps (see the bitrate note above).
      keyFrameInterval: frames / fps,
    });
    output.addVideoTrack(track, { frameRate: fps });
    await output.start();
    for (let i = 0; i < frames; i++) {
      source.draw(i);
      await track.add(i / fps, 1 / fps);
      onProgress((i + 1) / frames);
    }
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    source.destroy();
  }
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("The browser could not encode the video.");
  return new Blob([buffer], { type: "video/mp4" });
}
