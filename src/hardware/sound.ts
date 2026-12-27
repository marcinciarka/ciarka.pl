// The sounds of the hardware, made from noise and a few short rings: a dry
// click when a knob arrives at a mark or a key goes down, and a heavier clack
// when a switch lands.

let audio: AudioContext | null = null;
let sounds: { click: AudioBuffer; clack: AudioBuffer } | null = null;
// In seconds. A sound can be scheduled ahead, so `lastSound` may be later than now.
let lastTick = -1;
let lastSound = -1;
let speed = 0; // marks a second

/** Call from a press or a key: browsers only start audio from those. Resolves
 *  once sounds can play. */
export async function wakeAudio(): Promise<void> {
  try {
    audio ??= new AudioContext();
    sounds ??= {
      click: strike(audio, CLICK),
      clack: strike(audio, CLACK),
    };
    if (audio.state !== "running") await audio.resume();
  } catch {
    // No audio on this device. The controls work without it.
  }
}

type Strike = {
  /** Decay time of the contact noise, in seconds. */
  noise: number;
  /** Each part that rings. The ratios are uneven on purpose: even ones add up
   *  to a note, and a click has none. */
  parts: { hz: number; decay: number; level: number }[];
};

const CLICK: Strike = {
  noise: 0.0006,
  parts: [
    { hz: 210, decay: 0.005, level: 0.5 }, // the body of the knob
    { hz: 1730, decay: 0.0022, level: 0.45 },
    { hz: 2890, decay: 0.0014, level: 0.35 },
    { hz: 4610, decay: 0.0009, level: 0.2 },
  ],
};

const CLACK: Strike = {
  noise: 0.0011,
  parts: [
    { hz: 135, decay: 0.011, level: 0.7 }, // the panel it is mounted in
    { hz: 940, decay: 0.0042, level: 0.45 },
    { hz: 2130, decay: 0.0024, level: 0.3 },
    { hz: 3570, decay: 0.0013, level: 0.15 },
  ],
};

function strike(ctx: BaseAudioContext, { noise, parts }: Strike): AudioBuffer {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * 0.06), rate);
  const out = buffer.getChannelData(0);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    let v = (Math.random() * 2 - 1) * 0.6 * Math.exp(-t / noise);
    for (const { hz, decay, level } of parts) {
      v += level * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay);
    }
    out[i] = v;
  }
  return buffer;
}

/** Does nothing until audio runs: sounds scheduled before that would all play
 *  at once. */
function play(
  name: "click" | "clack",
  pitch: number,
  volume: number,
  delay = 0,
) {
  if (!sounds || audio?.state !== "running") return;
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = sounds[name];
  // No two clicks of a real knob are the same.
  source.playbackRate.value = pitch * (0.98 + Math.random() * 0.04);
  gain.gain.value = volume * (0.88 + Math.random() * 0.24);
  source.connect(gain).connect(audio.destination);
  source.start(audio.currentTime + delay);
}

/** A slide switch: the cap leaves its place, then lands. Slightly higher when
 *  it lands on. */
export async function clack(on: boolean) {
  await wakeAudio();
  play("click", 0.75, 0.07);
  play("clack", on ? 1.08 : 0.94, 0.24, 0.05);
}

/** A metal key goes down. */
export function press() {
  void wakeAudio().then(() => play("click", 0.68, 0.24));
}

/** Click handler for a panel: sounds when the click landed on a metal key. */
export function pressSound(e: { target: EventTarget }) {
  if (e.target instanceof Element && e.target.closest(".key, .plate")) press();
}

const SLOW = 5; // marks a second
const FAST = 60;
export const LOWEST = 0.9;
export const HIGHEST = 1.07;

/** Playback rate of the click: LOWEST up to 5 marks a second, HIGHEST from 60,
 *  about three semitones apart. Much more than that sounds like a cartoon. */
export function tickPitch(marksPerSecond: number): number {
  const s = Math.min(Math.max(marksPerSecond, SLOW), FAST);
  const share = Math.log(s / SLOW) / Math.log(FAST / SLOW);
  return LOWEST * (HIGHEST / LOWEST) ** share;
}

// Closer together than this, clicks merge into a buzz.
const GAP = 0.022;
// Clicks may trail the hand by this much. A turn too fast to follow drops the
// rest, and its pitch says how fast it was.
const LONGEST_WAIT = 0.06;

/** When each of `marks` clicks plays, in seconds from now, if the last one is
 *  due `free` seconds from now. */
export function clickTimes(marks: number, free: number): number[] {
  const first = Math.max(free + GAP, 0);
  return Array.from({ length: marks }, (_, i) => first + i * GAP).filter(
    (at) => at <= LONGEST_WAIT,
  );
}

/** One click for each mark the value arrived at. The last one is a duller knock
 *  when the knob ran into the end of its sweep. */
export function tick(marks: number, atEnd = false) {
  if (marks === 0) return;
  const now = performance.now() / 1000;
  const gap = now - lastTick;
  lastTick = now;
  // Smoothed, because pointer events arrive unevenly and the pitch would
  // jitter. A pause starts again from the lowest pitch.
  speed = gap > 0.25 ? 0 : speed + (marks / Math.max(gap, 0.004) - speed) * 0.2;

  const times = clickTimes(marks, lastSound - now);
  const knock = atEnd ? (times.pop() ?? LONGEST_WAIT) : null;
  for (const at of times) {
    lastSound = now + at;
    play("click", tickPitch(speed), 0.185, at);
  }
  if (knock !== null) {
    lastSound = now + knock;
    play("clack", 1.3, 0.13, knock);
  }
}
