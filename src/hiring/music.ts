// Background music and sound effects, synthesised in the browser. No audio
// files: oscillators and a noise buffer, stepped by a small sequencer. The
// notes live in song.ts.
//
// The course track runs on the grid the notes are laid out on (course.ts), and
// is started against the same clock as the run, so the kick lands on the beat
// the player taps to and the round's tune plays the rhythm of its taps.
// ASSUMPTION: nobody has listened to this yet. It was checked for levels and
// timing with an offline render, without speakers, so the mix and the tunes
// still need an ear.

import {
  APPROACH,
  BREAK,
  BREAK_STEPS,
  CALM,
  CHORDS,
  COURSE_STEPS,
  FANFARE,
  FILL,
  INTRO,
  PHRASES,
  ROOTS,
  ROUNDS,
  STEP_MS,
  chordAt,
  where,
} from "./song";

type Track = "calm" | "course";

/** Overall volume. The old, sparser mix ran at 0.2. */
const LEVEL = 0.1;

let audio: AudioContext | null = null;
/** Level and mute, in front of the limiter. */
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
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

type Mix = {
  /** The track's own bus. Cutting it also silences notes queued ahead. */
  out: GainNode;
  drums: GainNode;
  /** Bass, keys and pad go through this, which dips on every kick. */
  duck: GainNode;
  bass: GainNode;
  keys: GainNode;
  pad: GainNode;
  lead: GainNode;
  nodes: AudioNode[];
};
/** The track playing now, and its clock, so a tap can be pitched to the
 *  chord under it. */
let band: {
  track: Track;
  /** When step 0 is heard, as a performance.now() time. */
  startedAt: number;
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
    master = audio.createGain();
    master.gain.value = muted ? 0 : LEVEL;
    master.connect(limit);
    // Two seconds, long enough for a crash or a riser without an audible loop.
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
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

const hz = (semitonesFromA2: number) => 110 * 2 ** (semitonesFromA2 / 12);

/** Wires `source` through `chain` into `out`, plays it, and lets go of the
 *  nodes once it has finished, so a long run does not pile them up. */
function voice(
  source: AudioScheduledSourceNode,
  chain: AudioNode[],
  out: AudioNode,
  at: number,
  end: number,
  /** Seconds into the noise buffer; only buffer sources take one. */
  offset = 0,
) {
  [source, ...chain].reduce((from, to) => from.connect(to)).connect(out);
  source.onended = () => [source, ...chain].forEach((n) => n.disconnect());
  if (offset) (source as AudioBufferSourceNode).start(at, offset);
  else source.start(at);
  source.stop(end);
}

/** A percussive blip that slides from one frequency to another and dies away:
 *  kicks, toms, the body of a snare. */
function tone(
  out: AudioNode,
  type: OscillatorType,
  from: number,
  to: number,
  at: number,
  length: number,
  volume: number,
) {
  const osc = audio!.createOscillator();
  const gain = audio!.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  voice(osc, [gain], out, at, at + length + 0.02);
}

/** A burst of filtered noise: hats, snares, crashes. */
function hiss(
  out: AudioNode,
  at: number,
  length: number,
  volume: number,
  type: BiquadFilterType,
  frequency: number,
) {
  const source = audio!.createBufferSource();
  const filter = audio!.createBiquadFilter();
  const gain = audio!.createGain();
  source.buffer = noise;
  filter.type = type;
  filter.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  // A random start in the buffer, so no two hits are the same noise.
  const offset = Math.random() * (2 - length - 0.1);
  voice(source, [filter, gain], out, at, at + length + 0.02, offset);
}

type Shape = {
  type?: OscillatorType;
  /** Low-pass cutoff in Hz; it opens `sweep` times wider at the attack. */
  cutoff?: number;
  sweep?: number;
  /** Depth in cents of a wobble that fades in on notes longer than 0.3 s. */
  vibrato?: number;
  /** Semitones the pitch bends by over the note. */
  bend?: number;
};

/** A held note with a short attack and release: bass, lead, arpeggio. */
function note(
  out: AudioNode,
  pitch: number,
  at: number,
  length: number,
  volume: number,
  shape: Shape = {},
) {
  const osc = audio!.createOscillator();
  const gain = audio!.createGain();
  const chain: AudioNode[] = [];
  const end = at + length + 0.1;
  osc.type = shape.type ?? "square";
  osc.frequency.setValueAtTime(hz(pitch), at);
  if (shape.bend) {
    osc.frequency.exponentialRampToValueAtTime(
      hz(pitch + shape.bend),
      at + length,
    );
  }
  if (shape.cutoff) {
    const filter = audio!.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 4;
    filter.frequency.setValueAtTime(shape.cutoff * (shape.sweep ?? 1), at);
    filter.frequency.setTargetAtTime(shape.cutoff, at, 0.04);
    chain.push(filter);
  }
  if (shape.vibrato && length > 0.3) {
    const lfo = audio!.createOscillator();
    const depth = audio!.createGain();
    lfo.frequency.value = 5.5;
    depth.gain.setValueAtTime(0, at);
    depth.gain.setValueAtTime(0, at + 0.15);
    depth.gain.linearRampToValueAtTime(shape.vibrato, at + 0.4);
    lfo.connect(depth).connect(osc.detune);
    lfo.onended = () => [lfo, depth].forEach((n) => n.disconnect());
    lfo.start(at);
    lfo.stop(end);
  }
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.005);
  gain.gain.setTargetAtTime(volume * 0.7, at + 0.005, 0.1);
  gain.gain.setTargetAtTime(0, at + length, 0.015);
  chain.push(gain);
  voice(osc, chain, out, at, end);
}

