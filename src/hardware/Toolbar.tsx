import type { ComponentProps, ReactNode } from "react";
import { Icon } from "./icons";
import "./hardware.css";
import { pressSound } from "./sound";

/** The frosted bar along the bottom of a studio. Pass `[--key-space:1rem]`
 *  from the width where everything fits in one row: the keys are lower than
 *  the knobs, and it centres them on the same line. */
export function Toolbar({
  children,
  keys,
  className,
}: {
  children: ReactNode;
  keys?: ReactNode;
  className: string;
}) {
  return (
    <div
      className={`frosted pointer-events-auto flex max-w-full flex-wrap items-start justify-center gap-x-4 gap-y-3 rounded-2xl px-3 py-4 md:px-5 ${className}`}
      onClickCapture={pressSound}
    >
      {/* Always one row. Where it does not fit it scrolls sideways, which does
          not get in the way of turning a knob up or down. */}
      <div className="flex max-w-full items-start gap-4 overflow-x-auto p-1 [scrollbar-width:none]">
        {children}
      </div>
      {keys && <div className="flex items-start gap-2 p-1">{keys}</div>}
    </div>
  );
}

/** A control with its label. The control is centred in the height of a knob,
 *  so controls of any size line up. */
export function Control({
  children,
  label,
}: {
  children: ReactNode;
  label: ReactNode;
}) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-2 text-xs whitespace-nowrap text-muted">
      <div className="flex h-20 items-center">{children}</div>
      {label}
    </div>
  );
}

export function Readout({ label, value }: { label: string; value: string }) {
  return (
    <span>
      {label} <span className="font-mono text-text tabular-nums">{value}</span>
    </span>
  );
}

export function Divider() {
  return <div aria-hidden="true" className="h-20 w-px shrink-0 bg-text/10" />;
}

/** A key that opens a panel. It is a small plate with a copy of each control in
 *  there, so what they are set to can be seen while the panel is closed. */
export function SetKey({
  label,
  panel,
  open,
  children,
  onClick,
}: {
  label: ReactNode;
  /** The id of the panel. */
  panel: string;
  open: boolean;
  /** One Window, three or four of these and SmallKnobs, or five SmallKnobs. */
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={open ? panel : undefined}
      onClick={onClick}
      className="key set"
    >
      <span className="key-slot">
        <span className="key-cap">
          {children}
          <span className="set-light" />
        </span>
      </span>
      <span>{label}</span>
    </button>
  );
}

/** The panel over the bar that a SetKey opens. */
export function SetPanel({
  id,
  name,
  children,
}: {
  id: string;
  name: string;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      role="group"
      aria-label={name}
      className="set-panel frosted pointer-events-auto max-w-full rounded-2xl px-3 py-4 md:px-5"
    >
      <div className="flex items-start gap-4 overflow-x-auto p-1 [scrollbar-width:none]">
        {children}
      </div>
    </div>
  );
}

/** The face of a control that leaves: flat and round, so it does not look like
 *  the metal keys that act on the picture. */
export function RoundFace({ icon }: { icon: ReactNode }) {
  return (
    <span className="round-face">
      <Icon>{icon}</Icon>
    </span>
  );
}

/** A metal push button with its label underneath. */
export function Key({
  icon,
  lit = false,
  children,
  ...button
}: ComponentProps<"button"> & { icon: ReactNode; lit?: boolean }) {
  return (
    <button type="button" {...button} className={`key ${lit ? "key-lit" : ""}`}>
      <span className="key-slot">
        <span className="key-cap">
          <Icon>{icon}</Icon>
        </span>
      </span>
      <span aria-live="polite">{children}</span>
    </button>
  );
}
