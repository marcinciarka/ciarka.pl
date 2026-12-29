// Everything the canvas shows. Nothing in here decides anything: main.ts tells
// it the time and how the run stands, and it paints.
//
// The canvas is 160x90 real pixels, blown up by CSS, so every fillRect here
// is one chunky pixel-art block. Text lives in the page, not on the canvas.
// Props that do not move are baked once (see scenery.ts) and stamped.

import {
  BEAT_MS,
  BREAK_MS,
  COURSE_END,
  NOTES,
  ROUND_MS,
  STAGES,
  STAGE_STARTS,
  type StageId,
} from "./course";
import {
  CLIMB_REACH,
  DANCE_BEAT_MS,
  SEATED_DUCK,
  balance,
  bars,
  climb,
  hired,
  idle,
  knockedBack,
  offerDance,
  leap,
  run,
  seated,
  swing,
  typing,
  walk,
} from "./poses";
import { GREY, HANG, TORSO, drawMan, ease, mix, type Pose } from "./rig";
import {
  C,
  GROUND,
  VIEW_H,
  VIEW_W,
  bake,
  bevel,
  drawGround,
  drawSky,
  hash,
  line,
  mod,
  rect,
  sprite,
} from "./scenery";

export { VIEW_H, VIEW_W } from "./scenery";

/** Where the man stands on screen while the course scrolls past him. */
const MAN_X = 44;
/** The beat target, in canvas pixels: on his chest, which the camera keeps
 *  at MAN_X. Notes slide in along this row and land on it when they are due. */
export const HIT_X = MAN_X;
export const HIT_Y = GROUND - 16;

type Ctx = CanvasRenderingContext2D;

// ---- Layout of the course -------------------------------------------------

const RUN_SPEED = 0.045; // pixels per millisecond
const BREAK_W = BREAK_MS * RUN_SPEED;
const ZONE_W: Record<StageId, number> = {
  screening: 120,
  dsa: 44,
  takehome: 50,
  design: 92,
  behavioral: 72,
  culture: 110,
};
const ZONE_X: number[] = [];
{
  let x = STAGE_STARTS[0] * RUN_SPEED;
  for (const stage of STAGES) {
    ZONE_X.push(x);
    x += ZONE_W[stage.id] + BREAK_W;
  }
}
const END_X = ZONE_X[STAGES.length - 1] + ZONE_W.culture + BREAK_W;

/** Index into NOTES of each stage's first own note (hurdles excluded). */
const FIRST_NOTE = STAGES.map((_, i) =>
  NOTES.findIndex((n) => n.stage === i && !n.hurdle),
);
const NOTE_COUNT = STAGES.map(
  (_, i) => NOTES.filter((n) => n.stage === i && !n.hurdle).length,
);

const BAR_Y = GROUND - 34;
const WALL = { x: 22, height: 46 };
const PIT = [8, 76] as const;
const ROPE = { x: 42, y: GROUND - 62, length: 30 };
const LOG_Y = GROUND - 7;
/** The seesaw, zone-relative. Its ends dip this far when he stands off
 *  centre. */
const PLANK = { from: 8, to: 102, pivot: 55, dip: 3 };

/** How far the swing goes, in radians, after `done` hits. */
const swingReach = (done: number) => 0.2 + done * 0.1;
/** Straight down on every beat, furthest forward half a beat later. */
const swingAngle = (reach: number, p: number) =>
  reach * Math.sin((Math.PI * (p * ROUND_MS)) / BEAT_MS);
/** He lets go at the front of a swing, half a beat after the last note. */
const SWING_RELEASE = 6.5 / 8;

/** Where he walks along the plank, zone-relative, p from 0 to 1. */
const plankWalk = (p: number) => 12 + p * (ZONE_W.culture - 24);

/** How far below LOG_Y the plank's top is at `x`, with him standing at
 *  `manX`: the seesaw tips toward whichever side carries his weight. */
function plankDrop(x: number, manX: number) {
  const side = Math.max(-1, Math.min(1, (manX - PLANK.pivot) / 12));
  return Math.round(
    ((x - PLANK.pivot) * side * PLANK.dip) / (PLANK.pivot - PLANK.from),
  );
}

/** What the run has done so far, as far as the picture cares. */
export type Progress = {
  /** How many notes are hit. */
  hits: number;
  /** Run time of the latest hit, or -Infinity. */
  lastHitAt: number;
};

type Point = { x: number; y: number };
/** `focus` is the spot the camera holds under the beat target when that is
 *  not him: on the rope it is the bottom of the swing. */
type Figure = Point & { pose: Pose; focus?: Point };

