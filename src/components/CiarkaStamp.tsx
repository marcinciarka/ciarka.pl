// ciarka.pl stamp, revision 2ada3310. Generated: to update, replace all of it from https://ciarka.pl/stamp.txt
"use client";
import { useEffect, useRef, type ComponentProps, type CSSProperties } from "react";

// [column, path]. A dot is a zero-length line with a round cap, so it grows
// when stroke-width does.
const COLUMNS: [number, string][] = [[1,"M12 34.2h0M12 41.6h0M12 49h0"],[2,"M19.4 26.8h0M19.4 56.4h0"],[3,"M26.8 26.8h0M26.8 56.4h0"],[4,"M34.2 26.8h0M34.2 56.4h0"],[6,"M49 12h0M49 26.8h0M49 34.2h0M49 41.6h0M49 49h0M49 56.4h0"],[8,"M63.8 49h0"],[9,"M71.2 26.8h0M71.2 41.6h0M71.2 56.4h0"],[10,"M78.6 26.8h0M78.6 41.6h0M78.6 56.4h0"],[11,"M86 34.2h0M86 41.6h0M86 49h0M86 56.4h0"],[13,"M100.8 26.8h0M100.8 34.2h0M100.8 41.6h0M100.8 49h0M100.8 56.4h0"],[14,"M108.2 34.2h0"],[15,"M115.6 26.8h0"],[16,"M123 26.8h0"],[18,"M137.8 12h0M137.8 19.4h0M137.8 26.8h0M137.8 34.2h0M137.8 41.6h0M137.8 49h0M137.8 56.4h0"],[19,"M145.2 41.6h0"],[20,"M152.6 34.2h0M152.6 49h0"],[21,"M160 26.8h0M160 56.4h0"],[23,"M174.8 49h0"],[24,"M182.2 26.8h0M182.2 41.6h0M182.2 56.4h0"],[25,"M189.6 26.8h0M189.6 41.6h0M189.6 56.4h0"],[26,"M197 34.2h0M197 41.6h0M197 49h0M197 56.4h0"],[28,"M211.8 56.4h0"],[30,"M226.6 26.8h0M226.6 34.2h0M226.6 41.6h0M226.6 49h0M226.6 56.4h0M226.6 63.8h0M226.6 71.2h0"],[31,"M234 26.8h0M234 56.4h0"],[32,"M241.4 26.8h0M241.4 56.4h0"],[33,"M248.8 34.2h0M248.8 41.6h0M248.8 49h0"],[35,"M263.6 12h0M263.6 19.4h0M263.6 26.8h0M263.6 34.2h0M263.6 41.6h0M263.6 49h0M263.6 56.4h0"]];
// Background dots, [size, path].
const SKIN: { [cut: string]: [number, string][] | undefined } = {
  full: [[1.7,"M4.6 4.6H271.1M4.6 12H271.1M4.6 19.4H271.1M4.6 26.8H271.1M4.6 34.2H271.1M4.6 41.6H271.1M4.6 49H271.1M4.6 56.4H271.1M4.6 63.8H271.1M4.6 71.2H271.1M4.6 78.6H271.1"]],
  wordmark: [[1,"M-136 -17.6V100.9M-128.6 -17.6V100.9M-121.2 -17.6V100.9M396.8 -17.6V100.9M404.2 -17.6V100.9M411.6 -17.6V100.9"],[0.4,"M-276.6 -17.6V100.9M-269.2 -17.6V100.9M544.8 -17.6V100.9M552.2 -17.6V100.9M-1046.2 -17.6H-283.9M-1046.2 -10.2H-283.9M-1046.2 -2.8H-283.9M-1046.2 4.6H-283.9M-1046.2 12H-283.9M-1046.2 19.4H-283.9M-1046.2 26.8H-283.9M-1046.2 34.2H-283.9M-1046.2 41.6H-283.9M-1046.2 49H-283.9M-1046.2 56.4H-283.9M-1046.2 63.8H-283.9M-1046.2 71.2H-283.9M-1046.2 78.6H-283.9M-1046.2 86H-283.9M-1046.2 93.4H-283.9M-1046.2 100.8H-283.9M559.6 -17.6H1321.9M559.6 -10.2H1321.9M559.6 -2.8H1321.9M559.6 4.6H1321.9M559.6 12H1321.9M559.6 19.4H1321.9M559.6 26.8H1321.9M559.6 34.2H1321.9M559.6 41.6H1321.9M559.6 49H1321.9M559.6 56.4H1321.9M559.6 63.8H1321.9M559.6 71.2H1321.9M559.6 78.6H1321.9M559.6 86H1321.9M559.6 93.4H1321.9M559.6 100.8H1321.9"],[0.5,"M-261.8 -17.6V100.9M-254.4 -17.6V100.9M-247 -17.6V100.9M522.6 -17.6V100.9M530 -17.6V100.9M537.4 -17.6V100.9"],[0.6,"M-239.6 -17.6V100.9M-232.2 -17.6V100.9M-224.8 -17.6V100.9M500.4 -17.6V100.9M507.8 -17.6V100.9M515.2 -17.6V100.9"],[0.7,"M-217.4 -17.6V100.9M-210 -17.6V100.9M-202.6 -17.6V100.9M-195.2 -17.6V100.9M470.8 -17.6V100.9M478.2 -17.6V100.9M485.6 -17.6V100.9M493 -17.6V100.9"],[0.8,"M-187.8 -17.6V100.9M-180.4 -17.6V100.9M-173 -17.6V100.9M448.6 -17.6V100.9M456 -17.6V100.9M463.4 -17.6V100.9"],[0.9,"M-165.6 -17.6V100.9M-158.2 -17.6V100.9M-150.8 -17.6V100.9M-143.4 -17.6V100.9M419 -17.6V100.9M426.4 -17.6V100.9M433.8 -17.6V100.9M441.2 -17.6V100.9"],[1.1,"M-113.8 -17.6V100.9M-106.4 -17.6V100.9M-99 -17.6V100.9M-91.6 -17.6V100.9M367.2 -17.6V100.9M374.6 -17.6V100.9M382 -17.6V100.9M389.4 -17.6V100.9"],[1.2,"M-84.2 -17.6V100.9M-76.8 -17.6V100.9M-69.4 -17.6V100.9M-62 -17.6V100.9M337.6 -17.6V100.9M345 -17.6V100.9M352.4 -17.6V100.9M359.8 -17.6V100.9"],[1.3,"M-54.6 -17.6V100.9M-47.2 -17.6V100.9M-39.8 -17.6V100.9M-32.4 -17.6V100.9M-25 -17.6V100.9M300.6 -17.6V100.9M308 -17.6V100.9M315.4 -17.6V100.9M322.8 -17.6V100.9M330.2 -17.6V100.9"],[1.4,"M-17.6 -17.6V100.9M-10.2 -17.6V100.9M-2.8 -17.6V100.9M4.6 -17.6V100.9M271 -17.6V100.9M278.4 -17.6V100.9M285.8 -17.6V100.9M293.2 -17.6V100.9"],[1.5,"M12 -17.6V100.9M19.4 -17.6V100.9M26.8 -17.6V100.9M34.2 -17.6V100.9M41.6 -17.6V100.9M49 -17.6V100.9M226.6 -17.6V100.9M234 -17.6V100.9M241.4 -17.6V100.9M248.8 -17.6V100.9M256.2 -17.6V100.9M263.6 -17.6V100.9"],[1.6,"M56.4 -17.6V100.9M63.8 -17.6V100.9M71.2 -17.6V100.9M78.6 -17.6V100.9M86 -17.6V100.9M93.4 -17.6V100.9M182.2 -17.6V100.9M189.6 -17.6V100.9M197 -17.6V100.9M204.4 -17.6V100.9M211.8 -17.6V100.9M219.2 -17.6V100.9"],[1.7,"M100.8 -17.6V100.9M108.2 -17.6V100.9M115.6 -17.6V100.9M123 -17.6V100.9M130.4 -17.6V100.9M137.8 -17.6V100.9M145.2 -17.6V100.9M152.6 -17.6V100.9M160 -17.6V100.9M167.4 -17.6V100.9M174.8 -17.6V100.9"]],
};
const TAGLINE =
  "M46 2q-14 0-23-7q-9-6-13-18q-4-12-4-27q0-16 4-27q5-12 14-18q9-7 22-7q11 0 17 4q7 4 11 11l4 0l0-13l25 0l0 100l-25 0l0-13l-4 0q-4 6-10 11q-7 4-18 4zM53 -17q11 0 17-9q6-9 6-24q0-15-6-24q-6-9-17-9q-9 0-14 8q-5 9-5 25q0 17 5 25q5 8 14 8zM208 3q-23 0-35-15q-12-14-12-38q0-25 13-39q13-13 35-13q19 0 31 10q11 11 13 29l-26 0q-2-10-6-15q-5-5-12-5q-10 0-15 8q-5 9-5 25q0 16 5 25q5 9 15 9q7 0 12-6q4-5 6-15l26 0q-2 18-14 29q-11 11-31 11zM298 0l-27 0l0-100l27 0l0 100zM284 -111q-7 0-11-4q-3-4-3-10q0-6 3-10q4-3 11-3q7 0 11 3q4 4 4 10q0 6-4 10q-4 4-11 4zM356 2q-14 0-23-7q-9-6-13-18q-4-12-4-27q0-16 4-27q5-12 14-18q9-7 22-7q11 0 17 4q7 4 11 11l4 0l0-13l25 0l0 100l-25 0l0-13l-4 0q-4 6-10 11q-7 4-18 4zM363 -17q11 0 17-9q6-9 6-24q0-15-6-24q-6-9-17-9q-9 0-14 8q-5 9-5 25q0 17 5 25q5 8 14 8zM464 0l-27 0l0-100l25 0l0 18l4 0q1-5 3-9q3-4 9-7q6-3 15-3l5 0l0 24l-7 0q-14 0-21 8q-6 7-6 21l0 48zM543 0l-27 0l0-133l27 0l0 71l8 0l28-38l28 0l0 1l-34 46l38 52l0 1l-31 0l-29-42l-8 0l0 42zM655 2q-14 0-23-7q-9-6-14-18q-4-12-4-27q0-16 4-27q5-12 14-18q9-7 23-7q10 0 17 4q7 4 10 11l4 0l0-13l25 0l0 100l-25 0l0-13l-4 0q-3 6-10 11q-7 4-17 4zM662 -17q10 0 16-9q6-9 6-24q0-15-6-24q-6-9-16-9q-9 0-15 8q-5 9-5 25q0 17 5 25q6 8 15 8zM749 1q-8 0-12-4q-5-5-5-12q0-7 5-12q4-4 12-4q7 0 11 4q4 5 4 12q0 7-4 12q-4 4-11 4zM813 33l-27 0l0-133l25 0l0 13l4 0q3-6 10-11q7-4 18-4q13 0 22 7q9 7 13 18q5 12 5 27q0 16-5 27q-4 12-13 19q-9 6-22 6q-10 0-16-3q-7-4-10-10l-4 0l0 44zM835 -17q9 0 14-8q6-8 6-25q0-16-6-25q-5-8-14-8q-10 0-16 9q-6 9-6 24q0 15 6 24q6 9 16 9zM938 0l-29 0q-5-5-7-12q-2-7-2-18l0-103l27 0l0 100q0 13 3 20q3 7 8 12l0 1zM1020 33l-27 0l0-133l25 0l0 13l4 0q4-6 10-11q7-4 18-4q14 0 23 7q8 7 13 18q4 12 4 27q0 16-4 27q-5 12-14 19q-9 6-22 6q-10 0-16-3q-6-4-10-10l-4 0l0 44zM1042 -17q10 0 15-8q5-8 5-25q0-16-5-25q-5-8-15-8q-10 0-16 9q-6 9-6 24q0 15 6 24q6 9 16 9zM1135 0l-27 0l0-100l24 0l0 18l4 0q1-5 4-9q3-4 9-7q5-3 15-3l5 0l0 24l-7 0q-14 0-21 8q-6 7-6 21l0 48zM1229 3q-25 0-37-15q-12-14-12-38q0-24 12-38q12-14 37-14q25 0 37 14q12 14 12 38q0 24-12 38q-12 15-37 15zM1229 -15q11 0 16-9q5-9 5-26q0-17-5-26q-5-8-16-8q-11 0-16 8q-5 9-5 26q0 17 5 26q5 9 16 9zM1314 33l-28 0l0-1q5-5 8-13q2-7 2-18l0-101l27 0l0 104q0 11-2 18q-3 6-7 11zM1310 -111q-7 0-11-4q-4-4-4-10q0-6 4-10q4-3 11-3q7 0 11 3q3 4 3 10q0 6-3 10q-4 4-11 4zM1390 3q-24 0-36-15q-13-14-13-38q0-16 6-28q6-12 16-18q11-6 27-6q22 0 34 13q12 14 12 40l0 5l-68 0q1 13 6 20q6 8 16 8q8 0 12-5q5-5 7-11l25 0q-1 9-6 17q-5 8-15 13q-9 5-23 5zM1368 -61l41 0q0-11-5-17q-5-6-15-6q-9 0-14 5q-6 6-7 18zM1494 3q-23 0-35-15q-13-14-13-38q0-25 13-39q13-13 35-13q20 0 31 10q12 11 14 29l-27 0q-1-10-6-15q-4-5-12-5q-9 0-14 8q-6 9-6 25q0 16 5 25q6 9 15 9q8 0 12-6q5-5 6-15l27 0q-2 18-14 29q-11 11-31 11zM1600 0l-29 0q-4-4-6-11q-2-6-2-19l0-51l-14 0l0-19l14 0l0-25l27 0l0 25l16 0l0 19l-16 0l0 48q0 14 3 21q3 7 7 11l0 1z";
