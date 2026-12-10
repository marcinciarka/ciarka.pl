import { describe, expect, it } from "vitest";
import { STAGES } from "./course";
import { REASONS, REASONS_PER_STAGE } from "./reasons";
import { decodeSlip, encodeSlip } from "./slip";

describe("slip", () => {
  const slip = { stage: 3, score: 412, reason: 2 };

  it("round-trips", () => {
    expect(decodeSlip(encodeSlip(slip))).toEqual(slip);
  });

  it("rejects a hand-edited score", () => {
    expect(decodeSlip(encodeSlip(slip).replace("412", "999"))).toBeNull();
  });

  it("rejects values the game cannot produce, even with a valid checksum", () => {
    expect(decodeSlip(encodeSlip({ ...slip, stage: 8 }))).toBeNull();
    expect(decodeSlip(encodeSlip({ ...slip, score: 99999999 }))).toBeNull();
    expect(decodeSlip(encodeSlip({ ...slip, reason: 99 }))).toBeNull();
  });

  it("has a full list of reasons for every round, none repeated", () => {
    expect(REASONS).toHaveLength(STAGES.length);
    for (const list of REASONS) expect(list).toHaveLength(REASONS_PER_STAGE);
    const all = REASONS.flat();
    expect(new Set(all).size).toBe(all.length);
    // The slip is a narrow card: a long line would wrap to three rows.
    for (const line of all) expect(line.length).toBeLessThanOrEqual(60);
  });

  it("rejects junk", () => {
    for (const text of [null, "", "3.412.2", "<script>", "a.b.c.d"]) {
      expect(decodeSlip(text)).toBeNull();
    }
  });
});
