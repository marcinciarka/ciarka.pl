// See usage below. Start serve.mjs first. Every picture goes to
// scratch/optics-kit/out/<id>/<tag>-<what>.jpg, and the id sketch-<name> loads
// scratch/optics-kit/sketch/<name>.ts instead of a finished shader.
import { mkdirSync } from "node:fs";
import { open, page, sheet, S } from "./h.mjs";
const USAGE = `node look.mjs <id> <tag> <what>[,<what>...] [key=value...]
 what: hero   one 1920x1080 frame, 1:1            (seed= time= and any knob name or uniform)
       crop   1:1 960x540 crop of a 3840x2160 frame, centred at cx= cy= (0..1, from top left)
       seeds  16 seeds                            (from= n=  or list=1,2,3)
       knobs  every knob over its range, 6 steps  (seed= only=knobname)
       phase  9 moments of the loop               (seed=)
       tall   8 portrait phone frames; wide  6 frames at 21:9
       light  seam, flicker and brightness numbers for 4 seeds
       bench  ms per 4K frame, seeds list= (default 0,42,256)`;
const [, , id, tag, what, ...rest] = process.argv;
if (!what) {
  console.log(USAGE);
  process.exit(1);
}
const kv = Object.fromEntries(rest.map((r) => r.split("=")));
const {
  seed = 0,
  time,
  cx = 0.5,
  cy = 0.5,
  from,
  n = 16,
  list,
  only,
  ...tw
} = kv;
const tweaks = Object.fromEntries(Object.entries(tw).map(([k, v]) => [k, +v]));
const s0 = +seed,
  dir = S + `out/${id}/`;
