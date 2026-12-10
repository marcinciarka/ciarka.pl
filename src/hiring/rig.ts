// The pixel man. There are no image files: he is a head, a torso and four
// two-segment limbs, drawn as small squares on a low-resolution canvas. A pose
// is a handful of numbers, so new moves are cheap and any two can be blended.

/** Two angles in radians. The first is measured from "straight down", growing
 *  toward the front (the right). The second is the elbow or knee, relative to
 *  the first, so a negative knee folds the shin backwards. */
export type Limb = [number, number];

export type Pose = {
  /** Hips, relative to the point the man is anchored at (his feet when
   *  standing, his hands when hanging). Standing hips are 10 above the feet. */
  x: number;
  y: number;
  /** Turns the whole body. Positive tips him forward. */
  spin: number;
  /** Tips the torso only. */
  lean: number;
  armNear: Limb;
  armFar: Limb;
  legNear: Limb;
  legFar: Limb;
  /** Head nod, in pixels. */
  look: number;
};

export const STAND: Pose = {
  x: 0,
  y: -10,
  spin: 0,
  lean: 0,
  armNear: [0.35, 0.2],
  armFar: [-0.35, 0.2],
  legNear: [0.05, 0],
  legFar: [-0.05, 0],
  look: 0,
};

export const pose = (changes: Partial<Pose>): Pose => ({
  ...STAND,
  ...changes,
});

export const TORSO = 9;
/** Hands above the hips with both arms straight up: what a bar or rope needs. */
export const HANG = TORSO + 10;

const blend = (a: number, b: number, k: number) => a + (b - a) * k;

export function mix(from: Pose, to: Pose, k: number): Pose {
  const limb = (a: Limb, b: Limb): Limb => [
    blend(a[0], b[0], k),
    blend(a[1], b[1], k),
  ];
  return {
    x: blend(from.x, to.x, k),
    y: blend(from.y, to.y, k),
    spin: blend(from.spin, to.spin, k),
    lean: blend(from.lean, to.lean, k),
    look: blend(from.look, to.look, k),
    armNear: limb(from.armNear, to.armNear),
    armFar: limb(from.armFar, to.armFar),
    legNear: limb(from.legNear, to.legNear),
    legFar: limb(from.legFar, to.legFar),
  };
}

export const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};

/** Angles for a limb whose end has to land on a point: a hand on a hold, a
 *  foot on a wall. `bend` (1 or -1) picks the side the joint sticks out on. */
export function reach(dx: number, dy: number, bend: number): Limb {
  const distance = Math.min(9.9, Math.hypot(dx, dy));
  const aim = Math.atan2(dx, dy);
  const fold = Math.acos(distance / 10) * bend;
  return [aim + fold, -2 * fold];
}

export type Ink = { near: string; far: string };
/** The far arm and leg are a step dimmer. With one colour for everything it
 *  is the only thing that tells the two sides apart. */
export const WHITE: Ink = { near: "#e9eef7", far: "#8f9bb3" };
export const GREY: Ink = { near: "#7f8da6", far: "#56637f" };

type Ctx = CanvasRenderingContext2D;

function stroke(ctx: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const p = steps ? i / steps : 0;
    ctx.fillRect(
      Math.round(x0 + (x1 - x0) * p) - 1,
      Math.round(y0 + (y1 - y0) * p) - 1,
      2,
      2,
    );
  }
}

function limb(ctx: Ctx, x: number, y: number, [a1, a2]: Limb, turn: number) {
  const kx = x + Math.sin(a1 - turn) * 5;
  const ky = y + Math.cos(a1 - turn) * 5;
  stroke(ctx, x, y, kx, ky);
  stroke(
    ctx,
    kx,
    ky,
    kx + Math.sin(a1 + a2 - turn) * 5,
    ky + Math.cos(a1 + a2 - turn) * 5,
  );
}

/** Draws the man anchored at x, y. `facing` -1 mirrors him. */
export function drawMan(
  ctx: Ctx,
  p: Pose,
  x: number,
  y: number,
  ink: Ink = WHITE,
  facing: 1 | -1 = 1,
) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(facing, 1);
  const up = p.spin + p.lean;
  const sx = p.x + Math.sin(up) * TORSO;
  const sy = p.y - Math.cos(up) * TORSO;

  ctx.fillStyle = ink.far;
  limb(ctx, sx, sy, p.armFar, up);
  limb(ctx, p.x, p.y, p.legFar, p.spin);
  ctx.fillStyle = ink.near;
  stroke(ctx, p.x, p.y, sx, sy);
  limb(ctx, p.x, p.y, p.legNear, p.spin);
  limb(ctx, sx, sy, p.armNear, up);
  // The head goes on last, so a raised arm shows above it and not across it.
  ctx.fillRect(
    Math.round(sx + Math.sin(up) * 4) - 2,
    Math.round(sy - Math.cos(up) * 4) - 3 + Math.round(p.look),
    5,
    5,
  );
  ctx.restore();
}
