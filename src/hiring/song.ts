// The notes of the background music, kept apart from the playback in music.ts
// so they are easy to tweak and to check. The A section of "A Minor
// Breakbeat", a song the user made in Suno, played on an 8-bit console at the
// tempo of the course (140 BPM; the original runs at 143 to 146).
//
// Pitches are semitones above A2 (110 Hz): 12 is A3, 24 is A4, 36 is A5.
// Drum and arpeggio patterns are one character per sixteenth note and loop
// over the round, so a 16-character pattern plays twice and a 32-character
// one once. A digit is how hard the hit is (1 quiet to 9 full), "." a rest,
// and in an arpeggio "-" holds the chord. Melodies and bass lines are written
// like a tracker: one token per sixteenth, a note name ("A4", "G#4"), "-" to
// hold the note before, "." for a rest. "|" only marks the bars for the eye.
//
// Everything here comes out as events on a sixteenth step (`courseEvents`),
// so nothing can fall between the steps of the grid.

import {
  BEAT_MS,
  BREAK_MS,
  COURSE_END,
  NOTES,
  ROUND_MS,
  STAGES,
  STAGE_STARTS,
} from "./course";

export const STEP_MS = BEAT_MS / 4;
const LEAD_IN_STEPS = Math.round(STAGE_STARTS[0] / STEP_MS);
export const ROUND_STEPS = Math.round(ROUND_MS / STEP_MS);
export const BREAK_STEPS = Math.round(BREAK_MS / STEP_MS);
export const COURSE_STEPS = Math.round(COURSE_END / STEP_MS);
const LAST = STAGES.length - 1;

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

// The song's A section is eight bars, a chord a bar: Am G F G | Am G F E. A
// round is two bars, so rounds 1 to 4 walk through it in order. Rounds 5 and
// 6 are the first four bars of the B section, F | G | Am | Am G, which the
// song too reaches straight from the A section's E. Each break holds the
// chord before it. Voiced around A3, under the tune, for the arpeggio
// channel.
export const CHORDS = [
  [12, 15, 19], // A minor: A C E
  [10, 14, 17], // G: G B D
  [8, 12, 15], // F: F A C
  [11, 14, 19], // E major: G# B E
];
export const ROOTS = [0, -2, -4, -5];
/** The chords of each round, one per half bar. */
const ROUND_CHORDS = [
  [0, 0, 1, 1],
  [2, 2, 1, 1],
  [0, 0, 1, 1],
  [2, 2, 3, 3],
  [2, 2, 1, 1],
  [0, 0, 0, 1],
];

/** Index into CHORDS. The lead-in sits on the E that leads into A minor. */
export function chordAt(step: number) {
  const { part, round, pos } = where(step);
  if (part === "intro") return 3;
  if (part === "break") return ROUND_CHORDS[round][3];
  return part === "round" ? ROUND_CHORDS[round][Math.floor(pos / 8)] : 0;
}

/** The steps the player taps on, hurdles included. Only these get the tap
 *  cue, so it always means "tap now". */
const TAPS = new Set(NOTES.map((n) => Math.round(n.at / STEP_MS)));

type Drums = { kick: string; snare: string; hat: string; open: string };
type Part = Drums & {
  /** Tracker lines for pulse 1 and the triangle. */
  lead: string;
  bass: string;
  /** The arpeggio channel's rhythm. */
  arp: string;
};

