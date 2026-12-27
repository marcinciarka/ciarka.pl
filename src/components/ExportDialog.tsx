import { useState, type RefObject } from "react";
import { imageIcon, closeIcon, videoIcon } from "../hardware/icons";
import { Knob } from "../hardware/Knob";
import { pressSound } from "../hardware/sound";
import { Control, Key, RoundFace } from "../hardware/Toolbar";
import type { Range } from "../hardware/turn";
import {
  EXPORT_RESOLUTIONS,
  type ExportKind,
  type ExportSize,
} from "../lib/exportImage";
import { formatTimeLeft } from "../lib/format";

const LAST = EXPORT_RESOLUTIONS.length - 1;
const SIZES: Range = { min: 0, max: LAST, step: 1 };
const LEDS = 24;

// The export dialog of the aurora studio and the optics shaders. Native
// <dialog> gives the focus trap, Escape and the backdrop for free.
export function ExportDialog({
  ref,
  title,
  note,
  onExport,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  title: string;
  note?: string;
  /** Rejects with a message meant for the reader. */
  onExport: (
    kind: ExportKind,
    size: ExportSize,
    onProgress: (done: number) => void,
  ) => Promise<void>;
}) {
  const [index, setIndex] = useState(0);
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [progress, setProgress] = useState(0);
  const [timeLeft, setTimeLeft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const run = async (kind: ExportKind) => {
    setExporting(kind);
    setProgress(0);
    setTimeLeft("estimating time left");
    setError(null);
    // Timed from the first percent on, because the first few frames also wait
    // for the encoder to start and would make the rest look far slower.
    let first: { at: number; done: number } | null = null;
    let shown = 0;
    const update = (done: number) => {
      setProgress(done);
      // Once per percent, or the number would never hold still.
      const percent = Math.floor(done * 100);
      if (percent === shown) return;
      shown = percent;
      const at = performance.now();
      if (first) {
        const perShare = (at - first.at) / (done - first.done);
        setTimeLeft(formatTimeLeft((perShare * (1 - done)) / 1000));
      } else first = { at, done };
    };
    try {
      await onExport(kind, EXPORT_RESOLUTIONS[index], update);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setExporting(null);
    }
  };
  const percent = Math.round(progress * 100);

  return (
    <dialog
      ref={ref}
      onClose={() => setError(null)}
      onClickCapture={pressSound}
      data-theatre-keep
      aria-labelledby="export-title"
      className="frosted frosted-dialog m-auto w-[min(38rem,calc(100vw-2rem))] rounded-2xl p-5 text-text backdrop:bg-ink/40"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="export-title" className="font-display text-lg">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close"
          className="round"
        >
          <RoundFace icon={closeIcon} />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-5">
        <Control label="size">
          <Knob
            label="Size"
            // Counted from the bottom, so dragging up moves up the list.
            value={LAST - index}
            range={SIZES}
            valueText={EXPORT_RESOLUTIONS[index].label}
            onChange={(next) => setIndex(LAST - next)}
          />
        </Control>
        <fieldset className="display order-first min-w-0 grow basis-60 sm:order-none">
          <legend className="sr-only">Resolution</legend>
          {EXPORT_RESOLUTIONS.map((r, i) => (
            <label key={r.label} className="display-row">
              <input
                type="radio"
                name="export-resolution"
                value={`${r.width}x${r.height}`}
                checked={i === index}
                onChange={() => setIndex(i)}
                className="led"
              />
              <span className="flex-1">{r.label}</span>
              <span className="tabular-nums">
                {r.width} × {r.height}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex items-start gap-2 [--key-space:1rem]">
          <Key
            icon={imageIcon}
            lit={exporting === "image"}
            disabled={exporting !== null}
            onClick={() => run("image")}
          >
            image
          </Key>
          <Key
            icon={videoIcon}
            lit={exporting === "video"}
            disabled={exporting !== null}
            onClick={() => run("video")}
          >
            video
          </Key>
        </div>
      </div>

      {/* Keeps its height while empty, so that the dialog doesn't jump. */}
      <p className="mt-3 flex h-4 justify-between gap-3 text-xs text-muted tabular-nums">
        {exporting === "video" && (
          <>
            <span>Rendering the video, {percent}%</span>
            <span>{timeLeft}</span>
          </>
        )}
      </p>
      {/* Dark until a video renders, like the meter of an idle amplifier. */}
      <div
        role="progressbar"
        aria-label="Video progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={exporting === "video" ? percent : 0}
        className="meter mt-1.5"
      >
        {Array.from({ length: LEDS }, (_, i) => (
          <span
            key={i}
            data-on={
              (exporting === "video" && progress * LEDS > i) || undefined
            }
          />
        ))}
      </div>
      {note && <p className="mt-3 text-xs text-muted">{note}</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-ember">
          {error}
        </p>
      )}
    </dialog>
  );
}