/** A chord of two slightly detuned oscillators per note, which beat against
 *  each other like a pulse-width sweep. */
function pad(
  out: AudioNode,
  chord: number,
  at: number,
  length: number,
  volume: number,
  type: OscillatorType,
  attack: number,
) {
  const filter = audio!.createBiquadFilter();
  const gain = audio!.createGain();
  filter.type = "lowpass";
  filter.frequency.value = 1100;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + attack);
  gain.gain.setTargetAtTime(0, at + length - 0.05, 0.05);
  filter.connect(gain).connect(out);
  const oscs = CHORDS[chord].slice(0, 3).flatMap((pitch) =>
    [-7, 7].map((cents) => {
      const osc = audio!.createOscillator();
      osc.type = type;
      // Below the tune, so it fills in without covering it.
      osc.frequency.value = hz(pitch);
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + length + 0.3);
      return osc;
    }),
  );
  oscs[0].onended = () =>
    [...oscs, filter, gain].forEach((n) => n.disconnect());
}

/** Noise swept up through a filter, into the next round. */
function riser(out: AudioNode, at: number, length: number) {
  const source = audio!.createBufferSource();
  const filter = audio!.createBiquadFilter();
  const gain = audio!.createGain();
  source.buffer = noise;
  source.loop = true;
  filter.type = "bandpass";
  filter.Q.value = 2;
  filter.frequency.setValueAtTime(400, at);
  filter.frequency.exponentialRampToValueAtTime(7000, at + length);
  gain.gain.setValueAtTime(0.001, at);
  gain.gain.exponentialRampToValueAtTime(0.35, at + length - 0.01);
  gain.gain.linearRampToValueAtTime(0, at + length);
  voice(source, [filter, gain], out, at, at + length + 0.01);
}

function kick(m: Mix, at: number, velocity: number) {
  tone(m.drums, "sine", 150, 40, at, 0.16, 0.9 * velocity);
  // A click, so the kick still reads on a phone speaker with no low end.
  hiss(m.drums, at, 0.012, 0.25 * velocity, "highpass", 3000);
  // Bass, keys and pad dip under it: a cheap sidechain.
  m.duck.gain.setTargetAtTime(0.55, at, 0.003);
  m.duck.gain.setTargetAtTime(1, at + 0.03, 0.06);
}

function snare(m: Mix, at: number, velocity: number) {
  hiss(m.drums, at, 0.14, 0.4 * velocity, "highpass", 1400);
  tone(m.drums, "triangle", 230, 150, at, 0.07, 0.45 * velocity);
}

const crash = (m: Mix, at: number) =>
  hiss(m.drums, at, 1.6, 0.22, "highpass", 3500);

/** Plays whatever a drum pattern string has on step `i`. */
const velocity = (pattern: string, i: number) =>
  pattern[i] && pattern[i] !== "." ? Number(pattern[i]) / 9 : 0;

