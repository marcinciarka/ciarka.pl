// The hiring game at /hiring/. Three scenes: two easy ones with the obstacle
// course between them. This file owns the flow, the input and the page around
// the canvas. course.ts holds the rules, scene.ts paints, music.ts plays.
import "@fontsource/press-start-2p/latin-400.css";
import "../index.css";
import "./hiring.css";
import { identity } from "../content";
import { track } from "../lib/track";
import {
  BEAT_MS,
  COURSE_END,
  GATE_SCORE,
  GRADES,
  NOTES,
  STAGES,
  STAGE_GATE,
  STAGE_OFFER,
  STAGE_STARTS,
  multiplier,
  newRun,
  outcome,
  tap,
  tick,
  type Run,
} from "./course";
import { dissolve } from "./dust";
import { initFx } from "./fx";
import * as music from "./music";
import { DANCE_BEAT_MS, FANFARE_BEATS } from "./poses";
import { VIEW_H, drawCourse, drawSteps, setShownWidth, stepX } from "./scene";
import { REASONS, nextReason } from "./reasons";
import { decodeSlip, encodeSlip, slipLine, stageName, type Slip } from "./slip";

const $ = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("game");
const ctx = canvas.getContext("2d")!;
const fx = initFx(canvas, $<HTMLCanvasElement>("fx"));
const stage = canvas.closest<HTMLElement>(".hg-stage")!;
// The stage is as wide as the window and shows the picture from its left
// edge. The flat scenes need to know how much of it that is.
new ResizeObserver(() =>
  setShownWidth((stage.clientWidth / stage.clientHeight) * VIEW_H),
).observe(stage);
const tapButton = $<HTMLButtonElement>("tap");
const muteButton = $<HTMLButtonElement>("mute");
const panel = $("panel");
const title = $("title");
const hint = $("hint");
const status = $("status");
const stepLabels = $("steps");
const hud = $("hud");
const roundLabel = $("round");
const scoreLabel = $("score");
const multLabel = $("mult");
const pops = $("pops");
const stamp = $("stamp");

const number = (value: number) => Math.round(value).toLocaleString("en-US");

// ---- State ------------------------------------------------------------------

/** A flat scene: the man walks between fixed stops, one per tap. */
type Steps = {
  labels: string[];
  /** Screen x of each place he can stand. Stop 0 is where he starts. Worked
   *  out when asked, because the picture is as wide as the window. */
  stops: () => number[];
  /** Step lit at stop 0. The last scene starts beside its only step. */
  firstStep: number;
  stop: number;
  movedAt: number;
  done: () => void;
};

type Course = {
  startedAt: number;
  run: Run;
  lastHitAt: number;
  /** Run time at which he was knocked down, or null. */
  downAt: number | null;
  /** Run time at which the result goes up, once the run is decided. */
  resultAt: number | null;
  result: number | null;
  stage: number;
  /** Beats left on the count-in, as last shown. */
  count: number;
  /** Why the run ended, in words, for the slip. */
  cause: string;
  shownScore: number;
};

let steps: Steps | null = null;
let course: Course | null = null;
let slip: Slip | null = null;
let attempts = 0;
/** Whether the player has been through the last scene. Until then the slip
 *  offers it first, so nobody loops on "Try again" without seeing it. */
let metMarcin = false;
let calmPlaying = false;

const STEP_MS = 600;

// `html` is only ever built in this file from constants, numbers out of the
// run and URL-encoded links. Nothing a visitor typed or sent reaches it.
function show(heading: string, help: string, html = "") {
  title.textContent = heading;
  // The line of help is written over the picture. A panel covers the
  // picture, so then the line goes at the top of the panel.
  hint.textContent = html ? "" : help;
  panel.innerHTML =
    html && help ? `<p class="hg-help">${help}</p>${html}` : html;
  panel.hidden = !html;
  tapButton.hidden = !!html;
  // During a run the bottom bar must not catch a thumb (hiring.css).
  stage.classList.toggle("is-run", !!course && !html);
  // Focus lands on the action a keyboard player most likely wants next, so
  // one press of space or enter carries on.
  if (html) {
    (
      panel.querySelector<HTMLElement>("[data-focus]") ??
      panel.querySelector<HTMLElement>("a, button")
    )?.focus();
  }
}

function startSteps(scene: Omit<Steps, "stop" | "movedAt">) {
  fx.scene();
  course = null;
  steps = { ...scene, stop: 0, movedAt: -Infinity };
  hud.hidden = true;
  stamp.hidden = true;
  stepLabels.replaceChildren(
    ...scene.labels.map((text) => {
      const label = document.createElement("span");
      label.textContent = text;
      return label;
    }),
  );
}