const VIEW = {
  full: "0 0 275.6 108.6",
  wordmark: "0 0 275.6 83.2",
  compact: "8.2 8.2 259.2 66.8",
  mark: "4.5 23 37.2 37.2",
};
const CSS = `
@layer base { .ciarka-stamp { color: inherit; } }
.ciarka-stamp { display: inline-block; line-height: 0; }
.ciarka-stamp svg { display: block; width: 100%; height: auto; pointer-events: none; }
@keyframes ciarka-rise {
  0% { stroke-width: 1.7px; }
  55% { stroke-width: 7.4px; }
  78% { stroke-width: 6.2px; }
}
@media screen and (prefers-reduced-motion: no-preference) {
  .ciarka-stamp[data-ciarka="flat"] .ciarka-bump { stroke-width: 1.7px; }
  .ciarka-stamp[data-ciarka="rise"] .ciarka-bump { animation: ciarka-rise 0.75s ease-out calc(var(--c) * 18ms) backwards; }
}
`;

function wire(el: HTMLElement) {
  const svg = el.querySelector("svg")!;
  const lines = svg.querySelector("g")!;

  // A page that uncovers the stamp from behind other content marks the box that
  // opens up. The dots react everywhere in it, and its value is how many ms the
  // name waits before it rises.
  const area = el.closest<HTMLElement>("[data-ciarka-reveal]") ?? el;

  // Letter dots are full size already and only burn while the name has not risen
  // yet. Background dots exist wherever the skin does.
  const index = (v: number) => Math.round((v - 4.6) / 7.4);
  const skin = svg.querySelector<SVGGElement>(".ciarka-skin")?.getBBox();
  const left = skin ? index(skin.x) : 0;
  const top = skin ? index(skin.y) : 0;
  const wide = skin ? index(skin.x + skin.width) - left + 1 : 0;
  const high = skin ? index(skin.y + skin.height) - top + 1 : 0;
  const letters = new Map<number, Element>();
  for (const path of el.querySelectorAll(".ciarka-bump"))
    for (const m of (path.getAttribute("d") ?? "").matchAll(/M([\d.]+) ([\d.]+)/g))
      letters.set((index(+m[2]!) - top) * wide + index(+m[1]!) - left, path);

  // One number per dot, 0 to 1: the fire itself, and what is on screen, which
  // follows it a little softer.
  const heat = new Float32Array(wide * high);
  const shown = new Float32Array(wide * high);

  // The resting drawing is never touched. Grown dots are drawn over it by a few
  // paths, one per size, so a frame rewrites those and nothing else.
  const grown = Array.from({ length: 8 }, (_, i) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.style.strokeWidth = `${1.7 + ((i + 1) / 8) * 5.1}px`;
    lines.append(path);
    return { path, d: "" };
  });

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last = 0;
  let wait = 0; // ms until the next step of the fire
  let pointer: { x: number; y: number } | null = null; // where it moved to since then
  let from: { x: number; y: number } | null = null; // pointer at the previous step

  // Flames grow like roots: from the pointer outwards, a dot per step, bending at
  // random, forking, and getting thinner until they end in a point. Dots stay
  // where they are and burn out there.
  let flames: { x: number; y: number; angle: number; left: number }[] = [];
  let turn = 0;
  let force = 0; // 0 to 1, how fast the pointer moves
  const light = (x: number, y: number, to: number) => {
    const [i, j] = [Math.round(x), Math.round(y)];
    if (i < 0 || j < 0 || i >= wide || j >= high) return;
    heat[j * wide + i] = Math.max(heat[j * wide + i]!, Math.min(1, to));
  };
  const dot = (x: number, y: number) => {
    const box = svg.getBoundingClientRect();
    const view = svg.viewBox.baseVal;
    const scale = view.width / box.width / 7.4;
    return {
      x: (x - box.left) * scale + (view.x - 4.6) / 7.4 - left,
      y: (y - box.top) * scale + (view.y - 4.6) / 7.4 - top,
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
      const speed = Math.min(1, (way * 7.4 * svg.getBoundingClientRect().width) / svg.viewBox.baseVal.width / 90);
      force += (speed - force) / 2;
      const fuel = 0.8 + force * 1.6;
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
          left: (2 + force * 14) * (0.5 + Math.random() / 2),
        });
      }
    } else force /= 2;
    flames = flames.flatMap((f) => {
      f.angle += (Math.random() - 0.5) * 0.7;
      f.x += Math.cos(f.angle);
      f.y += Math.sin(f.angle) - 0.12;
      f.left--;
      if (f.left <= 0) return [];
      const size = 0.35 + f.left * 0.12;
      light(f.x, f.y, size);
      if (f.left > 6.5) light(f.x - Math.sin(f.angle), f.y + Math.cos(f.angle), size * 0.7);
      return Math.random() < 0.14 ? [f, { ...f, angle: f.angle + (Math.random() < 0.5 ? -0.9 : 0.9) }] : [f];
    });
  };

  const draw = (now: number) => {
    const dt = Math.min(100, Math.max(0, now - last));
    last = now;
    for (wait -= dt; wait <= 0; wait += 50) burn();
    const up = 1 - Math.exp(-dt / 40);
    const down = 1 - Math.exp(-dt / 90);
    const paths = grown.map(() => "");
    // Letters that have not risen yet are still skin and burn like it.
    const rising = el.dataset.ciarka;
    const small = new Set(
      [...el.querySelectorAll(".ciarka-bump")].filter((c) => rising && parseFloat(getComputedStyle(c).strokeWidth) < 6.12),
    );
    let moving = !!pointer || flames.length > 0;
    shown.forEach((was, k) => {
      const goal = heat[k]!;
      if (!was && !goal) return;
      const is = was + (goal - was) * (goal > was ? up : down);
      shown[k] = is < 0.01 && !goal ? 0 : is;
      moving = true;
      const level = Math.round(is * 8);
      const letter = letters.get(k);
      if (!level || (letter && !small.has(letter))) return;
      const x = 4.6 + ((k % wide) + left) * 7.4;
      const y = 4.6 + (Math.floor(k / wide) + top) * 7.4;
      paths[level - 1] += `M${x.toFixed(2)} ${y.toFixed(2)}h0`;
    });
    grown.forEach((r, i) => {
      if (r.d !== paths[i]) r.path.setAttribute("d", (r.d = paths[i]!));
    });
    frame = moving ? requestAnimationFrame(draw) : 0;
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };
  let at = "";
  const move = (e: PointerEvent) => {
    // Browsers also send moves when the page changes under a resting pointer.
    const now = `${e.clientX} ${e.clientY}`;
    if (still.matches || !skin || now === at) return;
    at = now;
    pointer = { x: e.clientX, y: e.clientY };
    wait = Math.min(wait, 50); // a sparkle holds the clock a little longer
    wake();
  };
  const leave = () => {
    pointer = from = null;
  };

  // At rest nothing runs. Every few seconds one background dot on screen
  // sparkles, and lights the four around it a little.
  let sparkle: ReturnType<typeof setTimeout> | undefined;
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
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) light(x + i, y + j, 0.4);
      wait = 150;
      wake();
    }, 5000 * (0.5 + Math.random()));
  };
  if (skin) rest();
  area.addEventListener("pointermove", move, { passive: true });
  area.addEventListener("pointerleave", leave);
  area.addEventListener("pointercancel", leave);

  // Below the fold it waits as bare skin, and the name rises when scrolled to.
  let timer: ReturnType<typeof setTimeout> | undefined;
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
          timer = setTimeout(() => delete el.dataset.ciarka, 1700);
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
}

const column = (c: number) => ({ "--c": c }) as CSSProperties;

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
      className={`ciarka-stamp ${className}`}
    >
      <style>{CSS}</style>
      <svg viewBox={VIEW[cut]} aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          {SKIN[cut] && (
            <g className="ciarka-skin" strokeDasharray="0 7.4" opacity={0.6}>
              {SKIN[cut].map(([size, d]) => (
                <path key={size} strokeWidth={size} d={d} />
              ))}
            </g>
          )}
          <g strokeWidth={6.8}>
            {COLUMNS.filter(([c]) => cut !== "mark" || c < 5).map(([c, d]) => (
              <path key={c} className="ciarka-bump" style={column(c)} d={d} />
            ))}
          </g>
        </g>
        {cut === "full" && (
          <path
            fill="var(--ciarka-text, currentColor)"
            transform="translate(2.6 102.6) scale(.1)"
            d={TAGLINE}
          />
        )}
      </svg>
    </a>
  );
}
