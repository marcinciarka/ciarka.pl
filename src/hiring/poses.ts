// Every move the pixel man can make. Each one is a small function that returns
// a pose; most take a time in seconds and loop, a few take a progress or an
// angle so the game can drive them. scratch/pixel-demo.html shows them all.

import {
  HANG,
  STAND,
  TORSO,
  ease,
  mix,
  pose,
  reach,
  type Limb,
  type Pose,
} from "./rig";
import { CALM, danceBar } from "./song";

const s = Math.sin;
const UP = Math.PI;

export const idle = (t: number) => pose({ y: -10 + (s(t * 3) > 0.9 ? 1 : 0) });

export function walk(t: number): Pose {
  const a = s(t * 8);
  return pose({
    legNear: [a * 0.6, -Math.max(0, -a) * 0.8],
    legFar: [-a * 0.6, -Math.max(0, a) * 0.8],
    armNear: [-a * 0.5, 0.3],
    armFar: [a * 0.5, 0.3],
  });
}

export function run(t: number): Pose {
  const a = s(t * 16);
  return pose({
    y: -10 - Math.abs(a) * 2,
    lean: 0.3,
    legNear: [a * 1.1, -0.4 - Math.max(0, -a) * 1.4],
    legFar: [-a * 1.1, -0.4 - Math.max(0, a) * 1.4],
    armNear: [-a * 1.2 + 0.3, 1.4],
    armFar: [a * 1.2 + 0.3, 1.4],
  });
}

const CROUCH = pose({
  y: -6,
  lean: 0.35,
  legNear: [1.0, -2.0],
  legFar: [0.9, -1.9],
  armNear: [-0.6, 0.2],
  armFar: [-0.8, 0.2],
});
const TUCK = pose({
  lean: 0.1,
  legNear: [0.9, -1.5],
  legFar: [0.5, -1.3],
  armNear: [2.4, 0.2],
  armFar: [-2.4, -0.2],
});

/** One whole jump on the spot, p from 0 to 1: crouch, push off, tuck at the
 *  top, open up for the ground, absorb the landing. */
export function jump(p: number, height = 11): Pose {
  if (p < 0.2) return mix(STAND, CROUCH, ease(p / 0.2));
  if (p > 0.85) return mix(CROUCH, STAND, ease((p - 0.85) / 0.15));
  return leap((p - 0.2) / 0.65, height, CROUCH);
}

/** Only the airborne part, p from 0 to 1. `from` is the pose he takes off in
 *  and lands in: the crouch for a standing jump, a stride for a running one. */
export function leap(p: number, height: number, from: Pose): Pose {
  const open = ease(Math.min(1, p * 4, (1 - p) * 4));
  const air = mix(from, TUCK, open);
  return { ...air, y: air.y - 4 * p * (1 - p) * height };
}

/** Hanging from a bar, anchored at the hands. Each whole step of `phase`
 *  swaps which hand is in front, so driving it with a hit count gives a
 *  hand-over-hand walk along the bars. */
export function bars(phase: number): Pose {
  const a = Math.cos(phase * Math.PI);
  return pose({
    y: HANG - 1,
    spin: -a * 0.06,
    armNear: [UP - 0.15 - a * 0.45, 0],
    armFar: [UP - 0.15 + a * 0.45, 0],
    legNear: [-0.15 + a * 0.1, -0.1],
    legFar: [-0.25 - a * 0.1, -0.1],
  });
}

/** How far in front of the hips the wall has to be for `climb`. */
export const CLIMB_REACH = 7;

/** Climbing a wall that stands CLIMB_REACH in front of the hips. Hands and
 *  feet stay on it: one hand and one foot go up while the others hold, and
 *  each whole step of `phase` swaps them. */
export function climb(phase: number): Pose {
  const a = Math.cos(phase * Math.PI);
  const lean = 0.05;
  const shoulderX = Math.sin(lean) * 9;
  const arm = (dy: number): Limb => {
    const [a1, a2] = reach(CLIMB_REACH - shoulderX, -6 + dy, -1);
    return [a1 + lean, a2];
  };
  return pose({
    y: -15 - Math.abs(s(phase * Math.PI)),
    lean,
    armNear: arm(-a * 3),
    armFar: arm(a * 3),
    legNear: reach(CLIMB_REACH, 6 + a * 3, 1),
    legFar: reach(CLIMB_REACH, 6 - a * 3, 1),
  });
}

