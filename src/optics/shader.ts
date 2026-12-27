import { mulberry32 } from "../lib/seed";
import type { Range } from "../hardware/turn";

/** A knob for one of the uniforms the seed sets. */
export type Control = Range & {
  /** Its label, and its key in the link. */
  name: string;
  /** Knobs that share this are kept in one panel, which opens from a key on the
   *  bar. Without it the knob sits on the bar itself. */
  set?: string;
  uniform: string;
  format: (value: number) => string;
  /** For a handful of values: a row of keys to pick from instead of a knob, in a
   *  panel of its own unless it has a `set`. There is a key for each step, or
   *  each `major` if set, and seeds and links can still be in between. It shows
   *  the picture with its value, or a symbol, an SVG path within 50 of (0, 0). */
  preview?: "picture" | ((value: number) => string);
};

/** A square picture that repeats past its edges, with smaller copies to read
 *  blurred colours from. Or, with `every`, one with a pixel for each square of that
 *  many pixels on the canvas, which `uResolution` still gives the size of. */
export type Lookup = string | { fragment: string; every: number };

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
  /** Smooths the edges and adds a glow, for pictures with hard edges. The
   *  fragment then has no `main`, but `vec3 picture(vec2 p)`, the colour at a
   *  place in pixels. It can use `symmetry` or this, not both. */
  polished?: boolean;
  /** More fragments, for pictures the main one reads, by the name of its
   *  sampler. Each is drawn again only when a uniform it uses changes, so they
   *  can't use `uPhase`. */
  lookups?: Record<string, Lookup>;
  /** Whether the right half mirrors the left one, and the top the bottom, for
   *  these uniforms. The renderer then draws one part and reflects it. */
  symmetry?: (uniforms: Record<string, number>) => { x: boolean; y: boolean };
  /** Float uniforms for a seed, by name. */
  variation: (seed: number) => Record<string, number>;
  controls: Control[];
};

export const SEED_COUNT = 1000;

/** An SVG path around (0, 0) with a corner at each of these distances, clockwise
 *  from the top. */
export function outline(distances: number[]): string {
  const corners = distances.map((r, i) => {
    const a = (i / distances.length) * 2 * Math.PI;
    return `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`;
  });
  return `M${corners.join("L")}Z`;
}

/** Random values for one seed: any number in a range, or a whole one. */
export function dice(seed: number) {
  const rng = mulberry32(seed);
  const between = (min: number, max: number) => min + rng() * (max - min);
  return {
    between,
    whole: (min: number, max: number) => Math.floor(between(min, max + 1)),
  };
}
