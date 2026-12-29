// Background music and sound effects, synthesised in the browser. No audio
// files. The notes and the arrangement live in song.ts, the instruments and
// effects in synth.ts, and this file plays one through the other: it owns the
// audio context, the master level and mute, and the step sequencer.
//
// The course track runs on the grid the notes are laid out on (course.ts), and
// is started against the same clock as the run, so the kick lands on the beat
// the player taps to and the round's tune plays the rhythm of its taps.
// ASSUMPTION: nobody has listened to this yet. It was checked for levels and
// timing with an offline render, without speakers, so the mix and the tunes
// still need an ear.

import {
  arp,
  bass,
  blip,
  chip,
  clap,
  crash,
  createMix,
  hat,
  kick,
  lead,
  pad,
  ping,
  pluck,
  riser,
  scratch,
  setEnergy,
  snare,
  stab,
  tom,
  type Mix,
} from "./synth";
import {
  A_MAJOR,
  CALM,
  COURSE_STEPS,
  FANFARE,
  SAD,
  STEP_MS,
  calmEvents,
  danceEvents,
  courseEvents,
  type Event,
} from "./song";

type Track = "calm" | "course" | "dance";

/** Overall volume, in front of the limiter. */
const LEVEL = 0.1;

let audio: AudioContext | null = null;
/** Level and mute, in front of the limiter. */
let master: GainNode | null = null;
let timer = 0;
/** A track asked for while the browser still held the sound back. */
let waiting: (() => void) | null = null;

// Storage throws in some private modes and embedded browsers. The game has
// to load without it; the switch just forgets its setting.
function stored(): string | null {
  try {
    return localStorage.getItem("hiring-muted");
  } catch {
    return null;
  }
}
let muted = stored() === "1";

/** The track is put back on the game's clock once it is this many seconds
 *  off it, on this many checks in a row. The move is heard as one short or
 *  long gap between two notes, so a single odd reading of the clocks is not
 *  enough for it. */
const DRIFT = 0.03;
const DRIFT_CHECKS = 3;

/** Where step 0 of the track sits on the audio clock after one more check.
 *  `origin` is where it sits now, `want` where the game's clock puts it, and
 *  `off` how many checks in a row have found the two apart. */
export function settle(origin: number, want: number, off: number) {
  if (Math.abs(want - origin) <= DRIFT) return { origin, off: 0 };
  return off + 1 < DRIFT_CHECKS
    ? { origin, off: off + 1 }
    : { origin: want, off: 0 };
}

/** The track playing now, and its clock, so a tap can find its note. */
let band: {
  track: Track;
  /** When step 0 is heard, as a performance.now() time. */
  startedAt: number;
  /** The same moment on the audio clock. Moved when the two clocks part. */
  origin: number;
  stepLength: number;
  mix: Mix;
} | null = null;

export const isMuted = () => muted;

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem("hiring-muted", value ? "1" : "0");
  } catch {
    // Not kept for the next visit, then.
  }
  master?.gain.setTargetAtTime(value ? 0 : LEVEL, audio!.currentTime, 0.02);
}

/** Browsers only allow sound after a tap or a key press, so this is called
 *  from the first one. Returns false where there is no Web Audio at all. */
function ready(): boolean {
  if (!audio) {
    try {
      audio = new AudioContext();
    } catch {
      // No Web Audio, or the browser refused one. The game is silent.
      return false;
    }
    audio.onstatechange = () => {
      if (audio!.state !== "running") return;
      waiting?.();
      waiting = null;
    };
    // The layers add up, so a soft limiter rounds off anything past half
    // scale and never lets it reach 1. Not a DynamicsCompressor: that delays
    // its output by about 6 ms, and the kick has to land on the tap.
    const limit = audio.createWaveShaper();
    limit.curve = new Float32Array(1025).map((_, i) => {
      const x = i / 512 - 1;
      const over = Math.max(0, Math.abs(x) - 0.5);
      return (
        Math.sign(x) *
        (Math.min(Math.abs(x), 0.5) + 0.5 * Math.tanh(over / 0.5))
      );
    });
    limit.connect(audio.destination);
    // The LinkedIn and CV links open new tabs. The music must not play on
    // behind them.
    document.addEventListener("visibilitychange", () => {
      const done = document.hidden ? audio!.suspend() : audio!.resume();
      done.catch(() => {});
    });
    master = audio.createGain();
    master.gain.value = muted ? 0 : LEVEL;
    master.connect(limit);
  }
  // "interrupted" as well as "suspended": iOS uses it after a call.
  if (audio.state !== "running") audio.resume().catch(() => {});
  return true;
}