const SEAT = {
  y: -6,
  legNear: [1.5, -1.5] as Limb,
  legFar: [1.4, -1.4] as Limb,
};

/** Sitting and typing. `burst` from 0 to 1 is how hard he is hammering. */
export function typing(t: number, burst = 0.3): Pose {
  const key = (offset: number) => (s(t * 34 + offset) > 0 ? 0.25 * burst : 0);
  return pose({
    ...SEAT,
    lean: 0.15 + burst * 0.12,
    armNear: [1.15, 0.7 + key(0)],
    armFar: [1.25, 0.7 + key(2)],
    look: burst > 0.6 ? 1 : 0,
  });
}

/** Sitting in the interview, sometimes gesturing. */
export function seated(t: number): Pose {
  const talking = t % 3 < 1.5;
  return pose({
    ...SEAT,
    armNear: talking ? [1.3, 1.2 + s(t * 9) * 0.4] : [0.9, 0.6],
    armFar: [0.9, 0.6],
    look: talking ? 0 : s(t * 6) > 0 ? 1 : 0,
  });
}

/** Folded down over his knees, to let a question pass over his head. */
/** Flinching from a question: tipped back in the chair, forearms up over
 *  his head. Bowing forward read as begging for the job. */
export const SEATED_DUCK = pose({
  ...SEAT,
  lean: -0.45,
  armNear: [2.4, 1.1],
  armFar: [2.2, 1.3],
});

/** Hanging from a rope that is `angle` off vertical, anchored at the hands.
 *  The body lines up with the rope and the legs kick ahead of the swing. */
export function swing(angle: number): Pose {
  return pose({
    x: s(angle) * HANG,
    y: Math.cos(angle) * HANG,
    spin: -angle,
    armNear: [UP, 0],
    armFar: [UP, 0],
    legNear: [0.8 + angle * 0.6, -0.5],
    legFar: [0.5 + angle * 0.6, -0.7],
  });
}

/** Standing on something narrow. `tilt` from -1 to 1 is how far he is off. */
export function balance(tilt: number): Pose {
  return pose({
    lean: tilt * 0.4,
    armNear: [1.5 - tilt * 0.3, 0],
    armFar: [-1.5 - tilt * 0.3, 0],
    legNear: [0.2 - tilt * 0.2, 0],
    legFar: [-0.2 - tilt * 0.2, 0],
  });
}

export const duck = pose({
  y: -5,
  lean: 0.9,
  legNear: [1.3, -2.3],
  legFar: [1.1, -2.2],
  armNear: [1.3, 1.2],
  armFar: [1.1, 1.2],
});

export function pushRock(t: number): Pose {
  const a = s(t * 8);
  return pose({
    lean: 0.6,
    armNear: [1.9, 0.2],
    armFar: [2.1, 0.1],
    legNear: [a * 0.7 - 0.3, -Math.max(0, -a)],
    legFar: [-a * 0.7 - 0.3, -Math.max(0, a)],
  });
}

/** Bent low behind something small, legs driving. */
export function pushBox(t: number): Pose {
  const a = s(t * 10);
  return pose({
    y: -7,
    lean: 1.0,
    armNear: [1.5, 0.4],
    armFar: [1.7, 0.3],
    legNear: [a * 0.8 - 0.1, -0.5 - Math.max(0, -a) * 1.2],
    legFar: [-a * 0.8 - 0.1, -0.5 - Math.max(0, a) * 1.2],
  });
}

const FLUNG = pose({
  spin: -0.9,
  armNear: [2.2, 0.3],
  armFar: [-2.4, 0.3],
  legNear: [1.0, -0.3],
  legFar: [0.3, -0.6],
});
const FLAT = pose({
  y: -1,
  spin: -Math.PI / 2,
  // Lying on his back, "forward" is up, so nothing here may go negative or
  // it would poke through the floor.
  armNear: [1.2, 0.2],
  armFar: [0.5, 0.2],
  legNear: [0.25, 0],
  legFar: [0.02, 0],
});