// ---- Scene 1 ----------------------------------------------------------------

function startEasy() {
  startSteps({
    labels: ["find a vacancy", "send a resume", "you’re hired"],
    stops: () => [0, 1, 2].map((i) => stepX(i, 3)),
    firstStep: 0,
    done() {
      status.textContent = "You are hired.";
      show(
        "Hiring in most professions",
        "That was the whole process.",
        `<button class="hg-btn hg-btn-primary" data-act="course">Now apply as a software engineer</button>`,
      );
    },
  });
  show("Hiring in most professions", "Tap or press space to take a step.");
}

// ---- Scene 2 ----------------------------------------------------------------

function startCourse() {
  fx.scene();
  steps = null;
  attempts += 1;
  calmPlaying = false;
  // A moment of lead time, so the first beat of the music is not cut off.
  const startedAt = performance.now() + 80;
  course = {
    startedAt,
    run: newRun(),
    lastHitAt: -Infinity,
    downAt: null,
    resultAt: null,
    result: null,
    stage: -1,
    count: 4,
    cause: "",
    shownScore: 0,
  };
  music.play("course", startedAt);
  track("game_start", { attempt: attempts });
  status.textContent = "The course has started.";
  stepLabels.replaceChildren();
  pops.replaceChildren();
  stamp.hidden = true;
  hud.hidden = false;
  roundLabel.textContent = "get ready";
  multLabel.textContent = "×1";
  scoreLabel.textContent = "0";
  show("Hiring a software engineer", "");
}

/** The rules, once, before the first run. Later runs start straight away. */
function showRules() {
  show(
    "Hiring a software engineer",
    "How it works",
    `<ol class="hg-rules">
       <li><span class="hg-diamond"></span>Diamonds slide toward the target on you.</li>
       <li>Tap, click or press space the moment one lands on it.</li>
       <li>Six interview rounds. One miss and you are out.</li>
     </ol>
     <button class="hg-btn hg-btn-primary" data-act="start">Start</button>`,
  );
}

function pop(text: string, kind: string) {
  const el = document.createElement("span");
  el.className = `hg-pop hg-pop-${kind}`;
  el.textContent = text;
  el.style.setProperty("--tilt", `${Math.round(Math.random() * 16 - 8)}deg`);
  el.style.setProperty("--shift", `${Math.round(Math.random() * 30 - 15)}%`);
  el.addEventListener("animationend", () => el.remove());
  pops.append(el);
}

// Shouted when the multiplier goes up. The words are from job adverts.
const HYPE = [
  "SYNERGY",
  "SELF-STARTER",
  "TEAM PLAYER",
  "ROCKSTAR",
  "NINJA",
  "PASSIONATE",
  "10X ENGINEER",
  "THOUGHT LEADER",
  "UNICORN",
];

/** The run is decided. The result goes up after `delay`, once the fall or the
 *  cheer has had its moment. */
function decide(c: Course, stage: number, t: number, delay: number) {
  c.result = stage;
  c.resultAt = t + delay;
  if (stage === STAGE_OFFER) {
    fx.offer();
    music.fanfare();
    // Give the fanfare one eight-count. The dancer starts at COURSE_END.
    music.play(
      "dance",
      c.startedAt + COURSE_END + FANFARE_BEATS * DANCE_BEAT_MS,
    );
    return;
  }
  c.downAt = t;
  fx.fail();
  music.fail();
  stamp.hidden = false;
}

/** The slip as a card. Also used for a slip that arrived in a link. */
function slipCard(s: Slip) {
  const offer = s.stage === STAGE_OFFER;
  const detail =
    s.stage === STAGE_GATE
      ? `You cleared every round. You were ${number(GATE_SCORE - s.score)} points short.`
      : offer
        ? "Start date: once the budget is approved."
        : `“${REASONS[s.stage][s.reason]}”`;
  return `<div class="hg-slip${offer ? " hg-slip-offer" : ""}">
       <p class="hg-slip-kicker">${offer ? "Offer letter" : "Rejection slip"}</p>
       <p class="hg-slip-main">${offer ? "Cleared" : "Rejected at"} <strong>${stageName(s.stage)}</strong></p>
       <p class="hg-slip-score">${number(s.score)} points</p>
       <p class="hg-slip-detail">${detail}</p>
     </div>`;
}

