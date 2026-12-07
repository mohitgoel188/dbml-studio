export type Cardinality =
  | "ONE_TO_ONE"
  | "ONE_TO_MANY"
  | "MANY_TO_ONE"
  | "MANY_TO_MANY";

export interface ColumnModel {
  name: string;
  type: string;
  pk: boolean;
  unique: boolean;
  notNull: boolean;
  increment: boolean;
  default?: string;
  note?: string;
  sourceOffset: number;
}

export interface IndexModel {
  columns: string[];
  pk: boolean;
  unique: boolean;
  name?: string;
  sourceOffset: number;
}

export interface TableModel {
  key: string;
  name: string;
  alias?: string;
  note?: string;
  columns: ColumnModel[];
  indexes: IndexModel[];
  sourceOffset: number;
  headerColor?: string;
}

export interface EnumModel {
  key: string;
  name: string;
  values: string[];
  sourceOffset: number;
}

export interface RelationModel {
  fromTable: string;
  fromColumns: string[];
  toTable: string;
  toColumns: string[];
  cardinality: Cardinality;
  resolved: boolean;
  sourceOffset: number;
  color?: string;
}

export interface GroupModel {
  name: string;
  tableKeys: string[];
  sourceOffset: number;
  color?: string;
  note?: string;
}

/** A top-level named note (`Note name { '''…''' }`), drawn as a sticky note. */
export interface StickyNoteModel {
  name: string;
  text: string;
  sourceOffset: number;
  /**
   * From a `// anchor: …` comment above the note (plain DBML comment, so other tools ignore it).
   * Absent means the diagram: auto-layout pins the note at the top right.
   */
  anchor?: NoteAnchor;
}

export interface NoteAnchor {
  kind: "diagram" | "table" | "group";
  name?: string;
}

export interface SchemaModel {
  tables: TableModel[];
  enums: EnumModel[];
  relations: RelationModel[];
  groups: GroupModel[];
  parseErrorCount: number;
  /** Absent in payloads from older hosts; treat as empty. */
  notes?: StickyNoteModel[];
}
