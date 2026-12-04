import type { Node, NodeProps } from "@xyflow/react";
import type { NoteNodeData } from "../transform";
import "./nodes.css";

type Props = NodeProps<Node<NoteNodeData, "note">>;

/** A DBML named note drawn as a sticky note. Clicking the title jumps to its source. */
export default function NoteNode({ data }: Props) {
  const { note } = data;
  return (
    <div className="dbml-sticky">
      <div className="dbml-sticky__title" data-kind="note" data-offset={note.sourceOffset}>
        {note.name}
      </div>
      <div className="dbml-sticky__body">{note.text}</div>
    </div>
  );
}
