import { describe, expect, it } from "vitest";
import { settle } from "./music";

describe("settle", () => {
  it("leaves the track alone while it is close to the game's clock", () => {
    expect(settle(10, 10.02, 2)).toEqual({ origin: 10, off: 0 });
  });

  it("moves the track only once it has been off three checks in a row", () => {
    let state = { origin: 10, off: 0 };
    state = settle(state.origin, 9.8, state.off);
    state = settle(state.origin, 9.8, state.off);
    expect(state).toEqual({ origin: 10, off: 2 });
    expect(settle(state.origin, 9.8, state.off)).toEqual({
      origin: 9.8,
      off: 0,
    });
  });

  it("forgets one odd reading of the clocks", () => {
    const odd = settle(10, 9.8, 0);
    expect(settle(odd.origin, 10, odd.off)).toEqual({ origin: 10, off: 0 });
  });
});
