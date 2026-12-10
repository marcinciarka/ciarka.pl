import { describe, expect, it } from "vitest";
import { NOTES, STAGES, STAGE_STARTS } from "./course";
import {
  BREAK,
  BREAK_STEPS,
  CALM,
  COURSE_STEPS,
  FILL,
  INTRO,
  ROUNDS,
  STEP_MS,
  where,
} from "./song";

const A_MINOR = [0, 2, 3, 5, 7, 8, 10];

describe("song", () => {
  it("has a bar of every pattern for every round", () => {
    expect(ROUNDS).toHaveLength(STAGES.length);
    for (const band of [...ROUNDS, INTRO]) {
      for (const drum of [band.kick, band.snare, band.hat, band.open]) {
        expect(drum).toMatch(/^[.1-9]{16}$/);
      }
      expect(band.bass).toMatch(/^[.rofp]{16}$/);
    }
    expect(FILL).toMatch(/^[.1-9]{4}$/);
    expect(CALM.kick + CALM.hat).toMatch(/^[.1-9]{32}$/);
    expect(CALM.bass).toMatch(/^[.rf]{16}$/);
    for (const drum of [BREAK.kick, BREAK.snare, BREAK.toms]) {
      expect(drum).toHaveLength(BREAK_STEPS);
    }
  });

  it("gives every tap of a round a note of the tune, in key and in range", () => {
    ROUNDS.forEach((round, i) => {
      expect(round.tune).toHaveLength(STAGES[i].notes.split("x").length - 1);
      for (const pitch of round.tune) {
        expect(A_MINOR).toContain(pitch % 12);
        expect(pitch).toBeGreaterThanOrEqual(24);
        expect(pitch).toBeLessThanOrEqual(46);
      }
    });
  });

  it("starts each round on the step its notes start on", () => {
    STAGE_STARTS.forEach((start, round) => {
      const step = Math.round(start / STEP_MS);
      expect(step * STEP_MS).toBeCloseTo(start, 9);
      expect(where(step)).toEqual({ part: "round", round, pos: 0 });
    });
    expect(where(COURSE_STEPS).part).toBe("end");
  });

  it("hits a drum on every hurdle between rounds", () => {
    for (const note of NOTES.filter((n) => n.hurdle)) {
      const { part, pos } = where(Math.round(note.at / STEP_MS));
      expect(part).toBe("break");
      expect(BREAK.kick[pos]).not.toBe(".");
    }
  });
});