function finishCourse(c: Course) {
  const stage = c.result!;
  c.resultAt = null;
  slip = {
    stage,
    score: c.run.score,
    reason: nextReason(stage),
  };
  const props = {
    stage: stageName(stage),
    score: slip.score,
    attempt: attempts,
  };
  if (stage === STAGE_OFFER) track("game_offer", props);
  else if (stage === STAGE_GATE) track("game_gate_rejected", props);
  else track("game_rejected", props);

  const offer = stage === STAGE_OFFER;
  status.textContent = `${slipLine(slip)}. ${c.cause}`;
  show(
    "Hiring a software engineer",
    "",
    `${c.cause && `<p class="hg-cause">${c.cause}</p>`}
     ${slipCard(slip)}
     <p class="hg-lead">${
       offer
         ? "You got the offer. I’m still waiting for mine."
         : "There is a shorter process. I made this game while looking for a job."
     }</p>
     <div class="hg-actions">
       <button class="hg-btn hg-btn-primary" data-act="marcin">Skip the process</button>
       <button class="hg-btn" data-act="retry"${metMarcin && !offer ? " data-focus" : ""}>Try again <kbd>R</kbd></button>
       <button class="hg-btn hg-btn-quiet" data-act="share">Share</button>
     </div>`,
  );
}

// ---- Scene 3 ----------------------------------------------------------------

function slipUrl() {
  return `${location.origin}${location.pathname}?slip=${encodeSlip(slip!)}`;
}

/** The slip's stage and score for an event, or nothing before a first run. */
const slipProps = (): Record<string, string | number> =>
  slip ? { stage: stageName(slip.stage), score: slip.score } : {};

/** `from` is where the player asked for it: the slip, the button in the
 *  bottom bar, or the card around someone else's slip. The last two can
 *  happen before any run, so there may be no slip yet. */
function startMarcin(from: string) {
  metMarcin = true;
  track("game_skip_process", { from, ...slipProps() });
  startSteps({
    labels: ["say hi"],
    stops: () => [stepX(0, 1) - 60, stepX(0, 1)],
    firstStep: -1,
    done() {
      // A message a recruiter can fill in and send. The slip goes along
      // when there is one.
      const line = slip && slipLine(slip);
      const mail =
        `mailto:${identity.email}` +
        `?subject=${encodeURIComponent(`Let's skip the process${line ? ` (${line})` : ""}`)}` +
        `&body=${encodeURIComponent(
          "Hi Marcin,\n\nCompany: \nRole: \nLink: \nRemote or location: \n" +
            (line ? `\n${line}:\n${slipUrl()}\n` : ""),
        )}`;
      status.textContent = "That was the whole process.";
      track("game_contact_shown", { from, ...slipProps() });
      show(
        "Hiring Marcin",
        "",
        `<div class="hg-top">
           <p class="hg-help">That was the whole process.</p>
           <p class="hg-lead">I’m looking for a job. ${identity.role}. My work is public, so we can skip straight to a conversation. Write to <span class="hg-select">${identity.email}</span>.</p>
         </div>
         <div class="hg-bottom">
         <div class="hg-actions">
           <a class="hg-btn hg-btn-primary" data-channel="email" href="${mail}">Email me about a role</a>
           <a class="hg-btn" data-channel="linkedin" href="${identity.linkedin}" target="_blank" rel="noopener">LinkedIn</a>
           <a class="hg-btn" data-channel="telegram" href="https://t.me/${identity.telegramHandle}" target="_blank" rel="noopener">Telegram</a>
         </div>
         <div class="hg-actions">
           <button class="hg-btn hg-btn-quiet" data-act="copy-email">Copy email</button>
           <a class="hg-btn hg-btn-quiet" data-channel="cv" href="${identity.cvUrl}" target="_blank" rel="noopener">CV</a>
           ${slip ? `<button class="hg-btn hg-btn-quiet" data-act="share">Share slip</button>` : ""}
           ${
             attempts
               ? `<button class="hg-btn hg-btn-quiet" data-act="retry">Play again <kbd>R</kbd></button>`
               : `<button class="hg-btn hg-btn-quiet" data-act="course">Play</button>`
           }
           <button class="hg-btn hg-btn-quiet" data-act="mute"></button>
         </div>
         </div>`,
      );
      showMute();
    },
  });
  show("Hiring Marcin", "One step.");
  music.play("calm");
  calmPlaying = true;
}

// ---- Input ------------------------------------------------------------------

