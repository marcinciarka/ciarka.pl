import { describe, expect, it } from "vitest";
import {
  BEAT_MS,
  GATE_SCORE,
  MAX_SCORE,
  NOTES,
  STAGES,
  STAGE_GATE,
  STAGE_OFFER,
  newRun,
  outcome,
  tap,
  tick,
} from "./course";

const play = (offset: (index: number) => number) =>
  NOTES.reduce((run, note, i) => tap(run, note.at + offset(i)), newRun());

describe("course", () => {
  it("gives an offer for a perfect run", () => {
    const run = play(() => 0);
    expect(run.score).toBe(MAX_SCORE);
    expect(outcome(run)).toBe(STAGE_OFFER);
  });

  it("rejects at the gate when every tap only just lands", () => {
    const run = play((i) => NOTES[i].half - 1);
    expect(run.failedStage).toBeNull();
    expect(run.score).toBeLessThan(GATE_SCORE);
    expect(outcome(run)).toBe(STAGE_GATE);
  });

  it("ends the run on a tap just outside the window", () => {
    const late = tap(newRun(), NOTES[0].at + NOTES[0].half + 1);
    expect(late).toMatchObject({ failedStage: 0, failure: "late" });
    const early = tap(newRun(), NOTES[0].at - NOTES[0].half - 1);
    expect(early).toMatchObject({ failedStage: 0, failure: "early" });
  });

  it("ignores taps made well before a note", () => {
    expect(tap(newRun(), NOTES[0].at - BEAT_MS)).toEqual(newRun());
  });

  it("ends the run when a note passes untapped", () => {
    const note = NOTES[3];
    const run = NOTES.slice(0, 3).reduce((r, n) => tap(r, n.at), newRun());
    expect(tick(run, note.at + note.half + 50)).toBe(run);
    expect(tick(run, note.at + note.half + 51).failedStage).toBe(note.stage);
  });

  it("pays more for a tighter hit and more again later in the run", () => {
    const perfect = tap(newRun(), NOTES[0].at).score;
    const sloppy = tap(newRun(), NOTES[0].at + NOTES[0].half - 1).score;
    expect(perfect).toBeGreaterThan(sloppy);
    const run = play(() => 0);
    const last =
      run.score -
      NOTES.slice(0, -1).reduce((r, n) => tap(r, n.at), newRun()).score;
    expect(last).toBeGreaterThan(perfect);
  });

  it("keeps notes in time order and never lets two windows overlap", () => {
    for (let i = 1; i < NOTES.length; i++) {
      const gap = NOTES[i].at - NOTES[i - 1].at;
      expect(gap).toBeGreaterThan(NOTES[i].half + NOTES[i - 1].half);
    }
  });

  it("keeps system design on the beat, for the swing in scene.ts", () => {
    const taps = [...STAGES[3].notes].flatMap((c, i) => (c === "x" ? [i] : []));
    expect(taps.every((step) => step % 2 === 0)).toBe(true);
    expect(taps.at(-1)).toBe(12);
  });

  it("never makes the window wider as the run goes on", () => {
    for (let i = 1; i < NOTES.length; i++) {
      expect(NOTES[i].half).toBeLessThanOrEqual(NOTES[i - 1].half);
    }
  });

  it("blames a hurdle on the stage it leads to", () => {
    const hurdles = NOTES.filter((n) => n.hurdle);
    expect(hurdles).toHaveLength(STAGES.length - 1);
    expect(hurdles.map((n) => n.stage)).toEqual([1, 2, 3, 4, 5]);
  });
});
