import type { NodeTypes } from "@xyflow/react";
import EnumNode from "./EnumNode";
import GroupCardNode from "./GroupCardNode";
import NoteNode from "./NoteNode";
import TableNode from "./TableNode";

export const nodeTypes: NodeTypes = {
  table: TableNode,
  enum: EnumNode,
  note: NoteNode,
  groupCard: GroupCardNode,
};
