// The notes of the background music, kept apart from the synth in music.ts so
// they are easy to tweak and to check. A minor, at the tempo of the course.
//
// Pitches are semitones above A2 (110 Hz): 12 is A3, 24 is A4, 36 is A5.
// Patterns are one character per sixteenth note. In drum patterns a digit is
// how hard the hit is (1 quiet to 9 full) and "." is a rest.

import {
  BEAT_MS,
  BREAK_MS,
  COURSE_END,
  ROUND_MS,
  STAGES,
  STAGE_STARTS,
} from "./course";

export const STEP_MS = BEAT_MS / 4;
const LEAD_IN_STEPS = Math.round(STAGE_STARTS[0] / STEP_MS);
const ROUND_STEPS = Math.round(ROUND_MS / STEP_MS);
export const BREAK_STEPS = Math.round(BREAK_MS / STEP_MS);
export const COURSE_STEPS = Math.round(COURSE_END / STEP_MS);

/** Where a step of the course track falls: the lead-in, a round, the break
 *  after a round, or past the end. `pos` counts steps from the start of it. */
export function where(step: number) {
  if (step < LEAD_IN_STEPS) return { part: "intro", round: -1, pos: step };
  const span = ROUND_STEPS + BREAK_STEPS;
  const round = Math.floor((step - LEAD_IN_STEPS) / span);
  const pos = (step - LEAD_IN_STEPS) % span;
  if (round >= STAGES.length) return { part: "end", round, pos };
  return pos < ROUND_STEPS
    ? { part: "round", round, pos }
    : { part: "break", round, pos: pos - ROUND_STEPS };
}

// A minor, F, C, G: one chord per bar, in that order, round after round.
// A round is two bars, so the even rounds play Am-F and the odd ones C-G.
export const ROOTS = [0, -4, 3, -2];
export const CHORDS = [
  [12, 15, 19, 24],
  [8, 12, 15, 20],
  [15, 19, 22, 27],
  [10, 14, 17, 22],
];
/** The bass note that walks into each chord: G# to A, G to F, G to C, A to G. */
export const APPROACH = [-1, -2, -2, 0];

/** Index into CHORDS. A break holds the chord of the bar before it. */
export function chordAt(step: number) {
  const { part, round, pos } = where(step);
  if (part === "intro") return 0;
  if (part === "break") return (2 * round + 1) % 4;
  return (2 * round + (pos < 16 ? 0 : 1)) % 4;
}

// The band for each round, one bar that plays twice. Bass letters: r root,
// o octave up, f fifth, p a note that walks into the next chord.
// `tune` has one pitch per tap of that round (the "x" in STAGES[i].notes), so
// the lead plays the rhythm the player taps. `arp` is the arpeggio's step
// length in sixteenths, 0 for none.
export const ROUNDS = [
  {
    // screening call: kick, backbeat, bass and the first tune
    kick: "6...6...6...6...",
    snare: "....4.......4...",
    hat: "................",
    open: "................",
    bass: "r..r..r.r..r..r.",
    arp: 0,
    pad: false,
    stab: false,
    tune: [31, 27, 32, 27],
  },
  {
    // DSA round: offbeat hats, the bass walks into the chord changes
    kick: "7...7...7...7...",
    snare: "....5.......5...",
    hat: "..6...6...6...6.",
    open: "................",
    bass: "r..r..r.r..r..p.",
    arp: 0,
    pad: false,
    stab: false,
    tune: [31, 34, 29, 26, 29],
  },
  {
    // take-home task: eighth hats with ghosts, an arpeggio, octave jumps
    kick: "8...8...8...8..4",
    snare: "....6.......6...",
    hat: "3.6.3.6.3.6.3.6.",
    open: "................",
    bass: "r..r..o.r..r..p.",
    arp: 2,
    pad: false,
    stab: false,
    tune: [36, 31, 27, 31, 32, 34, 36, 32, 27],
  },
  {
    // system design, the breather: long high notes over a pad
    kick: "9...9...9...9...",
    snare: "....7.......7...",
    hat: "..5...5...5...5.",
    open: "................",
    bass: "r.....r.r.....p.",
    arp: 2,
    pad: true,
    stab: false,
    tune: [39, 34, 38, 34, 41],
  },
  {
    // behavioral interview: sixteenth hats, open hats, a faster arpeggio
    kick: "9...9...9...9.4.",
    snare: "....8..2....8...",
    hat: "52.352.352.352.3",
    open: "..6...6...6...6.",
    bass: "r..r..o.r..o..p.",
    arp: 1,
    pad: true,
    stab: false,
    tune: [36, 39, 43, 44, 39, 41, 39, 36],
  },
  {
    // culture fit: everything, plus saw stabs on the push before each beat
    kick: "9...9..49...9.4.",
    snare: "....9..2....9.3.",
    hat: "63.463.463.463.4",
    open: "..7...7...7...7.",
    bass: "r..ror..r..ro.p.",
    arp: 1,
    pad: true,
    stab: true,
    tune: [39, 43, 41, 39, 46, 43, 41, 46, 43, 41, 38],
  },
];

/** The lead-in: a count of four kicks over a dark bass. */
export const INTRO = {
  kick: "6...6...6...6...",
  snare: "................",
  hat: "................",
  open: "................",
  bass: "r.......r.......",
};

/** Snare over the last beat of the lead-in and of every round. */
export const FILL = "8.69";

/** A two-beat break: kick and bass drop out under a rising noise, then the
 *  hurdle gets a hit and the toms run down into the next round. Tom digits
 *  pick the drum, 3 high to 1 low. */
export const BREAK = {
  kick: "....9...",
  snare: "....9...",
  toms: ".....321",
};

/** For each round, one entry per half beat: the tune's pitch and how many
 *  half beats it rings, or null between taps. */
export const PHRASES = STAGES.map((stage, round) => {
  const taps = [...stage.notes].flatMap((c, i) => (c === "x" ? [i] : []));
  const phrase: ({ pitch: number; halves: number } | null)[] = [
    ...stage.notes,
  ].map(() => null);
  taps.forEach((at, i) => {
    const next = taps[i + 1] ?? stage.notes.length;
    phrase[at] = { pitch: ROUNDS[round].tune[i], halves: next - at };
  });
  return phrase;
});

/** The quiet track before and after the course, at a slower step. */
export const CALM = {
  stepMs: 190,
  kick: "4...............",
  hat: "....2.......2..1",
  bass: "r.........f.....",
  /** Which chord tone the arpeggio plays on each eighth note. */
  arp: [0, 1, 2, 3, 2, 1, 2, 3],
};

/** The win: a run up a C major chord (where the last round's G wants to go),
 *  as [pitch, start, length] in sixteenths. */
export const FANFARE = [
  [22, 0, 1],
  [27, 1, 1],
  [31, 2, 1],
  [34, 3, 2],
  [31, 5, 1],
  [39, 6, 6],
];