/** Knocked off his feet, p from 0 to 1: thrown up and back, lands flat on his
 *  back, bounces once and stays down. */
export function knockedBack(p: number): Pose {
  if (p < 0.55) {
    const k = p / 0.55;
    const air = mix(mix(STAND, FLUNG, ease(k * 2)), FLAT, ease(k * 2 - 1));
    return { ...air, x: -k * 11, y: air.y - 4 * k * (1 - k) * 12 };
  }
  const k = Math.min(1, (p - 0.55) / 0.3);
  return { ...FLAT, x: -11 - k * 2, y: FLAT.y - 4 * k * (1 - k) * 3 };
}

export const rejected = (t: number) =>
  pose({
    lean: 0.45,
    look: 2,
    armNear: [0.45, 0],
    armFar: [0.45, 0],
    y: -10 + (s(t * 2) > 0.8 ? 1 : 0),
  });

// ---- The dance --------------------------------------------------------------

export const DANCE_BEAT_MS = 2 * CALM.stepMs;

// Eight counts per phrase. The hips rock over the supporting foot while the
// free foot traces a path relative to the stage. Solve the knees last so the
// supporting foot stays planted even through a deep dip.
type Step = (side: number, swing: number, lift: number) => [number, number];
const tap: Step = (side, _, lift) => [side * (3 + 3 * lift), 2 * lift];
const skate: Step = (side, swing, lift) => [
  side * (2 - 5 * swing * lift),
  4 * lift,
];
const strut: Step = (side, _, lift) => [3 * side + 4 * lift, 7 * lift];
const flick: Step = (side, _, lift) => [3 * side - 6 * lift, 6 * lift];
const cross: Step = (side, _, lift) => [side * (3 - 8 * lift), 4 * lift];
const kick: Step = (side, _, lift) => [3 * side + 8 * lift, 10 * lift];
const squat: Step = (side, _, lift) => [3 * side + 7 * lift, 4 * lift];
const planted: Step = (side) => [4 * side, 0];

type Gesture = (sway: number, wave: number, pulse: number) => [Limb, Limb];
const point: Gesture = (a) => [
  [1.65 + 1.15 * a, 0.9 * (1 - a)],
  [-1.65 + 1.15 * a, -0.9 * (1 + a)],
];
const ripple: Gesture = (a, w) => [
  [1.55 + a, 1.2 * w],
  [-1.55 + w, -1.2 * a],
];
const pump: Gesture = (a, w) => [
  [0.2 - 1.3 * a, 1.4 + 0.6 * w],
  [0.2 + 1.3 * a, 1.4 - 0.6 * w],
];
const lasso: Gesture = (a, w) => [
  [2.4 + 0.8 * a, 1.25 * w],
  [-0.95, 2.1],
];
const row: Gesture = (a, w) => [
  [0.7 + 1.1 * a, 1.1 + w],
  [0.7 + 1.1 * w, 1.1 - a],
];
const wings: Gesture = (a, _, p) => [
  [1.6 + a + p * 0.4, -0.75 * p],
  [-1.6 - a - p * 0.4, 0.75 * p],
];
const vogue: Gesture = (a, w) => [
  [1.55 + w, 1.65 + a],
  [-1.55 + a, 1.65 - w],
];
const push: Gesture = (a, _, p) => [
  [1.5 + 0.8 * a - p, 1.8 * p],
  [1.5 - 0.8 * a - p, 1.8 * p],
];

type Move = (b: number) => Pose;

function groove(step: Step, gesture: Gesture, period = 4): Move {
  return (b) => {
    const phase = (2 * UP * b) / period;
    const sway = s(phase);
    const wave = Math.cos(phase);
    const pulse = Math.cos(2 * UP * b) * 0.5 + 0.5;
    const stride = step === skate || step === kick || step === squat ? 2 : 1;
    const weight = s((UP * b) / stride);

    const x = -1.8 * weight;
    const height = 8.4 - 1.6 * pulse - (step === squat ? 2.3 : 0);
    const foot = (side: number): Limb => {
      const lift = Math.max(0, side * weight) ** 2;
      const [at, up] = step(side, Math.cos((UP * b) / stride), lift);
      return reach(at - x, height - up, 1);
    };
    const [armNear, armFar] = gesture(sway, wave, pulse);
    return pose({
      x,
      y: -height,
      lean: 0.32 * s(phase - 0.7) + 0.13 * weight,
      look: pulse,
      legNear: foot(1),
      legFar: foot(-1),
      armNear,
      armFar,
    });
  };
}

