import { mulberry32 } from "../lib/seed";
import type { Range } from "../hardware/turn";

/** A knob for one of the uniforms the seed sets. */
export type Control = Range & {
  /** Its label, and its key in the link. */
  name: string;
  uniform: string;
  format: (value: number) => string;
};

export type Shader = {
  /** Folder under /optics/, and part of the exported file name. */
  id: string;
  name: string;
  /** What the picture shows, for screen readers. */
  alt: string;
  /** The animation repeats exactly after this long. The shader gets the
   *  position in the loop as `uPhase`, 0 to 2π, and must be periodic in it. */
  loopSeconds: number;
  /** The frame a visitor without a link starts on. */
  startTime: number;
  fragment: string;
  /** Whether the right half mirrors the left one, and the top the bottom, for
   *  these uniforms. The renderer then draws one part and reflects it. */
  symmetry?: (uniforms: Record<string, number>) => { x: boolean; y: boolean };
  /** Float uniforms for a seed, by name. */
  variation: (seed: number) => Record<string, number>;
  controls: Control[];
};

export const SEED_COUNT = 1000;

/** Random values for one seed: any number in a range, or a whole one. */
export function dice(seed: number) {
  const rng = mulberry32(seed);
  const between = (min: number, max: number) => min + rng() * (max - min);
  return {
    between,
    whole: (min: number, max: number) => Math.floor(between(min, max + 1)),
  };
}