// The tune is the song's lead vocal, note for note on its own sixteenths,
// with the slides it sings into some notes (A# into B, C# into D) left out.
// Rounds 1 and 2 are bars 8 to 11 of the song, round 3 is bars 20 and 21 (the
// repeat of bars 12 and 13, which has more notes), round 4 is bars 14 and 15.
// Rounds 5 and 6 are bars 24 to 27, the start of the B section, where the
// voice climbs to D5 and then drops low (the woodwinds and brass that double
// it settle its octave where the pitch tracker could not). The break before
// round 5 is the second half of bar 23, the song's own way into B. The other
// breaks are written for the game from the same motifs.
//
// The drums are the song's breakbeat: the kick on 1 and on the "and" of 3,
// the snare on 2 and 4, eighth-note hats, more kicks and ghost notes as it
// goes, and B's 3+3+2 kicks at the top. The bass plays the roots in the
// song's syncopated eighths. Nothing drops out from one round to the next:
// the arpeggio gets busier (and moves up an octave over B's low tune), the
// hats go to sixteenths, the echo, a harmony and the riser come in, and the
// pulse widths get thinner and brighter. Every downbeat gets a crash, a kick
// and the bass on the chord's root.
export const ROUNDS: (Part & {
  /** Pulse widths of the lead and the arpeggio. */
  duty: number;
  arpDuty: number;
  /** Semitones the arpeggio is moved by, to keep it off the tune. */
  arpShift: number;
  harmony: boolean;
  brk: Part & { toms: string; riser: boolean };
})[] = [
  {
    // screening call: Am, G. Bars 8 and 9.
    kick: "9.........8.....",
    snare: "....8.......8...",
    hat: "5.3.5.3.5.3.5.3.",
    open: "................",
    lead: "A4 - - - A4 - B4 - - - - - C5 - D5 - | D5 E5 - E5 E5 - C5 - C5 - - - - D5 - -",
    bass: "A2 - A2 - A2 - A2 - A2 - A2 - A2 - A2 G2 | G2 - G2 - G2 - G2 - G2 - G2 - G2 - G2 F2",
    arp: "7--5--5-",
    duty: 0.5,
    arpDuty: 0.125,
    arpShift: 0,
    harmony: false,
    brk: {
      kick: "9...9...",
      snare: "....9...",
      hat: "5.3.....",
      open: "........",
      toms: "......32",
      lead: "E5 - D5 - B4 - C5 D5",
      bass: "G2 - G2 - G2 - A2 G2",
      arp: "7---7---",
      riser: false,
    },
  },
  {
    // DSA round: F, G. Bars 10 and 11.
    kick: "9.........8...6.",
    snare: "....8.......8...",
    hat: "5.3.5.3.5.3.5.33",
    open: "................",
    lead: "A4 - - - - A4 - B4 - - B4 - C5 - D5 - | D5 E5 - - - - C5 - - - - - - D5 - -",
    bass: "F2 - F2 F2 - - F2 F2 F2 F2 - F2 - - F2 F2 | G2 - G2 G2 G2 - - G2 G2 G2 - G2 - - G2 G2",
    arp: "7-5-5-5-",
    duty: 0.5,
    arpDuty: 0.125,
    arpShift: 0,
    harmony: false,
    brk: {
      kick: "9...9...",
      snare: "....9...",
      hat: "5.3.5...",
      open: "........",
      toms: ".....321",
      lead: "E5 - - D5 C5 - D5 -",
      bass: "G2 - G2 - G2 - G#2 -",
      arp: "7-5-7-5-",
      riser: false,
    },
  },
  {
    // take-home task: Am, G. Bars 20 and 21.
    kick: "9......6..8.....",
    snare: "....8..3....8...",
    hat: "5.3.5.335.3.5.33",
    open: "..............................5.",
    lead: "B4 - - - - B4 C5 - C5 - - C5 - D5 - - | C5 - C5 B4 - - A4 - - - E4 - G4 - G4 -",
    bass: "A2 - A2 A2 - A2 A2 A2 A2 A2 - A2 - - A2 A2 | G2 - G2 G2 - G2 G2 G2 G2 G2 - G2 - - G2 G2",
    arp: "7-55-5-5",
    duty: 0.25,
    arpDuty: 0.25,
    arpShift: 0,
    harmony: false,
    brk: {
      kick: "9..79...",
      snare: "....9..6",
      hat: "5.3.5.3.",
      open: "........",
      toms: "..3..32.",
      lead: "B4 - D5 - C5 - B4 G4",
      bass: "G2 - G2 G2 G2 - A2 G2",
      arp: "7-557-55",
      riser: true,
    },
  },
  {
    // system design: F, E. Bars 14 and 15, with a harmony below.
    kick: "9......6..8...7.",
    snare: "....8..3..3.8..3",
    hat: "5343534353435343",
    open: "..............................5.",
    lead: ".  A4 - - - - - - A4 A4 E4 - - E4 A4 E4 | G#4 - - G#4 - - A4 - A4 - - B4 - - - -",
    bass: "F2 - F2 F2 - - F2 F2 - F2 - F2 - - F2 F2 | E2 - E2 E2 - - E2 - E2 E2 - E2 - - E2 E2",
    arp: "7-557-55",
    duty: 0.25,
    arpDuty: 0.125,
    arpShift: 0,
    harmony: true,
    brk: {
      kick: "9..79...",
      snare: "..3.9..7",
      hat: "52325...",
      open: "........",
      toms: ".....32.",
      lead: "A3 - - . E3 - - E3",
      bass: "E2 - - E2 E2 - E2 -",
      arp: "75557555",
      riser: true,
    },
  },
  {
    // behavioral interview: F, G. Bars 24 and 25, B's high phrase, with
    // its 3+3+2 kicks.
    kick: "9..6..7...8...7.",
    snare: "....9..3.3..9.3.",
    hat: "6343634363436343",
    open: "..............5.",
    lead: ".  .  .  A3 - - F4 - D5 - C5 - D5 - A4 - | B4 - - C5 - G4 - - - G4 D4 - - - - -",
    bass: "F2 - - F2 - F2 F2 F2 - - F2 - - - F2 F2 | G2 - G2 - - - - - - G2 - G2 G2 G2 G2 -",
    arp: "7555755575557555",
    duty: 0.25,
    arpDuty: 0.25,
    arpShift: 12,
    harmony: true,
    brk: {
      kick: "9.7.9.7.",
      snare: "..5.9.79",
      hat: "5353....",
      open: "........",
      toms: ".3...32.",
      lead: "G4 - - G4 D4 - - -",
      bass: "G2 - G2 - G2 - G#2 -",
      arp: "75557555",
      riser: true,
    },
  },
  {
    // culture fit: Am, then G for the last two beats. Bars 26 and 27, B's
    // low answer. A crash on both bars, double kicks.
    kick: "9..7..7...88.7..",
    snare: "....9..4.4.39.45",
    hat: "6464646464646464",
    open: "..............6.",
    lead: "D4 - - E4 - - E4 - - E4 A3 - B3 - C4 - | B4 B4 - C5 - - C4 - C4 G3 - - G3 - - -",
    bass: "A2 - A2 A2 - - A2 - A2 - A2 A2 A2 A2 A2 - | A2 - A2 - A2 - A2 - A2 A2 - B2 - B2 G2 G2",
    arp: "8666866686668666",
    duty: 0.125,
    arpDuty: 0.25,
    arpShift: 12,
    harmony: true,
    brk: {
      kick: "9.7.9.77",
      snare: "4.6.9799",
      hat: "6464....",
      open: "........",
      toms: ".32..321",
      lead: "D4 - E4 - G4 - B4 -",
      bass: "G2 G2 - G2 G2 - G#2 -",
      arp: "86668666",
      riser: true,
    },
  },
];

