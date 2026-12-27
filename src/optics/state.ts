import { SEED_COUNT, type Shader } from "./shader";
import { settle, wrap, type Range } from "../hardware/turn";

// Everything a link carries.
export type StudioState = {
  seed: number;
  time: number;
  playing: boolean;
  /** Playback speed in octaves: 0 is normal, 1 is double, -1 is half. */
  speed: number;
  /** Shader controls moved away from what the seed set, by control name. */
  tweaks: Record<string, number>;
};

export const SEED: Range = {
  min: 0,
  max: SEED_COUNT,
  step: 1,
  endless: true,
  // One mark for each seed, fifty turns for all of them.
  perTurn: 20,
};

/** A quarter to four times the normal speed, which sits in the middle. Eight
 *  marks to an octave, and a long one where the speed doubles. */
export const SPEED: Range = { min: -2, max: 2, step: 1 / 8, major: 1 };

type ShaderState = Pick<Shader, "loopSeconds" | "startTime" | "controls">;

// Number("") is 0, so an empty value has to be rejected before parsing.
function numberParam(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key);
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Reads a link. Anything missing or malformed falls back to its default. */
export function parseState(
  search: string,
  shader: ShaderState,
  reducedMotion: boolean,
): StudioState {
  const params = new URLSearchParams(search);
  const seed = numberParam(params, "seed") ?? 0;
  const time = numberParam(params, "t") ?? shader.startTime;
  const speed = numberParam(params, "speed") ?? 1;
  const tweaks: Record<string, number> = {};
  for (const control of shader.controls) {
    const value = numberParam(params, control.name);
    // Settled, because a fractional mirror count would tear the picture.
    if (value !== null) tweaks[control.name] = settle(value, control);
  }
  return {
    seed: Number.isInteger(seed) && seed >= 0 && seed < SEED_COUNT ? seed : 0,
    time: wrap(time, shader.loopSeconds),
    playing: !reducedMotion && params.get("play") !== "0",
    speed: speed > 0 ? settle(Math.log2(speed), SPEED) : 0,
    tweaks,
  };
}

export function stateToSearch(state: StudioState): string {
  const { seed, time, playing, speed, tweaks } = state;
  const parts = [
    `seed=${seed}`,
    `t=${time.toFixed(3)}`,
    `play=${playing ? 1 : 0}`,
  ];
  if (speed !== 0) parts.push(`speed=${(2 ** speed).toFixed(3)}`);
  for (const [name, value] of Object.entries(tweaks)) {
    parts.push(`${name}=${Number(value.toFixed(4))}`);
  }
  return `?${parts.join("&")}`;
}