// Four slow weight transfers. The toe stays in place as the other foot
// slides past it. Only the next move takes him back across the stage.
function moonwalk(b: number): Pose {
  const phase = (UP * Math.min(b, 8)) / 2;
  const foot = (side: number) =>
    reach(
      side * 4 * Math.cos(phase),
      8.8 - 3 * Math.max(0, side * s(phase)) ** 2,
      1,
    );
  return pose({
    y: -8.8,
    lean: 0.17 + 0.06 * s(phase),
    look: 1,
    legNear: foot(1),
    legFar: foot(-1),
    armNear: [1.8, 1.9],
    armFar: [-0.9 + 0.55 * Math.cos(phase), -0.3],
  });
}

// Drive the wave from the heels through the hips to the shoulders. The
// elbows fold under the chest on the way down and push it back up.
function worm(b: number): Pose {
  const phase = UP * b;
  const height = 4 + 2.7 * s(phase);
  const chest = 5.7 + 2.6 * s(phase - 1.7);
  const lean = Math.acos((chest - height) / 9);
  const hand = (dx: number): Limb => {
    const [a, elbow] = reach(dx, chest, -1);
    return [lean + a, elbow];
  };
  return grounded(
    pose({
      lean,
      y: -height,
      armNear: hand(2),
      armFar: hand(-2),
      legNear: [-1.25 + 0.38 * s(phase + 1), -0.9 - 0.8 * s(phase + 2)],
      legFar: [-1.35 + 0.38 * s(phase + 0.65), -0.8 - 0.8 * s(phase + 1.65)],
    }),
  );
}

// Kick through from a crab bridge, alternating a straight sweep with a tuck.
function crab(b: number): Pose {
  const beat = s(UP * b);
  const height = 4.5 + 1.5 * beat ** 2;
  const lean = -1.24 + 0.11 * beat;
  const chest = height + 9 * Math.cos(lean);
  const hand = (dx: number): Limb => {
    const [a, elbow] = reach(dx, chest, 1);
    return [lean + a, elbow];
  };
  const leg = (side: number): Limb => {
    const lift = Math.max(0, side * beat) ** 2;
    return reach(5 + 4 * lift, height - (10 + 3 * s((UP * b) / 2)) * lift, 1);
  };
  return pose({
    lean,
    y: -height,
    armNear: hand(-3),
    armFar: hand(3),
    legNear: leg(1),
    legFar: leg(-1),
  });
}

// Rock from shoulder to shoulder. Scissoring legs open wide, then fold in
// as they pass each other, keeping the head clear of the ground.
function windmill(b: number): Pose {
  const phase = UP * b;
  const lean = -1.95 + 0.32 * Math.cos(phase);
  const sweep = 1.42 * s(phase);
  return grounded(
    pose({
      x: -9 * s(lean),
      y: 13 * Math.cos(lean) - 3,
      lean,
      armNear: [lean + 1.7 + 0.5 * s(phase), 0.8],
      armFar: [lean - 1.7 + 0.5 * s(phase), -0.8],
      legNear: [UP + sweep, -0.7 * (1 + Math.cos(phase))],
      legFar: [UP - sweep, -0.7 * (1 - Math.cos(phase))],
    }),
  );
}

// Spring up on one hand, bounce on it three times and fold back down.
function handHops(b: number): Pose {
  if (b >= 8) return CROUCH;
  const hold = ease(Math.min(b, 8 - b) / 1.5);
  const split = s((UP * b) / 2);
  const hop = s((UP * b) / 2) ** 2;
  const freeze = pose({
    y: -HANG - 5 * hop,
    spin: UP,
    armNear: [UP, 0],
    armFar: [-1.6 - 0.6 * split, -0.5],
    legNear: [1.2 * split, -0.4],
    legFar: [-1.2 * split, -1.2 * (1 - hop)],
  });
  return grounded(mix(CROUCH, freeze, hold));
}

