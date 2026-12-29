import { describe, expect, it } from "vitest";
import { NOTES, STAGES, STAGE_STARTS } from "./course";
import {
  BREAK_STEPS,
  CALM,
  COURSE_STEPS,
  INTRO,
  MELODIES,
  ROOTS,
  ROUNDS,
  ROUND_STEPS,
  STEP_MS,
  chordAt,
  courseEvents,
  danceEvents,
  tokens,
  pitchOf,
  where,
} from "./song";

// The notes allowed over each chord, as semitones above A: A minor over A
// minor, G and F, and over E the harmonic minor without its F, which would
// rub against the E.
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const KEYS = [MINOR, MINOR, MINOR, [0, 2, 3, 5, 7, 11]];
const stepOf = (ms: number) => Math.round(ms / STEP_MS);
const voices = (step: number) => courseEvents(step).map((e) => e.voice);

describe("song", () => {
  it("keeps the dance tempo through breaks, fills and the loop seam", () => {
    expect(CALM.stepMs).toBe(190);
    for (let i = 0; i < 60 * 16; i++) {
      const events = danceEvents(i);
      expect(events).toEqual(danceEvents(i + 60 * 16));
      if (i % 16 === 0)
        expect(events.some((e) => e.voice === "kick")).toBe(true);
      expect(events.some((e) => e.voice === "cue")).toBe(false);
    }
  });

  it("keeps every note of the dance in A major", () => {
    for (let i = 0; i < 60 * 16; i++) {
      for (const e of danceEvents(i)) {
        const pitches =
          "pitches" in e ? e.pitches : "pitch" in e ? [e.pitch] : [];
        for (const p of pitches)
          expect([0, 2, 4, 5, 7, 9, 11]).toContain((p + 24) % 12);
      }
    }
  });

  it("has a pattern of the right length for every part", () => {
    expect(ROUNDS).toHaveLength(STAGES.length);
    // Drum patterns loop over the round: one bar or two.
    const loop = (p: string) => expect([16, 32]).toContain(p.length);
    for (const r of [...ROUNDS, INTRO]) {
      for (const p of [r.kick, r.snare, r.hat, r.open])
        expect(p).toMatch(/^[.1-9]+$/);
      expect(r.arp).toMatch(/^[.\-1-9]+$/);
      for (const line of [r.lead, r.bass]) {
        for (const t of tokens(line)) expect(t).toMatch(/^([A-G]#?\d|-|\.)$/);
      }
    }
    for (const r of ROUNDS) {
      [r.kick, r.snare, r.hat, r.open].forEach(loop);
      expect(tokens(r.lead)).toHaveLength(ROUND_STEPS);
      expect(tokens(r.bass)).toHaveLength(ROUND_STEPS);
      const b = r.brk;
      for (const p of [b.kick, b.snare, b.hat, b.open, b.toms, b.arp]) {
        expect(p).toHaveLength(BREAK_STEPS);
      }
      expect(tokens(b.lead)).toHaveLength(BREAK_STEPS);
      expect(tokens(b.bass)).toHaveLength(BREAK_STEPS);
    }
    expect(tokens(INTRO.lead)).toHaveLength(16);
    expect(tokens(INTRO.bass)).toHaveLength(16);
    expect(CALM.kick + CALM.hat).toMatch(/^[.1-9]{32}$/);
    expect(CALM.bass).toMatch(/^[.rf]{16}$/);
  });

  it("keeps the tune in key, in range and busier than the taps", () => {
    STAGE_STARTS.forEach((start, round) => {
      const from = stepOf(start);
      MELODIES[round].forEach((note, pos) => {
        if (!note) return;
        expect(KEYS[chordAt(from + pos)]).toContain(note.pitch % 12);
        expect(note.pitch).toBeGreaterThanOrEqual(pitchOf("E3"));
        expect(note.pitch).toBeLessThanOrEqual(pitchOf("E6"));
      });
      const notes = MELODIES[round].slice(0, ROUND_STEPS).filter(Boolean);
      const taps = STAGES[round].notes.split("x").length - 1;
      expect(notes.length).toBeGreaterThan(taps);
    });
  });

  it("never holds an arpeggio chord across a chord change", () => {
    for (let step = 0; step < COURSE_STEPS; step++) {
      for (const e of courseEvents(step)) {
        if (e.voice !== "arp") continue;
        expect(chordAt(step + e.steps - 1)).toBe(chordAt(step));
      }
    }
  });

  it("plays the tap cue on every tap and hurdle and nowhere else", () => {
    const taps = new Set(NOTES.map((n) => stepOf(n.at)));
    for (let step = 0; step < COURSE_STEPS; step++) {
      const cues = voices(step).filter((v) => v === "cue").length;
      expect([step, cues]).toEqual([step, taps.has(step) ? 1 : 0]);
    }
  });

  it("starts each round on the step its notes start on, loud", () => {
    STAGE_STARTS.forEach((start, round) => {
      const step = stepOf(start);
      expect(step * STEP_MS).toBeCloseTo(start, 9);
      expect(where(step)).toEqual({ part: "round", round, pos: 0 });
      // A crash, a kick and the bass on the chord's root mark every
      // downbeat: A on the A minor rounds, F on the first B round.
      expect(voices(step)).toEqual(expect.arrayContaining(["crash", "kick"]));
      expect(courseEvents(step)).toContainEqual(
        expect.objectContaining({ voice: "bass", pitch: ROOTS[chordAt(step)] }),
      );
    });
    expect(where(COURSE_STEPS).part).toBe("end");
  });

  it("hits the kick, snare, bass and cue on every hurdle between rounds", () => {
    for (const note of NOTES.filter((n) => n.hurdle)) {
      const step = stepOf(note.at);
      expect(where(step).part).toBe("break");
      expect(voices(step)).toEqual(
        expect.arrayContaining(["kick", "snare", "bass", "cue"]),
      );
    }
  });

  it("has no snare in the lead-in, so no break sounds like it", () => {
    expect(INTRO.snare).toMatch(/^\.+$/);
  });

  it("gets busier from round to round", () => {
    const counts = STAGE_STARTS.map((start) => {
      const from = stepOf(start);
      let n = 0;
      for (let s = from; s < from + ROUND_STEPS + BREAK_STEPS; s++) {
        n += courseEvents(s).length;
      }
      return n;
    });
    counts.slice(1).forEach((n, i) => expect(n).toBeGreaterThan(counts[i]));
  });
});
