// The stamp: shape, colours, motion, and every form it is delivered in. Pure
// functions, no files written, so the tests can run it anywhere. generate.mjs
// writes the results to public/.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const tagline = JSON.parse(
  readFileSync(new URL("tagline.json", import.meta.url), "utf8"),
);
const n = (v) => +v.toFixed(2);

// One string per row, "#" is a raised dot. Rows 0-1 are the ascender,
// 2-6 the x-height, 7-8 the descender of the p.
const G = {
  c: ["", "", ".###", "#...", "#...", "#...", ".###"],
  i: ["#", ".", "#", "#", "#", "#", "#"],
  a: ["", "", ".##.", "...#", ".###", "#..#", ".###"],
  r: ["", "", "#.##", "##..", "#...", "#...", "#..."],
  k: ["#...", "#...", "#..#", "#.#.", "##..", "#.#.", "#..#"],
  ".": ["", "", "", "", "", "", "#"],
  p: ["", "", "###.", "#..#", "#..#", "#..#", "###.", "#...", "#..."],
  l: ["#", "#", "#", "#", "#", "#", "#"],
};

export const PITCH = 7.4; // distance between dot centres
export const BUMP = 6.8; // letter dot
export const SKIN = 1.7; // background dot
const DIM = 0.6; // background dots are this strong, so the letters stand out
const EDGE = 4.6; // outer margin
const ROWS = 11; // rows of background dots
const at = (i) => n(EDGE + i * PITCH);

const dots = [];
let col = 1;
for (const ch of "ciarka.pl") {
  G[ch].forEach((row, j) =>
    [...row].forEach((v, i) => v === "#" && dots.push([col + i, j + 1])),
  );
  col += Math.max(...G[ch].map((q) => q.length)) + 1;
}
const COLS = col;

// Zero-length strokes with round caps draw dots, so a column is one short
// path, and a dot grows by changing stroke-width. [column, path]
const COLUMNS = Array.from({ length: COLS }, (_, c) => [
  c,
  dots
    .filter(([x]) => x === c)
    .map(([x, y]) => `M${at(x)} ${at(y)}h0`)
    .join(""),
]).filter(([, d]) => d);
// Rows of background dots, from one column to another.
const rowsOf = (first, last, from, to) =>
  Array.from(
    { length: last - first + 1 },
    (_, j) => `M${at(from)} ${at(first + j)}H${n(at(to) + 0.1)}`,
  ).join("");
const SKIN_PATH = rowsOf(0, ROWS - 1, 0, COLS - 1);

// The wordmark's skin goes on far outside its box. That is cut off as usual
// unless the page lets the SVG overflow, to fill a whole strip with dots. The
// dots get smaller towards the sides, down to FAR at FADE columns from the
// middle, and stay that size from there on. [size, path], one per size.
const FADE = 56;
const FAR = 0.4;
const FIELD = (() => {
  const [top, bottom] = [-3, ROWS + 2];
  const middle = (COLS - 1) / 2;
  const sizes = {};
  for (let c = middle - FADE; c <= middle + FADE; c++) {
    const away = Math.abs(c - middle) / FADE;
    const size = n(+(FAR + (SKIN - FAR) * (1 - away ** 1.4)).toFixed(1));
    sizes[size] =
      (sizes[size] ?? "") + `M${at(c)} ${at(top)}V${n(at(bottom) + 0.1)}`;
  }
  sizes[FAR] +=
    rowsOf(top, bottom, middle - 160, middle - FADE - 1) +
    rowsOf(top, bottom, middle + FADE + 1, middle + 160);
  return Object.entries(sizes).map(([size, d]) => [+size, d]);
})();

const WIDTH = n(EDGE * 2 + (COLS - 1) * PITCH);
const BASELINE = n(at(ROWS - 1) + 24);
const HEIGHT = n(BASELINE + 6);
const textAt = `translate(2.6 ${BASELINE}) scale(.1)`;

