import {
  useEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type WheelEvent,
} from "react";
import "./hardware.css";
import { tick, wakeAudio } from "./sound";
import {
  angleOf,
  hold,
  marksOf,
  marksPassed,
  settle,
  shareOf,
  SHARE_PER_PIXEL,
  valueAt,
  type Range,
} from "./turn";

// One notch of a mouse wheel is one mark.
const WHEEL_PER_MARK = 100;
// Page Up and Page Down move a tenth of the sweep.
const PAGE = 0.1;
// Holding Shift while dragging.
const FINE = 0.1;

/** The parts of a knob, without the marks around it. */
function KnobBody({ angle }: { angle: number }) {
  const turned = { transform: `rotate(${angle}deg)` };
  return (
    <>
      <div className="knob-base" />
      <div className="knob-ridges" style={turned} />
      <div className="knob-face" />
      <div className="knob-pointer" style={turned} />
    </>
  );
}

/** A copy too small to turn, which only shows where the knob stands. */
export function SmallKnob({ value, range }: { value: number; range: Range }) {
  return (
    <div className="knob-small" aria-hidden="true">
      <svg className="knob-marks" viewBox="-50 -50 100 100">
        {marksOf(range).map(
          ({ value, major }) =>
            major && (
              <line
                key={value}
                y1={-49}
                y2={-42}
                transform={`rotate(${angleOf(value, range)})`}
              />
            ),
        )}
      </svg>
      <KnobBody angle={angleOf(value, range)} />
    </div>
  );
}

/** Dragging up turns the knob forward and dragging down turns it back. */
export function Knob({
  label,
  value,
  range,
  valueText,
  onGrab,
  onChange,
  onReset,
}: {
  label: string;
  value: number;
  range: Range;
  valueText?: string;
  onGrab?: () => void;
  onChange: (value: number) => void;
  /** Double click. */
  onReset?: () => void;
}) {
  // The un-settled value, so slow movements smaller than a step add up.
  const raw = useRef(value);
  const sent = useRef(value);
  useEffect(() => {
    if (value !== sent.current) raw.current = sent.current = value;
  }, [value]);
  const dragY = useRef(0);
  // Kept between renders, because the time knob turns every frame.
  const dial = useMemo(
    () => (
      <svg className="knob-marks" viewBox="-50 -50 100 100" aria-hidden="true">
        {marksOf(range).map(({ value, major }) => (
          <line
            key={value}
            y1={-49.5}
            y2={major ? -42.5 : -45.5}
            className={major ? "knob-major" : undefined}
            transform={`rotate(${angleOf(value, range)})`}
          />
        ))}
      </svg>
    ),
    [range],
  );

  /** The settled value before an endless range wraps it. */
  const unwrapped = (v: number) =>
    range.min + Math.round((v - range.min) / range.step) * range.step;

  const moveTo = (target: number) => {
    const from = unwrapped(raw.current);
    raw.current = hold(target, range);
    const next = settle(raw.current, range);
    if (next === sent.current) return;
    const atEnd = !range.endless && (next === range.min || next === range.max);
    tick(marksPassed(from, unwrapped(raw.current), range), atEnd);
    // Kept to one lap, so hours of turning do not wear down the precision.
    if (range.endless) raw.current += next - unwrapped(raw.current);
    sent.current = next;
    onChange(next);
  };
  const turnBy = (share: number) =>
    moveTo(valueAt(shareOf(raw.current, range) + share, range));

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const pixels = dragY.current - e.clientY;
    dragY.current = e.clientY;
    turnBy(pixels * SHARE_PER_PIXEL * (e.shiftKey ? FINE : 1));
  };

  const onWheel = (e: WheelEvent) => {
    // Pinch zoom, or a sideways scroll of the row of knobs.
    if (e.ctrlKey || e.deltaY === 0) return;
    onGrab?.();
    const gaps = marksOf(range).length - (range.endless ? 0 : 1);
    turnBy(-e.deltaY / WHEEL_PER_MARK / gaps);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const { min, max, step, endless } = range;
    // From the value on show, not from a drag that stopped between two steps.
    const at = sent.current;
    const page = (way: 1 | -1) => {
      const target = valueAt(shareOf(at, range) + way * PAGE, range);
      // At least one step, on a knob that has fewer than ten.
      return way * Math.max(way * (target - at), step) + at;
    };
    const targets: Record<string, number> = {
      ArrowUp: at + step,
      ArrowRight: at + step,
      ArrowDown: at - step,
      ArrowLeft: at - step,
      PageUp: page(1),
      PageDown: page(-1),
      Home: min,
      End: endless ? max - step : max,
    };
    const target = targets[e.key];
    if (target === undefined) return;
    e.preventDefault();
    void wakeAudio();
    onGrab?.();
    raw.current = at;
    moveTo(target);
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={range.min}
      aria-valuemax={range.endless ? range.max - range.step : range.max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className="knob"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragY.current = e.clientY;
        void wakeAudio();
        onGrab?.();
      }}
      onPointerMove={onPointerMove}
      // Safari on touch screens only allows audio once the finger lifts.
      onPointerUp={() => void wakeAudio()}
      onDoubleClick={
        onReset &&
        (() => {
          tick(1);
          onReset();
        })
      }
      onWheel={onWheel}
      onKeyDown={onKeyDown}
    >
      {dial}
      <KnobBody angle={angleOf(value, range)} />
    </div>
  );
}