// Two cartwheels, landing in a crouch between turns. At mid-turn the hands
// carry the weight and the feet split overhead.
function cartwheel(b: number): Pose {
  if (b >= 8) return CROUCH;
  const t = (b % 4) / 4;
  const open = ease(3 * Math.min(t, 1 - t));
  const split = mix(
    CROUCH,
    pose({
      armNear: [UP - 0.42, 0],
      armFar: [-UP + 0.42, 0],
      legNear: [1.1, 0],
      legFar: [-1.1, 0],
    }),
    open,
  );
  return grounded({ ...split, y: 0, spin: 2 * UP * ease(t) });
}

// Roll down through the spine, sweep both hands low and rise on the toes.
function bodyRoll(b: number): Pose {
  const phase = (UP * b) / 2;
  const roll = s(phase);
  const dip = (1 - Math.cos(phase)) / 2;
  const height = 9 - 4.3 * dip;
  const x = -3 * roll;
  return pose({
    x,
    y: -height,
    lean: 0.68 * s(phase - 0.8) + 0.24 * dip,
    legNear: reach(3 - x, height, 1),
    legFar: reach(-3 - x, height, 1),
    armNear: [1.45 + 1.35 * Math.cos(phase - 0.5), 0.6 * roll],
    armFar: [-1.45 - 1.35 * Math.cos(phase + 0.5), 0.6 * roll],
  });
}

function headstand(b: number, direction = 1): Pose {
  if (b >= 8) return CROUCH;
  const enter = ease(b / 1.6);
  const exit = ease((b - 6.4) / 1.6);
  const hold = enter - exit;
  const split = s((UP * b) / 2);
  const scissor = s(UP * b);
  const inverted = pose({
    y: -16,
    armNear: [UP + 1.2, -1.2],
    armFar: [UP - 1.2, 1.2],
    legNear: [1.2 * split, -0.65 + 0.65 * scissor],
    legFar: [-1.2 * split, -0.65 - 0.65 * scissor],
  });
  const turn = mix(CROUCH, inverted, hold);
  return {
    ...turn,
    spin: direction * UP * (enter + exit),
    y: turn.y - 36 * hold * (1 - hold),
  };
}

/** Legs split front and back, arms thrown up in a V. */
const STAR = pose({
  lean: -0.15,
  legNear: [1.35, -0.2],
  legFar: [-1.2, -0.7],
  armNear: [2.5, 0],
  armFar: [-2.4, 0],
});
/** Knees to the chest and hands on the shins, for the flip. */
const BALL = pose({
  lean: 0.5,
  legNear: [1.9, -2.2],
  legFar: [1.7, -2.1],
  armNear: [1.2, 0.6],
  armFar: [1.0, 0.6],
});

export const FANFARE_BEATS = 8;

/** The course win plays a fanfare before step zero of the dance track. */
export function offerDance(b: number): Pose {
  if (b >= FANFARE_BEATS) return hired(b - FANFARE_BEATS);
  if (b < 2) return grounded(mix(STAND, CROUCH, ease(b / 2)));
  if (b < 6) {
    const t = (b - 2) / 4;
    const spread = ease(5 * Math.min(t, 1 - t));
    const tuck = ease(1 - Math.abs(t - 0.5) * 4);
    const air = mix(CROUCH, mix(STAR, BALL, tuck), spread);
    const turn = ease((t - 0.2) / 0.6);
    return {
      ...air,
      y: air.y - 68 * t * (1 - t),
      spin: 2 * UP * turn,
    };
  }
  return grounded(mix(CROUCH, STAND, ease((b - 6) / 2)));
}

// The snare launches him, the toms hit the open and tucked poses, then
// the last snare throws him wide before his feet catch the next kick.
const splitKick = pose({
  lean: -0.35,
  armNear: [2.8, 0.15],
  armFar: [-1.6, -0.4],
  legNear: [2.45, -0.15],
  legFar: [-0.95, -0.5],
});
const freeze = pose({
  armNear: [UP, 0],
  armFar: [-1.6, -0.5],
  legNear: [1.35, -0.2],
  legFar: [-0.9, -1.35],
});