/** One step of the course track. `length` is a sixteenth note in seconds. */
function courseStep(m: Mix, step: number, at: number, length: number) {
  const { part, round, pos } = where(step);
  if (part === "end") return;
  const chord = chordAt(step);

  if (part === "break") {
    const v = (p: string) => velocity(p, pos);
    if (pos === 0) {
      riser(m.drums, at, BREAK_STEPS * length);
      if (ROUNDS[round].pad) {
        pad(m.pad, chord, at, BREAK_STEPS * length, 0.5, "square", 0.08);
      }
    }
    if (v(BREAK.kick)) kick(m, at, v(BREAK.kick));
    if (v(BREAK.snare)) snare(m, at, v(BREAK.snare));
    const tom = Number(BREAK.toms[pos]);
    if (tom) tone(m.drums, "sine", 90 + tom * 50, 60 + tom * 25, at, 0.2, 0.6);
    return;
  }

  const p = part === "intro" ? INTRO : ROUNDS[round];
  const bar = pos % 16;
  const v = (p: string) => velocity(p, bar);
  const lastBeat = pos >= (part === "intro" ? 12 : 28);
  if (part === "round" && pos === 0) crash(m, at);

  if (v(p.kick)) kick(m, at, v(p.kick));
  const backbeat = lastBeat ? velocity(FILL, bar - 12) : v(p.snare);
  if (backbeat) snare(m, at, backbeat);
  if (v(p.open)) hiss(m.drums, at, 0.22, 0.16 * v(p.open), "highpass", 6500);
  else if (v(p.hat)) hiss(m.drums, at, 0.04, 0.3 * v(p.hat), "highpass", 7000);

  const kind = p.bass[bar];
  if (kind !== ".") {
    const pitch =
      kind === "p"
        ? APPROACH[(chord + 1) % 4]
        : ROOTS[chord] + (kind === "o" ? 12 : kind === "f" ? 7 : 0);
    let rest = 1;
    while (rest < 3 && p.bass[bar + rest] === ".") rest++;
    // The filter opens slowly over the whole course: dark at the start.
    const cutoff = 220 * 2 ** ((3 * step) / COURSE_STEPS);
    note(m.bass, pitch, at, rest * length * 0.9, 0.5, { cutoff, sweep: 4 });
  }
  if (part === "intro") return;

  const r = ROUNDS[round];
  if (pos === 0 || pos === 16) {
    if (r.pad) pad(m.pad, chord, at, 16 * length, 0.5, "square", 0.08);
  }
  if (r.arp && bar % r.arp === 0) {
    const pitch = CHORDS[chord][(bar / r.arp) % 4];
    note(m.keys, pitch, at, length * 0.8, bar % 4 ? 0.25 : 0.4);
  }
  if (r.stab && bar % 4 === 3) {
    for (const pitch of CHORDS[chord].slice(1)) {
      note(m.keys, pitch + 12, at, 0.09, 0.18, {
        type: "sawtooth",
        cutoff: 2400,
        sweep: 2,
      });
    }
  }
  const tune = pos % 2 ? null : PHRASES[round][pos / 2];
  if (tune) {
    note(m.lead, tune.pitch, at, tune.halves * 2 * length * 0.92, 0.5, {
      vibrato: 18,
    });
  }
}

/** The easy scenes: a slow arpeggio over a soft pad, a heartbeat kick. */
function calmStep(m: Mix, step: number, at: number, length: number) {
  const bar = step % 16;
  const chord = Math.floor(step / 16) % 4;
  if (bar === 0) pad(m.pad, chord, at, 16 * length, 0.35, "triangle", 0.8);
  if (bar % 2 === 0) {
    const pitch = CHORDS[chord][CALM.arp[bar / 2]];
    tone(m.lead, "triangle", hz(pitch), hz(pitch), at, length * 3, 0.4);
  }
  const kind = CALM.bass[bar];
  if (kind !== ".") {
    const pitch = ROOTS[chord] + (kind === "f" ? 7 : 0);
    note(m.bass, pitch, at, length * 5, 0.35, { type: "sine" });
  }
  const thump = velocity(CALM.kick, bar);
  if (thump) tone(m.drums, "sine", 110, 45, at, 0.2, 0.9 * thump);
  const tick = velocity(CALM.hat, bar);
  if (tick) hiss(m.drums, at, 0.05, 0.3 * tick, "highpass", 8000);
}

