import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import { readableInkOn } from "../colour";
import type { GroupCardData } from "../transform";
import "./nodes.css";

type Props = NodeProps<Node<GroupCardData, "groupCard">>;

/** Stand-in for a collapsed TableGroup. Edges to its tables attach here; the chevron expands it. */
export default function GroupCardNode({ data }: Props) {
  const { group, tableCount } = data;
  const style = group.color ? { background: group.color, color: readableInkOn(group.color) } : undefined;
  return (
    <div className="dbml-node dbml-group-card">
      <Handle type="target" position={Position.Left} />
      <div
        className="dbml-node__header"
        style={style}
        data-kind="group"
        data-offset={group.sourceOffset}
        data-tip={group.note}
        data-colour-kind="group"
        data-colour-offset={group.sourceOffset}
      >
        <button
          type="button"
          className="dbml-group-toggle"
          data-group-toggle={group.name}
          data-tip="Expand group"
          aria-label={`Expand ${group.name}`}
        >
          ▸
        </button>
        {group.name}
      </div>
      <div className="dbml-row dbml-group-card__count">
        {tableCount} {tableCount === 1 ? "table" : "tables"}
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
