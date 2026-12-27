// What it takes to play a shader for hours without wasting the GPU.

export type Clock = ReturnType<typeof createClock>;

/** The position in the loop. Kept outside React, so a played frame redraws the
 *  picture and the time knob but not the rest of the studio. */
export function createClock(start: number) {
  let time = start;
  const listeners = new Set<() => void>();
  return {
    now: () => time,
    set: (next: number) => {
      time = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Screen refreshes for each drawn frame, given the milliseconds between them.
 *  A 120 Hz screen gets 60 frames a second and a 144 Hz one gets 72: always a
 *  whole number of refreshes, because an uneven one shows as a stutter. */
export function refreshesPerFrame(interval: number): number {
  // The 0.4 keeps every common rate clear of a boundary it could flicker over.
  return Math.max(1, Math.floor(1000 / 60 / interval + 0.4));
}

// 4K. Past this the picture gains nothing the eye can see on a 5K or 6K screen.
const MOST_PIXELS = 3840 * 2160;

/** The size to draw at for a canvas that covers `width` by `height` screen
 *  pixels. */
export function drawingSize(
  width: number,
  height: number,
  devicePixelRatio: number,
): { width: number; height: number } {
  const scale = Math.min(
    1,
    2 / devicePixelRatio,
    Math.sqrt(MOST_PIXELS / Math.max(1, width * height)),
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