/** The lead-in: bar 7 of the song's intro, the E before the A section: the
 *  voice holds E, rises to B and picks up on G into the tune, and the bass
 *  anticipates the A. Kick and hats only, no snare, so it does not sound
 *  like a count-in. */
export const INTRO: Part = {
  kick: "9.........8.....",
  snare: "................",
  hat: "....4.4.4..4.44.",
  open: "................",
  lead: "E4 - - - - - - - . E4 . B4 - - G4 -",
  bass: "E2 - - - E2 - - - - - - . . E3 A2 -",
  arp: "6-......",
};

const LETTERS: Record<string, number> = {
  C: -9,
  D: -7,
  E: -5,
  F: -4,
  G: -2,
  A: 0,
  B: 2,
};

/** "A5" to 36: semitones above A2. */
export function pitchOf(name: string) {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name)!;
  return LETTERS[letter] + (sharp ? 1 : 0) + (Number(octave) - 2) * 12;
}

export const tokens = (line: string) =>
  line.replace(/\|/g, " ").trim().split(/\s+/);

type Note = { pitch: number; steps: number };

/** One entry per step of a tracker line: the note that starts there and how
 *  many steps it lasts, or null. */
function track(line: string) {
  const all = tokens(line);
  return all.map((t, i): Note | null => {
    if (t === "-" || t === ".") return null;
    let steps = 1;
    while (all[i + steps] === "-") steps++;
    return { pitch: pitchOf(t), steps };
  });
}

