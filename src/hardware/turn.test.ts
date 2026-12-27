import { describe, expect, it } from "vitest";
import { clickTimes, HIGHEST, LOWEST, tickPitch } from "./sound";
import {
  angleOf,
  marksOf,
  marksPassed,
  settle,
  shareOf,
  valueAt,
  type Range,
} from "./turn";

const seed: Range = { min: 0, max: 1000, step: 1, endless: true, perTurn: 20 };
const mirrors: Range = { min: 2, max: 12, step: 1 };
const percent: Range = { min: 0, max: 1, step: 0.01 };
const degrees: Range = { min: 0, max: 360, step: 1, endless: true, minor: 10 };
const threads: Range = { min: 10, max: 2000, step: 1, log: true };

const values = (range: Range) =>
  marksOf(range).map((m) => Number(m.value.toFixed(6)));
const majors = (range: Range) =>
  marksOf(range)
    .filter((m) => m.major)
    .map((m) => Number(m.value.toFixed(6)));

describe("marks", () => {
  it("prints one for every choice, both ends included", () => {
    expect(values(mirrors)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(majors(mirrors)).toHaveLength(11);
    expect(angleOf(2, mirrors)).toBe(-angleOf(12, mirrors));
  });

  it("thins out a fine scale, with long marks at round values", () => {
    expect(values(percent)).toHaveLength(51);
    expect(majors(percent)).toEqual([
      0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1,
    ]);
    // Counted from zero, not from the end of the dial.
    expect(majors({ min: 2, max: 20, step: 1 })).toEqual([5, 10, 15, 20]);
  });

  it("does not repeat the first mark of an endless knob", () => {
    const marks = values(degrees);
    expect(marks).toHaveLength(36);
    expect(marks.at(-1)).toBe(350);
    const angles = marksOf(seed).map((m) => angleOf(m.value, seed));
    expect(angles).toHaveLength(20);
    for (let i = 1; i < 20; i++) {
      expect(angles[i] - angles[i - 1]).toBeCloseTo(18);
    }
    expect(360 - angles[19]).toBeCloseTo(18);
  });

  it("spaces a wide range like a slide rule", () => {
    expect(values(threads).slice(8, 12)).toEqual([90, 100, 200, 300]);
    expect(values(threads).at(-1)).toBe(2000);
    expect(majors(threads)).toEqual([10, 100, 1000]);
    const decade = angleOf(100, threads) - angleOf(10, threads);
    expect(angleOf(1000, threads) - angleOf(100, threads)).toBeCloseTo(decade);
  });
});

describe("clicks", () => {
  it("clicks once between neighbouring whole values", () => {
    for (let v = 2; v < 12; v++) {
      expect(marksPassed(v, v + 1, mirrors)).toBe(1);
      expect(marksPassed(v + 1, v, mirrors)).toBe(1);
    }
  });

  it("clicks on arriving at a mark, not on leaving it", () => {
    expect(marksPassed(0.49, 0.5, percent)).toBe(1);
    expect(marksPassed(0.5, 0.51, percent)).toBe(0);
    expect(marksPassed(0.51, 0.5, percent)).toBe(1);
    expect(marksPassed(0.5, 0.5, percent)).toBe(0);
  });

  it("counts the same marks in both directions of a full sweep", () => {
    for (const range of [mirrors, percent, threads]) {
      const { min, max } = range;
      const all = marksOf(range).length - 1;
      expect(marksPassed(min, max, range)).toBe(all);
      expect(marksPassed(max, min, range)).toBe(all);
      let up = 0;
      for (let v = min; v < max - 1e-9; v += range.step) {
        up += marksPassed(v, v + range.step, range);
      }
      expect(up).toBe(all);
    }
  });

  it("keeps counting where an endless knob wraps", () => {
    expect(marksPassed(999, 1000, seed)).toBe(1);
    expect(marksPassed(0, -1, seed)).toBe(1);
    expect(marksPassed(355, 725, degrees)).toBe(37);
    expect(marksPassed(5, -5, degrees)).toBe(1);
  });

  it("plays several marks one after another, but never far behind", () => {
    expect(clickTimes(1, -1)).toEqual([0]);
    expect(clickTimes(2, -1)).toHaveLength(2);
    expect(clickTimes(500, -1).length).toBeLessThan(5);
    expect(clickTimes(1, 0.05)).toEqual([]);
  });

  it("sounds higher the faster it turns, within a lowest and highest pitch", () => {
    expect(tickPitch(0)).toBe(LOWEST);
    expect(tickPitch(30)).toBeGreaterThan(tickPitch(10));
    expect(tickPitch(1000)).toBeCloseTo(HIGHEST);
  });
});

describe("values", () => {
  it("wraps an endless knob and stops one with ends", () => {
    expect(settle(41.6, seed)).toBe(42);
    expect(settle(-1, seed)).toBe(999);
    expect(settle(1000, seed)).toBe(0);
    expect(settle(-1, mirrors)).toBe(2);
    expect(settle(99, mirrors)).toBe(12);
  });

  it("points straight up in the middle, and lines up from 999 to 0", () => {
    expect(angleOf(7, mirrors)).toBe(0);
    expect(angleOf(1000, seed) % 360).toBe(0);
  });

  it("finds the same value back from its place on the dial", () => {
    for (const range of [seed, mirrors, percent, degrees, threads]) {
      for (const share of [0, 0.3, 1]) {
        const value = valueAt(share, range);
        expect(shareOf(value, range)).toBeCloseTo(share);
      }
    }
    expect(valueAt(1, threads)).toBeCloseTo(2000);
  });
});
