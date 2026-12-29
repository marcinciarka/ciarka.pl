import { describe, expect, it } from "vitest";
import {
  DANCE_BEATS,
  DANCE_BEAT_MS,
  FANFARE_BEATS,
  hired,
  offerDance,
} from "./poses";
import { danceEvents } from "./song";
import type { Limb, Pose } from "./rig";

// Everything in a pose that moves a pixel. The spin goes in as a sine and a
// cosine, so a whole turn that ends where it began does not count as a jump.
const numbers = (p: Pose) => [
  p.x / 4,
  p.y / 4,
  Math.sin(p.spin),
  Math.cos(p.spin),
  p.lean,
  ...(["armNear", "armFar", "legNear", "legFar"] as const).flatMap(
    (limb): Limb => p[limb],
  ),
];

describe("the dance", () => {
  it("runs for at least three minutes before looping", () => {
    expect(DANCE_BEATS * DANCE_BEAT_MS).toBeGreaterThanOrEqual(180_000);
    expect(hired(DANCE_BEATS)).toEqual(hired(0));
  });

  it("hits the second tom of each fill and lands on the next kick on all endings", () => {
    let fills = 0;
    for (let step = 0; step < DANCE_BEATS * 2; step++) {
      if (!danceEvents(step).some((e) => e.voice === "tom" && e.which === 2))
        continue;
      fills++;
      const beat = step / 2;
      expect(hired(beat).y).toBeLessThanOrEqual(-19);
      expect(offerDance(FANFARE_BEATS + beat)).toEqual(hired(beat));
      expect(danceEvents(step + 2).some((e) => e.voice === "kick")).toBe(true);
      expect(hired(beat + 1).y).toBeGreaterThanOrEqual(-10);
    }
    expect(fills).toBe(15);
  });

  it("glides backward for the whole first moonwalk", () => {
    const start = 16;
    let x = hired(start).x;
    for (let frame = 1; frame <= 8 * 24; frame++) {
      const next = hired(start + frame / 24).x;
      expect(next).toBeLessThanOrEqual(x);
      x = next;
    }
    expect(hired(start).x - x).toBeCloseTo(32);
  });

  it("keeps a planted foot on the same pixel outside the moonwalks", () => {
    const planted = new Map<string, number>();
    const frame = 1000 / (60 * DANCE_BEAT_MS);
    for (let b = 0; b < DANCE_BEATS; b += frame) {
      const p = hired(b);
      const sliding = [2, 26, 41].includes(Math.floor(b / 8));
      for (const leg of ["legNear", "legFar"] as const) {
        const [hip, knee] = p[leg];
        const a = hip - p.spin;
        const y = p.y + 5 * (Math.cos(a) + Math.cos(a + knee));
        if (sliding || Math.round(y) < 0) {
          planted.delete(leg);
          continue;
        }
        const x = Math.round(80 + p.x + 5 * (Math.sin(a) + Math.sin(a + knee)));
        if (planted.has(leg))
          expect(x, leg + " at " + b).toBe(planted.get(leg));
        planted.set(leg, x);
      }
    }
  });

  it("never jumps from one frame to the next, the loop's seam included", () => {
    const frame = 1000 / (60 * DANCE_BEAT_MS);
    for (let b = 0; b < DANCE_BEATS + 1; b += frame) {
      const now = numbers(hired(b));
      const next = numbers(hired(b + frame));
      now.forEach((value, i) => {
        expect(Math.abs(next[i] - value), `beat ${b}`).toBeLessThan(1);
      });
    }
  });

  it("stands still until its first beat", () => {
    expect(hired(-3)).toEqual(hired(0));
  });
});