/** For each round, its melody and then its break's, one entry per step. */
export const MELODIES = ROUNDS.map((r) => track(`${r.lead} ${r.brk.lead}`));
const BASSES = ROUNDS.map((r) => track(`${r.bass} ${r.brk.bass}`));
const INTRO_LEAD = track(INTRO.lead);
const INTRO_BASS = track(INTRO.bass);

/** One thing to play on a step. Lengths are in steps, velocities 0 to 1. */
export type Event =
  | { voice: "kick" | "snare" | "clap" | "crash" | "cue"; v: number }
  | { voice: "hat"; v: number; open: boolean }
  | { voice: "tom"; which: 1 | 2 | 3; v: number }
  | { voice: "riser"; steps: number; v: number }
  | { voice: "bass" | "pluck"; pitch: number; steps: number; v: number }
  | {
      voice: "lead" | "chip";
      pitch: number;
      steps: number;
      v: number;
      duty: number;
    }
  | {
      voice: "arp" | "pad";
      pitches: number[];
      steps: number;
      v: number;
      duty: number;
    }
  | { voice: "stab"; pitches: number[]; v: number }
  | { voice: "energy"; value: number };

/** How hard a pattern hits on `pos`, 0 for a rest or a hold. */
const hitOf = (pattern: string, pos: number) => {
  const c = pattern[pos % pattern.length];
  return c && /\d/.test(c) ? Number(c) / 9 : 0;
};

function drums(d: Drums & { toms?: string }, pos: number, out: Event[]) {
  const v = (p: string) => hitOf(p, pos);
  if (v(d.kick)) out.push({ voice: "kick", v: v(d.kick) });
  if (v(d.snare)) out.push({ voice: "snare", v: v(d.snare) });
  if (v(d.open)) out.push({ voice: "hat", v: v(d.open), open: true });
  else if (v(d.hat)) out.push({ voice: "hat", v: v(d.hat), open: false });
  const tom = Number(d.toms?.[pos]);
  if (tom) out.push({ voice: "tom", which: tom as 1 | 2 | 3, v: 0.8 });
}

/** The arpeggio chord starting on `pos`, held for its "-"s. */
function arpNote(
  pattern: string,
  pos: number,
  chord: number,
  duty: number,
  out: Event[],
  shift = 0,
) {
  const v = hitOf(pattern, pos);
  if (!v) return;
  let steps = 1;
  while (pattern[(pos + steps) % pattern.length] === "-") steps++;
  const pitches = CHORDS[chord].map((p) => p + shift);
  out.push({ voice: "arp", pitches, steps, v, duty });
}

/** The nearest chord tone at least a minor third below `pitch`, or above it
 *  where below would sink into the bass: a harmony that never rubs against
 *  the chord. */
function harmonyOf(pitch: number, chord: number) {
  const tones = CHORDS[chord].map((p) => p % 12);
  const isTone = (p: number) => tones.includes(((p % 12) + 12) % 12);
  let below = pitch - 3;
  while (!isTone(below)) below--;
  if (below >= 12) return below;
  let above = pitch + 3;
  while (!isTone(above)) above++;
  return above;
}

/** The tune and the bass on one step. Notes stop a little short of the next
 *  one, so each gets a fresh attack. Accents on the beat. */