function onTap(at: number) {
  // The first tap starts the game: the big site name blows away.
  const logo = document.getElementById("logo");
  if (logo) {
    dissolve(logo, stage.clientHeight / VIEW_H);
    track("game_first_tap");
  }
  if (steps) {
    // Sound needs a tap to start, so the easy scenes begin theirs here.
    if (!calmPlaying) {
      music.play("calm");
      calmPlaying = true;
    }
    const moving = at - steps.movedAt < STEP_MS;
    if (moving || steps.stop >= steps.stops().length - 1) return;
    steps.stop += 1;
    steps.movedAt = at;
    return;
  }
  const c = course;
  if (!c || c.result !== null) return;
  const t = at - c.startedAt;
  const index = c.run.grades.length;
  c.run = tap(c.run, t);
  if (c.run.grades.length > index) {
    const grade = c.run.grades[index];
    c.lastHitAt = t;
    fx.hit(grade);
    music.hit(grade, c.startedAt + NOTES[index].at);
    const by = multiplier(index);
    pop(
      `+${number(GRADES[grade].points * by)} ${GRADES[grade].name}`,
      GRADES[grade].name.toLowerCase(),
    );
    const nextBy = multiplier(index + 1);
    if (nextBy > by) {
      fx.combo(nextBy);
      multLabel.textContent = `×${nextBy}`;
      pop(`×${nextBy} ${HYPE[(nextBy - 2) % HYPE.length]}`, "hype");
    }
  } else if (c.run.failure) {
    const early = c.run.failure === "early";
    c.cause = `You tapped a little too ${early ? "early" : "late"}.`;
    pop(early ? "TOO EARLY" : "TOO LATE", "miss");
  }
}

// While the game is waiting for taps, a press anywhere on the page counts,
// not only on the picture: on a phone the picture is a small part of the
// screen. Links and the other buttons keep their own job.
document.addEventListener("pointerdown", (event) => {
  if (tapButton.hidden) return;
  const target = event.target as Element;
  if (target !== tapButton && target.closest("a, button")) return;
  onTap(event.timeStamp);
});
// A touch only lets sound start once the finger lifts.
document.addEventListener("pointerup", music.unlock);

function retry() {
  track("game_retry", { attempt: attempts });
  startCourse();
}

document.addEventListener("keydown", (event) => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  // R starts the course again at any point once it has been played, so a
  // keyboard player never has to find a button between rounds.
  if (event.code === "KeyR" && attempts > 0) return retry();
  if (event.code === "KeyM") return toggleMute();
  if (event.code !== "Space" && event.key !== "Enter") return;
  // Leave the keys alone while a link or button in the panel has focus.
  if (event.target !== document.body && event.target !== tapButton) return;
  event.preventDefault();
  onTap(event.timeStamp);
});

/** The switch in the bottom bar, and its twin on the last card, where the
 *  bar is hidden. */
function showMute() {
  for (const button of document.querySelectorAll("#mute, [data-act=mute]")) {
    button.textContent = music.isMuted() ? "Sound off" : "Sound on";
    button.setAttribute("aria-pressed", String(!music.isMuted()));
  }
}
function toggleMute() {
  music.setMuted(!music.isMuted());
  showMute();
}
muteButton.addEventListener("click", () => {
  toggleMute();
  // Give the keyboard back to the game, or the next press of space would
  // switch the sound again and not count as a tap.
  muteButton.blur();
});
showMute();

$("skip").addEventListener("click", (event) => {
  (event.currentTarget as HTMLElement).blur();
  startMarcin("bar");
});

/** Puts `text` on the clipboard and says so on the button. Where there is
 *  no clipboard, the button turns into a field to copy from by hand. */
async function copy(text: string, button: HTMLElement, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = done;
  } catch {
    const field = document.createElement("input");
    field.className = "hg-field";
    field.readOnly = true;
    field.value = text;
    button.replaceWith(field);
    field.select();
  }
}

async function share(button: HTMLElement) {
  track("game_share_click", slipProps());
  const url = slipUrl();
  // The phone's own share sheet where there is one.
  if (navigator.share) {
    try {
      return await navigator.share({ text: `${slipLine(slip!)}.`, url });
    } catch (error) {
      // Closing the sheet is an answer too.
      if ((error as Error).name === "AbortError") return;
    }
  }
  await copy(url, button, "Link copied");
}

panel.addEventListener("click", (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-act], [data-channel]",
  );
  if (!target) return;
  const { act, channel } = target.dataset;
  if (channel) {
    track("game_contact_click", { channel, ...slipProps() });
  } else if (act === "easy") startEasy();
  else if (act === "course") showRules();
  else if (act === "start") startCourse();
  else if (act === "marcin") startMarcin(target.dataset.from ?? "slip");
  else if (act === "retry") retry();
  else if (act === "share") void share(target);
  else if (act === "mute") toggleMute();
  else if (act === "copy-email") {
    track("game_contact_click", { channel: "copy-email", ...slipProps() });
    void copy(identity.email, target, "Copied");
  }
});

// ---- Frame ------------------------------------------------------------------

