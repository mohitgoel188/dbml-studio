import { useEffect, useRef, useState } from "react";

export interface ColourTarget {
  kind: "table" | "group";
  offset: number;
  x: number;
  y: number;
}

/** A spread of mid-tone hues that keep readable header ink in both light and dark editor schemes. */
export const PRESET_COLOURS = [
  "#c0392b", "#d35400", "#e67e22", "#f1c40f", "#27ae60", "#16a085",
  "#2980b9", "#1e69fd", "#8e44ad", "#c2185b", "#7f8c8d", "#34495e",
] as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * The right-click colour picker for table headers and groups. A custom popover rather than
 * `<input type="color">`, whose native dialog cannot open in JCEF's offscreen browser.
 */
export function ColourPalette({
  target,
  onPick,
  onClose,
}: {
  target: ColourTarget;
  onPick: (colour: string) => void;
  onClose: () => void;
}) {
  const [hex, setHex] = useState("#");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as globalThis.Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const label = target.kind === "table" ? "Header colour" : "Group colour";
  return (
    <div
      ref={ref}
      className="dbml-palette"
      role="dialog"
      aria-label={label}
      style={{ left: target.x, top: target.y }}
    >
      <div className="dbml-palette__title">{label}</div>
      <div className="dbml-palette__grid">
        {PRESET_COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            className="dbml-palette__swatch"
            style={{ background: c }}
            aria-label={c}
            data-tip={c}
            onClick={() => onPick(c)}
          />
        ))}
      </div>
      <form
        className="dbml-palette__custom"
        onSubmit={(e) => {
          e.preventDefault();
          if (HEX.test(hex)) onPick(hex.toLowerCase());
        }}
      >
        <input
          aria-label="Custom hex colour"
          value={hex}
          maxLength={7}
          onChange={(e) => setHex(e.target.value)}
          spellCheck={false}
        />
        <button type="submit" disabled={!HEX.test(hex)}>
          Set
        </button>
      </form>
    </div>
  );
}
