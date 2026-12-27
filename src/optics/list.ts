import "@fontsource/instrument-sans/latin-400.css";
import "@fontsource/instrument-sans/latin-500.css";
import "../fontsMono";
import "../index.css";
import "../hardware/hardware.css";
import "./list.css";
import { angleOf, marksOf, wrap } from "../hardware/turn";
import { drawingSize, playFrames } from "./playback";
import { createRenderer, type Renderer } from "./renderer";
import { SEED_COUNT, type Shader } from "./shader";
import { shaders } from "./shaders";
import { SEED, stateToSearch } from "./state";

// Without this script /optics/ is a page of pictures with links. With it one
// picture plays, the last one that was pointed at, and moving sideways across it
// turns its seed.

const PIXELS_PER_SEED = 60;
/** Seconds in which one seed dissolves into the next. A quick move passes many of
 *  them, and hard cuts would flash. */
const DISSOLVE = 0.2;
// 1080p. The largest picture is as wide as the page, and this has to run on
// laptops without a fast GPU.
const MOST_PIXELS = 1920 * 1080;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

type Tile = {
  link: HTMLAnchorElement;
  /** Seeds turned from the first one, below 0 when turned back. */
  turned: number;
  inView: boolean;
  /** Whether there is anything to draw before the next change. */
  resting: () => boolean;
  draw: (seconds: number) => void;
};

function createTile(link: HTMLAnchorElement, shader: Shader): Tile {
  // Drawn in a hidden canvas and copied, which is what makes the dissolve.
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  let source: HTMLCanvasElement | null = null;
  let renderer: Renderer | null = null;
  let time = shader.startTime;
  let shown: number | null = null;
  let dissolve = 0;

  const start = () => {
    source = document.createElement("canvas");
    // The next frame makes a new one.
    source.addEventListener("webglcontextlost", () => (source = null));
    renderer = createRenderer(source, shader);
  };

  const tile: Tile = {
    link,
    turned: 0,
    inView: true,
    resting: () => shown === tile.turned && dissolve <= 0,
    draw: (seconds) => {
      if (!source) start();
      if (!source || !renderer || !context) return;
      const dpr = window.devicePixelRatio || 1;
      const { width, height } = drawingSize(
        link.clientWidth * dpr,
        link.clientHeight * dpr,
        dpr,
        MOST_PIXELS,
      );
      if (source.width !== width || source.height !== height) {
        source.width = width;
        source.height = height;
      }
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        shown = null; // Resizing cleared it.
      }
      if (!reducedMotion.matches) {
        time = wrap(time + seconds, shader.loopSeconds);
      }
      if (shown === null) dissolve = 0;
      else if (shown !== tile.turned) dissolve = DISSOLVE;
      shown = tile.turned;

      renderer.draw(shader.variation(wrap(tile.turned, SEED_COUNT)), time);
      // Each frame covers its share of what is left of the old picture.
      context.globalAlpha = dissolve > seconds ? seconds / dissolve : 1;
      context.drawImage(source, 0, 0);
      dissolve -= seconds;
      if (!canvas.isConnected) link.querySelector("img")!.after(canvas);
    },
  };

  // The link opens exactly what is on screen. Set before the browser reads it,
  // for a new tab and "copy link" too.
  const aim = () => {
    if (shown === null) return;
    link.search = stateToSearch({
      seed: wrap(tile.turned, SEED_COUNT),
      time,
      playing: true,
      speed: 0,
      tweaks: {},
    });
  };
  link.addEventListener("pointerdown", aim);
  link.addEventListener("click", aim);
  return tile;
}

// There is one knob, which moves to the picture that plays.
const readout = document.createElement("div");
readout.className = "seed";
readout.setAttribute("aria-hidden", "true");
readout.innerHTML = `
  <div class="knob">
    <svg class="knob-marks" viewBox="-50 -50 100 100">
      ${marksOf(SEED)
        .map(
          ({ value, major }) =>
            `<line y1="-49.5" y2="${major ? -42.5 : -45.5}" ${major ? 'class="knob-major"' : ""} transform="rotate(${angleOf(value, SEED)})" />`,
        )
        .join("")}
    </svg>
    <div class="knob-base"></div>
    <div class="knob-ridges"></div>
    <div class="knob-face"></div>
    <div class="knob-pointer"></div>
  </div>
  <span>seed <span class="font-mono text-text tabular-nums"></span></span>
`;
const turning = readout.querySelectorAll<HTMLElement>(
  ".knob-ridges, .knob-pointer",
);
const number = readout.querySelector(".font-mono")!;

let current: Tile | null = null;

function showSeed(tile: Tile) {
  for (const part of turning) {
    part.style.rotate = `${angleOf(tile.turned, SEED)}deg`;
  }
  number.textContent = String(wrap(tile.turned, SEED_COUNT));
}

function play(tile: Tile) {
  if (tile === current) return;
  current = tile;
  showSeed(tile);
  tile.link.append(readout);
}

const tiles = new Map<Element, Tile>();
for (const link of document.querySelectorAll<HTMLAnchorElement>(".tile a")) {
  const shader = shaders.find((s) => link.pathname === `/optics/${s.id}/`)!;
  const tile = createTile(link, shader);
  tiles.set(link, tile);
  let from = 0;
  link.addEventListener("pointerenter", (e) => {
    from = e.clientX;
    play(tile);
  });
  link.addEventListener("pointermove", (e) => {
    const seeds = Math.trunc((e.clientX - from) / PIXELS_PER_SEED);
    if (!seeds) return;
    from += seeds * PIXELS_PER_SEED;
    tile.turned += seeds;
    showSeed(tile);
  });
  link.addEventListener("focus", () => play(tile));
}

const inView = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    tiles.get(target)!.inView = isIntersecting;
  }
});
// Without a mouse, the picture that scrolls into the middle of the screen plays.
const inMiddle = new IntersectionObserver(
  (entries) => {
    if (!matchMedia("(hover: none)").matches) return;
    const entry = entries.find((e) => e.isIntersecting);
    if (entry) play(tiles.get(entry.target)!);
  },
  { rootMargin: "-50% 0px" },
);

// Compiling a shader blocks the page for a moment, so everything loads first.
addEventListener("load", () => {
  if (!current) play([...tiles.values()][0]);
  for (const link of tiles.keys()) {
    inView.observe(link);
    inMiddle.observe(link);
  }
  playFrames((seconds) => {
    if (!current?.inView) return;
    if (reducedMotion.matches && current.resting()) return;
    current.draw(seconds);
  });
});
