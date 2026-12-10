// The backdrop and the little pixel-art toolkit the props are built from.
// Anything that does not move is painted once into a small offscreen canvas
// and stamped with drawImage, so a frame is a few dozen draws, even on a phone.

type Ctx = CanvasRenderingContext2D;

/** The picture is painted this wide. How much of it shows depends on the
 *  screen: a phone sees the left 160, a very wide monitor all of it. The
 *  canvas in hiring/index.html and --w in hiring.css repeat this number. */
export const VIEW_W = 400;
export const VIEW_H = 90;
export const GROUND = 68;

/** Site colours, plus the blue-grey ramp every prop is shaded with. Props
 *  stay well below the man's white, so he always reads first. */
export const C = {
  ink: "#070b14",
  raise: "#0d1322",
  shadow: "#222c44",
  base: "#36425e",
  mid: "#4a5878",
  light: "#6f7c96",
  muted: "#96a0b5",
  paper: "#b9c2d3",
  white: "#e9eef7",
  teal: "#35e0c2",
  tealDim: "#1e7a6c",
  violetDim: "#5546b8",
  ember: "#ffb454",
  emberDim: "#8a5a24",
  danger: "#e5677d",
  dangerDim: "#6b2c3b",
};

export function rect(
  ctx: Ctx,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** A block lit from the top left: light top and left edges, dark bottom and
 *  right ones. A 2px post comes out as a round tube, a 2px beam as a rail. */
export function bevel(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  base = C.base,
) {
  rect(ctx, base, x, y, w, h);
  rect(ctx, C.shadow, x + w - 1, y, 1, h);
  rect(ctx, C.shadow, x, y + h - 1, w, 1);
  rect(ctx, C.light, x, y, w, 1);
  rect(ctx, C.light, x, y, 1, h - 1);
}

/** One-pixel line between two points, for braces and ropes. */
export function line(
  ctx: Ctx,
  color: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  ctx.fillStyle = color;
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const k = steps ? i / steps : 0;
    ctx.fillRect(
      Math.round(x0 + (x1 - x0) * k),
      Math.round(y0 + (y1 - y0) * k),
      1,
      1,
    );
  }
}

/** A small offscreen canvas, painted once. */
export function bake(w: number, h: number, paint: (ctx: Ctx) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d")!);
  return canvas;
}

/** Pixel art from strings, one character per pixel. "." is see-through. */
export function sprite(rows: string[], palette: Record<string, string>) {
  return bake(rows[0].length, rows.length, (ctx) =>
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch !== ".") rect(ctx, palette[ch], x, y, 1, 1);
      }),
    ),
  );
}

/** Modulo that stays positive for negative input, so a time before the run
 *  starts still picks a valid frame. */
export const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Cheap repeatable noise, so the scenery looks scattered but is the same
 *  on every frame and every visit. */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// ---- Sky ---------------------------------------------------------------------

const SKY_BANDS = ["#04060c", "#060912", "#080c18", "#0a0f1e"];

