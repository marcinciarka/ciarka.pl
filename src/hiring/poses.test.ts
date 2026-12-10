import { describe, expect, it } from "vitest";
import { DANCE_BEATS, hired } from "./poses";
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
  // The fastest honest move is the tuck of the flip, at about 0.8 a frame.
  it("never jumps from one frame to the next, the loop's seam included", () => {
    const frame = 1 / 24; // of a beat: one screen frame at 60 Hz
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
