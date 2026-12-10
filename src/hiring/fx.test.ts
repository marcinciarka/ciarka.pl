import { describe, expect, it, vi } from "vitest";
import { BEAT_MS } from "./course";
import { beatPulse, fade, nextFlash } from "./fx";

// The scene modules paint sprites on load, which needs a DOM. The envelopes
// only need a few constants.
vi.mock("./scene", () => ({ VIEW_W: 160, VIEW_H: 90, HIT_X: 44, HIT_Y: 58 }));
vi.mock("./scenery", () => ({ GROUND: 68 }));

describe("fx envelopes", () => {
  it("fades from 1 to 0 and is 0 outside its time", () => {
    expect(fade(0, 100)).toBe(1);
    expect(fade(50, 100)).toBe(0.25);
    expect(fade(100, 100)).toBe(0);
    expect(fade(-1, 100)).toBe(0);
    // Nothing has happened yet: the event time is -Infinity.
    expect(fade(Infinity, 100)).toBe(0);
  });

  it("pulses on the beat and stays gentle in the last round", () => {
    expect(beatPulse(-10, 0)).toBe(0);
    expect(beatPulse(BEAT_MS * 3, 5)).toBeLessThanOrEqual(0.05);
    expect(beatPulse(BEAT_MS * 3, 5)).toBeGreaterThan(
      beatPulse(BEAT_MS * 3, 0),
    );
    expect(beatPulse(BEAT_MS * 3.5, 5)).toBeLessThan(
      beatPulse(BEAT_MS * 3, 5) / 10,
    );
  });

  it("flashes at most three times a second when every half beat is PERFECT", () => {
    const flashes = new Set<number>();
    let last = -Infinity;
    for (let t = 0; t < 1000; t += BEAT_MS / 2) {
      last = nextFlash(t, last);
      flashes.add(last);
    }
    expect(flashes.size).toBeLessThanOrEqual(3);
  });
});
