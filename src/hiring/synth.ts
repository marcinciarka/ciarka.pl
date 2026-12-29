// The instruments of the background music, in the style of an 8-bit console:
// two pulse channels with a choice of duty cycle, a stepped triangle for the
// bass, and a noise channel for the drums. A third pulse carries the harmony
// in the late rounds, as the expansion chips of the day did.
//
// Mostly dry, as the hardware was: no reverb, no saturation, no filters on
// the notes. The lead has one short echo, an eighth note later, so it stays
// on the grid. Volume moves in 16 hardware-style levels and envelopes fall in
// steps. Every voice is at full level on its first sample, and nothing on the
// dry path delays it, so a note sounds exactly when it is scheduled.

export type Mix = {
  ctx: BaseAudioContext;
  /** The track's bus. Fading it silences notes already queued. */
  out: GainNode;
  dispose(): void;
  /** One sixteenth note in seconds. */
  step: number;
  /** Kick and the noise channel. */
  drums: GainNode;
  /** The triangle. The kick takes it over for a moment, as on the console. */
  bass: GainNode;
  /** Pulse 1, with the echo. */
  lead: GainNode;
  /** Pulse 2: the fast arpeggios. */
  arps: GainNode;
  /** Pulse 3: the harmony. */
  harmony: GainNode;
  /** Tap cue, tap sound, scratch, riser. */
  fx: GainNode;
  echoReturn: GainNode;
  energy: number;
};

export const hz = (semitonesFromA2: number) =>
  110 * 2 ** (semitonesFromA2 / 12);

/** Volume in the 16 levels of the hardware. */
const level = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 15) / 15;

// A note is a looped buffer holding one cycle of its wave, played faster for
// a higher pitch. Not an OscillatorNode with a PeriodicWave: Firefox builds
// that wave's tables again for every note, on the audio thread, at about 5 ms
// a note. The sound then breaks up and its clock falls behind the game's, by
// 1.8 s over one run when it was measured. A buffer is shared between notes.

/** Samples in one cycle. */
const CYCLE = 2048;
/** A wave is the sum of this many harmonics, or of as many as stay under
 *  half the sample rate at the note's highest pitch. */
const HARMONICS = 63;
/** One turn of a sine, so that summing a cycle needs no trigonometry. */
const SINE = Float32Array.from({ length: CYCLE }, (_, i) =>
  Math.sin((2 * Math.PI * i) / CYCLE),
);

type Fill = (real: Float32Array, imag: Float32Array) => void;
type Wave = {
  real: Float32Array;
  imag: Float32Array;
  /** The loudest sample with every harmonic in. All cycles are scaled by it. */
  peak: number;
  /** By number of harmonics. */
  cycles: Map<number, AudioBuffer>;
};

// Waves and noise, made once per context.
const waves = new WeakMap<BaseAudioContext, Map<string, Wave>>();
const noises = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();

/** One cycle of the first `harmonics` harmonics: `real` holds the cosine
 *  terms and `imag` the sine terms, as in a PeriodicWave. Entry 0 is unused. */
export function cycleOf(
  real: Float32Array,
  imag: Float32Array,
  harmonics: number,
) {
  const out = new Float32Array(CYCLE);
  for (let n = 1; n <= harmonics; n++) {
    for (let i = 0; i < CYCLE; i++) {
      const at = (n * i) % CYCLE;
      out[i] += real[n] * SINE[(at + CYCLE / 4) % CYCLE] + imag[n] * SINE[at];
    }
  }
  return out;
}

/** The harmonics of a pulse wave: 0.5 is a square, 0.25 and 0.125 the
 *  thinner, nasal tones. */
export const pulseFill =
  (duty: number): Fill =>
  (real) => {
    for (let n = 1; n < real.length; n++) {
      real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    }
  };

/** The console's triangle: 32 flat steps, which give it a faint buzz on
 *  top, so it still reads on a small speaker. */
const triangleFill: Fill = (real, imag) => {
  const N = 1024;
  const x = Array.from({ length: N }, (_, i) => {
    const k = Math.floor((i / N) * 32);
    return (k < 16 ? 15 - k : k - 16) / 7.5 - 1;
  });
  for (let n = 1; n < real.length; n++) {
    for (let i = 0; i < N; i++) {
      real[n] += (2 / N) * x[i] * Math.cos((2 * Math.PI * n * i) / N);
      imag[n] += (2 / N) * x[i] * Math.sin((2 * Math.PI * n * i) / N);
    }
  }
};

