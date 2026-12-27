import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { closeIcon } from "../hardware/icons";
import { pressSound } from "../hardware/sound";
import { RoundFace } from "../hardware/Toolbar";
import { lockScroll } from "../lib/scrollLock";
import { FOCUSABLE_SELECTOR, nextFocusIndex } from "../lib/focusCycle";

export type Segment = "gallery" | "mint";

type AuroraModalProps = {
  title: string;
  subtitle?: string;
  segment: Segment;
  onSegment: (next: Segment) => void;
  showMintSegment: boolean;
  // Once the wallet has the transaction, closing is unrecoverable — the
  // success panel's OpenSea/tx links are the only place they appear, and
  // one-mint-per-wallet means reopening cannot get them back. While sealed,
  // every dismissal path (backdrop, Escape, ✕) and the segment control are
  // shut off. (Was MintButton's mintingRef; now raised by MintPanel.)
  sealed: boolean;
  onClose: () => void;
  children: React.ReactNode;
};

export function AuroraModal({
  title,
  subtitle,
  segment,
  onSegment,
  showMintSegment,
  sealed,
  onClose,
  children,
}: AuroraModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // The Escape listener is installed once per open and would otherwise close
  // over a stale `sealed`.
  const sealedRef = useRef(sealed);
  sealedRef.current = sealed;

  const close = useCallback(() => {
    if (sealedRef.current) return;
    onClose();
  }, [onClose]);

  // Escape + focus trap + body scroll lock, one installation covering both
  // segments.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close(); // no-ops while sealed
        return;
      }
      if (e.key !== "Tab") return;

      // aria-modal tells assistive tech the background is inert but does
      // nothing to the tab order — Tab would walk out into the page behind
      // the backdrop. Queried on each keypress, not cached: the contents
      // change with every phase.
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => {
        // The inactive segment stays mounted under `hidden` so a completed
        // mint's links survive a trip to the gallery — but
        // `button:not([disabled])` still matches inside a hidden subtree, so
        // filter on actual layout.
        const rect = el.getBoundingClientRect();
        return rect.width > 0 || rect.height > 0;
      });

      if (focusable.length === 0) {
        // Every control is gone or disabled (mid-mint). preventDefault alone
        // isn't enough: a blocked backdrop click blurs to <body>, and Tab
        // from there would land on the page behind the modal.
        e.preventDefault();
        if (!dialog.contains(document.activeElement)) dialog.focus();
        return;
      }

      const active = document.activeElement as HTMLElement | null;
      const activeIndex =
        active && dialog.contains(active) ? focusable.indexOf(active) : -1;
      const target = nextFocusIndex(focusable.length, activeIndex, e.shiftKey);
      if (target === null) return;
      e.preventDefault();
      focusable[target].focus();
    };

    document.addEventListener("keydown", onKey);
    // Not overflow: hidden, which hides the scrollbar and shifts the page
    // sideways (see scrollLock.ts).
    const unlockScroll = lockScroll();
    return () => {
      document.removeEventListener("keydown", onKey);
      unlockScroll();
    };
  }, [close]);

  // Move focus into the dialog on mount only — re-running on segment change
  // would yank focus back to ✕ mid-tab.
  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  // Sealing unmounts the ✕, so whatever was focused disappears and focus
  // falls to <body>, outside the trap. Catch it on the dialog itself.
  useEffect(() => {
    if (!sealed) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
  }, [sealed]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      // z-60 clears the nav (z-50), matching RecordingPreview.
      className="fixed inset-0 z-60 flex items-center justify-center bg-ink/50 p-4 sm:p-8"
      onClick={close}
    >
      <div
        ref={dialogRef}
        // Focus target of last resort while sealed; -1 keeps it out of the
        // tab cycle itself.
        tabIndex={-1}
        className="frosted frosted-dialog flex max-h-[85svh] w-full max-w-4xl flex-col rounded-2xl p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
        onClickCapture={pressSound}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg text-text">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 font-mono text-xs text-muted">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 max-sm:w-full">
            {showMintSegment && (
              <div className="selector">
                {/* aria-pressed also drives the look: the selected key stays
                    pressed in and lit, so neither a screen reader nor
                    someone who can't tell the colours apart misses it. */}
                <button
                  type="button"
                  aria-pressed={segment === "gallery"}
                  disabled={sealed}
                  onClick={() => onSegment("gallery")}
                  className="plate plate-small"
                >
                  gallery
                </button>
                <button
                  type="button"
                  aria-pressed={segment === "mint"}
                  disabled={sealed}
                  onClick={() => onSegment("mint")}
                  className="plate plate-small"
                >
                  mint yours
                </button>
              </div>
            )}
            {/* Hidden entirely while sealed — a disabled button would still
                invite the click that must not land. */}
            {!sealed && (
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                aria-label="Close"
                className="round"
              >
                <RoundFace icon={closeIcon} />
              </button>
            )}
          </div>
        </div>
        <div className="-m-1 min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