function lines(
  lead: Note | null,
  bass: Note | null,
  pos: number,
  duty: number,
  harmony: boolean,
  chord: number,
  out: Event[],
) {
  if (lead) {
    const v = pos % 4 === 0 ? 0.95 : 0.8;
    const steps = lead.steps * 0.85;
    out.push({ voice: "lead", pitch: lead.pitch, steps, v, duty });
    if (harmony) {
      const pitch = harmonyOf(lead.pitch, chord);
      out.push({ voice: "chip", pitch, steps, v, duty: 0.25 });
    }
  }
  if (bass) {
    const v = pos % 4 === 0 ? 1 : 0.8;
    out.push({ voice: "bass", pitch: bass.pitch, steps: bass.steps * 0.9, v });
  }
}

/** Everything the course track plays on `step`. */
export function courseEvents(step: number): Event[] {
  const { part, round, pos } = where(step);
  const out: Event[] = [];
  if (part === "end") return out;
  const chord = chordAt(step);

  if (part === "intro") {
    if (pos === 0) out.push({ voice: "energy", value: 0 });
    drums(INTRO, pos, out);
    const duty = ROUNDS[0].duty;
    lines(INTRO_LEAD[pos], INTRO_BASS[pos], pos, duty, false, chord, out);
    arpNote(INTRO.arp, pos, chord, ROUNDS[0].arpDuty, out);
    return out;
  }

  const r = ROUNDS[round];
  if (TAPS.has(step)) out.push({ voice: "cue", v: 1 });
  const at = part === "round" ? pos : ROUND_STEPS + pos;
  lines(
    MELODIES[round][at],
    BASSES[round][at],
    pos,
    r.duty,
    r.harmony,
    chord,
    out,
  );

  if (part === "break") {
    drums(r.brk, pos, out);
    arpNote(r.brk.arp, pos, chord, r.arpDuty, out, r.arpShift);
    if (pos === 0 && r.brk.riser) {
      out.push({ voice: "riser", steps: BREAK_STEPS, v: 0.5 + 0.1 * round });
    }
    return out;
  }

  if (pos === 0) out.push({ voice: "energy", value: round / LAST });
  if (pos === 0 || (pos === 16 && round >= LAST - 1)) {
    out.push({ voice: "crash", v: pos ? 0.6 : 0.8 + 0.04 * round });
  }
  drums(r, pos, out);
  arpNote(r.arp, pos, chord, r.arpDuty, out, r.arpShift);
  return out;
}

/** The quiet track before and after the course, at a slower step. It walks
 *  the song's four chords, one per bar: Am G F E. */
export const CALM = {
  stepMs: 190,
  kick: "4...............",
  hat: "....2.......2..1",
  bass: "r.........f.....",
  /** Which chord tone the arpeggio plays on each eighth note; 3 to 5 are an
   *  octave up. */
  arp: [0, 1, 2, 3, 2, 1, 2, 4],
};

export function calmEvents(step: number): Event[] {
  const bar = step % 16;
  const chord = Math.floor(step / 16) % 4;
  const out: Event[] = [];
  if (step === 0) out.push({ voice: "energy", value: 0 });
  if (bar % 2 === 0) {
    const n = CALM.arp[bar / 2];
    const pitch = CHORDS[chord][n % 3] + 12 * (1 + Math.floor(n / 3));
    out.push({ voice: "pluck", pitch, steps: 1.6, v: bar % 8 ? 0.45 : 0.6 });
  }
  const kind = CALM.bass[bar];
  if (kind !== ".") {
    const pitch = ROOTS[chord] + (kind === "f" ? 7 : 0);
    out.push({ voice: "bass", pitch, steps: 5, v: 0.5 });
  }
  const thump = hitOf(CALM.kick, bar);
  if (thump) out.push({ voice: "kick", v: thump });
  const tick = hitOf(CALM.hat, bar);
  if (tick) out.push({ voice: "hat", v: tick, open: false });
  return out;
}

