import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  applySeed,
  isMintActive,
  isWebglFailed,
  reseed,
  setSkyView,
  subscribeMintActive,
  subscribeWebglFailed,
  whenSkySettled,
} from "../lib/skyStore";
import type { Fade } from "../lib/aurora";
import {
  EXPORT_RESOLUTIONS,
  exportAurora,
  type ExportKind,
} from "../lib/exportAurora";
import { setBusy, subscribeIntent, type SkyIntent } from "../lib/skyIntents";
import { CONTRACT_DEPLOYED } from "../lib/contractAddress";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useMintedTotal } from "../hooks/useMintedTotal";
import { AuroraModal, type Segment } from "./AuroraModal";
import { AuroraGallery } from "./AuroraGallery";
import { MintPanel } from "./MintPanel";

import { track } from "../lib/track";
import { lockScroll } from "../lib/scrollLock";
import {
  buttonPrimary,
  buttonSecondary,
  iconPillClass,
  pillClass,
} from "./pillClass";

// Slideshow fades: longer than a click's, and linear so consecutive fades
// flow into each other at a constant rate.
const PLAY_FADE: Fade = { seconds: 5, linear: true };

export function SkyControls() {
  const reducedMotion = useReducedMotion();
  const webglFailed = useSyncExternalStore(subscribeWebglFailed, isWebglFailed);
  // Seed-provenance guard: a frozen mint snapshot is bound to a specific seed,
  // so reseeding while the mint segment holds one would let a mint go through
  // against the wrong seed.
  const mintActive = useSyncExternalStore(subscribeMintActive, isMintActive);

  const [spinning, setSpinning] = useState(false);
  // Sky view (called theatre in the code and CSS): the rest of the page
  // fades out (the data-theatre rules in index.css), leaving the sky and the
  // sky-view toolbar. Entered from the sky-view pill, the showcase card, a
  // gallery aurora, `?view=sky` (main.tsx sets data-theatre before the first
  // paint so the page never flashes), or three "new aurora" clicks without
  // the mouse leaving the button. Entering never changes the sky. It stays
  // on until the exit button or Escape.
  const [theatre, setTheatre] = useState(() =>
    document.documentElement.hasAttribute("data-theatre"),
  );
  // Where the reader was on the page, restored on exit. Entering scrolls to
  // the top because the sky's opacity and warp both follow scrollY.
  const savedScrollRef = useRef(0);
  // The sky-view gallery button waits for the current fade (see the effect
  // further down).
  const [galleryPending, setGalleryPending] = useState(false);
  const hoverClicksRef = useRef(0);
  // Slideshow: back-to-back fades, so the sky never stops changing.
  const [playing, setPlaying] = useState(false);
  const exportDialogRef = useRef<HTMLDialogElement>(null);
  const [exportSize, setExportSize] = useState(EXPORT_RESOLUTIONS[0]);
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const runExport = async (kind: ExportKind) => {
    track("aurora-export", {
      kind,
      size: `${exportSize.width}x${exportSize.height}`,
    });
    setExporting(kind);
    setExportProgress(0);
    setExportError(null);
    try {
      await exportAurora(kind, exportSize, setExportProgress);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setExporting(null);
    }
  };
  const [open, setOpen] = useState(false);
  // Pass `open` so the viem/mint chunk only loads when the modal is shown —
  // not on idle after first paint.
  const total = useMintedTotal(open);
  const [segment, setSegment] = useState<Segment>("gallery");
  const [sealed, setSealed] = useState(false);
  // Bumped after a successful mint so the gallery drops its page cache.
  const [cacheEpoch, setCacheEpoch] = useState(0);
  const spinWaitRef = useRef<(() => void) | null>(null);
  const galleryTriggerRef = useRef<HTMLButtonElement>(null);

  // `spinning` is this component's own lockout; `setBusy` mirrors it out so
  // the showcase card's "new aurora" action (which has no other way to know
  // a reseed is in flight) disables in step with the pill. Kept as a mirror
  // rather than the source of truth: skyIntents.ts is a plain module store,
  // and re-deriving `spinning` from it here would need its own subscription
  // for no benefit, since this component is the only writer.
  useEffect(() => setBusy(spinning), [spinning]);

  useEffect(
    () => () => {
      spinWaitRef.current?.();
      spinWaitRef.current = null;
      // Belt-and-braces for the case above: if unmount races a settle
      // callback that hasn't fired yet, the mirror above never runs again to
      // clear it, and the showcase button would stay disabled forever.
      setBusy(false);
    },
    [],
  );

  // Focus returns to whichever element opened the dialog, after it
  // re-enables — the top pill by default, or the showcase card's own button
  // when the gallery was opened via the intent bus (see the `gallery` intent
  // handler below).
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open || !restoreFocusRef.current) return;
    const el = restoreFocusRef.current;
    restoreFocusRef.current = null;
    el.focus();
  }, [open]);

  // Entering the mint segment is the top of the mint funnel. Wraps setSegment
  // rather than sitting in an effect so a return trip gallery -> mint -> gallery
  // -> mint reports both visits.
  const onSegment = useCallback((next: Segment) => {
    setSegment(next);
    if (next === "mint") track("mint-open");
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setSegment("gallery");
    setSealed(false);
  }, []);

  // Shared by the pill's onClick and the `new-aurora` intent handler so the
  // reseed sequence — and the fade-aware lockout around it — exists in one
  // place. See the pill button below for why whenSkySettled, not a timer.
  // Any sky change (a reseed, or loading a gallery aurora) takes the same
  // lockout, so nothing can export or mint mid-crossfade.
  const changeSky = useCallback((change: () => void) => {
    spinWaitRef.current?.();
    setSpinning(true);
    change();
    spinWaitRef.current = whenSkySettled(() => {
      spinWaitRef.current = null;
      setSpinning(false);
    });
  }, []);

  const startReseed = useCallback(
    (fade?: Fade) => changeSky(() => reseed(fade)),
    [changeSky],
  );

  const openGallery = useCallback((trigger: HTMLElement | null) => {
    setSegment("gallery");
    restoreFocusRef.current = trigger ?? galleryTriggerRef.current;
    setOpen(true);
  }, []);

  // Scrolls the hero back into view, then runs `run` once the scroll has
  // actually finished. Both halves of that are load-bearing:
  //
  // 1. The reseed must not start until the hero is on screen. The crossfade
  //    runs on the renderer's pause-adjusted clock, and AuroraHero pauses on
  //    an IntersectionObserver, so a reseed fired while the hero is still
  //    scrolled away leaves the fade frozen on its first frame and
  //    whenSkySettled never resolves. A requestAnimationFrame is NOT enough
  //    here - it lands one frame after the scroll *starts*, ~1.5s before a
  //    smooth scroll of this distance arrives.
  // 2. Nothing may steal focus while the scroll animates. Chrome cancels an
  //    in-flight programmatic smooth scroll when focus moves, and disabling
  //    the element that currently has focus moves it - so flipping the
  //    clicked button's `disabled` mid-scroll killed the scroll ~6px in
  //    (measured). Deferring the reseed until after arrival means `spinning`
  //    (and the `disabled` it drives) only flips once the scroll is over.
  const scrollWaitRef = useRef<(() => void) | null>(null);
  const scrollToHeroThen = useCallback(
    (run: () => void) => {
      if (window.scrollY === 0) {
        run();
        return;
      }
      // A second request while one is pending would queue a duplicate reseed:
      // `spinning` is still false until the first one arrives.
      if (scrollWaitRef.current) return;

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.removeEventListener("scrollend", finish);
        clearTimeout(timer);
        scrollWaitRef.current = null;
        run();
      };
      // scrollend also fires when the scroll is interrupted (a wheel gesture
      // cancels it), which is what we want - reseed against wherever the
      // reader actually ended up. The timeout covers browsers without the
      // event and a scroll that never moves at all.
      const timer = setTimeout(finish, 1500);
      window.addEventListener("scrollend", finish);
      scrollWaitRef.current = () => {
        window.removeEventListener("scrollend", finish);
        clearTimeout(timer);
      };

      // Respect reduced motion rather than hardcoding "smooth": the media
      // query in index.css already forces `scroll-behavior: auto` back on, so
      // an explicit "smooth" here would fight it.
      window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    },
    [reducedMotion],
  );

  useEffect(
    () => () => {
      scrollWaitRef.current?.();
      scrollWaitRef.current = null;
    },
    [],
  );

  const loadSky = useCallback(
    (seed: number) => {
      // Shared by the gallery list and the mint panel's "view your sky", so
      // the segment says which one the reader was on.
      track("gallery-load-sky", { segment });
      // Play would roll the loaded sky away within one fade.
      setPlaying(false);
      changeSky(() => applySeed(seed));
      close(); // so the crossfade is actually visible
    },
    [close, segment, changeSky],
  );

  const enterTheatre = useCallback(() => {
    if (theatre) return;
    savedScrollRef.current = window.scrollY;
    // scrollToHeroThen runs on scrollend or a timeout, wherever the scroll
    // stopped: a wheel, a long scroll, or a focus change (a click that
    // disables the focused button) can cut it short. Sky view locks the
    // scroll where it starts and the sky fades with scrollY, so land on the
    // top before entering.
    scrollToHeroThen(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      setTheatre(true);
    });
  }, [theatre, scrollToHeroThen]);

  // Gallery "open in sky view": load that aurora, then enter.
  const openInSkyView = useCallback(
    (seed: number) => {
      loadSky(seed);
      // The modal's focus restore would focus its trigger, which may sit far
      // down the page, scrolling there and cancelling the scroll to the top.
      restoreFocusRef.current = null;
      track("theatre-mode", { from: "gallery" });
      enterTheatre();
    },
    [loadSky, enterTheatre],
  );

  // Services the intents the showcase card's AuroraShowcaseActions can fire.
  // Re-subscribes whenever the guard conditions change so the closure inside
  // never checks stale `spinning`/`mintActive`/`open` values.
  useEffect(() => {
    return subscribeIntent((intent: SkyIntent) => {
      if (intent.type === "new-aurora") {
        // Same guard as the pill's `disabled` below — the intent is a plain
        // function call, not a DOM click, so a disabled-looking showcase
        // button doesn't stop it from firing on its own.
        if (spinning || mintActive) return;
        scrollToHeroThen(startReseed);
      } else if (intent.type === "gallery") {
        if (open || spinning) return;
        openGallery(intent.trigger);
      } else if (intent.type === "sky-view") {
        if (reducedMotion || webglFailed) return;
        track("theatre-mode", { from: "showcase" });
        enterTheatre();
      }
    });
  }, [
    spinning,
    mintActive,
    open,
    startReseed,
    openGallery,
    scrollToHeroThen,
    enterTheatre,
    reducedMotion,
    webglFailed,
  ]);

  const onMinted = useCallback(() => setCacheEpoch((e) => e + 1), []);

  // The static reduced-motion / no-WebGL fallback ignores the seed, so
  // "new aurora" would do nothing and there is no live canvas to capture for
  // a mint. The gallery is on-chain data and stands on its own — keep it.
  const liveSky = !reducedMotion && !webglFailed;

  // Reported once per visit so a session with no aurora events reads as "had
  // no live sky to play with" rather than "was not interested". webglFailed
  // flips asynchronously after a failed init, hence an effect and not a
  // render-time call.
  const skyUnavailableRef = useRef(false);
  useEffect(() => {
    if (liveSky || skyUnavailableRef.current) return;
    skyUnavailableRef.current = true;
    track("sky-unavailable", {
      reason: reducedMotion ? "reduced-motion" : "webgl-failed",
    });
  }, [liveSky, reducedMotion]);

  const galleryLabel = "mint your own · view gallery";

  const exitTheatre = useCallback(() => {
    setTheatre(false);
    setPlaying(false);
    // Otherwise a gallery requested just before exit opens on the normal
    // page once the fade settles.
    setGalleryPending(false);
    hoverClicksRef.current = 0;
  }, []);

  // Read by the Escape handler below, which listens in the capture phase so
  // it runs before AuroraModal's own Escape handler (on document) closes the
  // modal. In the bubble phase React had already re-rendered between the two
  // listeners, this read false, and one Escape closed both.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!theatre) return;
    const root = document.documentElement;
    root.dataset.theatre = "";
    setSkyView(true);
    // Opacity only hides the page from sight; inert also takes it out of the
    // tab order and the accessibility tree.
    const hidden = Array.from(document.getElementById("root")?.children ?? [])
      .filter((el) => !el.hasAttribute("data-theatre-keep"))
      .map((el) => el as HTMLElement);
    for (const el of hidden) el.inert = true;
    const onKey = (e: KeyboardEvent) => {
      // Escape inside a dialog closes that dialog, not sky view.
      if (e.key !== "Escape") return;
      if (exportDialogRef.current?.open || openRef.current) return;
      exitTheatre();
    };
    window.addEventListener("keydown", onKey, true);
    // The page stays at the top (entering scrolled there) so the sky stays
    // fully visible and the toolbar in reach.
    const unlockScroll = lockScroll();
    return () => {
      delete root.dataset.theatre;
      setSkyView(false);
      for (const el of hidden) el.inert = false;
      window.removeEventListener("keydown", onKey, true);
      unlockScroll();
      window.scrollTo({ top: savedScrollRef.current, behavior: "instant" });
    };
  }, [theatre, exitTheatre]);

  // No live sky (reduced motion, or WebGL failing after `?view=sky` already
  // entered): there is nothing to show, so leave sky view.
  useEffect(() => {
    if (theatre && !liveSky) exitTheatre();
  }, [theatre, liveSky, exitTheatre]);

  // The gallery button in sky view pauses play and opens the gallery once
  // the current fade settles (the mint segment must not open mid-crossfade).
  useEffect(() => {
    if (!galleryPending || spinning) return;
    setGalleryPending(false);
    openGallery(galleryTriggerRef.current);
  }, [galleryPending, spinning, openGallery]);

  // Chained on `spinning` rather than a fixed interval: the next fade starts
  // as soon as the previous one settles. A fade freezes while the tab is
  // hidden, and an interval would keep firing reseeds into it.
  useEffect(() => {
    if (!playing || spinning || mintActive) return;
    track("new-aurora", { from: "theatre-play" });
    startReseed(PLAY_FADE);
  }, [playing, spinning, mintActive, startReseed]);

  return (
    <>
      {/* Absolute, not fixed: the pills belong to the top of the page next to
          the hero they act on, and scroll away with it instead of following the
          reader down over the content. No positioned ancestor, so this resolves
          against the initial containing block. */}
      <div
        data-theatre-keep
        // Wraps on narrow screens: in sky view the row holds five controls.
        className="absolute top-4 right-4 z-40 flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-end gap-2"
      >
        {theatre && (
          <button
            type="button"
            onClick={exitTheatre}
            aria-label="Exit sky view"
            title="Exit (Esc)"
            className={`${iconPillClass} transition-opacity duration-800 starting:opacity-0`}
          >
            <span aria-hidden="true">✕</span>
          </button>
        )}
        {CONTRACT_DEPLOYED && (
          <button
            ref={galleryTriggerRef}
            type="button"
            // `spinning` too, not just `open`: this pill is the only route to
            // the mint segment, and entering it mid-crossfade would freeze a
            // snapshot of two blended skies against one seed. The original
            // MintButton carried the same `disabled={spinning}` guard. In
            // sky view the click pauses play and waits for the fade instead
            // (galleryPending), since play keeps `spinning` true.
            disabled={theatre ? open || galleryPending : open || spinning}
            onClick={() => {
              track("gallery-open", { from: theatre ? "theatre" : "hero" });
              if (theatre) {
                setPlaying(false);
                setGalleryPending(true);
              } else {
                openGallery(galleryTriggerRef.current);
              }
            }}
            className={`${pillClass} text-ember`}
          >
            <span className="tabular-nums">
              {theatre ? "gallery & mint" : galleryLabel}
            </span>
          </button>
        )}
        {theatre && (
          // starting: fades the controls in on mount, in step with the page
          // fading out around them.
          <span className="flex items-center gap-2 transition-opacity duration-800 starting:opacity-0">
            <button
              type="button"
              // Disabled mid-fade: the frame on screen is a blend of two
              // skies, and while playing it is about to change anyway.
              disabled={spinning || playing}
              onClick={() => {
                track("aurora-export-open");
                setExportError(null);
                exportDialogRef.current?.showModal();
              }}
              className={pillClass}
            >
              export
            </button>
            <button
              type="button"
              aria-pressed={playing}
              aria-label={playing ? "Pause slideshow" : "Play slideshow"}
              disabled={mintActive}
              onClick={() => setPlaying((p) => !p)}
              className={iconPillClass}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="h-3.5 w-3.5"
                fill="currentColor"
              >
                {playing ? (
                  <path d="M4 3h3v10H4zM9 3h3v10H9z" />
                ) : (
                  <path d="M4 2.5v11l9.5-5.5z" />
                )}
              </svg>
            </button>
          </span>
        )}
        {liveSky && !theatre && (
          <button
            type="button"
            onClick={() => {
              track("theatre-mode", { from: "hero" });
              enterTheatre();
            }}
            aria-label="Open sky view"
            title="Sky view"
            className={iconPillClass}
          >
            {/* Corner brackets: "fill the screen". */}
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
            </svg>
          </button>
        )}
        {liveSky && (
          // The hover is tracked on this wrapper, not the button: the button
          // is disabled during every fade, and some browsers dispatch no
          // mouse events to disabled controls.
          <span
            className="flex"
            onMouseLeave={() => {
              hoverClicksRef.current = 0;
            }}
          >
            <button
              type="button"
              // Locked out for the length of the crossfade (a second click
              // mid-fade would cut the transition short) and while a mint
              // snapshot is frozen (seed-provenance guard above).
              disabled={spinning || mintActive}
              // Was a setTimeout(FADE_MS). That measured wall clock while the
              // fade runs on the renderer's pause-adjusted clock, so once the
              // hero scrolled out of view the lockout lifted on a sky still
              // frozen mid-transition — and the mint path it guards would then
              // capture the old image against the new seed. Wait for the fade
              // itself instead (see startReseed / whenSkySettled).
              onClick={() => {
                track("new-aurora", { from: theatre ? "theatre" : "hero" });
                startReseed();
                hoverClicksRef.current += 1;
                if (hoverClicksRef.current === 3 && !theatre) {
                  track("theatre-mode", { from: "clicks" });
                  enterTheatre();
                }
              }}
              className={pillClass}
            >
              <span
                aria-hidden="true"
                className={
                  spinning ? "inline-block animate-spin" : "inline-block"
                }
              >
                ✦
              </span>
              new aurora
            </button>
          </span>
        )}
      </div>

      {/* Both buttons go through exportAurora, which does not render
          anything yet. Native <dialog> gives the focus trap, Escape and the
          backdrop for free. */}
      <dialog
        ref={exportDialogRef}
        data-theatre-keep
        aria-labelledby="export-aurora-title"
        className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-glass-border bg-ink-raise p-5 text-text backdrop:bg-ink/60"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="export-aurora-title" className="font-display text-lg">
            Export this aurora
          </h2>
          <button
            type="button"
            onClick={() => exportDialogRef.current?.close()}
            aria-label="Close"
            className={iconPillClass}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
        <div className="mt-5 grid gap-6 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-2 text-sm text-muted">Resolution</legend>
            <div className="flex flex-col gap-1.5">
              {EXPORT_RESOLUTIONS.map((r) => (
                <label
                  key={r.label}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-glass-border px-3 py-2 text-sm transition-colors hover:border-text/35 has-checked:border-ember/60 has-checked:bg-ember/8"
                >
                  <input
                    type="radio"
                    name="export-resolution"
                    value={`${r.width}x${r.height}`}
                    checked={r === exportSize}
                    onChange={() => setExportSize(r)}
                    className="accent-ember"
                  />
                  <span className="flex-1">{r.label}</span>
                  <span className="font-mono text-xs text-muted tabular-nums">
                    {r.width} × {r.height}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col justify-center gap-3">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => runExport("image")}
              className={`${buttonPrimary} justify-center disabled:cursor-default disabled:opacity-60`}
            >
              {exporting === "image" ? "Exporting…" : "Export as image"}
            </button>
            <div
              aria-hidden="true"
              className="flex items-center gap-3 text-xs text-muted"
            >
              <span className="h-px flex-1 bg-glass-border" />
              or
              <span className="h-px flex-1 bg-glass-border" />
            </div>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => runExport("video")}
              className={`${buttonSecondary} justify-center disabled:cursor-default disabled:opacity-60`}
            >
              {exporting === "video"
                ? `Rendering… ${Math.round(exportProgress * 100)}%`
                : "Export as video"}
            </button>
          </div>
        </div>
        {exportError && (
          <p role="alert" className="mt-4 text-sm text-ember">
            {exportError}
          </p>
        )}
      </dialog>

      {open && (
        <AuroraModal
          title="aurora, on-chain"
          subtitle={total === null ? "" : `${total} minted`}
          segment={segment}
          onSegment={onSegment}
          showMintSegment={liveSky}
          sealed={sealed}
          onClose={close}
        >
          {/* Both segments stay mounted: after a successful mint the done
              panel holds the only copy of the OpenSea and transaction links
              (one mint per wallet), so a trip to the gallery must not unmount
              it. AuroraModal's focus trap filters unrendered elements. */}
          <div hidden={segment !== "gallery"}>
            <AuroraGallery
              active={segment === "gallery"}
              canLoadSky={liveSky}
              onLoadSky={loadSky}
              // Already in sky view, "load this aurora" does the same thing.
              onOpenSkyView={theatre ? undefined : openInSkyView}
              cacheEpoch={cacheEpoch}
            />
          </div>
          {liveSky && (
            <div hidden={segment !== "mint"}>
              <MintPanel
                active={segment === "mint"}
                onSealedChange={setSealed}
                onMinted={onMinted}
                onLoadSky={loadSky}
              />
            </div>
          )}
        </AuroraModal>
      )}
    </>
  );
}