/** The cycle of a wave for a note that goes no higher than `top` Hz, at
 *  full scale. */
function waveOf(ctx: BaseAudioContext, key: string, fill: Fill, top: number) {
  let byKey = waves.get(ctx);
  if (!byKey) waves.set(ctx, (byKey = new Map()));
  let wave = byKey.get(key);
  if (!wave) {
    const real = new Float32Array(HARMONICS + 1);
    const imag = new Float32Array(HARMONICS + 1);
    fill(real, imag);
    const peak = cycleOf(real, imag, HARMONICS).reduce(
      (max, v) => Math.max(max, Math.abs(v)),
      0,
    );
    byKey.set(key, (wave = { real, imag, peak, cycles: new Map() }));
  }
  const { real, imag, peak, cycles } = wave;
  const harmonics = Math.max(
    1,
    Math.min(HARMONICS, Math.floor(ctx.sampleRate / 2 / top)),
  );
  let cycle = cycles.get(harmonics);
  if (!cycle) {
    cycle = ctx.createBuffer(1, CYCLE, ctx.sampleRate);
    cycle
      .getChannelData(0)
      .set(cycleOf(real, imag, harmonics).map((v) => v / peak));
    cycles.set(harmonics, cycle);
  }
  return cycle;
}

/** A second of noise in which each value is held for `hold` samples: the
 *  longer the hold, the lower and grainier the noise, like the console's
 *  noise period. */
function noiseOf(ctx: BaseAudioContext, hold: number) {
  let byHold = noises.get(ctx);
  if (!byHold) noises.set(ctx, (byHold = new Map()));
  let buffer = byHold.get(hold);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const s = buffer.getChannelData(0);
    let v = 0;
    for (let i = 0; i < s.length; i++) {
      if (i % hold === 0) v = Math.random() < 0.5 ? -1 : 1;
      s[i] = v;
    }
    byHold.set(hold, buffer);
  }
  return buffer;
}

