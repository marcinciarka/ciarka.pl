// The rules of the obstacle course, with no drawing and no clock of their own:
// every function takes the time as an argument, so a whole run can be replayed
// in a test.
//
// The course is a fixed timeline of notes laid out on the beat of the music.
// The player taps on each one. One miss ends the run.

export const BPM = 140;
export const BEAT_MS = 60_000 / BPM;
/** Notes sit on half beats, so two can be this close together. */
const STEP_MS = BEAT_MS / 2;

const LEAD_IN_BEATS = 4;
const ROUND_BEATS = 8;
const BREAK_BEATS = 2;

// One character per half beat, "x" for a note. `half` is the half-width of
// the hit window in that round, in milliseconds.
//
// The run starts easy and ends hard. The first two rounds are slow, on the
// beat and forgiving. Take-home is the first wall: a run of three and the
// first taps off the beat. System design is a breather before the last two.
// Behavioral is one syncopated figure played twice. Culture fit is the hard
// one: groups of one, two and three, then seven taps in a row to the end,
// with the tightest window. ASSUMPTION: a first-time player goes
// out around take-home. Nobody has measured it; the game_rejected events say
// where runs really end.
//
// System design has to stay on the beat, with its last tap on beat 6: the
// swing in scene.ts passes the bottom on every beat and lets go half a beat
// after that tap. course.test.ts checks it.
//
// ASSUMPTION: the windows are untested on a phone inside the LinkedIn in-app
// browser, where touch latency eats part of them. Two notes half a beat apart
// need windows under 107 ms each, or they overlap.
export const STAGES = [
  {
    id: "screening",
    label: "screening call",
    notes: "x...x...x...x...",
    half: 140,
  },
  { id: "dsa", label: "DSA round", notes: "x...x...x.x.x...", half: 125 },
  {
    id: "takehome",
    label: "take-home task",
    notes: "x.x.x.x.xxx..x.x",
    half: 105,
  },
  {
    id: "design",
    label: "system design",
    notes: "x...x...x.x.x...",
    half: 100,
  },
  {
    id: "behavioral",
    label: "behavioral interview",
    notes: "x.xx.xx.x.xx.xx.",
    half: 90,
  },
  { id: "culture", label: "culture fit", notes: "x.xx.xxx.xxxxxxx", half: 75 },
] as const;

export type StageId = (typeof STAGES)[number]["id"];

/** A tap this close before a note's window counts as a miss. Anything
 *  earlier is ignored, so resting a thumb between notes costs nothing. */
const EARLY_MS = 110;

export type Note = {
  at: number;
  half: number;
  /** The stage a miss here is blamed on. */
  stage: number;
  /** A hurdle on the run between two stages, not part of a stage's pattern. */
  hurdle: boolean;
  /** Position among its own stage's notes, counting from 0. */
  index: number;
};

export const ROUND_MS = ROUND_BEATS * BEAT_MS;
export const BREAK_MS = BREAK_BEATS * BEAT_MS;
export const STAGE_STARTS: number[] = [];
export const NOTES: Note[] = [];
{
  let clock = LEAD_IN_BEATS * BEAT_MS;
  STAGES.forEach((stage, index) => {
    if (index > 0) {
      // One hurdle halfway along the run to this stage.
      NOTES.push({
        at: clock - BREAK_MS / 2,
        half: stage.half,
        stage: index,
        hurdle: true,
        index: 0,
      });
    }
    STAGE_STARTS.push(clock);
    let count = 0;
    [...stage.notes].forEach((char, step) => {
      if (char !== "x") return;
      NOTES.push({
        at: clock + step * STEP_MS,
        half: stage.half,
        stage: index,
        hurdle: false,
        index: count++,
      });
    });
    clock += ROUND_MS + BREAK_MS;
  });
}

/** When the character reaches the end of the course. */
export const COURSE_END = STAGE_STARTS[STAGES.length - 1] + ROUND_MS + BREAK_MS;

// Scores are inflated on purpose. Every hit is worth thousands, and the
// multiplier climbs by one every five notes for as long as the run lasts.
export const GRADES = [
  { name: "OK", points: 2_000, within: 1 },
  { name: "GREAT", points: 5_000, within: 0.65 },
  { name: "PERFECT", points: 10_000, within: 0.3 },
] as const;

export const multiplier = (noteIndex: number) => 1 + Math.floor(noteIndex / 5);

export const MAX_SCORE = NOTES.reduce(
  (sum, _, i) => sum + GRADES[2].points * multiplier(i),
  0,
);
/** Clearing every obstacle is not enough: the total has to reach this too. */
export const GATE_SCORE = Math.round(MAX_SCORE * 0.7);

/** Outcome stages beyond the six obstacles. */
export const STAGE_GATE = STAGES.length;
export const STAGE_OFFER = STAGES.length + 1;

export type Run = {
  /** Grade index (into GRADES) for each note hit so far, in order. */
  grades: number[];
  score: number;
  /** Index of the stage the run died on, or null while it is alive. */
  failedStage: number | null;
  failure: "early" | "late" | null;
};

export const newRun = (): Run => ({
  grades: [],
  score: 0,
  failedStage: null,
  failure: null,
});

const fail = (run: Run, note: Note, failure: "early" | "late"): Run => ({
  ...run,
  failedStage: note.stage,
  failure,
});

export function tap(run: Run, now: number): Run {
  const index = run.grades.length;
  const note = NOTES[index];
  if (run.failedStage !== null || !note) return run;
  const offset = now - note.at;
  if (offset < -note.half - EARLY_MS) return run;
  const error = Math.abs(offset) / note.half;
  if (error > 1) return fail(run, note, offset < 0 ? "early" : "late");
  const grade =
    error <= GRADES[2].within ? 2 : error <= GRADES[1].within ? 1 : 0;
  return {
    ...run,
    grades: [...run.grades, grade],
    score: run.score + GRADES[grade].points * multiplier(index),
  };
}

/** A frame can run before a tap that happened earlier has been delivered,
 *  mostly on a busy phone. So a note is only given up this long after its
 *  window closed. A tap is still judged by its own time against the window. */
const GRACE_MS = 50;

/** Call every frame: a note whose window has passed untapped ends the run. */
export function tick(run: Run, now: number): Run {
  const note = NOTES[run.grades.length];
  if (run.failedStage !== null || !note) return run;
  return now > note.at + note.half + GRACE_MS ? fail(run, note, "late") : run;
}

/** Where the run ended: a stage index, STAGE_GATE or STAGE_OFFER. Null while
 *  notes remain. */
export function outcome(run: Run): number | null {
  if (run.failedStage !== null) return run.failedStage;
  if (run.grades.length < NOTES.length) return null;
  return run.score >= GATE_SCORE ? STAGE_OFFER : STAGE_GATE;
}