/** A touch only counts as permission for sound when the finger lifts, so
 *  main.ts calls this on pointerup as well as from the taps themselves. */
export const unlock = () => void ready();

/** The audio-clock time at which sound is heard at `perf`, a
 *  performance.now() time. The output timestamp pairs the two clocks at the
 *  speaker, so the delay of the output is already in it. */
function heardAt(perf: number): number {
  const plain = audio!.currentTime + (perf - performance.now()) / 1000;
  const stamp = audio!.getOutputTimestamp?.();
  if (!stamp?.performanceTime || stamp.contextTime === undefined) return plain;
  const exact = stamp.contextTime + (perf - stamp.performanceTime) / 1000;
  // Some browsers report nonsense here. Believe it only when it is close.
  return Math.abs(exact - plain) < 0.5 ? exact : plain;
}

/** Plays the events of one step at `at`. `step` is a sixteenth in seconds. */
function perform(m: Mix, events: Event[], at: number, step: number) {
  for (const e of events) {
    switch (e.voice) {
      case "kick":
        kick(m, at, e.v);
        break;
      case "snare":
        snare(m, at, e.v);
        break;
      case "clap":
        clap(m, at, e.v);
        break;
      case "crash":
        crash(m, at, e.v);
        break;
      case "hat":
        hat(m, at, e.v, e.open);
        break;
      case "tom":
        tom(m, at, e.which, e.v);
        break;
      case "riser":
        riser(m, at, e.steps * step, e.v);
        break;
      case "bass":
        bass(m, e.pitch, at, e.steps * step, e.v);
        break;
      case "pluck":
        pluck(m, e.pitch, at, e.steps * step, e.v);
        break;
      case "cue":
        ping(m, at, e.v);
        break;
      case "chip":
        chip(m, e.pitch, at, e.steps * step, e.v, e.duty);
        break;
      case "lead":
        lead(m, e.pitch, at, e.steps * step, e.v, { duty: e.duty });
        break;
      case "arp":
        arp(m, e.pitches, at, e.steps * step, e.v, e.duty);
        break;
      case "pad":
        pad(m, e.pitches, at, e.steps * step, e.v, e.duty);
        break;
      case "stab":
        stab(m, e.pitches, at, e.v);
        break;
      case "energy":
        setEnergy(m, at, e.value);
        break;
    }
  }
}

/** Starts a track. `startedAt` is a performance.now() time: the moment step 0
 *  should sound, which for the course is the moment the run begins. */
export function play(track: Track, startedAt = performance.now()) {
  stop();
  if (!ready()) return;
  // Until the browser lets the sound out its clock stands still, and a start
  // time read from it now would make the whole track late by the wait.
  if (audio!.state !== "running") {
    waiting = () => play(track, startedAt);
    return;
  }
  const stepLength = (track === "course" ? STEP_MS : CALM.stepMs) / 1000;
  const mix = createMix(audio!, master!, stepLength);
  const playing = {
    track,
    startedAt,
    origin: heardAt(startedAt),
    stepLength,
    mix,
  };
  band = playing;
  const events = { course: courseEvents, calm: calmEvents, dance: danceEvents }[
    track
  ];
  let next = 0;
  let off = 0;
  const schedule = () => {
    // Notes queued while the clock stands still would all sound at once when
    // it starts again. After a stop, go back to the game's clock right away.
    if (audio!.state !== "running") {
      off = Infinity;
      return;
    }
    // The audio clock stops whenever the sound does: an overloaded phone, a
    // Bluetooth dropout, a phone call. The game's clock does not, so from
    // then on every note would be late by the length of the stop. Steps that
    // fall in the past after the move are skipped below.
    const settled = settle(playing.origin, heardAt(startedAt), off);
    playing.origin = settled.origin;
    off = settled.off;
    // Queue everything due in the next fifth of a second. The timer only has
    // to wake up roughly on time; the audio clock does the exact placing.
    while (playing.origin + next * stepLength < audio!.currentTime + 0.2) {
      const at = playing.origin + next * stepLength;
      if (at >= audio!.currentTime) {
        perform(mix, events(next), at, stepLength);
      }
      next += 1;
    }
  };
  schedule();
  timer = window.setInterval(schedule, 50);
}