/** The buses of one track. Each gain here is that voice's level in the mix. */
function mixer(stepLength: number): Mix {
  const a = audio!;
  const gain = (value: number, to: AudioNode) => {
    const node = a.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const out = gain(1, master!);
  const duck = gain(1, out);
  // The lead gets a dotted-eighth echo that fades and darkens as it repeats.
  const tame = a.createBiquadFilter();
  tame.frequency.value = 5000;
  tame.connect(out);
  const lead = gain(0.3, tame);
  const delay = a.createDelay(1);
  delay.delayTime.value = stepLength * 3;
  const feedback = gain(0.3, delay);
  const dark = a.createBiquadFilter();
  dark.frequency.value = 2500;
  const wet = gain(0.3, out);
  lead.connect(delay).connect(feedback);
  delay.connect(dark).connect(wet);
  const drums = gain(1, out);
  const bass = gain(0.7, duck);
  const keys = gain(0.45, duck);
  const pads = gain(0.2, duck);
  return {
    out,
    drums,
    duck,
    bass,
    keys,
    pad: pads,
    lead,
    nodes: [
      out,
      duck,
      tame,
      lead,
      delay,
      feedback,
      dark,
      wet,
      drums,
      bass,
      keys,
      pads,
    ],
  };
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
  const origin = heardAt(startedAt);
  const mix = mixer(stepLength);
  band = { track, startedAt, origin, stepLength, mix };
  let next = 0;
  const schedule = () => {
    // Queue everything due in the next fifth of a second. The timer only has
    // to wake up roughly on time; the audio clock does the exact placing.
    while (origin + next * stepLength < audio!.currentTime + 0.2) {
      const at = origin + next * stepLength;
      if (at >= audio!.currentTime) {
        (track === "course" ? courseStep : calmStep)(mix, next, at, stepLength);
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
  window.setTimeout(() => mix.nodes.forEach((n) => n.disconnect()), 300);
}

/** When the calm track's first step was heard, as a performance.now() time,
 *  or null while it is not playing. The dance keeps time with it. */
export const calmStartedAt = () =>
  band?.track === "calm" ? band.startedAt : null;

/** The chord sounding now, so a tap can land on it. */
function chordNow(now: number) {
  if (!band) return 0;
  const step = Math.max(0, Math.floor((now - band.origin) / band.stepLength));
  return band.track === "course" ? chordAt(step) : Math.floor(step / 16) % 4;
}

/** The tap sound, on the chord under it. OK is one soft note, GREAT two,
 *  PERFECT a quick run up to the octave with a sparkle on top. */
export function hit(grade: number) {
  if (!ready()) return;
  const now = audio!.currentTime;
  const chord = CHORDS[chordNow(now)];
  const run = [[0], [0, 2], [0, 1, 2, 3]][grade];
  run.forEach((index, i) =>
    note(master!, chord[index] + 24, now + i * 0.035, 0.06, 0.3, {
      type: grade ? "square" : "triangle",
      cutoff: 4000,
    }),
  );
  if (grade === 2) hiss(master!, now + 0.1, 0.08, 0.2, "highpass", 9000);
}

/** The run is over: the band stops dead, a record scratch, and a sad
 *  trombone of three steps down and a long wobbling last note. */
export function fail() {
  stop();
  if (!ready()) return;
  const now = audio!.currentTime;
  const scratch = audio!.createBufferSource();
  const filter = audio!.createBiquadFilter();
  const gain = audio!.createGain();
  scratch.buffer = noise;
  filter.type = "bandpass";
  filter.Q.value = 3;
  filter.frequency.setValueAtTime(2500, now);
  filter.frequency.exponentialRampToValueAtTime(250, now + 0.14);
  // Loud on purpose: a narrow band-pass keeps only a sliver of the noise.
  gain.gain.setValueAtTime(3, now);
  gain.gain.setTargetAtTime(0, now + 0.09, 0.025);
  voice(scratch, [filter, gain], master!, now, now + 0.18);
  [19, 18, 17, 16].forEach((pitch, i) => {
    const last = i === 3;
    note(master!, pitch, now + 0.2 + i * 0.24, last ? 0.75 : 0.2, 0.45, {
      type: "sawtooth",
      cutoff: 1400,
      sweep: 2,
      vibrato: last ? 45 : 0,
      bend: last ? -1 : -0.3,
    });
  });
}

/** The offer: a run up a C major chord over a kick, bass and a crash. */
export function fanfare() {
  stop();
  if (!ready()) return;
  const now = audio!.currentTime;
  const step = STEP_MS / 1000;
  for (const [pitch, start, length] of FANFARE) {
    const at = now + start * step;
    note(master!, pitch, at, length * step * 0.9, 0.3, { vibrato: 20 });
    note(master!, pitch - 12, at, length * step * 0.9, 0.12, {
      type: "triangle",
    });
  }
  const hold = now + 6 * step;
  tone(master!, "sine", 150, 40, hold, 0.2, 0.9);
  hiss(master!, hold, 1.6, 0.22, "highpass", 3500);
  note(master!, 3, hold, 6 * step, 0.5, { cutoff: 600, sweep: 3 });
  for (let i = 0; i < 6; i++) {
    hiss(master!, now + i * step, 0.1, 0.1 + i * 0.04, "highpass", 1400);
  }
}