// The cuts are windows onto the same drawing.
// box: x y width height. minWidth: the smallest width it was found readable at
// (see readability.mjs).
export const CUTS = {
  full: { box: [0, 0, WIDTH, HEIGHT], minWidth: 160 },
  // The full cut without the tagline, for ciarka.pl itself. Code only, no images.
  wordmark: { box: [0, 0, WIDTH, n(at(ROWS - 1) + EDGE)], minWidth: 160 },
  compact: { box: [8.2, 8.2, 259.2, 66.8], minWidth: 72 },
  mark: { box: [4.5, 23, 37.2, 37.2], minWidth: 16 },
};
const MARK_COLS = 5;
const columnsOf = (cut) =>
  cut === "mark" ? COLUMNS.filter(([c]) => c < MARK_COLS) : COLUMNS;

// ground: what it sits on (and the plate colour). dots: the name.
// text: the tagline.
export const COLOURS = {
  ink: {
    ground: "#ffffff",
    dots: "#17130a",
    text: "#17130a",
    note: "light pages, print, documents",
  },
  paper: {
    ground: "#17130a",
    dots: "#f4f1e8",
    text: "#f4f1e8",
    note: "dark pages with no strong accent",
  },
  night: {
    ground: "#070b14",
    dots: "#e9eef7",
    text: "#e9eef7",
    note: "ciarka.pl itself",
  },
  gold: {
    ground: "#050505",
    dots: "#d6b46b",
    text: "#d6b46b",
    note: "ChainVibe",
  },
  navy: {
    ground: "#f3f5f8",
    dots: "#1f3a8a",
    text: "#1f3a8a",
    note: "light, businesslike pages",
  },
  yellow: {
    ground: "#ffd02e",
    dots: "#17130a",
    text: "#17130a",
    note: "posters, loud pages",
  },
  mint: {
    ground: "#02110d",
    dots: "#8df5cf",
    text: "#8df5cf",
    note: "gadget screens, terminals",
  },
  fire: {
    ground: "#2a0a16",
    dots: "#ff9a3d",
    text: "#ffe9c7",
    note: "games, credits",
  },
  skin: {
    ground: "#f3c3ad",
    dots: "#6b1f16",
    text: "#6b1f16",
    note: "goosebumps, literally",
  },
};

// ---- motion -------------------------------------------------------------

const STEP = 18; // ms between neighbouring columns while the name rises
export const PEAK = 7.4; // letter dot at most, while the name rises. Above PITCH dots would merge
// The pointer sets the background dots on fire. They grow up to BUMP, the size of
// a letter dot, so the name disappears in the flames.
// The faster it moves, the bigger the fire: [barely moving, FAST or more].
const FAST = 90; // screen pixels per step of the fire, so 1800 a second
const FUEL = [0.8, 2.4]; // radius of the burning spot under the pointer, in dots
const TICK = 50; // ms between steps of the fire. Slow on purpose, like old games
const REACH = [2, 16]; // most dots a flame grows outwards
const LIFT = 0.12; // how much flames bend upwards. 0 is the same in all directions
const SPARKLE = 5000; // ms between sparkles at rest, on average
const LEVELS = 8; // sizes between resting and fully grown. Few on purpose: the
// steps show, and that gives it an 8-bit look
const RISE = 1700; // ms until the rise is certainly over

const KEYFRAMES = `@keyframes ciarka-rise {
  0% { stroke-width: ${SKIN}px; }
  55% { stroke-width: ${PEAK}px; }
  78% { stroke-width: 6.2px; }
}`;

// The colour sits in Tailwind's "base" layer: it beats the browser's blue link
// colour and still loses to any colour class or inline style.
export const CSS = `@layer base { .ciarka-stamp { color: inherit; } }
.ciarka-stamp { display: inline-block; line-height: 0; }
.ciarka-stamp svg { display: block; width: 100%; height: auto; pointer-events: none; }
${KEYFRAMES}
@media screen and (prefers-reduced-motion: no-preference) {
  .ciarka-stamp[data-ciarka="flat"] .ciarka-bump { stroke-width: ${SKIN}px; }
  .ciarka-stamp[data-ciarka="rise"] .ciarka-bump { animation: ciarka-rise 0.75s ease-out calc(var(--c) * ${STEP}ms) backwards; }
}`;

