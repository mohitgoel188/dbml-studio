import { Panel } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { DETAIL_LABELS, DETAIL_LEVELS, type DetailLevel } from "./detail";
import type { ExportFormat } from "./exportImage";
import { Icon } from "./icons";

export interface ToolbarProps {
  detail: DetailLevel;
  onDetail: (level: DetailLevel) => void;
  onAutoLayout: () => void;
  onAddNote: () => void;
  onExport: (format: ExportFormat) => void;
  busy: boolean;
}

const SHORT_LABELS: Record<DetailLevel, string> = { names: "Names", keys: "Keys", all: "All" };

function ExportMenu({ onExport, busy }: { onExport: (f: ExportFormat) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as globalThis.Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  const pick = (format: ExportFormat) => {
    setOpen(false);
    onExport(format);
  };
  return (
    <div className="dbml-menu" ref={ref}>
      <button
        type="button"
        className="dbml-tool"
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        data-tip="Export the whole diagram as an image"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="export" />
        <span>Export</span>
        <Icon name="chevron" />
      </button>
      {open ? (
        <div className="dbml-menu__list" role="menu">
          <button type="button" role="menuitem" onClick={() => pick("png")}>
            PNG image (2×)
          </button>
          <button type="button" role="menuitem" onClick={() => pick("svg")}>
            SVG vector
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The floating top bar: detail level, layout, sticky notes and export. */
export function Toolbar({ detail, onDetail, onAutoLayout, onAddNote, onExport, busy }: ToolbarProps) {
  return (
    <Panel position="top-center" className="dbml-toolbar" aria-label="Diagram tools">
      <div className="dbml-segment" role="radiogroup" aria-label="Detail level">
        {DETAIL_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            role="radio"
            aria-checked={detail === level}
            aria-label={DETAIL_LABELS[level]}
            data-tip={DETAIL_LABELS[level]}
            className={detail === level ? "is-active" : undefined}
            disabled={busy}
            onClick={() => onDetail(level)}
          >
            {SHORT_LABELS[level]}
          </button>
        ))}
      </div>
      <span className="dbml-toolbar__divider" aria-hidden="true" />
      <button
        type="button"
        className="dbml-tool"
        onClick={onAutoLayout}
        disabled={busy}
        data-tip="Re-arrange all tables to fit the canvas"
      >
        <Icon name="layout" />
        <span>Auto-layout</span>
      </button>
      <button
        type="button"
        className="dbml-tool"
        onClick={onAddNote}
        aria-label="Add note"
        data-tip="Add a sticky note (or double-click the canvas)"
      >
        <Icon name="note" />
        <span>Note</span>
      </button>
      <span className="dbml-toolbar__divider" aria-hidden="true" />
      <ExportMenu onExport={onExport} busy={busy} />
    </Panel>
  );
}
