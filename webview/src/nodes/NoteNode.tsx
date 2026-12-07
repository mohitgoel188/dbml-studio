import type { Node, NodeProps } from "@xyflow/react";
import type { NoteNodeData } from "../transform";
import "./nodes.css";

type Props = NodeProps<Node<NoteNodeData, "note">>;

/**
 * A DBML named note drawn as a sticky note. Clicking the title jumps to its source; the × (also the
 * right-click menu and the Delete key) removes the note from the file.
 */
export default function NoteNode({ data }: Props) {
  const { note } = data;
  return (
    <div className="dbml-sticky" data-note-offset={note.sourceOffset} data-note-name={note.name}>
      <div className="dbml-sticky__title" data-kind="note" data-offset={note.sourceOffset}>
        <span>{note.name}</span>
        {note.anchor?.name ? (
          <span className="dbml-sticky__anchor" data-tip={`Placed beside ${note.anchor.kind} ${note.anchor.name} by auto-layout`}>
            ↳ {note.anchor.name.split(".").pop()}
          </span>
        ) : null}
        <button
          type="button"
          className="dbml-sticky__delete nodrag"
          aria-label={`Delete note ${note.name}`}
          data-tip="Delete this note from the file"
          data-note-delete={note.sourceOffset}
        >
          ×
        </button>
      </div>
      <div className="dbml-sticky__body">{note.text}</div>
    </div>
  );
}