// One bar per eight-count. The lead trades short phrases with the pluck
// channel, leaving room for a bass break and a drum fill every fourth bar.
const hooks = [
  track("E5 - . C#5 . B4 A4 . | . C#5 E5 . F#5 - . E5"),
  track(". C#5 - . B4 . A4 . | E4 - . F#4 A4 . . ."),
  track("A4 . C#5 . . E5 - . | F#5 . E5 C#5 . B4 - ."),
  track("B4 - . G#4 . B4 . . | E5 - - . . . . ."),
  track(". A4 . B4 C#5 - . E5 | . C#5 - . A4 . E4 ."),
  track("F#4 - A4 . . C#5 . A4 | . E5 - . C#5 . . ."),
  track("F#5 - . E5 . C#5 - . | A4 . B4 . C#5 - E5 ."),
  track(". E5 D5 . B4 - . G#4 | B4 . . E5 - . . ."),
];

const danceBand = [
  { root: 0, chord: [12, 16, 19, 23] },
  { root: -3, chord: [9, 12, 16, 19] },
  { root: -7, chord: [12, 17, 21, 24] },
  { root: -5, chord: [11, 14, 19, 23] },
];

// Shared by the sequencer and the dancer. Each fill occupies the last
// four sixteenths of its bar, starting on dance count six (zero based).
export function danceBar(bar: number) {
  const section = Math.floor(bar / 4);
  const sparse = section % 5 === 2;
  const full = section % 5 === 4;
  return { sparse, full, fillAt: bar % 4 === 3 ? 6 : Infinity };
}

export function danceEvents(step: number): Event[] {
  const pos = step % 16;
  const bar = Math.floor(step / 16) % 60;
  const { sparse, full, fillAt } = danceBar(bar);
  const fill = pos >= 2 * fillAt;
  const { root, chord } = danceBand[bar % 4];
  const out: Event[] = [];
  if (!pos) {
    out.push({ voice: "energy", value: sparse ? 0.25 : full ? 1 : 0.6 });
    if (bar % 4 === 0 && !sparse) out.push({ voice: "crash", v: 0.45 });
  }
  drums(
    {
      kick: sparse ? "9.....6...8....." : "9..5..8.9..6..7.",
      snare: fill ? "....8.......9..6" : "....8....2..9...",
      hat: full ? "6343464363534643" : "5.4.4.5.5.4.4.43",
      open: sparse ? "." : "..5.......5.....",
      toms: fill ? ".............12." : "",
    },
    pos,
    out,
  );
  if (pos % 8 === 4 && !sparse) out.push({ voice: "clap", v: 0.55 });

  const riff = bar % 2 ? "r..o.f..r.o.f..o" : "r..o..f.r.o..f..";
  if (riff[pos] !== "." && !fill) {
    out.push({
      voice: "bass",
      pitch: root + (riff[pos] === "o" ? 12 : riff[pos] === "f" ? 7 : 0),
      steps: pos % 8 ? 0.85 : 2.4,
      v: 0.95,
    });
  }
  if (!sparse && (pos === 2 || pos === 10 || (full && pos === 6))) {
    out.push({ voice: "stab", pitches: chord, v: 0.48 });
  }
  const note = hooks[bar % 8][pos];
  if (note && (!sparse || pos >= 8) && !fill) {
    const { pitch, steps } = note;
    if (sparse || (bar % 2 && !full)) {
      out.push({ voice: "pluck", pitch, steps: steps * 0.9, v: 0.85 });
    } else {
      out.push({
        voice: "lead",
        pitch,
        steps: steps * 0.82,
        duty: full ? 0.125 : 0.25,
        v: 0.72,
      });
      if (full && pos % 2 === 0)
        out.push({
          voice: "chip",
          pitch: pitch - 12,
          steps: 0.75,
          duty: 0.5,
          v: 0.5,
        });
    }
  }
  return out;
}

/** The win: a run up an A major chord (where the last break's E wants to
 *  go), as [pitch, start, length] in sixteenths. */
export const FANFARE = [
  [19, 0, 1],
  [24, 1, 1],
  [28, 2, 1],
  [31, 3, 2],
  [28, 5, 1],
  [36, 6, 6],
];
export const A_MAJOR = [24, 28, 31];

/** The miss: a sad trombone, three steps down and a long last note. */
export const SAD = [19, 18, 17, 16];
