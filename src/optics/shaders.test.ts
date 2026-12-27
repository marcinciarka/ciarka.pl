import { describe, expect, it } from "vitest";
import { SITE_PATHS } from "../lib/crawlerContent";
import { VIDEO_FPS, videoFrames } from "./export";
import { kaleidoscope } from "./kaleidoscope";
import { SEED_COUNT } from "./shader";
import { shaders } from "./shaders";
import { parseState, SPEED, stateToSearch } from "./state";
import { marksOf, settle } from "../hardware/turn";
import { drawingSize, refreshesPerFrame } from "./playback";

const pages = import.meta.glob<string>("../../optics/**/index.html", {
  query: "?raw",
  import: "default",
  eager: true,
});
// Only the file names are used, nothing is loaded.
const pictures = Object.keys(import.meta.glob("../../public/optics/*.jpg"));

describe.each(shaders)("$name", (shader) => {
  it("gives every seed its own look, with a value for every uniform", () => {
    const looks = new Set<string>();
    for (let s = 0; s < SEED_COUNT; s++) {
      const look = shader.variation(s);
      looks.add(JSON.stringify(look));
      // A name missing here is a uniform stuck at 0, which nothing reports.
      for (const name of Object.keys(shader.variation(0))) {
        expect(shader.fragment).toContain(`uniform float ${name};`);
        expect(look[name], name).toBeTypeOf("number");
      }
    }
    expect(looks.size).toBe(SEED_COUNT);
  });

  it("has knobs that reach every seed's values", () => {
    for (let s = 0; s < SEED_COUNT; s++) {
      const look = shader.variation(s);
      for (const { uniform, min, max } of shader.controls) {
        expect(look[uniform], uniform).toBeGreaterThanOrEqual(min);
        expect(look[uniform], uniform).toBeLessThanOrEqual(max);
      }
    }
  });

  it("has a dial that can be read, with marks only at values it can take", () => {
    for (const control of shader.controls) {
      const marks = marksOf(control);
      expect(marks.length, control.name).toBeGreaterThan(5);
      expect(marks.length, control.name).toBeLessThanOrEqual(51);
      expect(marks.filter((m) => m.major).length).toBeGreaterThan(1);
      for (const { value } of marks) {
        expect(settle(value, control)).toBeCloseTo(value, 9);
      }
    }
  });

  it("shows a preview of each value where there are only a few", () => {
    for (const { name, min, max, step, preview } of shader.controls) {
      if ((max - min) / step < 12) expect(preview, name).toBeTruthy();
    }
  });

  it("has a page, a picture and a place in the list", () => {
    const path = `/optics/${shader.id}/`;
    const list = pages["../../optics/index.html"];
    const page = pages[`../../optics/${shader.id}/index.html`];
    expect(list).toContain(`href="${path}"`);
    expect(list).toContain(`src="/optics/${shader.id}.jpg"`);
    expect(list).toContain(shader.name);
    expect(page).toContain(`data-shader="${shader.id}"`);
    expect(pictures).toContain(`../../public/optics/${shader.id}.jpg`);
    expect(SITE_PATHS as readonly string[]).toContain(path);
  });
});

