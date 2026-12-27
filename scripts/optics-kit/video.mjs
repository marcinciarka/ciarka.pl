// Estimates how long a 4K video export of the opening picture takes, from its
// first few percent: node video.mjs [id,id...] [WIDTHxHEIGHT]
// "draw" is the GPU time of one frame as exports draw it, "encode" is what a frame
// costs when there is nothing to draw. Run it alone: anything else on the GPU counts.
import { open, page } from "./h.mjs";
const [, , ids, size = "3840x2160"] = process.argv;
const b = await open();
const p = await page(b);
const all = await p.evaluate(async () =>
  (await import("/src/optics/shaders.ts")).shaders.map((s) => s.id),
);
const [width, height] = size.split("x").map(Number);
const rows = {};
for (const id of ids ? ids.split(",") : all) {
  rows[id] = await p.evaluate(
    async ([id, width, height]) => {
      const { shaders } = await import("/src/optics/shaders.ts");
      const { exportMp4, videoFrames } = await import("/src/optics/export.ts");
      const { createRenderer } = await import("/src/optics/renderer.ts");
      const shader = shaders.find((s) => s.id === id);
      const uniforms = shader.variation(0);
      const frames = videoFrames(shader.loopSeconds, 0);
      const picture = { shader, seed: 0, uniforms, time: shader.startTime };

      // The first percent also waits for the encoder to start.
      const from = Math.max(20, Math.ceil(frames * 0.01));
      const to = from + Math.max(60, Math.ceil(frames * 0.02));
      let n = 0;
      let start = 0;
      let end = 0;
      try {
        await exportMp4(picture, { width, height }, 0, () => {
          n++;
          if (n === from) start = performance.now();
          if (n === to) {
            end = performance.now();
            throw Error("enough");
          }
        });
      } catch (e) {
        if (e.message !== "enough") throw e;
      }
      const each = (end - start) / (to - from);

      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const r = createRenderer(c, shader);
      const gl = c.getContext("webgl");
      const px = new Uint8Array(4);
      const draw = (i) => {
        r.draw(uniforms, (i / 24) * shader.loopSeconds, true);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      };
      for (let i = 0; i < 4; i++) draw(i);
      const t = performance.now();
      for (let i = 0; i < 24; i++) draw(i);
      const drawn = (performance.now() - t) / 24;
      gl.getExtension("WEBGL_lose_context").loseContext();
      return {
        frames,
        "ms/frame": +each.toFixed(1),
        "draw ms": +drawn.toFixed(1),
        "total s": Math.round((each * frames) / 1000),
      };
    },
    [id, width, height],
  );
}
console.table(rows);
const encode = await p.evaluate(
  async ([width, height]) => {
    const { encodeLoop } = await import("/src/lib/exportVideo.ts");
    let start = 0;
    let n = 0;
    let each = 0;
    const open = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const gl = canvas.getContext("webgl");
      return {
        canvas,
        draw: (i) => {
          gl.clearColor(0, 0, (i % 9) / 9, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
        },
        destroy: () => gl.getExtension("WEBGL_lose_context").loseContext(),
      };
    };
    try {
      await encodeLoop({ width, height }, 60, 600, open, () => {
        if (++n === 20) start = performance.now();
        if (n === 120) {
          each = (performance.now() - start) / 100;
          throw Error("enough");
        }
      });
    } catch (e) {
      if (e.message !== "enough") throw e;
    }
    return each;
  },
  [width, height],
);
console.log("encoding a plain frame:", encode.toFixed(1), "ms");
await b.close();
