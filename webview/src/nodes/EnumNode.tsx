import { Handle, type NodeProps, Position } from "@xyflow/react";
import type { Node } from "@xyflow/react";
import { useContext } from "react";
import { DetailContext } from "../detailContext";
import type { EnumNodeData } from "../transform";
import "./nodes.css";

type Props = NodeProps<Node<EnumNodeData, "enum">>;

export default function EnumNode({ data }: Props) {
  const model = data.enum;
  const level = useContext(DetailContext);
  return (
    <div className="dbml-node">
      <Handle type="target" position={Position.Left} id="__enum" />
      <div className="dbml-node__header" data-kind="enum" data-offset={model.sourceOffset}>
        enum {model.name}
      </div>
      {level === "all"
        ? model.values.map((v) => (
            <div className="dbml-enum__value" key={v}>
              {v}
            </div>
          ))
        : null}
    </div>
  );
}