/** First dance beat after the walk ends at `arrived`. Where the
 *  calm track is playing he waits for its next beat, so the moves land on
 *  the music. */
function danceStart(arrived: number) {
  const origin = music.stepsStartedAt();
  return origin === null
    ? arrived
    : origin + Math.ceil((arrived - origin) / DANCE_BEAT_MS) * DANCE_BEAT_MS;
}

function frameSteps(now: number, s: Steps) {
  const p = Math.min(1, (now - s.movedAt) / STEP_MS);
  const stops = s.stops();
  const last = s.stop === stops.length - 1;
  // Leave the sequencer the same 80 ms lead-in as the course.
  const start = last ? danceStart(s.movedAt + STEP_MS + 80) : null;
  const to = stops[s.stop];
  const from = stops[Math.max(0, s.stop - 1)];
  drawSteps(
    ctx,
    s.labels.length,
    s.firstStep + s.stop,
    from + (to - from) * p,
    p < 1,
    start === null ? null : (now - start) / DANCE_BEAT_MS,
    now / 1000,
  );
  // Each label stands over its step, wherever the window has put that.
  [...stepLabels.children].forEach((label, i) => {
    label.classList.toggle("is-reached", i <= s.firstStep + s.stop);
    (label as HTMLElement).style.left =
      `${(stepX(i, s.labels.length) / VIEW_H) * stage.clientHeight}px`;
  });
  if (start !== null && p === 1 && panel.hidden) {
    music.play("dance", start);
    s.done();
  }
}

function frameCourse(now: number, c: Course) {
  const t = now - c.startedAt;
  if (c.result === null) {
    const before = c.run;
    c.run = tick(c.run, t);
    if (c.run.failedStage !== null) {
      // tick only fails a note nobody tapped; a bad tap already said why.
      if (before.failedStage === null && c.run !== before) {
        c.cause = "A diamond went past without a tap.";
        pop("MISSED", "miss");
      }
      decide(c, c.run.failedStage, t, 1500);
    } else if (t >= COURSE_END) {
      const end = outcome(c.run)!;
      decide(c, end, t, end === STAGE_OFFER ? 1300 : 1500);
    }
  }
  if (c.resultAt !== null && t >= c.resultAt) finishCourse(c);

  // The round banner and the band both follow the stage he is in.
  const stage = STAGE_STARTS.filter((start) => t >= start).length - 1;
  const banner = (text: string) => {
    roundLabel.textContent = text;
    roundLabel.classList.remove("is-new");
    void roundLabel.offsetWidth; // restart the entrance animation
    roundLabel.classList.add("is-new");
  };
  if (stage !== c.stage && c.result === null) {
    c.stage = stage;
    if (stage >= 0) banner(STAGES[stage].label);
  }
  // Three beats counted down to the first note, for a phone with no sound.
  const count = Math.ceil((STAGE_STARTS[0] - t) / BEAT_MS);
  if (count > 0 && count < c.count) {
    c.count = count;
    banner(`get ready ${count}`);
  }
  // The counter chases the real score, so big jumps roll instead of snapping.
  c.shownScore += (c.run.score - c.shownScore) * 0.25;
  scoreLabel.textContent = number(c.shownScore);

  drawCourse(ctx, {
    t,
    hits: c.run.grades.length,
    lastHitAt: c.lastHitAt,
    lastGrade: c.run.grades.at(-1) ?? 0,
    downAt: c.downAt,
    offer: c.result === STAGE_OFFER,
  });
}

function frame(now: number) {
  if (steps) frameSteps(now, steps);
  else if (course) frameCourse(now, course);
  fx.draw(now, course);
  requestAnimationFrame(frame);
}

// ---- Arriving through someone's slip link ---------------------------------

startEasy();
const shared = decodeSlip(new URLSearchParams(location.search).get("slip"));
if (shared) {
  // The tracker loads on its own now, so this waits for the page to finish.
  addEventListener("load", () =>
    track("game_score_link_open", {
      stage: stageName(shared.stage),
      score: shared.score,
    }),
  );
  // The card is built from the checked numbers in the link, never its text.
  status.textContent = `${slipLine(shared)}.`;
  show(
    "Hiring in most professions",
    "Someone sent you their slip",
    `${slipCard(shared)}
     <p class="hg-lead">Marcin Ciarka made this game, and he is looking for a job.</p>
     <div class="hg-actions">
       <button class="hg-btn hg-btn-primary" data-act="easy">My turn</button>
       <button class="hg-btn" data-act="marcin" data-from="shared">Skip the process</button>
     </div>`,
  );
}
requestAnimationFrame(frame);