/** His chest in the world: a little over halfway up the torso. */
export function chest({ pose, x, y }: Figure): Point {
  const up = pose.spin + pose.lean;
  return {
    x: x + pose.x + Math.sin(up) * TORSO * 0.6,
    y: y + pose.y - Math.cos(up) * TORSO * 0.6,
  };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** The same picture, anchored where `like` keeps its hips. Hanging poses
 *  anchor at the hands and seated ones at the seat; a jump blends into
 *  poses anchored under the hips, and without this the body would skip by
 *  the difference as the blend starts. */
function reanchor({ pose, x, y }: Figure, like: Pose): Figure {
  return {
    pose: { ...pose, x: like.x, y: like.y },
    x: x + pose.x - like.x,
    y: y + pose.y - like.y,
  };
}

/** Where the man is and what he is doing, t milliseconds into the run. */
export function figureAt(t: number, { hits, lastHitAt }: Progress): Figure {
  const seconds = t / 1000;
  const sinceHit = t - lastHitAt;
  const lastNote = NOTES[hits - 1];
  const running = (x: number): Figure => {
    // A hurdle that was just cleared: he is still in the air over it.
    // The camera stays level through the hop, or every hurdle would dip the
    // whole picture.
    if (lastNote?.hurdle && sinceHit < 400) {
      return {
        pose: leap(sinceHit / 400, 13, run(seconds)),
        x,
        y: GROUND,
        focus: { x, y: HIT_Y },
      };
    }
    return { pose: run(seconds), x, y: GROUND };
  };

  if (t < STAGE_STARTS[0]) return running(t * RUN_SPEED);
  for (let i = 0; i < STAGES.length; i++) {
    const start = STAGE_STARTS[i];
    const end = start + ROUND_MS;
    if (t >= end + BREAK_MS && i < STAGES.length - 1) continue;
    const zone = ZONE_X[i];
    if (t >= end) {
      const exit = zone + ZONE_W[STAGES[i].id];
      const runX = exit + (t - end) * RUN_SPEED;
      const k = (t - end) / LEAVE_MS;
      if (k >= 1) return running(runX);
      // Most stages leave him short of where the run picks up: at the desk,
      // in the chair, up on the bars. He hops off and lands in his stride,
      // higher the further short he is: over the desk, over the interviewer.
      // A hit after `end` is the next hurdle, not part of this stage.
      const last = stageFigure(i, end, {
        hits,
        lastHitAt: lastHitAt <= end ? lastHitAt : -Infinity,
      });
      const stride = run(seconds);
      const from = reanchor(last, stride);
      const height = Math.min(30, Math.max(0, exit - from.x) * 0.75);
      const hop = {
        pose: leap(k, height, mix(from.pose, stride, k)),
        x: lerp(from.x, runX, ease(k)),
        y: lerp(from.y, GROUND, ease(k)),
      };
      // The camera glides down to the ground and does not ride the arc.
      const level = last.focus?.y ?? chest(last).y;
      return { ...hop, focus: { x: hop.x, y: lerp(level, HIT_Y, ease(k)) } };
    }
    const figure = stageFigure(i, t, { hits, lastHitAt });
    // He arrives at a run. Blend from there into the stage over a moment.
    const arrive = ease((t - start) / 180);
    if (arrive >= 1) return figure;
    const arriving = {
      pose: mix(run(seconds), figure.pose, arrive),
      x: lerp(zone, figure.x, arrive),
      y: lerp(GROUND, figure.y, arrive),
    };
    if (!figure.focus) return arriving;
    return {
      ...arriving,
      focus: {
        x: lerp(arriving.x, figure.focus.x, arrive),
        y: lerp(chest(arriving).y, figure.focus.y, arrive),
      },
    };
  }
  return running(END_X);
}

/** How long the hop off an obstacle takes. It has to land before the
 *  earliest tap the next hurdle accepts, or the two jumps would overlap. */
const LEAVE_MS = 300;

/** Stage `i`'s own figure at time t, without the run in and out. */
function stageFigure(i: number, t: number, { hits, lastHitAt }: Progress) {
  const sinceHit = t - lastHitAt;
  const done = Math.min(NOTE_COUNT[i], Math.max(0, hits - FIRST_NOTE[i]));
  // Each hit moves things on by one step, eased over a moment so the move
  // reads as a move and not a jump cut.
  const steps = done === 0 ? 0 : done - 1 + ease(sinceHit / 160);
  return STAGE_FIGURE[STAGES[i].id]({
    p: (t - STAGE_STARTS[i]) / ROUND_MS,
    t,
    zone: ZONE_X[i],
    done,
    steps,
    total: NOTE_COUNT[i],
    sinceHit: done ? sinceHit : Infinity,
    next: NOTES[hits],
  });
}

type StageInput = {
  /** 0 to 1 through the stage. */
  p: number;
  t: number;
  zone: number;
  /** Notes of this stage hit so far. */
  done: number;
  steps: number;
  total: number;
  sinceHit: number;
  next: (typeof NOTES)[number] | undefined;
};

const STAGE_FIGURE: Record<StageId, (input: StageInput) => Figure> = {
  // Hand over hand along the bars. Every hit is one grab.
  screening: ({ p, zone, steps }) => ({
    pose: bars(steps),
    x: zone + 6 + p * (ZONE_W.screening - 12),
    y: BAR_Y,
  }),

  // Up the wall one hold per hit, then over the top once the notes are done.
  dsa: ({ p, zone, steps, total }) => {
    const x = zone + WALL.x - CLIMB_REACH;
    const height = (steps / total) * WALL.height;
    const over = Math.max(0, (p - 0.9) / 0.1);
    if (over > 0) {
      return {
        pose: leap(over, 6, climb(steps)),
        x: lerp(x, zone + ZONE_W.dsa, over),
        y: lerp(GROUND - height + 5, GROUND, ease(over)),
      };
    }
    return { pose: climb(steps), x, y: GROUND - height + 5 };
  },

  // Hammering at the laptop. Each hit is a burst that dies away.
  takehome: ({ t, zone, sinceHit }) => ({
    pose: typing(t / 1000, Math.max(0.15, 1 - sinceHit / 260)),
    x: zone + 14,
    y: GROUND,
  }),

  // Pumping the swing higher with each hit, then letting go over the pit.
  // He passes the bottom of the swing on every beat, and the camera holds
  // that spot under the target, so each note is due as he crosses it.
  design: ({ p, t, zone, done }) => {
    const reach = swingReach(done);
    const angle = swingAngle(reach, p);
    const hands = (a: number) => ({
      x: zone + ROPE.x + Math.sin(a) * ROPE.length,
      y: ROPE.y + Math.cos(a) * ROPE.length,
    });
    const bottom = {
      x: zone + ROPE.x,
      y: ROPE.y + ROPE.length + HANG - TORSO * 0.6,
    };
    if (p < SWING_RELEASE) {
      return { pose: swing(angle), ...hands(angle), focus: bottom };
    }
    const k = (p - SWING_RELEASE) / (1 - SWING_RELEASE);
    // The flight is plotted under his hips, not at his hands.
    const stride = run(t / 1000);
    const from = reanchor({ pose: swing(reach), ...hands(reach) }, stride);
    const flying = {
      pose: leap(k, 10, mix(from.pose, stride, ease(k * 2))),
      x: lerp(from.x, zone + ZONE_W.design, k),
      y: lerp(from.y, GROUND, ease(k)),
    };
    // The camera leaves the rope and catches up with him as he flies.
    const follow = ease(k * 2);
    return {
      ...flying,
      focus: {
        x: lerp(bottom.x, flying.x, follow),
        y: lerp(bottom.y, chest(flying).y, follow),
      },
    };
  },

  // Questions fly at his head. Each hit is a duck.
  behavioral: ({ t, zone, sinceHit }) => {
    const down =
      sinceHit < 60 ? sinceHit / 60 : 1 - ease((sinceHit - 170) / 150);
    return {
      pose: mix(seated(t / 1000), SEATED_DUCK, Math.max(0, down)),
      x: zone + 14,
      y: GROUND,
    };
  },

  // Tipping further off the plank until a hit pulls him upright again.
  culture: ({ p, t, zone, done, sinceHit, next }) => {
    const side = done % 2 ? -1 : 1;
    const drift = next ? Math.max(0, 1 - (next.at - t) / BEAT_MS) : 0;
    const recover = 1 - ease(sinceHit / 140);
    const x = plankWalk(p);
    return {
      pose: balance(side * (drift - recover * 0.5)),
      x: zone + x,
      y: LOG_Y + plankDrop(x, x),
    };
  },
};

/** Hurdles stand where he is at the top of the jump their note sets off. */
const HURDLE_X = NOTES.map((note, i) =>
  note.hurdle ? figureAt(note.at, { hits: i, lastHitAt: -Infinity }).x : 0,
);

// ---- Baked props ------------------------------------------------------------
// Painters below use world y and zone-relative x; each canvas is stamped at
// (zone x + left, top).

type Baked = { canvas: HTMLCanvasElement; left: number; top: number };

function bakeAt(
  left: number,
  top: number,
  right: number,
  bottom: number,
  paint: (ctx: Ctx) => void,
): Baked {
  const canvas = bake(right - left, bottom - top, (ctx) => {
    ctx.translate(-left, -top);
    paint(ctx);
  });
  return { canvas, left, top };
}

const stamp = (ctx: Ctx, { canvas, left, top }: Baked, x: number) =>
  ctx.drawImage(canvas, Math.round(x) + left, top);

/** Rungs sit one reach apart, so a grab on the beat lands on one. */
const RUNG_GAP = 9;

const MONKEY_BARS = bakeAt(
  -1,
  BAR_Y - 3,
  ZONE_W.screening + 1,
  GROUND,
  (ctx) => {
    const w = ZONE_W.screening;
    // A ladder at each end.
    for (const x of [0, w - 8]) {
      for (let y = BAR_Y + 6; y < GROUND - 2; y += 5) {
        rect(ctx, C.shadow, x + 2, y + 1, 4, 1);
        rect(ctx, C.mid, x + 2, y, 4, 1);
      }
      bevel(ctx, x, BAR_Y, 2, GROUND - BAR_Y);
      bevel(ctx, x + 6, BAR_Y, 2, GROUND - BAR_Y);
      rect(ctx, C.mid, x - 1, GROUND - 1, 4, 1);
      rect(ctx, C.mid, x + 5, GROUND - 1, 4, 1);
    }
    // Knee braces from the inner uprights up under the rail.
    for (const k of [0, 1]) {
      line(
        ctx,
        C.shadow,
        k ? w - 9 : 8,
        BAR_Y + 10,
        k ? w - 17 : 16,
        BAR_Y + 2,
      );
      line(ctx, C.base, k ? w - 9 : 8, BAR_Y + 9, k ? w - 16 : 15, BAR_Y + 2);
    }
    // The rail, lit along the top, with the rung ends sticking up from it.
    rect(ctx, C.base, 0, BAR_Y - 1, w, 3);
    rect(ctx, C.light, 0, BAR_Y - 1, w, 1);
    rect(ctx, C.shadow, 0, BAR_Y + 1, w, 1);
    for (let x = 11; x < w - 8; x += RUNG_GAP) {
      rect(ctx, C.mid, x, BAR_Y - 2, 2, 2);
      rect(ctx, C.muted, x, BAR_Y - 2, 1, 1);
    }
  },
);

const WALL_TOP = GROUND - WALL.height - 8;
const WALL_W = 9;
const HOLD_COLORS = [C.tealDim, C.violetDim];

const CLIMB_WALL = bakeAt(
  WALL.x - 3,
  WALL_TOP - 2,
  WALL.x + WALL_W + 2,
  GROUND,
  (ctx) => {
    const x = WALL.x;
    rect(ctx, C.base, x, WALL_TOP, WALL_W, GROUND - WALL_TOP);
    // Staggered panels.
    for (let y = WALL_TOP + 4, row = 0; y < GROUND; y += 5, row++) {
      rect(ctx, C.shadow, x, y, WALL_W, 1);
      const joint = row % 2 ? 3 : 6;
      rect(ctx, C.shadow, x + joint, y - 4, 1, 4);
    }
    rect(ctx, C.mid, x, WALL_TOP, 1, GROUND - WALL_TOP);
    rect(ctx, C.shadow, x + WALL_W - 1, WALL_TOP, 1, GROUND - WALL_TOP);
    // A lip on top, overhanging both faces.
    bevel(ctx, x - 1, WALL_TOP - 2, WALL_W + 2, 3, C.mid);
    // Holds where his top hand and his low foot land on each whole step of
    // climb(): 18 above and 2 below his hips (see climb in poses.ts).
    const total = NOTE_COUNT[1];
    for (let k = 0; k <= total; k++) {
      const hips = GROUND - 10 - (k * WALL.height) / total;
      [hips - 18, hips + 2].forEach((y, i) => {
        const top = Math.round(y);
        if (top < WALL_TOP + 2 || top > GROUND - 3) return;
        rect(ctx, HOLD_COLORS[(k + i) % 2], x - 2, top, 2, 2);
        rect(ctx, C.ink, x - 2, top + 2, 2, 1);
      });
    }
  },
);

// The desk he types at: office chair, desk with a drawer, keyboard, monitor.
const DESK_TOP = GROUND - 12;
const SCREEN = { x: 29, y: GROUND - 24, w: 12, h: 8 };

const DESK = bakeAt(4, SCREEN.y - 1, 50, GROUND, (ctx) => {
  // Chair: back behind him, seat under his hips, one post on a wheeled base.
  bevel(ctx, 8, GROUND - 17, 3, 9, C.mid);
  rect(ctx, C.shadow, 9, GROUND - 8, 1, 2);
  bevel(ctx, 8, GROUND - 6, 10, 2, C.mid);
  rect(ctx, C.base, 12, GROUND - 4, 2, 2);
  rect(ctx, C.base, 9, GROUND - 2, 8, 1);
  rect(ctx, C.light, 9, GROUND - 1, 1, 1);
  rect(ctx, C.light, 16, GROUND - 1, 1, 1);
  // Desk: top, legs, a drawer under the far end.
  bevel(ctx, 20, DESK_TOP, 29, 2, C.mid);
  rect(ctx, C.shadow, 21, DESK_TOP + 2, 27, 1);
  bevel(ctx, 21, DESK_TOP + 2, 2, GROUND - DESK_TOP - 2);
  bevel(ctx, 46, DESK_TOP + 2, 2, GROUND - DESK_TOP - 2);
  bevel(ctx, 37, DESK_TOP + 2, 9, 6);
  rect(ctx, C.muted, 40, DESK_TOP + 4, 3, 1);
  // Keyboard, where his hands come down.
  rect(ctx, C.base, 22, DESK_TOP - 1, 8, 1);
  for (let k = 23; k < 30; k += 2) rect(ctx, C.light, k, DESK_TOP - 1, 1, 1);
  // Monitor on a stand.
  rect(ctx, C.base, 32, DESK_TOP - 1, 6, 1);
  rect(
    ctx,
    C.mid,
    34,
    SCREEN.y + SCREEN.h + 1,
    2,
    DESK_TOP - SCREEN.y - SCREEN.h - 2,
  );
  bevel(ctx, SCREEN.x - 1, SCREEN.y - 1, SCREEN.w + 2, SCREEN.h + 2, C.mid);
  rect(ctx, C.ink, SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
});

/** Fake code on the monitor: indent and length of each line. */
const CODE = [
  [0, 7],
  [1, 6],
  [2, 8],
  [2, 4],
  [1, 3],
  [1, 9],
  [2, 5],
  [0, 2],
  [0, 8],
  [1, 7],
  [2, 6],
  [1, 2],
];

/** One colour per row of the pit, down to the bottom of the view. */
const PIT_DEPTH = ["#0b1020", "#080c18", "#060911"].concat(
  Array(VIEW_H - GROUND - 3).fill("#04060c"),
);

// A tower crane, so the rope reads as a swing over a building site.
const TOWER = { x: 78, w: 5 };
const JIB_Y = ROPE.y - 5;

const CRANE = bakeAt(PIT[0], JIB_Y, 92, GROUND + PIT_DEPTH.length, (ctx) => {
  // The pit: darker the deeper it goes, lit on its far wall, spikes below.
  PIT_DEPTH.forEach((color, i) =>
    rect(ctx, color, PIT[0], GROUND + i, PIT[1] - PIT[0], 1),
  );
  rect(ctx, "#121a2c", PIT[1] - 1, GROUND, 1, PIT_DEPTH.length);
  rect(ctx, "#0e1424", PIT[0], GROUND, 1, 3);
  for (let x = PIT[0] + 3; x < PIT[1] - 5; x += 6) {
    rect(ctx, C.dangerDim, x + 2, VIEW_H - 3, 1, 1);
    rect(ctx, C.dangerDim, x + 1, VIEW_H - 2, 3, 1);
    rect(ctx, C.dangerDim, x, VIEW_H - 1, 5, 1);
    rect(ctx, "#a3445a", x + 2, VIEW_H - 3, 1, 1);
  }
  // Lattice tower past the pit: two legs, zigzag bracing, a footing.
  const { x: tx, w: tw } = TOWER;
  for (let y = JIB_Y + 5; y < GROUND - 1; y += tw - 1) {
    line(ctx, C.shadow, tx + 1, y, tx + tw - 2, y + tw - 2);
  }
  bevel(ctx, tx, JIB_Y, 1, GROUND - JIB_Y);
  rect(ctx, C.base, tx + tw - 1, JIB_Y, 1, GROUND - JIB_Y);
  rect(ctx, C.mid, tx - 2, GROUND - 1, tw + 4, 1);
  // The jib out over the pit and a short counter-jib with its weight: two
  // chords with a zigzag between them.
  const from = ROPE.x - 5;
  const to = 91;
  for (let x = from; x < to - 3; x += 4) {
    line(ctx, C.base, x, JIB_Y + 1, x + 2, JIB_Y + 3);
    line(ctx, C.base, x + 2, JIB_Y + 3, x + 4, JIB_Y + 1);
  }
  rect(ctx, C.light, from, JIB_Y, to - from, 1);
  rect(ctx, C.mid, from, JIB_Y + 4, to - from, 1);
  bevel(ctx, 85, JIB_Y + 5, 5, 4);
  // The trolley the rope hangs from.
  bevel(ctx, ROPE.x - 2, JIB_Y + 5, 5, 2, C.mid);
});

// The interview: his chair, a small table, the interviewer's chair.
const TABLE_TOP = GROUND - 12;

/** A plain chair: the back post doubles as the back leg. */
function chair(ctx: Ctx, seat: number, back: number, front: number) {
  bevel(ctx, back, GROUND - 17, 2, 17, C.mid);
  bevel(ctx, seat, GROUND - 6, 10, 2, C.mid);
  bevel(ctx, front, GROUND - 4, 2, 4);
}

const INTERVIEW = bakeAt(4, GROUND - 18, 68, GROUND, (ctx) => {
  chair(ctx, 8, 8, 16);
  chair(ctx, 56, 64, 56);
  bevel(ctx, 29, TABLE_TOP, 17, 2, C.mid);
  rect(ctx, C.shadow, 31, TABLE_TOP + 2, 13, 1);
  bevel(ctx, 36, TABLE_TOP + 2, 3, GROUND - TABLE_TOP - 3);
  bevel(ctx, 33, GROUND - 1, 9, 1);
  // A mug on his side, the interviewer's notes on the other.
  rect(ctx, C.light, 32, TABLE_TOP - 3, 3, 3);
  rect(ctx, C.mid, 34, TABLE_TOP - 3, 1, 3);
  rect(ctx, C.light, 35, TABLE_TOP - 2, 1, 1);
  rect(ctx, C.paper, 40, TABLE_TOP - 1, 5, 1);
  rect(ctx, C.muted, 41, TABLE_TOP - 2, 4, 1);
});

/** A question mark in 2px strokes with a dark outline, so it stands off the
 *  sky and the beat markers it flies past. */
const QUESTION = (() => {
  const glyph = [
    ".EEEE.", //
    "EE..EE",
    "....EE",
    "...EE.",
    "..EE..",
    "..EE..",
    "......",
    "..EE..",
    "..EE..",
  ];
  const on = (x: number, y: number) => glyph[y - 1]?.[x - 1] === "E";
  const rows = Array.from({ length: glyph.length + 2 }, (_, y) =>
    Array.from({ length: glyph[0].length + 2 }, (_, x) => {
      if (on(x, y)) return "E";
      const near = [-1, 0, 1].some((dx) =>
        [-1, 0, 1].some((dy) => on(x + dx, y + dy)),
      );
      return near ? "o" : ".";
    }).join(""),
  );
  return sprite(rows, { E: C.ember, o: C.ink });
})();

const FULCRUM = sprite(
  [
    "..lllllll..", //
    ".lmmmmmmmd.",
    "lmmmmmmmmmd",
    "lmmmmmmmmmd",
    "bbbbbbbbbbb",
  ],
  { l: C.light, m: C.base, d: C.shadow, b: C.mid },
);

/** Hurdle: a striped bar on two legs, feet pointing back at him. */
const HURDLE = sprite(
  [
    "EeEeEeE", //
    "eEeEeEe",
    ".L...L.",
    ".L...L.",
    ".L...L.",
    ".L...L.",
    ".L...L.",
    "BB..BB.",
  ],
  { E: C.ember, e: C.emberDim, L: C.light, B: C.mid },
);

const DIGITS = [
  ".#.##..#..#.###",
  "##...#.#.#..###",
  "##...#.#...###.",
  "#.##.####..#..#",
  "####..##...###.",
  ".###..####.####",
];

/** Stage flags, one per stage, two frames of flutter each. */
const FLAGS = DIGITS.map((digit) =>
  [0, 1].map((frame) =>
    bake(8, 17, (ctx) => {
      rect(ctx, C.muted, 0, 0, 1, 1);
      rect(ctx, C.light, 0, 1, 1, 16);
      rect(ctx, C.mid, 1, 2, 6, 7);
      rect(ctx, C.base, 1, 8, 6, 1);
      // The free edge lifts on one frame and droops on the other.
      rect(ctx, C.mid, 7, 2 + frame, 1, 6);
      [...digit].forEach((on, i) => {
        if (on === "#")
          rect(ctx, C.paper, 2 + (i % 3), 3 + Math.floor(i / 3), 1, 1);
      });
    }),
  ),
);

const DOOR_W = 16;
const DOOR_H = 26;
const DOOR_X = END_X + 22;

/** The offer: a door at the end, shut or open. */
const DOORS = [false, true].map((open) =>
  bake(DOOR_W, DOOR_H, (ctx) => {
    if (open) {
      // Light pours out of the doorway; the door itself is swung in.
      ["#103a36", "#155048", "#1b6659"].forEach((color, i) =>
        rect(ctx, color, 2 + i * 4, 2, DOOR_W - 4 - i * 4, DOOR_H - 2),
      );
      bevel(ctx, 2, 2, 3, DOOR_H - 2);
    } else {
      bevel(ctx, 2, 2, DOOR_W - 4, DOOR_H - 2);
      rect(ctx, C.shadow, 4, 4, DOOR_W - 8, 8);
      rect(ctx, C.shadow, 4, 15, DOOR_W - 8, 8);
      rect(ctx, C.base, 5, 5, DOOR_W - 10, 6);
      rect(ctx, C.base, 5, 16, DOOR_W - 10, 6);
      rect(ctx, C.muted, DOOR_W - 5, 13, 1, 2);
    }
    bevel(ctx, 0, 0, 2, DOOR_H, C.mid);
    bevel(ctx, DOOR_W - 2, 0, 2, DOOR_H, C.mid);
    bevel(ctx, 0, 0, DOOR_W, 2, C.mid);
  }),
);

// ---- Props that move -------------------------------------------------------

const PROPS: Record<
  StageId,
  (ctx: Ctx, x: number, t: number, view: CourseView) => void
> = {
  screening(ctx, x) {
    stamp(ctx, MONKEY_BARS, x);
  },
  dsa(ctx, x) {
    stamp(ctx, CLIMB_WALL, x);
  },
  takehome(ctx, x, t, { hits, lastHitAt }) {
    stamp(ctx, DESK, x);
    const done = Math.min(NOTE_COUNT[2], Math.max(0, hits - FIRST_NOTE[2]));
    const since = done ? t - lastHitAt : Infinity;
    // Each hit scrolls the code by a line and types the new one out.
    const sx = Math.round(x) + SCREEN.x + 1;
    for (let row = 0; row < 4; row++) {
      const [indent, length] = CODE[(done + row) % CODE.length];
      const last = row === 3;
      const shown = last ? Math.min(length, Math.floor(since / 25)) : length;
      const color =
        last && since < 160 ? C.teal : row % 2 ? C.muted : C.tealDim;
      rect(ctx, color, sx + indent, SCREEN.y + 1 + row * 2, shown, 1);
      if (last && mod(Math.floor(t / 400), 2)) {
        rect(ctx, C.muted, sx + indent + shown, SCREEN.y + 1 + row * 2, 1, 1);
      }
    }
    // The pile of finished pages grows with every hit.
    for (let i = 0; i < done; i++) {
      const y = DESK_TOP - 2 - i * 2;
      rect(ctx, C.muted, x + 42, y, 6, 1);
      rect(ctx, C.mid, x + 42, y + 1, 6, 1);
    }
  },
  design(ctx, x, t, { hits }) {
    stamp(ctx, CRANE, x);
    const p = (t - STAGE_STARTS[3]) / ROUND_MS;
    const done = Math.min(4, Math.max(0, hits - FIRST_NOTE[3]));
    // After he lets go, the rope keeps swinging and runs down. Before he
    // gets there it stirs a little.
    const fade =
      p > SWING_RELEASE ? Math.max(0, 1 - (p - SWING_RELEASE) * 2) : 1;
    const angle =
      p < 0 ? Math.sin(t / 600) * 0.04 : swingAngle(swingReach(done), p) * fade;
    // Two shades along its length read as twisted fibre. It runs a little
    // past his hands and ends in a knot.
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    for (let i = 0; i <= ROPE.length + 2; i++) {
      rect(
        ctx,
        i % 3 ? C.muted : C.light,
        x + ROPE.x + sin * i,
        ROPE.y + cos * i,
        1,
        1,
      );
    }
    rect(
      ctx,
      C.muted,
      x + ROPE.x + sin * (ROPE.length + 3) - 1,
      ROPE.y + cos * (ROPE.length + 3),
      2,
      2,
    );
  },
  behavioral(ctx, x, t) {
    stamp(ctx, INTERVIEW, x);
    drawMan(ctx, seated(t / 1000 + 1.5), x + 58, GROUND, GREY, -1);
    // One question per note, timed to reach his head as the note comes due,
    // with a short trail of dimmer dots behind it.
    for (const note of NOTES) {
      if (note.stage !== 4 || note.hurdle) continue;
      const away = note.at - t;
      if (away > 600 || away < -220) continue;
      const qx = Math.round(x + 16 + away * 0.07);
      ctx.drawImage(QUESTION, qx, GROUND - 30);
      rect(ctx, C.emberDim, qx + 9, GROUND - 25, 3, 1);
      rect(ctx, C.emberDim, qx + 14, GROUND - 25, 1, 1);
    }
  },
  culture(ctx, x, t, view) {
    // Where he is, frozen if he has been knocked off.
    const p = (Math.min(view.downAt ?? t, t) - STAGE_STARTS[5]) / ROUND_MS;
    const manX = plankWalk(Math.max(0, Math.min(1, p)));
    const left = Math.round(x);
    ctx.drawImage(FULCRUM, left + PLANK.pivot - 5, GROUND - 5);
    // The plank in runs of equal height, three shades deep.
    let from = PLANK.from;
    for (let px = PLANK.from; px <= PLANK.to; px++) {
      const y = LOG_Y + plankDrop(from, manX);
      if (px < PLANK.to && LOG_Y + plankDrop(px + 1, manX) === y) continue;
      const w = px + 1 - from;
      rect(ctx, C.light, left + from, y, w, 1);
      rect(ctx, C.mid, left + from, y + 1, w, 1);
      rect(ctx, C.shadow, left + from, y + 2, w, 1);
      from = px + 1;
    }
  },
};

// ---- The course -------------------------------------------------------------

/** Pixels per millisecond: notes enter about three beats ahead. */
const NOTE_SPEED = 0.085;
/** Half-size of the target diamond. Notes are one smaller, so a note that
 *  arrives on time sits inside the target. */
const TARGET_R = 4;

export type CourseView = Progress & {
  /** Milliseconds into the run. */
  t: number;
  /** Run time and grade of the latest hit, for the flash. */
  lastGrade: number;
  /** Run time at which he was knocked down, or null. */
  downAt: number | null;
  /** True once the run ended in an offer. */
  offer: boolean;
};

function drawEnd(ctx: Ctx, t: number, view: CourseView) {
  const top = GROUND - DOOR_H;
  ctx.drawImage(DOORS[view.offer ? 1 : 0], Math.round(DOOR_X), top);
  // A lamp over the door: red for a rejection at the gate, teal for an offer.
  const lamp = view.offer ? C.teal : view.downAt !== null ? C.danger : C.base;
  rect(ctx, lamp, DOOR_X + DOOR_W / 2 - 1, top - 2, 2, 1);
  if (!view.offer) return;
  rect(ctx, "#155048", DOOR_X - 6, GROUND, DOOR_W + 12, 1);
  // Confetti, each bit on its own fall loop.
  const colors = [C.teal, "#7c6cf6", C.paper];
  for (let i = 0; i < 18; i++) {
    const speed = 0.012 + hash(i) * 0.012;
    const y = 8 + mod(t * speed + hash(i + 40) * 58, 58);
    const drift = Math.sin(t / 300 + i) * 2;
    const cx = DOOR_X - 34 + hash(i + 80) * 56 + drift;
    rect(ctx, colors[i % 3], cx, y, 1, i % 2 ? 1 : 2);
  }
}

/** The camera keeps him on the beat target, so the thing to watch and the
 *  thing to hit are in one place: the world moves, he does not. Sideways it
 *  follows the point he is anchored at. Up and down it only follows once his
 *  chest is more than CAMERA_SLACK from the target, and then smoothly: the
 *  bob of a stride must not move the whole picture, a climb up the wall
 *  must. It never looks below the ground line. */
const CAMERA_SLACK = 8;
const CAMERA_LAG = [0, 40, 80, 120];
export function cameraAt(t: number, progress: Progress): Point {
  const now = figureAt(t, progress);
  let y = 0;
  for (const ago of CAMERA_LAG) {
    const figure = figureAt(t - ago, progress);
    y += figure.focus?.y ?? chest(figure).y;
  }
  const above = HIT_Y - y / CAMERA_LAG.length;
  return {
    x: (now.focus?.x ?? now.x) - HIT_X,
    y: -Math.max(0, above - CAMERA_SLACK),
  };
}

export function drawCourse(ctx: Ctx, view: CourseView) {
  const { t, lastHitAt, downAt } = view;
  const sinceHit = t - lastHitAt;
  const alive = downAt === null;
  const at = Math.min(downAt ?? t, COURSE_END);
  const base = figureAt(at, view);
  const camera = cameraAt(at, view);
  const cameraX = camera.x;

  const drop = Math.round(-camera.y);
  drawSky(ctx, cameraX, t / 1000, view.lastGrade === 2 && sinceHit < 70, drop);
  ctx.save();
  ctx.translate(Math.round(-camera.x), drop);

  const pitFrom = ZONE_X[3] + PIT[0];
  const pitTo = ZONE_X[3] + PIT[1];
  drawGround(ctx, cameraX - 10, pitFrom);
  drawGround(ctx, pitTo, cameraX + VIEW_W + 10);
  // A numbered flag where each stage begins.
  const flutter = mod(Math.floor(t / 280), 2);
  ZONE_X.forEach((zone, i) =>
    ctx.drawImage(FLAGS[i][flutter], Math.round(zone) - 8, GROUND - 17),
  );
  STAGES.forEach((stage, i) => PROPS[stage.id](ctx, ZONE_X[i], t, view));
  drawEnd(ctx, t, view);
  NOTES.forEach((note, i) => {
    if (note.hurdle)
      ctx.drawImage(HURDLE, Math.round(HURDLE_X[i]) + 2, GROUND - 8);
  });

  if (alive) {
    // The offer is decided as he reaches the end, and the dance starts there.
    const pose = view.offer
      ? offerDance((t - COURSE_END) / DANCE_BEAT_MS)
      : base.pose;
    drawMan(ctx, pose, base.x, view.offer ? GROUND : base.y);
  } else {
    // Knocked down where he stood. From up on the bars or the wall he also
    // has the rest of the way to fall.
    const since = t - downAt;
    const y = Math.min(GROUND, base.y + since * since * 0.0004);
    const overPit = base.x > pitFrom - 4 && base.x < pitTo + 4;
    drawMan(ctx, knockedBack(since / 700), overPit ? pitFrom - 4 : base.x, y);
  }
  ctx.restore();

  if (alive) drawBeat(ctx, view);
}

/** A diamond outline, |dx| + |dy| = r, centred on a pixel. */
function diamond(ctx: Ctx, color: string, cx: number, cy: number, r: number) {
  ctx.fillStyle = color;
  for (let dx = -r; dx <= r; dx++) {
    const dy = r - Math.abs(dx);
    ctx.fillRect(cx + dx, cy - dy, 1, 1);
    ctx.fillRect(cx + dx, cy + dy, 1, 1);
  }
}

/** Beat markers over the scene: a target on his chest, notes sliding in
 *  along one row to land on it exactly when they are due, a ring closing in
 *  for the next one, and a burst on every hit. Thin outlines, so the man and
 *  the props show through. */
function drawBeat(ctx: Ctx, { t, hits, lastHitAt, lastGrade }: CourseView) {
  const next = NOTES[hits];
  if (next) {
    // The target lights up while the next note's hit window is open. Teal,
    // not white, or it would vanish into the man.
    const open = Math.abs(t - next.at) <= next.half;
    diamond(ctx, open ? C.teal : C.light, HIT_X, HIT_Y, TARGET_R);
    const away = next.at - t;
    if (away > 0 && away < BEAT_MS) {
      const r = TARGET_R + Math.round((away / BEAT_MS) * 10);
      diamond(ctx, next.hurdle ? C.emberDim : C.mid, HIT_X, HIT_Y, r);
    }
  }
  for (let i = hits; i < NOTES.length; i++) {
    const x = Math.round(HIT_X + (NOTES[i].at - t) * NOTE_SPEED);
    if (x > VIEW_W + TARGET_R) break;
    const color = NOTES[i].hurdle ? C.ember : i === hits ? C.white : C.paper;
    diamond(ctx, color, x, HIT_Y, TARGET_R - 1);
    rect(ctx, color, x, HIT_Y, 1, 1);
  }
  const since = t - lastHitAt;
  if (since >= 0 && since < 180) {
    // Bigger for a better hit; a perfect one throws two, in ember.
    const k = since / 180;
    const reach = 5 + lastGrade * 5;
    const color = lastGrade === 2 ? C.ember : C.white;
    diamond(ctx, color, HIT_X, HIT_Y, TARGET_R + Math.round(k * reach));
    if (lastGrade === 2) {
      diamond(ctx, color, HIT_X, HIT_Y, TARGET_R + Math.round(k * reach * 0.5));
    }
  }
}

// ---- The two easy scenes: flat steps, one per tap ---------------------------

/** How many of the picture's pixels the screen shows, from the left edge.
 *  main.ts keeps it up to date; the flat scenes centre themselves in it. */
let shownWidth = 160;
export function setShownWidth(width: number) {
  shownWidth = Math.min(VIEW_W, width);
}

export const stepX = (index: number, count: number) =>
  (shownWidth / (count + 1)) * (index + 1);

export function drawSteps(
  ctx: Ctx,
  count: number,
  reached: number,
  x: number,
  walking: boolean,
  /** Beats into the dance (poses.ts), or null before he has earned it. */
  dance: number | null,
  seconds: number,
) {
  drawSky(ctx, 0, seconds, false);
  drawGround(ctx, 0, VIEW_W);
  for (let i = 0; i < count; i++) {
    const left = stepX(i, count) - 26;
    const lit = i <= reached;
    bevel(ctx, left, GROUND, 52, 5, lit ? C.mid : C.shadow);
    if (lit) rect(ctx, C.tealDim, left + 1, GROUND, 50, 1);
  }
  const pose = walking
    ? walk(seconds)
    : dance === null
      ? idle(seconds)
      : hired(dance);
  drawMan(ctx, pose, x, GROUND);
}
