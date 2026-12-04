import { Handle, type NodeProps, Position } from "@xyflow/react";
import type { Node } from "@xyflow/react";
import { useContext } from "react";
import { readableInkOn } from "../colour";
import { visibleColumns } from "../detail";
import { DetailContext } from "../detailContext";
import { HighlightContext } from "../highlight";
import { columnRowId, type TableNodeData } from "../transform";
import { BADGES, type BadgeKind } from "./badges";
import "./nodes.css";

type Props = NodeProps<Node<TableNodeData, "table">>;

function Badge({ kind }: { kind: BadgeKind }) {
  const badge = BADGES[kind];
  return (
    <span
      className="dbml-badge"
      style={{ background: badge.bg, color: badge.fg }}
      data-tip={badge.title}
      aria-label={badge.title}
    >
      {badge.label}
    </span>
  );
}

export default function TableNode({ data }: Props) {
  const { table } = data;
  const highlight = useContext(HighlightContext);
  const level = useContext(DetailContext);
  const shown = visibleColumns(table, new Set(data.keyColumns ?? []), level);
  const shownNames = new Set(shown.map((c) => c.name));
  // Columns hidden by the detail level still anchor edges: their handles move onto the header, so a
  // relation stays drawn (to the table) instead of React Flow dropping it for a missing handle.
  const hidden = table.columns.filter((c) => !shownNames.has(c.name));
  const headerStyle = table.headerColor
    ? { background: table.headerColor, color: readableInkOn(table.headerColor) }
    : undefined;
  return (
    <div className="dbml-node">
      <div
        className="dbml-node__header"
        style={headerStyle}
        data-kind="table"
        data-offset={table.sourceOffset}
        data-card="table"
        data-table={table.key}
        data-colour-kind="table"
        data-colour-offset={table.sourceOffset}
      >
        {hidden.map((col) => (
          <span key={col.name} className="dbml-header-handles">
            <Handle type="target" position={Position.Left} id={col.name} />
            <Handle type="source" position={Position.Right} id={col.name} />
          </span>
        ))}
        {table.name}
        {table.alias ? <span className="dbml-node__alias"> ({table.alias})</span> : null}
        {table.note ? (
          <span className="dbml-node__note-mark" aria-label="Has a note">
            ⓘ
          </span>
        ) : null}
      </div>
      {shown.map((col) => (
        <div
          className={
            highlight.columns.has(columnRowId(table.key, col.name))
              ? "dbml-row dbml-row--highlight"
              : "dbml-row"
          }
          key={col.name}
          data-kind="column"
          data-table={table.key}
          data-column={col.name}
          data-offset={col.sourceOffset}
          data-card="column"
        >
          <Handle type="target" position={Position.Left} id={col.name} />
          {col.pk ? <Badge kind="pk" /> : null}
          {col.unique ? <Badge kind="u" /> : null}
          {col.notNull ? <Badge kind="nn" /> : null}
          {col.increment ? <Badge kind="ai" /> : null}
          <span className="dbml-row__name">
            {col.name}
            {col.note ? (
              <span className="dbml-row__note-mark" aria-label="Has a note">
                ⓘ
              </span>
            ) : null}
          </span>
          <span className="dbml-row__type">{col.type}</span>
          <Handle type="source" position={Position.Right} id={col.name} />
        </div>
      ))}
      {level === "all" && table.indexes.length > 0 ? (
        <div className="dbml-node__indexes">
          {table.indexes.map((idx) => (
            <div className="dbml-index" key={idx.sourceOffset} data-kind="index" data-offset={idx.sourceOffset}>
              {idx.pk ? <Badge kind="pk" /> : null}
              {idx.unique ? <Badge kind="u" /> : null}
              <span>{idx.columns.join(", ")}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