// Shared by the React and HTML versions. Without it the stamp is a still
// drawing and a working link.
const WIRE = (ts) => {
  const t = (type) => (ts ? type : "");
  return `function wire(el${t(": HTMLElement")}) {
  const svg = el.querySelector("svg")${t("!")};
  const lines = svg.querySelector("g")${t("!")};

  // A page that uncovers the stamp from behind other content marks the box that
  // opens up. The dots react everywhere in it, and its value is how many ms the
  // name waits before it rises.
  const area = el.closest${t("<HTMLElement>")}("[data-ciarka-reveal]") ?? el;

  // Letter dots are full size already and only burn while the name has not risen
  // yet. Background dots exist wherever the skin does.
  const index = (v${t(": number")}) => Math.round((v - ${EDGE}) / ${PITCH});
  const skin = svg.querySelector${t("<SVGGElement>")}(".ciarka-skin")?.getBBox();
  const left = skin ? index(skin.x) : 0;
  const top = skin ? index(skin.y) : 0;
  const wide = skin ? index(skin.x + skin.width) - left + 1 : 0;
  const high = skin ? index(skin.y + skin.height) - top + 1 : 0;
  const letters = new Map${t("<number, Element>")}();
  for (const path of el.querySelectorAll(".ciarka-bump"))
    for (const m of (path.getAttribute("d") ?? "").matchAll(/M([\\d.]+) ([\\d.]+)/g))
      letters.set((index(+m[2]${t("!")}) - top) * wide + index(+m[1]${t("!")}) - left, path);

  // One number per dot, 0 to 1: the fire itself, and what is on screen, which
  // follows it a little softer.
  const heat = new Float32Array(wide * high);
  const shown = new Float32Array(wide * high);

  // The resting drawing is never touched. Grown dots are drawn over it by a few
  // paths, one per size, so a frame rewrites those and nothing else.
  const grown = Array.from({ length: ${LEVELS} }, (_, i) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.style.strokeWidth = \`\${${SKIN} + ((i + 1) / ${LEVELS}) * ${n(BUMP - SKIN)}}px\`;
    lines.append(path);
    return { path, d: "" };
  });

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last = 0;
  let wait = 0; // ms until the next step of the fire
  let pointer${t(": { x: number; y: number } | null")} = null; // where it moved to since then
  let from${t(": { x: number; y: number } | null")} = null; // pointer at the previous step

  // Flames grow like roots: from the pointer outwards, a dot per step, bending at
  // random, forking, and getting thinner until they end in a point. Dots stay
  // where they are and burn out there.
  let flames${t(": { x: number; y: number; angle: number; left: number }[]")} = [];
  let turn = 0;
  let force = 0; // 0 to 1, how fast the pointer moves
  const light = (x${t(": number")}, y${t(": number")}, to${t(": number")}) => {
    const [i, j] = [Math.round(x), Math.round(y)];
    if (i < 0 || j < 0 || i >= wide || j >= high) return;
    heat[j * wide + i] = Math.max(heat[j * wide + i]${t("!")}, Math.min(1, to));
  };
  const dot = (x${t(": number")}, y${t(": number")}) => {
    const box = svg.getBoundingClientRect();
    const view = svg.viewBox.baseVal;
    const scale = view.width / box.width / ${PITCH};
    return {
      x: (x - box.left) * scale + (view.x - ${EDGE}) / ${PITCH} - left,
      y: (y - box.top) * scale + (view.y - ${EDGE}) / ${PITCH} - top,
    };
  };
  const burn = () => {
    heat.forEach((h, k) => {
      if (h) heat[k] = Math.max(0, h * 0.8 - Math.random() * 0.06);
    });
    if (pointer) {
      // Only movement feeds the fire, so every move is used up once.
      const to = dot(pointer.x, pointer.y);
      pointer = null;
      // Along the way since the last step, so a fast move leaves no gaps.
      const a = from ?? to;
      from = to;
      const way = Math.hypot(to.x - a.x, to.y - a.y);
      const steps = Math.ceil(way) || 1;
      const speed = Math.min(1, (way * ${PITCH} * svg.getBoundingClientRect().width) / svg.viewBox.baseVal.width / ${FAST});
      force += (speed - force) / 2;
      const fuel = ${FUEL[0]} + force * ${n(FUEL[1] - FUEL[0])};
      for (let s = 1; s <= steps; s++) {
        const [x, y] = [a.x + ((to.x - a.x) * s) / steps, a.y + ((to.y - a.y) * s) / steps];
        for (let j = -2; j <= 2; j++)
          for (let i = -2; i <= 2; i++) {
            const off = Math.hypot(Math.round(x) + i - x, Math.round(y) + j - y) / fuel;
            if (off < 1) light(x + i, y + j, 1.5 - off);
          }
      }
      // One new flame, more along a fast move. Each starts 137.5 degrees from the
      // one before, which keeps gaps between them.
      for (let k = 0; k < 1 + steps / 3; k++) {
        const s = Math.random();
        turn += 2.4;
        flames.push({
          x: a.x + (to.x - a.x) * s,
          y: a.y + (to.y - a.y) * s,
          angle: turn,
          left: (${REACH[0]} + force * ${REACH[1] - REACH[0]}) * (0.5 + Math.random() / 2),
        });
      }
    } else force /= 2;
    flames = flames.flatMap((f) => {
      f.angle += (Math.random() - 0.5) * 0.7;
      f.x += Math.cos(f.angle);
      f.y += Math.sin(f.angle) - ${LIFT};
      f.left--;
      if (f.left <= 0) return [];
      const size = 0.35 + f.left * 0.12;
      light(f.x, f.y, size);
      if (f.left > 6.5) light(f.x - Math.sin(f.angle), f.y + Math.cos(f.angle), size * 0.7);
      return Math.random() < 0.14 ? [f, { ...f, angle: f.angle + (Math.random() < 0.5 ? -0.9 : 0.9) }] : [f];
    });
  };

  const draw = (now${t(": number")}) => {
    const dt = Math.min(100, Math.max(0, now - last));
    last = now;
    for (wait -= dt; wait <= 0; wait += ${TICK}) burn();
    const up = 1 - Math.exp(-dt / 40);
    const down = 1 - Math.exp(-dt / 90);
    const paths = grown.map(() => "");
    // Letters that have not risen yet are still skin and burn like it.
    const rising = el.dataset.ciarka;
    const small = new Set(
      [...el.querySelectorAll(".ciarka-bump")].filter((c) => rising && parseFloat(getComputedStyle(c).strokeWidth) < ${n(BUMP * 0.9)}),
    );
    let moving = !!pointer || flames.length > 0;
    shown.forEach((was, k) => {
      const goal = heat[k]${t("!")};
      if (!was && !goal) return;
      const is = was + (goal - was) * (goal > was ? up : down);
      shown[k] = is < 0.01 && !goal ? 0 : is;
      moving = true;
      const level = Math.round(is * ${LEVELS});
      const letter = letters.get(k);
      if (!level || (letter && !small.has(letter))) return;
      const x = ${EDGE} + ((k % wide) + left) * ${PITCH};
      const y = ${EDGE} + (Math.floor(k / wide) + top) * ${PITCH};
      paths[level - 1] += \`M\${x.toFixed(2)} \${y.toFixed(2)}h0\`;
    });
    grown.forEach((r, i) => {
      if (r.d !== paths[i]) r.path.setAttribute("d", (r.d = paths[i]${t("!")}));
    });
    frame = moving ? requestAnimationFrame(draw) : 0;
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };
  let at = "";
  const move = (e${t(": PointerEvent")}) => {
    // Browsers also send moves when the page changes under a resting pointer.
    const now = \`\${e.clientX} \${e.clientY}\`;
    if (still.matches || !skin || now === at) return;
    at = now;
    pointer = { x: e.clientX, y: e.clientY };
    wait = Math.min(wait, ${TICK}); // a sparkle holds the clock a little longer
    wake();
  };
  const leave = () => {
    pointer = from = null;
  };

  // At rest nothing runs. Every few seconds one background dot on screen
  // sparkles, and lights the four around it a little.
  let sparkle${t(": ReturnType<typeof setTimeout> | undefined")};
  const rest = () => {
    sparkle = setTimeout(() => {
      rest();
      const box = area.getBoundingClientRect();
      const [x0, x1] = [Math.max(0, box.left), Math.min(innerWidth, box.right)];
      const [y0, y1] = [Math.max(0, box.top), Math.min(innerHeight, box.bottom)];
      if (frame || still.matches || document.hidden || x1 <= x0 || y1 <= y0) return;
      const at = dot(x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0));
      const [x, y] = [Math.round(at.x), Math.round(at.y)];
      if (letters.has(y * wide + x)) return;
      light(x, y, 1);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]${t(" as const")}) light(x + i, y + j, 0.4);
      wait = ${TICK * 3};
      wake();
    }, ${SPARKLE} * (0.5 + Math.random()));
  };
  if (skin) rest();
  area.addEventListener("pointermove", move, { passive: true });
  area.addEventListener("pointerleave", leave);
  area.addEventListener("pointercancel", leave);

  // Below the fold it waits as bare skin, and the name rises when scrolled to.
  let timer${t(": ReturnType<typeof setTimeout> | undefined")};
  const seen = new IntersectionObserver(
    (entries) => {
      if (!entries.at(-1)?.isIntersecting) {
        el.dataset.ciarka = "flat";
        return;
      }
      if (el.dataset.ciarka === "flat")
        timer = setTimeout(() => {
          el.dataset.ciarka = "rise";
          wake();
          timer = setTimeout(() => delete el.dataset.ciarka, ${RISE});
        }, Number(area.dataset.ciarkaReveal ?? 0));
      seen.disconnect();
    },
    { threshold: 0.6 },
  );
  seen.observe(area);

  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    clearTimeout(sparkle);
    seen.disconnect();
    area.removeEventListener("pointermove", move);
    area.removeEventListener("pointerleave", leave);
    area.removeEventListener("pointercancel", leave);
    grown.forEach((r) => r.path.remove());
    delete el.dataset.ciarka;
  };
}`;
};

