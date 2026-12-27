import "./hardware.css";
import { clack } from "./sound";

export function SlideSwitch({
  label,
  on,
  disabled,
  onChange,
}: {
  label: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        void clack(!on);
        onChange(!on);
      }}
      className="slide"
    >
      <span aria-hidden="true" className="slide-cap" />
    </button>
  );
}
