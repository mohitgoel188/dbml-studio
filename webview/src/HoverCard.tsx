import { type MouseEvent as ReactMouseEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Card, columnCard, type RelationLine, tableCard } from "./cardModel";
import { Icon } from "./icons";
import type { SchemaModel } from "./schema";

/** Long enough that sweeping the pointer across a table does not flash a card per row. */
const HOVER_DELAY_MS = 250;
const GAP = 10;
const EDGE_GAP = 8;

interface Anchor {
  card: Card;
  /** Horizontal extent of the hovered node, so the card sits beside the table, not over it. */
  left: number;
  right: number;
  top: number;
}

/**
 * Detail cards for tables and columns. Mark an element with `data-card="table" | "column"` plus
 * `data-table` (and `data-column`); the card is built from the schema when the pointer rests there.
 */
export function useHoverCard(schema: SchemaModel | null) {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const current = useRef<Element | null>(null);
  const schemaRef = useRef(schema);
  schemaRef.current = schema;

  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    current.current = null;
    setAnchor(null);
  }, []);

  const onMouseOver = useCallback(
    (event: ReactMouseEvent) => {
      const el = (event.target as HTMLElement).closest?.("[data-card]") ?? null;
      if (el === current.current) return;
      hide();
      if (!el) return;
      current.current = el;
      timer.current = window.setTimeout(() => {
        const s = schemaRef.current;
        const table = el.getAttribute("data-table") ?? "";
        const column = el.getAttribute("data-column");
        const card = !s ? null : el.getAttribute("data-card") === "column" && column ? columnCard(s, table, column) : tableCard(s, table);
        if (!card || !el.isConnected) return;
        const node = (el.closest(".react-flow__node") ?? el).getBoundingClientRect();
        setAnchor({ card, left: node.left, right: node.right, top: el.getBoundingClientRect().top });
      }, HOVER_DELAY_MS);
    },
    [hide],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { anchor, onMouseOver, hide };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="dbml-card__section">
      <div className="dbml-card__label">{title}</div>
      {children}
    </div>
  );
}

const Empty = ({ children }: { children: string }) => <div className="dbml-card__empty">{children}</div>;

function Relation({ line, showLocal }: { line: RelationLine; showLocal: boolean }) {
  return (
    <div className="dbml-card__line">
      {showLocal ? <code>{line.local}</code> : null}
      <span aria-hidden="true">{line.direction === "out" ? "→" : "←"}</span>
      <code>{line.remote}</code>
      <span className="dbml-card__meta">{line.cardinality}</span>
    </div>
  );
}

function CardBody({ card }: { card: Card }) {
  const isColumn = card.kind === "column";
  return (
    <>
      <div className="dbml-card__head">
        <Icon name={isColumn ? "column" : "table"} />
        <div>
          <div className="dbml-card__title">{card.title}</div>
          <div className={isColumn ? "dbml-card__type" : "dbml-card__subtitle"}>{card.subtitle}</div>
        </div>
      </div>
      {isColumn && card.flags.length > 0 ? (
        <div className="dbml-card__chips">
          {card.flags.map((f) => (
            <span key={f} className="dbml-card__chip">
              {f}
            </span>
          ))}
        </div>
      ) : null}
      {isColumn && card.defaultValue ? (
        <Section title="Default">
          <code>{card.defaultValue}</code>
        </Section>
      ) : null}
      <Section title="Note">{card.note ? <div className="dbml-card__note">{card.note}</div> : <Empty>No note</Empty>}</Section>
      {card.relations.length > 0 ? (
        <Section title={`Relations (${card.relations.length})`}>
          {card.relations.map((r, i) => (
            <Relation key={i} line={r} showLocal={!isColumn} />
          ))}
        </Section>
      ) : null}
      <Section title="Indexes">
        {card.indexes.length > 0 ? (
          card.indexes.map((ix, i) => (
            <div key={i} className="dbml-card__line">
              <code>{ix.columns}</code>
              {ix.flags.map((f) => (
                <span key={f} className="dbml-card__meta">
                  {f}
                </span>
              ))}
              {ix.name ? <span className="dbml-card__meta">{ix.name}</span> : null}
            </div>
          ))
        ) : (
          <Empty>No indexes</Empty>
        )}
      </Section>
      <div className="dbml-card__hint">Click to jump to the source</div>
    </>
  );
}

/** Beside the hovered table (right, or left when there is no room), kept inside the window. */
export function HoverCard({ anchor }: { anchor: Anchor | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !anchor) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    const right = anchor.right + GAP;
    const left = right + w <= window.innerWidth - EDGE_GAP ? right : Math.max(EDGE_GAP, anchor.left - GAP - w);
    const top = Math.max(EDGE_GAP, Math.min(anchor.top - 8, window.innerHeight - h - EDGE_GAP));
    setPos({ left, top });
  }, [anchor]);
  if (!anchor) return null;
  return (
    <div
      ref={ref}
      className="dbml-card"
      role="tooltip"
      aria-label={`${anchor.card.kind === "column" ? "Column" : "Table"} ${anchor.card.title}`}
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
    >
      <CardBody card={anchor.card} />
    </div>
  );
}