export function createMix(
  ctx: BaseAudioContext,
  destination: AudioNode,
  stepSeconds: number,
): Mix {
  const nodes: AudioNode[] = [];
  const keep = <T extends AudioNode>(node: T) => (nodes.push(node), node);
  const gain = (value: number, to: AudioNode) => {
    const node = keep(ctx.createGain());
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const pan = (value: number, to: AudioNode) => {
    const node = keep(ctx.createStereoPanner());
    node.pan.value = value;
    node.connect(to);
    return node;
  };

  const out = gain(1, destination);
  // The echo: the lead again an eighth later, quieter each time. Its level
  // comes up with energy; it is off in the first rounds.
  const echoReturn = gain(0, pan(0.35, out));
  const delay = keep(ctx.createDelay(1));
  delay.delayTime.value = 2 * stepSeconds;
  const feedback = gain(0.3, delay);
  delay.connect(echoReturn);
  delay.connect(feedback);

  // A little width, as the handhelds panned whole channels.
  const lead = gain(1, pan(-0.1, out));
  lead.connect(delay);
  return {
    ctx,
    out,
    step: stepSeconds,
    drums: gain(1, out),
    bass: gain(1, out),
    lead,
    arps: gain(1, pan(0.3, out)),
    harmony: gain(1, pan(-0.3, out)),
    fx: gain(1, out),
    echoReturn,
    energy: 0,
    dispose: () => nodes.forEach((n) => n.disconnect()),
  };
}

/** Starts `sources` at `at`, stops them at `end`, and lets go of every node
 *  once they have finished, so a long run does not pile them up. */
function play(
  sources: AudioBufferSourceNode[],
  nodes: AudioNode[],
  at: number,
  end: number,
) {
  sources[0].onended = () =>
    [...sources, ...nodes].forEach((n) => n.disconnect());
  for (const s of sources) {
    // Noise starts anywhere in its second, so no two hits are the same. A
    // wave starts at the top of its cycle.
    s.start(at, s.buffer!.length > CYCLE ? Math.random() * 0.9 : 0);
    s.stop(end);
  }
}

/** Thinner pulses carry less energy (a 12.5% pulse has under half the RMS
 *  of a square); this evens them out, short of the full amount because the
 *  thin ones also sound brighter. */
const even = (duty: number) => (duty === 0.125 ? 2.2 : duty === 0.25 ? 1.5 : 1);

/** The playbackRate at which a cycle sounds at `frequency` Hz. */
const rate = (m: Mix, frequency: number) =>
  (frequency * CYCLE) / m.ctx.sampleRate;

const voice = (m: Mix, cycle: AudioBuffer, frequency: number) => {
  const node = m.ctx.createBufferSource();
  node.buffer = cycle;
  node.loop = true;
  node.playbackRate.value = rate(m, frequency);
  return node;
};

/** `top` is the highest pitch the note is moved to, when it is moved up. */
const pulse = (m: Mix, duty: number, frequency: number, top = frequency) =>
  voice(m, waveOf(m.ctx, `pulse${duty}`, pulseFill(duty), top), frequency);

const triangle = (m: Mix, frequency: number) =>
  voice(m, waveOf(m.ctx, "triangle", triangleFill, frequency), frequency);

const noise = (m: Mix, hold: number) => {
  const node = m.ctx.createBufferSource();
  node.buffer = noiseOf(m.ctx, hold);
  node.loop = true;
  return node;
};

const amp = (m: Mix) => {
  const node = m.ctx.createGain();
  node.gain.value = 0;
  return node;
};

/** The console's volume envelope: full on at `at`, down one of 15 levels
 *  every `tick` seconds until `floor` (0 to 1) of the peak, held there, and
 *  cut at `off`. */
function envelope(
  p: AudioParam,
  at: number,
  peak: number,
  tick: number,
  floor: number,
  off: number,
) {
  const top = Math.round(level(peak) * 15);
  const bottom = Math.round(top * floor);
  p.setValueAtTime(top / 15, at);
  let t = at + tick;
  for (let v = top - 1; v >= bottom && t < off; v--, t += tick) {
    p.setValueAtTime(v / 15, t);
  }
  // A 3 ms fade rather than a hard cut, which would click.
  p.setTargetAtTime(0, off, 0.003);
}

/** A drum envelope that falls all the way to silence in `ticks` steps.
 *  Returns when to stop the source. */
const hit = (
  p: AudioParam,
  at: number,
  peak: number,
  tick: number,
  ticks: number,
) => {
  envelope(p, at, peak, tick, 0, at + tick * ticks);
  return at + tick * ticks + 0.02;
};

export function kick(m: Mix, at: number, velocity: number) {
  // The triangle dropping from 220 to 50 Hz, with a burst of low noise for
  // the click a phone speaker can play.
  const body = triangle(m, 220);
  body.playbackRate.setValueAtTime(rate(m, 220), at);
  body.playbackRate.exponentialRampToValueAtTime(rate(m, 50), at + 0.06);
  const bodyGain = amp(m);
  const end = hit(bodyGain.gain, at, velocity, 0.014, 12);
  body.connect(bodyGain).connect(m.drums);
  const click = noise(m, 6);
  const clickGain = amp(m);
  hit(clickGain.gain, at, 0.5 * velocity, 0.006, 4);
  click.connect(clickGain).connect(m.drums);
  play([body, click], [bodyGain, clickGain], at, end);
  // The kick borrows the triangle, so the bass drops out under it.
  m.bass.gain.setValueAtTime(0.3, at);
  m.bass.gain.setValueAtTime(1, at + 0.05);
}

export function snare(m: Mix, at: number, velocity: number) {
  const hiss = noise(m, 2);
  const hissGain = amp(m);
  const end = hit(hissGain.gain, at, 0.55 * velocity, 0.012, 14);
  hiss.connect(hissGain).connect(m.drums);
  const body = triangle(m, 260);
  body.playbackRate.setValueAtTime(rate(m, 260), at);
  body.playbackRate.exponentialRampToValueAtTime(rate(m, 150), at + 0.05);
  const bodyGain = amp(m);
  hit(bodyGain.gain, at, 0.6 * velocity, 0.012, 6);
  body.connect(bodyGain).connect(m.drums);
  play([hiss, body], [hissGain, bodyGain], at, end);
}

export function clap(m: Mix, at: number, velocity: number) {
  // Two quick bursts of noise and a short tail. The first is on the beat.
  const src = noise(m, 2);
  const g = amp(m);
  const v = level(0.5 * velocity);
  g.gain.setValueAtTime(v, at);
  g.gain.setValueAtTime(0, at + 0.008);
  g.gain.setValueAtTime(v, at + 0.016);
  const end = hit(g.gain, at + 0.024, v * 0.8, 0.012, 10);
  src.connect(g).connect(m.drums);
  play([src], [g], at, end);
}

export function hat(m: Mix, at: number, velocity: number, open = false) {
  const src = noise(m, 1);
  // The only filter on a drum: it keeps the hiss off the lead's range.
  const hp = m.ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 6000;
  const g = amp(m);
  const end = open
    ? hit(g.gain, at, 0.3 * velocity, 0.014, 12)
    : hit(g.gain, at, 0.5 * velocity, 0.009, 4);
  src.connect(hp).connect(g).connect(m.drums);
  play([src], [hp, g], at, end);
}

export function tom(m: Mix, at: number, which: 1 | 2 | 3, velocity: number) {
  const base = [0, 90, 125, 170][which];
  const body = triangle(m, base * 1.6);
  body.playbackRate.setValueAtTime(rate(m, base * 1.6), at);
  body.playbackRate.exponentialRampToValueAtTime(rate(m, base), at + 0.05);
  const g = amp(m);
  const end = hit(g.gain, at, 0.8 * velocity, 0.016, 10);
  body.connect(g).connect(m.drums);
  const stick = noise(m, 3);
  const sg = amp(m);
  hit(sg.gain, at, 0.3 * velocity, 0.006, 3);
  stick.connect(sg).connect(m.drums);
  play([body, stick], [g, sg], at, end);
}

export function crash(m: Mix, at: number, velocity: number) {
  const src = noise(m, 1);
  const hp = m.ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 2500;
  const g = amp(m);
  const end = hit(g.gain, at, 0.4 * velocity, 0.07, 15);
  src.connect(hp).connect(g).connect(m.drums);
  play([src], [hp, g], at, end);
}

/** Noise that climbs in steps, one per sixteenth, louder and higher each
 *  time, and stops dead on the downbeat. */
export function riser(m: Mix, at: number, length: number, velocity: number) {
  const src = noise(m, 16);
  const g = amp(m);
  const steps = Math.max(1, Math.round(length / m.step));
  for (let i = 0; i < steps; i++) {
    const t = at + i * m.step;
    src.playbackRate.setValueAtTime(2 ** ((4 * i) / steps), t);
    g.gain.setValueAtTime(level(0.25 * velocity * ((i + 1) / steps)), t);
  }
  g.gain.setValueAtTime(0, at + length);
  src.connect(g).connect(m.fx);
  play([src], [g], at, at + length + 0.01);
}

export function bass(
  m: Mix,
  pitch: number,
  at: number,
  length: number,
  velocity: number,
) {
  // The triangle has no volume control on the console: on or off. Velocity
  // only nudges it.
  const src = triangle(m, hz(pitch));
  const g = amp(m);
  envelope(g.gain, at, 0.34 * (0.8 + 0.2 * velocity), 1, 1, at + length);
  src.connect(g).connect(m.bass);
  play([src], [g], at, at + length + 0.03);
}

/** One pulse note with the console's envelope: full on, a quick fall to
 *  `floor`, held, then cut. */
function tone(
  bus: AudioNode,
  m: Mix,
  pitch: number,
  at: number,
  length: number,
  peak: number,
  duty: number,
  floor: number,
) {
  const src = pulse(m, duty, hz(pitch));
  const g = amp(m);
  envelope(g.gain, at, peak * even(duty), 0.018, floor, at + length);
  src.connect(g).connect(bus);
  play([src], [g], at, at + length + 0.03);
  return src;
}

export function lead(
  m: Mix,
  pitch: number,
  at: number,
  length: number,
  velocity: number,
  opts: { bend?: number; vibrato?: number; duty?: number } = {},
) {
  const src = tone(
    m.lead,
    m,
    pitch,
    at,
    length,
    0.55 * velocity,
    opts.duty ?? 0.5,
    0.6,
  );
  // Console vibrato moves in steps, a frame at a time. The song itself never
  // uses it, and there are no bends: pitch here stays put. Only the miss cue
  // wobbles.
  if (opts.vibrato) {
    for (let t = at + 0.15, i = 0; t < at + length; t += 1 / 24, i++) {
      src.detune.setValueAtTime(i % 2 ? opts.vibrato : -opts.vibrato, t);
    }
  }
}

/** A plain pulse note on the third channel: the harmony. */
export function chip(
  m: Mix,
  pitch: number,
  at: number,
  length: number,
  velocity: number,
  duty = 0.25,
) {
  tone(m.harmony, m, pitch, at, length, 0.26 * velocity, duty, 0.5);
}

export function pluck(
  m: Mix,
  pitch: number,
  at: number,
  length: number,
  velocity: number,
) {
  tone(m.arps, m, pitch, at, length, 0.26 * velocity, 0.25, 0);
}

/** The classic console chord: one pulse channel running through the chord
 *  tones four times a sixteenth, on the grid, so it reads as one buzzing
 *  chord. Each chord starts on its root. */
export function arp(
  m: Mix,
  pitches: number[],
  at: number,
  length: number,
  velocity: number,
  duty = 0.125,
  floor = 0.5,
) {
  const src = pulse(m, duty, hz(pitches[0]), hz(Math.max(...pitches)));
  const tick = m.step / 4;
  for (let i = 0; at + i * tick < at + length; i++) {
    src.playbackRate.setValueAtTime(
      rate(m, hz(pitches[i % pitches.length])),
      at + i * tick,
    );
  }
  const g = amp(m);
  envelope(g.gain, at, 0.3 * velocity * even(duty), 0.02, floor, at + length);
  src.connect(g).connect(m.arps);
  play([src], [g], at, at + length + 0.03);
}

/** A held chord: the arpeggio, quieter and with no fall. */
export function pad(
  m: Mix,
  pitches: number[],
  at: number,
  length: number,
  velocity: number,
  duty = 0.125,
) {
  arp(m, pitches, at, length, 0.6 * velocity, duty, 1);
}

/** A short chord hit. */
export function stab(m: Mix, pitches: number[], at: number, velocity: number) {
  arp(m, pitches, at, 2 * m.step, velocity, 0.25, 0.4);
}

/** The player's tap: a quick square blip. */
export function blip(m: Mix, pitch: number, at: number, velocity: number) {
  const src = pulse(m, 0.5, hz(pitch));
  const g = amp(m);
  const end = hit(g.gain, at, 0.3 * velocity, 0.012, 5);
  src.connect(g).connect(m.fx);
  play([src], [g], at, end);
}

/** The tap cue: E6 on the triangle and E7 on a thin pulse, with a tick of
 *  noise, falling away in 0.1 s. Always the same pitch, never bent. E sits in
 *  or next to every chord of the song. */
export function ping(m: Mix, at: number, velocity: number) {
  const high = pulse(m, 0.25, hz(55));
  const low = triangle(m, hz(43));
  const tick = noise(m, 1);
  const hg = amp(m);
  const lg = amp(m);
  const tg = amp(m);
  const end = hit(hg.gain, at, 0.4 * velocity, 0.012, 9);
  hit(lg.gain, at, 0.45 * velocity, 0.012, 9);
  hit(tg.gain, at, 0.2 * velocity, 0.004, 2);
  high.connect(hg).connect(m.fx);
  low.connect(lg).connect(m.fx);
  tick.connect(tg).connect(m.fx);
  play([high, low, tick], [hg, lg, tg], at, end);
}

export function scratch(m: Mix, at: number) {
  // Noise pulled down in steps and let go again.
  const src = noise(m, 3);
  const rates = [1.6, 1, 0.6, 0.35, 0.25, 0.5, 0.9];
  rates.forEach((r, i) => src.playbackRate.setValueAtTime(r, at + i * 0.03));
  const g = amp(m);
  const end = hit(g.gain, at, 0.7, 0.016, 15);
  src.connect(g).connect(m.fx);
  play([src], [g], at, end);
}

/** Energy only brings in the lead's echo: off in the first rounds, then
 *  louder each round. The arrangement does the rest. */
export function setEnergy(m: Mix, at: number, energy: number) {
  const echo = (e: number) => (e < 0.3 ? 0 : 0.1 + 0.2 * ((e - 0.3) / 0.7));
  const to = Math.min(1, Math.max(0, energy));
  m.echoReturn.gain.setValueAtTime(echo(m.energy), at);
  m.echoReturn.gain.linearRampToValueAtTime(echo(to), at + 4 * m.step);
  m.energy = to;
}