const fills = [
  [1, STAR, BALL, splitKick],
  [0, splitKick, TUCK, STAR],
  [-1, TUCK, BALL, STAR],
  [1, STAR, freeze, STAR],
  [-1, splitKick, TUCK, splitKick],
] as const;

function drumTrick(index: number, count: number): Pose {
  const section = Math.floor(index / 4);
  const [turns, first, second, third] =
    fills[(section + Math.floor(section / 5)) % fills.length];
  const last = index === routine.length - 1;
  const x = routine[index][1];
  const landing = last ? STAND : low;
  if (count >= 2) return { ...landing, x };
  const t = count / 2;
  const poses = [low, first, second, third, landing];
  const hit = Math.floor(2 * count);
  const body = mix(poses[hit], poses[hit + 1], ease(2 * count - hit));
  // Catch the second tom on one hand, then kick back over. The finale
  // goes over twice instead, opening out just before the cut to beat one.
  const plant = second === freeze && !last;
  const spin = plant
    ? UP * ease(Math.min(t, 1 - t) / 0.42)
    : (last ? -2 : turns) * 2 * UP * ease(t);
  const height = plant ? HANG - 10 : last ? 21 : turns ? 15.5 : 10;
  return grounded({ ...body, x, spin, y: body.y - height * 4 * t * (1 - t) });
}

// Each phrase starts where the previous one ended. The course camera leaves
// 44 pixels to the left of the dancer, including the reach of his limbs.
const routine: [Move, number][] = [
  [groove(tap, point), 0],
  [groove(strut, pump, 2), 16],
  [moonwalk, -16],
  [worm, 12],
  [crab, -14],
  [cartwheel, 18],
  [handHops, 0],
  [groove(cross, ripple), 0],
  [groove(skate, vogue), -12],
  [groove(flick, lasso), 0],
  [groove(kick, wings), 10],
  [bodyRoll, 10],
  [crab, -12],
  [windmill, -8],
  [headstand, 0],
  [groove(planted, push, 2), 0],
  [groove(squat, row), -17],
  [groove(tap, ripple, 8), -17],
  [crab, -17],
  [cartwheel, 17],
  [groove(strut, wings), 0],
  [groove(cross, point, 2), 0],
  [groove(skate, pump), -13],
  [groove(flick, vogue), 0],
  [groove(tap, row), 0],
  [groove(kick, lasso), 16],
  [moonwalk, -16],
  [groove(squat, push), -16],
  [groove(tap, ripple, 8), -12],
  [bodyRoll, -12],
  [groove(squat, row), -7],
  [groove(skate, ripple, 8), 0],
  [groove(cross, pump), -16],
  [worm, 16],
  [handHops, 0],
  [groove(strut, point), 0],
  [bodyRoll, 0],
  [groove(flick, wings, 2), -15],
  [cartwheel, 16],
  [groove(tap, vogue), 16],
  [groove(planted, row, 8), 16],
  [moonwalk, -16],
  [groove(kick, pump), 0],
  [groove(squat, point), 12],
  [crab, -12],
  [windmill, -10],
  [(b) => headstand(b, -1), 0],
  [groove(strut, push, 2), 15],
  [groove(cross, wings), 0],
  [groove(skate, lasso), -15],
  [worm, 14],
  [groove(tap, push), 14],
  [groove(flick, row), 0],
  [groove(planted, ripple), 0],
  [groove(kick, point, 2), -16],
  [cartwheel, 16],
  [groove(strut, vogue), 16],
  [groove(planted, wings, 2), 16],
  [handHops, 16],
  [groove(strut, wings), 0],
];
export const DANCE_BEATS = 8 * routine.length;

function phrase(index: number, b: number): Pose {
  const [move, end] = routine[index];
  const start = routine[(index + routine.length - 1) % routine.length][1];
  const { sparse, fillAt } = danceBar(index);
  if (b >= fillAt) return drumTrick(index, b - fillAt);
  // One slow cartwheel instead of two before a fill. During breakdowns
  // stretch each weight transfer over twice as many beats.
  const rate = sparse ? 0.5 : move === cartwheel && fillAt < 8 ? 2 / 3 : 1;
  const body = move(b * rate);
  let progress = ease(b / Math.min(8, fillAt));
  if (move === moonwalk) {
    const step = Math.min(b, 8) / 2;
    progress = (Math.floor(step) + 0.5 - 0.5 * Math.cos(UP * (step % 1))) / 4;
  }

  return { ...body, x: body.x + start + (end - start) * progress };
}