mkdirSync(dir, { recursive: true });
const f = (w) => {
  const p = `${dir}${tag}-${w}.jpg`;
  console.log(p);
  return p;
};
const b = await open();
try {
  const p = await page(b);
  const info = await p.evaluate(async (id) => {
    const { shader: s } = await load(id);
    return {
      loop: s.loopSeconds,
      controls: s.controls.map(({ name, min, max, step, endless, log }) => ({
        name,
        min,
        max,
        step,
        endless,
        log,
      })),
    };
  }, id);
  const t = time === undefined ? {} : { time: +time };
  const seeds = list ? list.split(",").map(Number) : null;
  for (const w of what.split(",")) {
    if (w === "hero")
      await sheet(
        p,
        f("hero"),
        id,
        [{ seed: s0, w: 1920, h: 1080, tweaks, ...t }],
        1,
        false,
        1,
      );
    else if (w === "crop")
      await sheet(
        p,
        f("crop"),
        id,
        [
          {
            seed: s0,
            w: 3840,
            h: 2160,
            tweaks,
            ...t,
            crop: [
              Math.max(0, Math.min(2400, cx * 3840 - 720)),
              Math.max(0, Math.min(1350, cy * 2160 - 405)),
              1440,
              810,
            ],
          },
        ],
        1,
        false,
        0.375,
      );
    else if (w === "seeds") {
      const all =
        seeds ??
        (from !== undefined
          ? Array.from({ length: +n }, (_, i) => +from + i)
          : [
              0, 5, 8, 13, 21, 34, 42, 77, 111, 150, 222, 256, 404, 555, 777,
              999,
            ]);
      await sheet(
        p,
        f("seeds"),
        id,
        all.map((seed) => ({ seed, w: 960, h: 540, tweaks, ...t })),
        4,
        false,
        0.5,
      );
    } else if (w === "knobs") {
      const cells = [];
      for (const c of info.controls)
        if (!only || c.name === only)
          for (let i = 0; i < 6; i++) {
            const k = i / (c.endless ? 6 : 5);
            const v = c.log
              ? c.min * (c.max / c.min) ** k
              : c.min + (c.max - c.min) * k;
            cells.push({
              seed: s0,
              w: 960,
              h: 540,
              ...t,
              tweaks: {
                ...tweaks,
                [c.name]: +(
                  c.min +
                  Math.round((v - c.min) / c.step) * c.step
                ).toFixed(5),
              },
            });
          }
      await sheet(
        p,
        f("knobs"),
        id,
        cells,
        only ? 3 : 6,
        false,
        only ? 2 / 3 : 1 / 3,
      );
    } else if (w === "phase")
      await sheet(
        p,
        f("phase"),
        id,
        Array.from({ length: 9 }, (_, i) => ({
          seed: s0,
          time: (info.loop * i) / 8,
          w: 960,
          h: 540,
          tweaks,
        })),
        3,
        false,
        2 / 3,
      );
    else if (w === "tall")
      await sheet(
        p,
        f("tall"),
        id,
        (seeds ?? [0, 7, 42, 256, 101, 500, 777, 3]).map((seed) => ({
          seed,
          w: 540,
          h: 1170,
          tweaks,
          ...t,
        })),
        8,
        false,
        0.45,
      );
    else if (w === "wide")
      await sheet(
        p,
        f("wide"),
        id,
        (seeds ?? [0, 7, 42, 256, 101, 777]).map((seed) => ({
          seed,
          w: 1720,
          h: 720,
          tweaks,
          ...t,
        })),
        2,
        false,
        0.5,
      );
    else if (w === "light") {
      const r = await p.evaluate(
        async ([id, seeds, tweaks]) => {
          const { shader, createRenderer } = await load(id);
          const W = 960,
            H = 540;
          const c = document.createElement("canvas");
          c.width = W;
          c.height = H;
          const R = createRenderer(c, shader),
            gl = c.getContext("webgl");
          const out = {};
          for (const seed of seeds) {
            const u = shader.variation(seed);
            for (const [n, v] of Object.entries(tweaks))
              u[shader.controls.find((q) => q.name === n)?.uniform ?? n] = v;
            const f = (t) => {
              R.draw(u, t);
              const a = new Uint8Array(W * H * 4);
              gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a);
              return a;
            };
            const h = 1 / 60;
            let sum = 0,
              big = 0,
              n = 0,
              lum = 0,
              move = 0;
            for (const t of [1, 5, shader.loopSeconds]) {
              const a = f(t - h),
                m = f(t),
                z = f(t + h);
              for (let i = 0; i < a.length; i += 4) {
                const d = Math.abs(a[i + 1] - 2 * m[i + 1] + z[i + 1]);
                sum += d;
                if (d > 12) big++;
                n++;
                move += Math.abs(z[i + 1] - a[i + 1]);
                lum += 0.21 * m[i] + 0.72 * m[i + 1] + 0.07 * m[i + 2];
              }
            }
            const a = f(0),
              z = f(shader.loopSeconds);
            let seam = 0;
            for (let i = 0; i < a.length; i++)
              seam = Math.max(seam, Math.abs(a[i] - z[i]));
            out["seed " + seed] = {
              seamMax: seam,
              jitterMean: +(sum / n).toFixed(3),
              pctPixelsJump: +((big / n) * 100).toFixed(3),
              motionMean: +(move / n).toFixed(2),
              meanLuma: +(lum / n).toFixed(1),
            };
          }
          return out;
        },
        [id, seeds ?? [0, 42, 256, 777], tweaks],
      );
      console.log(
        "jitter = second difference of consecutive 60 fps frames (existing four: mean 0.05-0.6, jump under 0.1%); seamMax must be <= 2",
      );
      console.table(r);
    } else if (w === "bench")
      console.log(
        "ms per 4K frame (other agents may share the GPU, take the lowest of a few runs)",
        await p.evaluate(
          (a) => bench(...a),
          [
            id,
            false,
            3840,
            2160,
            Object.fromEntries(
              (seeds ?? [0, 42, 256]).map((seed) => [
                "s" + seed,
                { seed, tweaks },
              ]),
            ),
            30,
          ],
        ),
      );
    else console.log("unknown: " + w);
  }
} finally {
  await b.close();
}
