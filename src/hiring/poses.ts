// Every move the pixel man can make. Each one is a small function that returns
// a pose; most take a time in seconds and loop, a few take a progress or an
// angle so the game can drive them. scratch/pixel-demo.html shows them all.

import {
  HANG,
  STAND,
  ease,
  mix,
  pose,
  reach,
  type Limb,
  type Pose,
} from "./rig";
import { CALM } from "./song";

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
// The celebration: a show-off jump, then a dance.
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
/** The landing: one finger at the sky, a hand on the hip, a knee popped. */
const DISCO = pose({
  y: -9,
  lean: -0.2,
  armNear: [2.8, 0.15],
  armFar: [-0.9, 1.9],
  legNear: [0.75, -0.7],
  legFar: [-0.5, 0.15],
});

/** The same point thrown the other way: far arm up and back, near hand on
 *  the hip. The dance swaps between the two. */
const DISCO_BACK = pose({
  y: -9,
  lean: 0.2,
  armNear: [0.9, -1.9],
  armFar: [-2.8, -0.15],
  legNear: [0.4, 0],
  legFar: [-0.6, -0.6],
});

/** A jump with flair, p from 0 to 1: push off into a split, a front flip
 *  rolled up tight, open out again and land in a disco point. `from` is what
 *  he was doing, and what he goes back to. */
function flair(p: number, height: number, from: Pose): Pose {
  const lift = { y: -4 * p * (1 - p) * height };
  const up = (body: Pose): Pose => ({ ...body, y: body.y + lift.y });
  if (p < 0.3) return up(mix(from, STAR, ease(p / 0.18)));
  if (p < 0.72) {
    const turn = (p - 0.3) / 0.42;
    // Rolled up through the middle of the turn, open at both ends.
    const rolled = ease(Math.min(1, turn * 3.5, (1 - turn) * 3.5));
    return up({ ...mix(STAR, BALL, rolled), spin: turn * 2 * Math.PI });
  }
  if (p < 0.9) return up(mix(STAR, DISCO, ease((p - 0.72) / 0.1)));
  return up(mix(DISCO, from, ease((p - 0.9) / 0.1)));
}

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
//
// What he does once he is hired. It plays on all three end screens, and the
// last one is where a visitor stays longest, so it is a whole routine and not
// one move: a flip, disco points, a moonwalk, the running man, the robot,
// kazachok kicks, a can-can and a headstand.

/** One beat of the dance. It is an eighth note of the calm track (song.ts),
 *  which plays under two of the three end screens. */
export const DANCE_BEAT_MS = 2 * CALM.stepMs;

const frac = (b: number) => b - Math.floor(b);
const between = (a: Limb, b: Limb, k: number): Limb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
];
/** How far the moonwalk carries him back. The kazachok brings him home. */
const DRIFT = 14;

/** The two disco points, swapped on every beat with a dip of the knees. */
function disco(b: number): Pose {
  const into = frac(b);
  const [from, to] =
    Math.floor(b) % 2 ? [DISCO_BACK, DISCO] : [DISCO, DISCO_BACK];
  const dance = mix(from, to, ease(into * 3));
  return { ...dance, y: dance.y + 2 * (1 - ease(into * 2.5)) };
}

/** Gliding backwards with a hand on his hat. One leg slides back flat while
 *  the other comes forward on its toe, and the hips never bob. */
function moonwalk(b: number): Pose {
  const k = frac(b);
  const lift = s(Math.PI * k);
  const glide: Limb = [0.45 - 0.9 * k, 0];
  const recover: Limb = [-0.45 + 0.9 * k + lift * 0.35, -lift * 1.3];
  const [near, far] = Math.floor(b) % 2 ? [recover, glide] : [glide, recover];
  return pose({
    x: (-DRIFT * b) / 8,
    y: -9,
    lean: 0.12,
    look: 1,
    legNear: near,
    legFar: far,
    armNear: [1.8, 1.9],
    armFar: [-0.5 + lift * 0.3, -0.3],
  });
}

/** The running man: a knee snaps up and comes down under him while the other
 *  foot slides away behind, with the arms pumping. */
function runningMan(b: number): Pose {
  const k = frac(b);
  const knee = between(
    between([-0.6, 0], [1.45, -1.6], ease(k * 4)),
    [0, 0],
    ease((k - 0.25) / 0.75),
  );
  const slide: Limb = [-0.6 * k, 0];
  const [near, far] = Math.floor(b) % 2 ? [slide, knee] : [knee, slide];
  const pump = Math.cos(Math.PI * b);
  return pose({
    x: -DRIFT,
    y: -10 - 2 * s(Math.PI * k),
    lean: 0.2,
    legNear: near,
    legFar: far,
    armNear: [0.2 - pump * 0.9, 1.3],
    armFar: [0.2 + pump * 0.9, 1.3],
  });
}