const floorMoves = new Set<Move>([worm, crab, windmill]);
const low = pose({
  y: -4.7,
  lean: 0.6,
  legNear: reach(3, 4.7, 1),
  legFar: reach(-3, 4.7, 1),
  armNear: [0.95, 0.7],
  armFar: [-0.75, 0.5],
});

// Reserve the last and first count on either side of a floor change for
// folding down or pushing up. Sample the turn close to zero on both sides
// so a completed cartwheel doesn't unwind during the blend.
function choreography(beat: number): Pose {
  const b = Math.max(0, beat) % DANCE_BEATS;
  const index = Math.floor(b / 8);
  const local = b % 8;
  const move = routine[index][0];
  const current = phrase(index, local);
  const { fillAt } = danceBar(index);
  if (local >= fillAt) return current;
  const previous = (index + routine.length - 1) % routine.length;
  const before = routine[previous][0];
  const after = routine[(index + 1) % routine.length][0];
  const entering =
    local < 1.4 && (floorMoves.has(move) || floorMoves.has(before));
  const until = Math.min(8, fillAt) - local;
  const leaving =
    until < 1.4 &&
    (fillAt < 8 || floorMoves.has(move) || floorMoves.has(after));
  if (entering || leaving) {
    const boundary = entering ? previous : index;
    const distance = entering ? local : until;
    const bothLow =
      danceBar(boundary).fillAt > 8 &&
      floorMoves.has(routine[boundary][0]) &&
      floorMoves.has(routine[(boundary + 1) % routine.length][0]);
    const bridge = bothLow
      ? pose({
          y: -3,
          lean: -0.5,
          armNear: [-1, 0.7],
          armFar: [-1.4, 0.5],
          legNear: [1.85, -1.3],
          legFar: [1.6, -1.25],
        })
      : low;
    const resting = { ...bridge, x: routine[boundary][1] };
    if (current.spin > UP) current.spin -= 2 * UP;
    const body = mix(resting, current, ease(distance / 1.4));
    if (move === worm) {
      // Draw the heels in under the seat before extending behind him.
      const tuck = s((UP * distance) / 1.4) ** 2;
      for (const leg of legs) {
        const [hip, knee] = body[leg];
        body[leg] = [hip + (1.2 - hip) * tuck, knee + (-2.8 - knee) * tuck];
      }
      if (entering) {
        body.lean += 0.52 * tuck;
        body.y += (-3.5 - body.y) * tuck;
      } else {
        body.y -= 2 * tuck;
      }
    }
    // Roll across the actual support point instead of floating between
    // shoulder height and the crouch when neither foot is down.
    if (move === windmill) {
      const brace = ease(Math.min(distance, 1.4 - distance) / 0.35);
      body.y += (-3.2 - body.y) * brace;
      const chest = -body.y + TORSO * Math.cos(body.lean);
      const [a, elbow] = reach(3, Math.max(2, chest), -1);
      const support = { ...body, armNear: [body.lean + a, elbow] as Limb };
      body.armNear = mix(body, support, brace).armNear;
    }
    if (move === moonwalk) body.x = current.x;
    return grounded(body);
  }
  if (local >= 1.25) return current;
  const from = phrase(previous, 8 + local);
  const arms = mix(from, current, ease(local));
  const body = mix(from, current, ease((local - 0.15) / 1.1));
  return grounded({
    ...body,
    x: move === moonwalk ? current.x : body.x,
    armNear: arms.armNear,
    armFar: arms.armFar,
  });
}

type Leg = "legNear" | "legFar";
function ankle(body: Pose, leg: Leg) {
  const [hip, knee] = body[leg];
  const a = hip - body.spin;
  return {
    x: body.x + 5 * (s(a) + s(a + knee)),
    y: body.y + 5 * (Math.cos(a) + Math.cos(a + knee)),
  };
}

