import { useEffect, useId, useRef, type ReactNode } from "react";
import "./hardware.css";
import { press } from "./sound";

/** A row of keys with one held down, for a setting with so few values that each
 *  can show what it does. */
export function Picker({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: number;
  choices: { value: number; name: string; face: ReactNode }[];
  onChange: (value: number) => void;
}) {
  const group = useId();
  const row = useRef<HTMLDivElement>(null);
  // On a phone the row is wider than the screen.
  useEffect(() => {
    row.current
      ?.querySelector(":checked")
      ?.parentElement?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);
  return (
    <div ref={row} role="radiogroup" aria-label={label} className="picker">
      {choices.map((choice) => (
        <label key={choice.value} className="choice">
          <input
            type="radio"
            name={group}
            className="sr-only"
            checked={choice.value === value}
            onChange={() => {
              press();
              onChange(choice.value);
            }}
          />
          <span className="key-slot">
            <span className="key-cap">
              <Window>{choice.face}</Window>
              {choice.name}
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}

/** An opening in a key, with a picture or a symbol behind it. */
export function Window({ children }: { children: ReactNode }) {
  return (
    <span className="window" aria-hidden="true">
      {children}
    </span>
  );
}

/** A line drawing inside 100 x 100 around (0, 0). */
export function Glyph({ path }: { path: string }) {
  return (
    <svg className="symbol" viewBox="-50 -50 100 100">
      <path d={path} />
    </svg>
  );
}
