import type { AuroraSnapshot } from "./capture";
import type { Fade, FrameState } from "./aurora";
import {
  loadSeed,
  randomSeed,
  saveSeed,
  seedFromSearch,
  type AuroraSeed,
} from "./seed";

// fade: how this change plays out; the renderer default when omitted.
type Listener = (seed: AuroraSeed, fade?: Fade) => void;
type WebglFailedListener = () => void;

let seed: AuroraSeed | null = null;
const listeners = new Set<Listener>();

let webglFailed = false;
const webglFailedListeners = new Set<WebglFailedListener>();

// Seed-provenance guard: while a mint flow is past "idle" (preview/minting),
// "new sky" must not be able to reseed out from under it — that's exactly
// the seed/image mismatch this flag exists to prevent. MintPanel is the only
// writer (on the mint segment's active edge, so browsing the gallery leaves
// the sky free); SkyControls reads it to disable the "new sky" button.
type MintActiveListener = () => void;
let mintActive = false;
const mintActiveListeners = new Set<MintActiveListener>();

export function setMintActive(active: boolean): void {
  if (mintActive === active) return;
  mintActive = active;
  for (const listener of mintActiveListeners) listener();
}

export function isMintActive(): boolean {
  return mintActive;
}

export function subscribeMintActive(listener: MintActiveListener): () => void {
  mintActiveListeners.add(listener);
  return () => mintActiveListeners.delete(listener);
}

export function getSeed(): AuroraSeed {
  if (seed === null) {
    // `?seed=N` wins over storage for this page load only, and deliberately
    // does NOT call loadSeed() - so following a shared link neither reads
    // nor writes the visitor's own persisted sky, which is still there when
    // they next arrive without the parameter. A later "new sky" reseeds and
    // persists normally, at which point the shared sky is done with.
    const shared =
      typeof location === "undefined" ? null : seedFromSearch(location.search);
    seed = shared ?? loadSeed();
  }
  return seed;
}

// Aurora studio (SkyControls' full-screen sky) keeps `?view=studio&seed=N` in the
// address bar, so the URL is always a link to exactly what is on screen.
let skyView = false;

// `?view=studio` asks for the page to open straight into the studio.
export function skyViewRequested(search: string): boolean {
  try {
    return new URLSearchParams(search).get("view") === "studio";
  } catch {
    return false;
  }
}

// Keeps the address bar from contradicting the canvas (other parameters and
// the hash are kept). In the studio the URL is `?view=studio&seed=<current>`.
// Leaving the studio drops only `view`: `seed` still describes the canvas.
// Outside the studio, a visitor who arrived on `?seed=N` and then changes the
// sky is looking at a sky the URL no longer describes, so `seed` is dropped.
// replaceState, not pushState: this isn't a navigation, and Back should
// still leave the page.
function syncUrl(seedChanged: boolean): void {
  if (typeof location === "undefined" || typeof history === "undefined") return;
  try {
    const url = new URL(location.href);
    if (skyView) {
      url.searchParams.set("view", "studio");
      url.searchParams.set("seed", String(getSeed()));
    } else {
      url.searchParams.delete("view");
      if (seedChanged) url.searchParams.delete("seed");
    }
    if (url.href === location.href) return;
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Opaque-origin / sandboxed document — the sky is still correct, only
    // the address bar is stale. Not worth failing a reseed over.
  }
}

export function setSkyView(on: boolean): void {
  if (skyView === on) return;
  skyView = on;
  syncUrl(false);
}

export function reseed(fade?: Fade): AuroraSeed {
  let next = randomSeed();
  // Astronomically unlikely, but "new sky" must always look new.
  while (next === seed) next = randomSeed();
  seed = next;
  saveSeed(next);
  syncUrl(true);
  for (const listener of listeners) listener(next, fade);
  return next;
}

// Loads a specific seed into the view — e.g. a wallet's already-minted
// aurora recalled by the mint modal — rather than drawing a new random one.
// Same persist/notify shape as reseed(), just with a caller-supplied value
// instead of randomSeed(), and a no-op if it's already the current sky (so
// re-clicking "load this aurora" doesn't re-notify subscribers for nothing).
export function applySeed(next: AuroraSeed): void {
  if (getSeed() === next) return;
  seed = next;
  saveSeed(next);
  syncUrl(true);
  for (const listener of listeners) listener(next);
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// The live hero owns the only canvas worth capturing, but the mint UI lives
// elsewhere in the tree. Rather than thread a ref through, AuroraHero
// registers its captureFrame here on init and clears it on destroy, so
// capture is unavailable exactly when there is no live canvas (reduced
// motion, WebGL failure, hero unmounted).
type CaptureFn = () => AuroraSnapshot | null;
let capture: CaptureFn | null = null;

export function registerCapture(fn: CaptureFn | null): void {
  capture = fn;
}

export function captureNow(): AuroraSnapshot | null {
  return capture?.() ?? null;
}

// Same pattern as capture: the live hero is the only thing that knows where
// the sky is in its animation.
type FrameStateFn = () => FrameState | null;
let frameState: FrameStateFn | null = null;

export function registerFrameState(fn: FrameStateFn | null): void {
  frameState = fn;
}

export function currentFrameState(): FrameState | null {
  return frameState?.() ?? null;
}

// Registered by AuroraHero alongside captureFrame — same lifetime, same
// reason (the live hero owns the only canvas that can answer).
type SettleFn = (cb: () => void) => () => void;
let onceSettled: SettleFn | null = null;

export function registerSettle(fn: SettleFn | null): void {
  onceSettled = fn;
}

// Runs `cb` once the sky has settled on a single seed, so a capture taken
// then is honest about which seed it depicts.
//
// Callers used to approximate this with setTimeout(FADE_MS). That is wrong:
// the crossfade runs on the renderer's pause-adjusted clock, which stops
// whenever the hero leaves the viewport or the tab is hidden, so the timer
// fires while the fade is still frozen on the previous sky. Anything minted
// off that capture pairs the OLD image with the NEW seed, permanently.
//
// With no renderer (reduced motion, WebGL failure, hero unmounted) there is
// no fade to wait for, so `cb` runs immediately.
export function whenSkySettled(cb: () => void): () => void {
  if (!onceSettled) {
    cb();
    return () => {};
  }
  return onceSettled(cb);
}

// Shared "WebGL init failed" flag so any UI that depends on the live
// canvas (not just the reduced-motion fallback) can hide itself too.
export function setWebglFailed(): void {
  if (webglFailed) return;
  webglFailed = true;
  for (const listener of webglFailedListeners) listener();
}

export function isWebglFailed(): boolean {
  return webglFailed;
}

export function subscribeWebglFailed(
  listener: WebglFailedListener,
): () => void {
  webglFailedListeners.add(listener);
  return () => webglFailedListeners.delete(listener);
}
