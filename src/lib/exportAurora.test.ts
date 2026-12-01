import { describe, expect, it } from "vitest";
import {
  LOOP_FRAMES,
  exportFileName,
  loopFrame,
  sharpen,
} from "./exportAurora";

describe("exportFileName", () => {
  it("names the file after the site, seed, size and local time", () => {
    const date = new Date(2026, 11, 1, 9, 5, 7);
    expect(
      exportFileName(12345, { width: 3840, height: 2160 }, date, "png"),
    ).toBe("ciarka.pl-aurora-12345-3840x2160-2026-12-01-090507.png");
  });
});

describe("sharpen", () => {
  // 3x3 grey image; only the centre pixel is sharpened.
  const grey = (centre: number, around: number) => {
    const px = new Uint8ClampedArray(9 * 4);
    for (let i = 0; i < 9; i++) px.set([around, around, around, 255], i * 4);
    px.set([centre, centre, centre, 255], 4 * 4);
    return px;
  };

  it("leaves a flat area unchanged", () => {
    const src = grey(100, 100);
    expect(sharpen(src, 3, 3, 0.35)).toEqual(src);
  });

  it("pushes a bright pixel further from its neighbours, keeping alpha", () => {
    const out = sharpen(grey(120, 100), 3, 3, 0.5);
    // 120 + 0.5 * (4 * 120 - 4 * 100) = 160
    expect(Array.from(out.slice(16, 20))).toEqual([160, 160, 160, 255]);
    expect(out[0]).toBe(100);
  });

  it("leaves differences within the threshold alone", () => {
    // Laplacian 4 * (101 - 100) = 4, under a threshold of 6.
    const src = grey(101, 100);
    expect(sharpen(src, 3, 3, 0.5, 6)).toEqual(src);
    expect(sharpen(grey(120, 100), 3, 3, 0.5, 6)[16]).toBe(160);
  });
});

describe("loopFrame", () => {
  // 20s at 30fps with a 3s overlap: the blend runs over frames 510..599.
  it("starts on the plain sky and fades the earlier sky in at the end", () => {
    expect(loopFrame(0)).toEqual({ offset: 0, earlier: 0 });
    expect(loopFrame(510).earlier).toBe(0);
    expect(loopFrame(555).earlier).toBeCloseTo(0.5); // halfway through
    expect(loopFrame(LOOP_FRAMES - 1).earlier).toBeGreaterThan(0.999);
  });

  it("ends one frame step before the first frame", () => {
    // The last frame shows (almost only) the sky 20s earlier, i.e. 1/30s
    // before frame 0.
    expect(loopFrame(LOOP_FRAMES - 1).offset - 20).toBeCloseTo(-1 / 30);
  });
});