describe("link state", () => {
  const shader = {
    loopSeconds: 10,
    startTime: 1.01,
    controls: kaleidoscope.controls,
  };
  const parse = (search: string, reducedMotion = false) =>
    parseState(search, shader, reducedMotion);
  const start = { seed: 0, time: 1.01, playing: true, speed: 0, tweaks: {} };

  it("keeps a plain link short", () => {
    const state = { ...start, seed: 42, time: 1.234, playing: false };
    expect(stateToSearch(state)).toBe("?seed=42&t=1.234&play=0");
    expect(parse(stateToSearch(state))).toEqual(state);
  });

  it("carries every speed through a round trip", () => {
    for (let i = SPEED.min; i <= SPEED.max; i += SPEED.step) {
      const speed = settle(i, SPEED);
      expect(parse(stateToSearch({ ...start, speed })).speed).toBe(speed);
    }
  });

  it.each(shaders)(
    "round-trips every $name knob through a link",
    (experiment) => {
      for (const control of experiment.controls) {
        for (let v = control.min; v < control.max; v += control.step) {
          const tweaks = { [control.name]: settle(v, control) };
          const search = stateToSearch({ ...start, tweaks });
          expect(parseState(search, experiment, false).tweaks).toEqual(tweaks);
        }
      }
    },
  );

  it("falls back on missing and malformed values", () => {
    expect(parse("")).toEqual(start);
    for (const seed of ["", "-1", "1000", "1.5", "abc"]) {
      expect(parse(`?seed=${seed}&t=&mirrors=&speed=`)).toEqual(start);
    }
    expect(parse("?t=Infinity&mirrors=x&speed=-1")).toEqual(start);
    expect(parse("?t=%E0%A4%A")).toEqual(start);
  });

  it("brings values outside a control back into it", () => {
    expect(parse("?mirrors=5.4").tweaks).toEqual({ mirrors: 5 });
    expect(parse("?mirrors=900").tweaks).toEqual({ mirrors: 12 });
    expect(parse("?hue=1.25").tweaks.hue).toBeCloseTo(0.25);
    expect(parse("?speed=1000").speed).toBe(2);
  });

  it("wraps a time outside the loop", () => {
    expect(parse("?t=-1").time).toBeCloseTo(9);
    expect(parse("?t=12.5").time).toBeCloseTo(2.5);
  });

  it("never autoplays with reduced motion, even from a playing link", () => {
    expect(parse("?play=1", true).playing).toBe(false);
  });
});

describe("video", () => {
  it("is one whole loop at the chosen speed", () => {
    expect(videoFrames(12, 0) / VIDEO_FPS).toBe(12);
    expect(videoFrames(12, 2) / VIDEO_FPS).toBe(3);
    expect(videoFrames(12, -1) / VIDEO_FPS).toBe(24);
    // Never half a frame, which would show as a stutter at the join.
    expect(Number.isInteger(videoFrames(10, 1 / 9))).toBe(true);
  });
});

describe("playback", () => {
  it("draws a whole number of refreshes apart, 45 to 90 times a second", () => {
    const frames = (hz: number) => hz / refreshesPerFrame(1000 / hz);
    expect(frames(60)).toBe(60);
    expect(frames(120)).toBe(60);
    expect(frames(144)).toBe(72);
    for (const hz of [60, 75, 90, 100, 120, 144, 165, 240, 360]) {
      expect(frames(hz)).toBeGreaterThanOrEqual(45);
      expect(frames(hz)).toBeLessThanOrEqual(90);
      // An uneven measurement does not change the answer.
      const n = refreshesPerFrame(1000 / hz);
      expect(refreshesPerFrame(1010 / hz)).toBe(n);
      expect(refreshesPerFrame(990 / hz)).toBe(n);
    }
    // A GPU that falls behind is not slowed down further.
    expect(refreshesPerFrame(40)).toBe(1);
  });

  it("draws every pixel up to 4K, and no more than that", () => {
    expect(drawingSize(3840, 2160, 2)).toEqual({ width: 3840, height: 2160 });
    expect(drawingSize(1501, 901, 1)).toEqual({ width: 1501, height: 901 });
    expect(drawingSize(1170, 2532, 3)).toEqual({ width: 780, height: 1688 });
    const { width, height } = drawingSize(6016, 3384, 2);
    expect(width * height).toBeLessThanOrEqual(3840 * 2160 * 1.001);
    expect(width / height).toBeCloseTo(6016 / 3384, 2);
    expect(drawingSize(2880, 1512, 2, 1920 * 1080)).toEqual({
      width: 1987,
      height: 1043,
    });
    expect(drawingSize(0, 0, 1)).toEqual({ width: 1, height: 1 });
  });
});
