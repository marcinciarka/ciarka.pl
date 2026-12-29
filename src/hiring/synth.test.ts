import { describe, expect, it } from "vitest";
import { cycleOf, pulseFill } from "./synth";

/** The harmonics of a pulse of this duty, as synth.ts hands them over. */
function pulse(duty: number) {
  const real = new Float32Array(64);
  const imag = new Float32Array(64);
  pulseFill(duty)(real, imag);
  return { real, imag };
}

describe("cycleOf", () => {
  it.each([0.5, 0.25, 0.125])("is high for %f of a pulse's cycle", (duty) => {
    const { real, imag } = pulse(duty);
    const cycle = cycleOf(real, imag, 63);
    // The series leaves out the constant part, so a thin pulse sits below
    // zero. Halfway between its two levels tells high from low.
    const middle = (Math.max(...cycle) + Math.min(...cycle)) / 2;
    const high = cycle.filter((v) => v > middle).length / cycle.length;
    expect(high).toBeCloseTo(duty, 2);
  });

  it("starts a pulse on its high level, so a note has no fade-in", () => {
    const { real, imag } = pulse(0.25);
    const cycle = cycleOf(real, imag, 63);
    expect(cycle[0]).toBeGreaterThan(Math.max(...cycle) * 0.8);
  });

  it("with one harmonic is a single sine wave", () => {
    const { real, imag } = pulse(0.5);
    const cycle = cycleOf(real, imag, 1);
    const crossings = cycle.filter(
      (v, i) => v >= 0 !== cycle[(i + 1) % cycle.length] >= 0,
    ).length;
    expect(crossings).toBe(2);
  });
});