const STIFF = { legNear: [0.3, 0] as Limb, legFar: [-0.3, 0] as Limb };
/** The robot's stops: every joint straight or at a right angle. */
const ROBOT = [
  pose({ ...STIFF, armNear: [1.57, 0], armFar: [0, 0] }),
  pose({ ...STIFF, armNear: [1.57, 1.57], armFar: [0, 1.57] }),
  pose({
    ...STIFF,
    lean: 0.4,
    look: 1,
    armNear: [1.57, 1.57],
    armFar: [0, 1.57],
  }),
  pose({
    ...STIFF,
    lean: 0.4,
    look: 1,
    armNear: [1.57, -1.57],
    armFar: [1.57, 1.57],
  }),
  pose({ ...STIFF, armNear: [0, 1.57], armFar: [1.57, 0] }),
  pose({ ...STIFF, lean: -0.15, armNear: [3.0, 0], armFar: [0, 1.57] }),
  pose({ ...STIFF, armNear: [1.57, 1.57], armFar: [-1.57, 1.57] }),
  pose({ ...STIFF, y: -9, lean: 0.1, armNear: [1.57, 0], armFar: [1.4, 0] }),
];

/** Snaps from one stop to the next twice a beat and holds still between. */
function robot(b: number): Pose {
  const at = Math.floor(b * 2);
  const stop = (i: number) => ROBOT[((i % 8) + 8) % 8];
  const moved = mix(stop(at - 1), stop(at), ease(frac(b * 2) * 2));
  return { ...moved, x: -DRIFT };
}

/** Kazachok: down in a squat with the arms folded, a leg shot out in front
 *  on every beat, hopping forward. */
function kazachok(b: number): Pose {
  const k = frac(b);
  const kick = ease(Math.min(1, k * 3, (1 - k) * 3));
  const folded: Limb = [1.0, -2.0];
  const out = between(folded, [1.5, -0.05], kick);
  const [near, far] = Math.floor(b) % 2 ? [folded, out] : [out, folded];
  return pose({
    x: -DRIFT + (DRIFT * b) / 8,
    y: -6 - kick * 1.5,
    lean: -0.12,
    legNear: near,
    legFar: far,
    armNear: [1.1, -2.4],
    armFar: [1.3, -2.6],
  });
}

/** Can-can: hands on the hips, a straight leg kicked head high on every
 *  beat, leaning back to make room for it. */
function cancan(b: number): Pose {
  const k = frac(b);
  const kick = s(Math.PI * k) ** 0.8;
  const up: Limb = [2.5 * kick, 0];
  const down: Limb = [-0.05, 0];
  const [near, far] = Math.floor(b) % 2 ? [down, up] : [up, down];
  return pose({
    y: -10 - kick * 1.5,
    lean: -0.3 * kick,
    legNear: near,
    legFar: far,
    armNear: [-0.9, 1.9],
    armFar: [-0.7, 1.9],
  });
}

/** Upside down on his head, hands on the floor either side of it. */
const HEADSTAND = pose({
  y: -15,
  spin: Math.PI,
  armNear: [UP + 1.2, -1.2],
  armFar: [UP - 1.2, 1.2],
  legNear: [0, 0],
  legFar: [0, 0],
});

/** Over onto his head, legs scissoring in the air, and over again onto his
 *  feet: a whole turn, a beat in, two beats up there and a beat out. */
function headstand(b: number): Pose {
  if (b >= 4) return STAND;
  if (b < 1) {
    const over = mix(STAND, HEADSTAND, ease(b));
    return { ...over, y: over.y - 4 * b * (1 - b) * 5 };
  }
  if (b < 3) {
    const a = s(2 * Math.PI * (b - 1));
    return {
      ...HEADSTAND,
      legNear: [a * 0.9, -0.3],
      legFar: [-a * 0.9, -0.3],
    };
  }
  const k = b - 3;
  const over = mix(HEADSTAND, { ...STAND, spin: 2 * Math.PI }, ease(k));
  return { ...over, y: over.y - 4 * k * (1 - k) * 5 };
}

/** The routine in order. Each move gets `b`, beats since it began, and has
 *  to give a pose for its last moment too: the next move blends in from it. */
const ROUTINE: { beats: number; move: (b: number) => Pose }[] = [
  { beats: 2, move: (b) => flair(b / 2, 15, DISCO) },
  { beats: 6, move: disco },
  { beats: 8, move: moonwalk },
  { beats: 4, move: runningMan },
  { beats: 4, move: robot },
  { beats: 8, move: kazachok },
  { beats: 4, move: cancan },
  { beats: 4, move: headstand },
];
export const DANCE_BEATS = ROUTINE.reduce((sum, { beats }) => sum + beats, 0);
/** How long, in beats, a move takes to take over from the one before. */
const HANDOVER = 0.3;

/** Hired: the routine, round and round. `beat` counts from the moment the
 *  dance begins, in beats of DANCE_BEAT_MS. */
export function hired(beat: number): Pose {
  let b = Math.max(0, beat) % DANCE_BEATS;
  for (let i = 0; i < ROUTINE.length; i++) {
    const { beats, move } = ROUTINE[i];
    if (b >= beats) {
      b -= beats;
      continue;
    }
    if (b >= HANDOVER) return move(b);
    const last = ROUTINE[(i + ROUTINE.length - 1) % ROUTINE.length];
    return mix(last.move(last.beats), move(b), ease(b / HANDOVER));
  }
  return STAND;
}

export const wave = (t: number) =>
  pose({ armNear: [2.3, 0.4 + s(t * 10) * 0.5] });

export const handshake = (t: number) =>
  pose({ armNear: [1.3, 0.3 + s(t * 12) * 0.15], lean: 0.1 });