export function stop() {
  window.clearInterval(timer);
  timer = 0;
  waiting = null;
  if (!band) return;
  const { mix } = band;
  band = null;
  // Fade the bus, not just the timer: notes are already queued ahead.
  mix.out.gain.setTargetAtTime(0, audio!.currentTime, 0.01);
  window.setTimeout(() => mix.dispose(), 300);
}

/** When the easy scene's first step was heard, as a performance.now() time,
 *  or null while it is not playing. The dance keeps time with it. */
export const stepsStartedAt = () =>
  band && band.track !== "course" ? band.startedAt : null;

/** The player's own tap sound, on top of the tap cue the music already
 *  plays on every note. `due` is the performance.now() time of the note that
 *  was hit. A sound at the tap itself would land up to a tenth of a second
 *  off the cue and smear the beat, so an early tap's sound waits for the
 *  note's time: a quiet blip an octave over the cue, louder for a better
 *  grade. A late tap only gets a soft unpitched tick. */
export function hit(grade: number, due: number) {
  if (!ready() || band?.track !== "course") return;
  const now = audio!.currentTime;
  const on = heardAt(due);
  if (on >= now) {
    blip(band.mix, 55, on, [0.3, 0.4, 0.5][grade]);
    return;
  }
  // Played now, it is heard this long after the tap. Past a few tens of ms
  // (a Bluetooth output adds 150 to 250) it reads as a second, wrong beat, so
  // the tap stays silent and the music alone keeps time.
  const after = (now - heardAt(performance.now())) * 1000;
  if (after < 40) hat(band.mix, now, 0.35);
}

/** A bus for a cue that outlives the track, let go once the cue is over. */
function cue(seconds: number) {
  const m = createMix(audio!, master!, STEP_MS / 1000);
  window.setTimeout(() => m.dispose(), seconds * 1000);
  return m;
}

/** The run is over: the band stops dead, a record scratch, and a sad
 *  trombone of three steps down and a long last note that wobbles in steps,
 *  as console vibrato does. */
export function fail() {
  stop();
  if (!ready()) return;
  const m = cue(3);
  const now = audio!.currentTime;
  scratch(m, now);
  SAD.forEach((pitch, i) => {
    const last = i === SAD.length - 1;
    lead(m, pitch, now + 0.25 + i * 0.24, last ? 0.75 : 0.2, 0.9, {
      vibrato: last ? 30 : 0,
    });
  });
}

/** The offer: a run up an A major chord, landing on the downbeat the last
 *  break led into when that is still ahead. */
export function fanfare() {
  const downbeat =
    band?.track === "course" ? band.origin + COURSE_STEPS * band.stepLength : 0;
  stop();
  if (!ready()) return;
  const m = cue(4);
  const step = STEP_MS / 1000;
  const start = Math.max(audio!.currentTime, downbeat);
  setEnergy(m, start, 1);
  kick(m, start, 1);
  crash(m, start, 0.8);
  stab(m, A_MAJOR, start, 1);
  bass(m, 0, start, 5.5 * step, 0.9);
  for (const [pitch, from, length] of FANFARE) {
    const at = start + from * step;
    lead(m, pitch, at, length * step * 0.9, 0.9);
    pluck(m, pitch - 12, at, length * step * 0.9, 0.6);
  }
  const hold = start + 6 * step;
  kick(m, hold, 1);
  crash(m, hold, 1);
  // Held until just before the dance track, 8 dance beats after the downbeat.
  pad(m, A_MAJOR, hold, 22 * step, 1);
  bass(m, 0, hold, 22 * step, 0.9);
}
