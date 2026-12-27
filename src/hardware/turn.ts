// The arithmetic of a knob. The value, the pointer, the printed marks and the
// clicks all come from one Range, so they cannot disagree:
//   step   how finely the value moves
//   minor  a printed mark, and a click each time the value arrives at one
//   major  a longer mark, at round values

export type Range = {
  min: number;
  max: number;
  /** The smallest change of the value. */
  step: number;
  /** Wraps from `max` back to `min`, which are then the same position. */
  endless?: boolean;
  /** Endless only: how far one full turn goes. The whole range by default. */
  perTurn?: number;
  /** Equal turns multiply the value instead of adding to it, with the marks of
   *  a slide rule: 10, 20 ... 90, 100, 200. `min` must be above 0. */
  log?: boolean;
  /** The value between two marks, a whole number of steps. */
  minor?: number;
  /** The value between two long marks. They sit at its multiples. */
  major?: number;
};

export type Mark = { value: number; major: boolean };

/** Degrees between the ends of a knob that has them. */
const SWEEP = 270;
/** Pixels dragged from end to end, or for one turn of an endless knob. */
const TRAVEL = 220;
// More marks than this in one sweep and they run into each other.
const MOST_MARKS = 50;
// With this few, each one is a choice of its own and none is a subdivision.
const ALL_MAJOR = 12;

/** `value` moved into 0 (inclusive) to `period` (exclusive). */
export function wrap(value: number, period: number): number {
  const r = value % period;
  return r < 0 ? r + period : r;
}

/** Keeps a value inside a range that has ends. */
export function hold(raw: number, { min, max, endless }: Range): number {
  return endless ? raw : Math.min(Math.max(raw, min), max);
}

// Whole steps from `min`. Everything that compares values does it in these,
// because 0.1 + 0.2 is not 0.3.
const stepsFrom = (value: number, { min, step }: Range) =>
  Math.round((value - min) / step);

/** The nearest value the range allows. */
export function settle(raw: number, range: Range): number {
  const { min, max, step, endless } = range;
  const value = stepsFrom(hold(raw, range), range) * step;
  return min + (endless ? wrap(value, max - min) : value);
}

/** How far a value is through the sweep: 0 at one end and 1 at the other. An
 *  endless knob keeps counting, one for each turn. */
export function shareOf(value: number, range: Range): number {
  const { min, max, endless, perTurn = max - min, log } = range;
  if (endless) return (value - min) / perTurn;
  if (log) return Math.log(value / min) / Math.log(max / min);
  return (value - min) / (max - min);
}

/** The un-settled value at a share of the sweep. */
export function valueAt(share: number, range: Range): number {
  const { min, max, endless, perTurn = max - min, log } = range;
  if (endless) return min + share * perTurn;
  if (log) return min * (max / min) ** share;
  return min + share * (max - min);
}

/** Degrees clockwise from the top. */
export function angleOf(value: number, range: Range): number {
  const share = shareOf(value, range);
  return range.endless ? share * 360 : (share - 0.5) * SWEEP;
}

/** Share of the sweep for each pixel dragged. */
export const SHARE_PER_PIXEL = 1 / TRAVEL;

/** Steps between marks: as few of 1, 2, 5, 10, 20 ... as fit on the dial and
 *  divide it evenly. */
function minorSteps(range: Range): number {
  const { min, max, step, perTurn, minor } = range;
  if (minor) return Math.round(minor / step);
  const all = Math.round((perTurn ?? max - min) / step);
  for (let ten = 1; ten < all; ten *= 10) {
    for (const n of [ten, 2 * ten, 5 * ten]) {
      if (all % n === 0 && all / n <= MOST_MARKS) return n;
    }
  }
  return all;
}

/** Every mark on the dial, from `min` on. An endless knob ends just before the
 *  mark it started with. */
export function marksOf(range: Range): Mark[] {
  const { min, max, step, endless, perTurn = max - min, log } = range;
  if (log) {
    const marks: Mark[] = [];
    let ten = 10 ** Math.floor(Math.log10(min) + 1e-9);
    for (; ten <= max; ten *= 10) {
      for (let n = 1; n < 10; n++) {
        const value = n * ten;
        if (value >= min && value <= max) marks.push({ value, major: n === 1 });
      }
    }
    return marks;
  }
  const minor = minorSteps(range);
  const count = Math.round(perTurn / step / minor);
  // Long marks every ten where that leaves enough of them, or every five. After
  // 2, 20 ... five are already a round number.
  const doubled = /^2/.test(String(minor));
  const every = doubled || count < 40 ? 5 : 10;
  const major = range.major ? Math.round(range.major / step) : minor * every;
  const zero = Math.round(min / step);
  return Array.from({ length: endless ? count : count + 1 }, (_, i) => ({
    value: min + i * minor * step,
    major: count <= ALL_MAJOR || wrap(zero + i * minor, major) === 0,
  }));
}

/** How many marks the value arrived at on its way between two settled values.
 *  Leaving a mark does not count, so a step across and back clicks once. An
 *  endless knob takes both values before they wrap. */
export function marksPassed(from: number, to: number, range: Range): number {
  const a = stepsFrom(from, range);
  const b = stepsFrom(to, range);
  if (range.log) {
    return marksOf(range).filter(({ value }) => {
      const m = stepsFrom(value, range);
      return a < b ? m > a && m <= b : m >= b && m < a;
    }).length;
  }
  const minor = minorSteps(range);
  return a < b
    ? Math.floor(b / minor) - Math.floor(a / minor)
    : Math.ceil(a / minor) - Math.ceil(b / minor);
}