// ---- drawing ------------------------------------------------------------

function drawing(cut, text = "var(--ciarka-text, currentColor)") {
  const bumps = columnsOf(cut)
    .map(([c, d]) => `<path class="ciarka-bump" style="--c:${c}" d="${d}"/>`)
    .join("");
  const full = cut === "full";
  const onSkin = full || cut === "wordmark";
  return [
    `<g fill="none" stroke="currentColor" stroke-linecap="round">`,
    onSkin &&
      `<g class="ciarka-skin" stroke-dasharray="0 ${PITCH}" opacity="${DIM}">${(full ? [[SKIN, SKIN_PATH]] : FIELD).map(([size, d]) => `<path stroke-width="${size}" d="${d}"/>`).join("")}</g>`,
    `<g stroke-width="${BUMP}">${bumps}</g>`,
    `</g>`,
    full && `<path fill="${text}" transform="${textAt}" d="${tagline.d}"/>`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * A standalone image. `colour` is a key of COLOURS, or "auto" for an image that
 * is dark on light pages and light on dark ones.
 */
export function svg({
  cut = "full",
  colour = "auto",
  plate = false,
  animated = false,
}) {
  const c = COLOURS[colour];
  const [x, y, w, h] = CUTS[cut].box;
  const pad = plate ? (cut === "mark" ? 9 : 16) : 0;
  const box = [x - pad, y - pad, w + pad * 2, h + pad * 2].map(n);
  const css = [
    !c &&
      `svg{color:${COLOURS.ink.dots}}@media(prefers-color-scheme:dark){svg{color:${COLOURS.paper.dots}}}`,
    // An image gets no pointer and cannot know when it is scrolled to, so this
    // one rises once, when it loads.
    animated &&
      `${KEYFRAMES}
@media (prefers-reduced-motion: no-preference) { .ciarka-bump { animation: ciarka-rise 0.75s ease-out calc(0.4s + var(--c) * ${STEP}ms) backwards; } }`,
  ].filter(Boolean);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(" ")}" width="${box[2]}" height="${box[3]}"${c ? ` color="${c.dots}"` : ""} role="img" aria-label="A ciarka.pl project">
${css.length ? `<style>${css.join("\n")}</style>\n` : ""}${plate ? `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" rx="${cut === "mark" ? 12 : 10}" fill="${c.ground}"/>\n` : ""}${drawing(cut, c?.text ?? "currentColor")}
</svg>
`;
}

// Eight characters that change whenever the delivered code changes, so a
// session can tell whether a project's copy is the current one.
const revision = (code) =>
  createHash("sha256").update(code).digest("hex").slice(0, 8);
const HEAD = (code) =>
  `ciarka.pl stamp, revision ${revision(code)}. Generated: to update, replace all of it from https://ciarka.pl/stamp.txt`;

export function html(cut) {
  const body = `<a class="ciarka-stamp" href="https://ciarka.pl" aria-label="A ciarka.pl project" style="width:${cut === "mark" ? 40 : 208}px">
<svg viewBox="${CUTS[cut].box.join(" ")}" aria-hidden="true">
${drawing(cut)}
</svg>
</a>
<style>
${CSS}
</style>
<script>
{
${WIRE(false)}
document.querySelectorAll(".ciarka-stamp").forEach(wire);
}
</script>
`;
  return `<!-- ${HEAD(body)} -->\n${body}`;
}

export function react() {
  const body = `"use client";
import { useEffect, useRef, type ComponentProps } from "react";

// [column, path]. A dot is a zero-length line with a round cap, so it grows
// when stroke-width does.
const COLUMNS: [number, string][] = ${JSON.stringify(COLUMNS)};
// Background dots, [size, path].
const SKIN: { [cut: string]: [number, string][] | undefined } = {
  full: ${JSON.stringify([[SKIN, SKIN_PATH]])},
  wordmark: ${JSON.stringify(FIELD)},
};
const TAGLINE =
  "${tagline.d}";
const VIEW = {
${Object.entries(CUTS)
  .map(([cut, { box }]) => `  ${cut}: "${box.join(" ")}",`)
  .join("\n")}
};
const CSS = \`
${CSS}
\`;

${WIRE(true)}

const column = (c: number) => ({ "--c": c }) as React.CSSProperties;

type Props = ComponentProps<"a"> & { cut?: keyof typeof VIEW };

export function CiarkaStamp({ cut = "full", className = "", ...rest }: Props) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => (ref.current ? wire(ref.current) : undefined), [cut]);
  return (
    <a
      href="https://ciarka.pl"
      aria-label="A ciarka.pl project"
      {...rest}
      ref={ref}
      className={\`ciarka-stamp \${className}\`}
    >
      <style>{CSS}</style>
      <svg viewBox={VIEW[cut]} aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          {SKIN[cut] && (
            <g className="ciarka-skin" strokeDasharray="0 ${PITCH}" opacity={${DIM}}>
              {SKIN[cut].map(([size, d]) => (
                <path key={size} strokeWidth={size} d={d} />
              ))}
            </g>
          )}
          <g strokeWidth={${BUMP}}>
            {COLUMNS.filter(([c]) => cut !== "mark" || c < ${MARK_COLS}).map(([c, d]) => (
              <path key={c} className="ciarka-bump" style={column(c)} d={d} />
            ))}
          </g>
        </g>
        {cut === "full" && (
          <path
            fill="var(--ciarka-text, currentColor)"
            transform="${textAt}"
            d={TAGLINE}
          />
        )}
      </svg>
    </a>
  );
}
`
    .replace(
      "type ComponentProps }",
      "type ComponentProps, type CSSProperties }",
    )
    .replace("React.CSSProperties", "CSSProperties");
  return `// ${HEAD(body)}\n${body}`;
}

/** WCAG contrast ratio of two #rrggbb (or #rgb) colours. */
export function contrast(a, b) {
  const lum = (hex) => {
    const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex;
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(h.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}