/** Night sky, darkening upward in dithered bands, with a few stars. */
const SKY = bake(VIEW_W, GROUND, (ctx) => {
  const band = GROUND / SKY_BANDS.length;
  for (let y = 0; y < GROUND; y++) {
    const i = Math.min(SKY_BANDS.length - 1, Math.floor(y / band));
    rect(ctx, SKY_BANDS[i], 0, y, VIEW_W, 1);
    // The last two rows of a band checker into the next one.
    const next = SKY_BANDS[i + 1];
    if (next && y % band >= band - 2) {
      for (let x = y % 2; x < VIEW_W; x += 2) rect(ctx, next, x, y, 1, 1);
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(hash(i) * VIEW_W);
    const y = Math.floor(hash(i + 50) * GROUND * 0.6);
    rect(ctx, i % 5 ? "#1c2540" : "#2c3754", x, y, 1, 1);
  }
});

type Layer = {
  canvas: HTMLCanvasElement;
  /** Windows that switch on and off, in layer coordinates. */
  blinkers: [number, number][];
  speed: number;
  top: number;
};

/** A strip of office blocks that wraps around. The near one has windows. */
function skyline(
  width: number,
  seed: number,
  speed: number,
  tall: number,
  body: string,
  windows: boolean,
): Layer {
  const blinkers: [number, number][] = [];
  const top = GROUND - tall - 4;
  const canvas = bake(width, tall + 4, (ctx) => {
    let x = 0;
    for (let i = 0; x < width; i++) {
      const w = 9 + Math.floor(hash(seed + i) * 12);
      const h = Math.floor(tall * (0.3 + 0.7 * hash(seed + i + 100)));
      const y = tall + 4 - h;
      // Buildings at the seam are cut so the strip wraps without a gap.
      const cut = Math.min(w, width - x);
      rect(ctx, body, x, y, cut, h);
      // Roof furniture: an antenna on some, a step on others.
      const roof = hash(seed + i + 200);
      if (roof > 0.75) rect(ctx, body, x + 2, y - 3, 1, 3);
      else if (roof > 0.45 && cut > 6)
        rect(ctx, body, x + 2, y - 2, cut - 4, 2);
      if (windows) {
        for (let wy = y + 2; wy < tall + 1; wy += 3) {
          for (let wx = x + 2; wx < x + cut - 2; wx += 3) {
            const r = hash(wx * 7 + wy * 13 + seed);
            if (r < 0.16) rect(ctx, "#1d2740", wx, wy, 1, 1);
            else if (r < 0.2) rect(ctx, "#2b3653", wx, wy, 1, 1);
            else if (r > 0.985) blinkers.push([wx, wy]);
          }
        }
      }
      x += w + 1 + Math.floor(hash(seed + i + 300) * 3);
    }
  });
  return { canvas, blinkers, speed, top };
}

const LAYERS = [
  skyline(397, 1000, 0.12, 30, "#0b1121", false),
  skyline(613, 2000, 0.25, 44, "#0f1629", true),
];

/** The ground: an edge line, dithered soil, and a few pebbles and cracks.
 *  It is a pattern, so it scrolls with the world for free. */
const GROUND_TILE = bake(61, VIEW_H, (ctx) => {
  rect(ctx, C.mid, 0, GROUND, 61, 1);
  rect(ctx, C.shadow, 0, GROUND + 1, 61, 1);
  for (let y = GROUND + 2; y < VIEW_H; y++) {
    rect(ctx, C.ink, 0, y, 61, 1);
    for (let x = y % 2; x < 61; x += 2) {
      // Sparser further down, so the soil fades into the dark.
      const sparse = 0.45 + (y - GROUND) * 0.025;
      if (hash(x * 3 + y * 17) > sparse) rect(ctx, C.raise, x, y, 1, 1);
    }
  }
  // Pebbles sit on the edge line, cracks run down into the soil.
  rect(ctx, C.light, 9, GROUND, 2, 1);
  rect(ctx, C.base, 9, GROUND - 1, 2, 1);
  rect(ctx, C.light, 40, GROUND, 1, 1);
  rect(ctx, C.base, 41, GROUND - 1, 1, 1);
  rect(ctx, C.shadow, 24, GROUND - 1, 1, 1);
  rect(ctx, C.shadow, 26, GROUND - 2, 1, 2);
  line(ctx, C.ink, 31, GROUND, 33, GROUND + 3);
  line(ctx, C.ink, 52, GROUND, 51, GROUND + 2);
  rect(ctx, "#1a2236", 18, GROUND + 3, 3, 1);
  rect(ctx, "#1a2236", 47, GROUND + 4, 2, 1);
});

const GROUND_FILL = GROUND_TILE.getContext("2d")!.createPattern(
  GROUND_TILE,
  "repeat",
)!;

/** Sky and both skyline layers. `cameraX` drives the parallax. `drop` is
 *  how far the camera has risen: the skyline sinks with the ground, and the
 *  lowest band of sky fills in above it. */
export function drawSky(
  ctx: Ctx,
  cameraX: number,
  seconds: number,
  flash: boolean,
  drop = 0,
) {
  const w = VIEW_W;
  rect(
    ctx,
    flash ? "#1b2a55" : SKY_BANDS[SKY_BANDS.length - 1],
    0,
    0,
    w,
    VIEW_H,
  );
  if (!flash) ctx.drawImage(SKY, 0, 0);
  for (const layer of LAYERS) {
    const width = layer.canvas.width;
    const shift = Math.round(mod(cameraX * layer.speed, width));
    for (let x = -shift; x < w; x += width) {
      ctx.drawImage(layer.canvas, x, layer.top + drop);
    }
    // A handful of windows go on and off, each on its own slow clock.
    layer.blinkers.forEach(([bx, by], i) => {
      if (hash(i + Math.floor(seconds / (1.3 + (i % 4) * 0.4))) < 0.5) return;
      const x = mod(bx - shift, width);
      if (x < w) rect(ctx, "#3a4560", x, layer.top + by + drop, 1, 1);
    });
  }
}

/** Ground from x `from` to `to` in the current (world) transform. */
export function drawGround(ctx: Ctx, from: number, to: number) {
  ctx.fillStyle = GROUND_FILL;
  // Two rows above the edge carry the pebbles that stick up.
  ctx.fillRect(
    Math.round(from),
    GROUND - 2,
    Math.round(to - from),
    VIEW_H - GROUND + 2,
  );
}