// Plan stance intervals independently of frame rate. A foot keeps one
// stage coordinate from touchdown to lift-off, even when seeking mid-step.
type Contact = { start: number; end: number; x: number };
const legs = ["legNear", "legFar"] as const;
const samples = 24;
const contacts: Record<Leg, Map<number, Contact | undefined>> = {
  legNear: new Map(),
  legFar: new Map(),
};
function contact(leg: Leg, tick: number) {
  const cache = contacts[leg];
  if (cache.has(tick)) return cache.get(tick);
  const down = (i: number) =>
    i >= 0 &&
    i < DANCE_BEATS * samples &&
    routine[Math.floor(i / samples / 8)][0] !== moonwalk &&
    ankle(choreography(i / samples), leg).y >= -0.75;
  if (!down(tick)) {
    cache.set(tick, undefined);
    return;
  }
  let first = tick;
  let last = tick;
  while (down(first - 1)) first--;
  while (down(last + 1)) last++;
  const start = first / samples,
    end = last / samples;
  const x =
    first === 0 || last === DANCE_BEATS * samples - 1
      ? ankle(STAND, leg).x
      : Math.round(ankle(choreography((start + end) / 2), leg).x);
  const mark = { start, end, x };
  for (let i = first; i <= last; i++) cache.set(i, mark);
  return mark;
}

export function hired(beat: number): Pose {
  const b = Math.max(0, beat) % DANCE_BEATS;
  const body = choreography(b);

  const tick = Math.round(b * samples);
  for (const leg of legs) {
    // Ease toward the next plant and away from the last over 0.4 beats.
    // On a short hop both influence the foot while it is in the air.
    let target = 0;
    let weight = 0;
    for (const dir of [-1, 1]) {
      for (let j = 0; j <= 10; j++) {
        const mark = contact(leg, tick + j * dir);
        if (!mark) continue;
        const gap = Math.max(0, mark.start - b, b - mark.end);
        const amount = ease(1 - gap * 2.5);
        target += mark.x * amount;
        weight += amount;
        break;
      }
      if (contact(leg, tick)) break;
    }
    if (!weight) continue;
    const foot = ankle(body, leg);
    const x = target / weight;
    weight = Math.min(1, weight);
    // Keep the target below the hip as the leg swings through a tuck.
    const [a, k] = reach(x - body.x, Math.max(3, foot.y - body.y), 1);
    const [hip, knee] = body[leg];
    const delta = a + Math.atan2(s(body.spin), Math.cos(body.spin)) - hip;
    const angle = hip + weight * delta;
    const bend = knee + weight * (k - knee);
    // Keep a swinging toe from scuffing the floor while the knee folds.
    const aim = angle + bend / 2;
    const down = Math.cos(aim - body.spin);
    const clearance = Math.max(foot.y, -0.75) - body.y;
    const fold =
      down > 0 && 10 * down * Math.cos(bend / 2) > clearance
        ? Math.acos(clearance / (10 * down))
        : -bend / 2;
    body[leg] = [aim + fold, -2 * fold];
  }
  return grounded(body);
}

// Keep elbows, knees and the head above the floor too, including during
// transitions where the supporting limb changes.
function grounded(body: Pose): Pose {
  const drop = ([a, k]: Limb, turn: number) =>
    5 * (Math.cos(a - turn) + Math.max(0, Math.cos(a + k - turn)));
  const up = body.spin + body.lean;
  const arms = Math.max(drop(body.armNear, up), drop(body.armFar, up));
  const head = 3 + Math.round(body.look) - 4 * Math.cos(up);
  const legs = Math.max(
    drop(body.legNear, body.spin),
    drop(body.legFar, body.spin),
  );
  return {
    ...body,
    y: Math.min(body.y, -legs, TORSO * Math.cos(up) - Math.max(head, arms)),
  };
}

export const wave = (t: number) =>
  pose({ armNear: [2.3, 0.4 + s(t * 10) * 0.5] });

export const handshake = (t: number) =>
  pose({ armNear: [1.3, 0.3 + s(t * 12) * 0.15], lean: 0.1 });
