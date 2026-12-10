// Breaks a line of text into pixel dust that drifts up and fades. Used once,
// for the site's name when the game starts.

type Mote = { x: number; y: number; delay: number; vx: number; vy: number };

const LIFE_MS = 750;
const SPREAD_MS = 450;

/** `pixel` is the size of one game pixel on screen: the dust is made of
 *  squares that size, so it matches the picture. Removes `el` when done. */
export function dissolve(el: HTMLElement, pixel: number) {
  const box = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const cols = Math.ceil(box.width / pixel);
  const rows = Math.ceil(box.height / pixel);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !cols || !rows) return el.remove();

  // The text again, one cell per game pixel, to find where the ink is.
  const small = document.createElement("canvas");
  small.width = cols;
  small.height = rows;
  const ink = small.getContext("2d")!;
  ink.font = `${style.fontWeight} ${parseFloat(style.fontSize) / pixel}px ${style.fontFamily}`;
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.fillText(el.textContent ?? "", cols / 2, rows / 2);
  const alpha = ink.getImageData(0, 0, cols, rows).data;
  const motes: Mote[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (alpha[(y * cols + x) * 4 + 3] < 128) continue;
      motes.push({
        x,
        y,
        // The top of the letters goes first, so it reads as blowing away.
        delay: Math.random() * SPREAD_MS * 0.6 + (y / rows) * SPREAD_MS * 0.4,
        vx: (Math.random() - 0.35) * 0.02,
        vy: -(0.012 + Math.random() * 0.03),
      });
    }
  }

  // A canvas over the text, with room above it for the dust to rise into.
  const rise = Math.ceil(box.height * 2.5);
  const canvas = document.createElement("canvas");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * dpr);
  canvas.height = Math.round((box.height + rise) * dpr);
  canvas.style.cssText = `position:fixed;left:${box.left}px;top:${box.top - rise}px;width:${box.width}px;height:${box.height + rise}px;pointer-events:none`;
  document.body.append(canvas);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = style.color;
  el.remove();

  const startedAt = performance.now();
  function frame(now: number) {
    const t = now - startedAt;
    if (t > SPREAD_MS + LIFE_MS) return canvas.remove();
    ctx.clearRect(0, 0, box.width, box.height + rise);
    for (const mote of motes) {
      const age = Math.max(0, t - mote.delay);
      if (age >= LIFE_MS) continue;
      // Fades in four hard steps, and moves a whole pixel at a time.
      ctx.globalAlpha = Math.ceil((1 - age / LIFE_MS) * 4) / 4;
      ctx.fillRect(
        Math.round(mote.x + mote.vx * age) * pixel,
        Math.round(mote.y + mote.vy * age) * pixel + rise,
        pixel,
        pixel,
      );
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
