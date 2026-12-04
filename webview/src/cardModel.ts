import type { Cardinality, ColumnModel, IndexModel, SchemaModel, TableModel } from "./schema";

/** One relation as seen from the hovered table: the other end and which way it points. */
export interface RelationLine {
  direction: "out" | "in";
  /** The hovered side's columns, e.g. `owner_id`. */
  local: string;
  /** The far side, displayed as `table.column`. */
  remote: string;
  cardinality: string;
}

export interface IndexLine {
  columns: string;
  flags: string[];
  name?: string;
}

export interface ColumnCard {
  kind: "column";
  title: string;
  subtitle: string;
  flags: string[];
  defaultValue?: string;
  note?: string;
  relations: RelationLine[];
  indexes: IndexLine[];
}

export interface TableCard {
  kind: "table";
  title: string;
  subtitle: string;
  note?: string;
  relations: RelationLine[];
  indexes: IndexLine[];
}

export type Card = ColumnCard | TableCard;

const CARDINALITY: Record<Cardinality, string> = {
  ONE_TO_ONE: "1 : 1",
  ONE_TO_MANY: "1 : *",
  MANY_TO_ONE: "* : 1",
  MANY_TO_MANY: "* : *",
};

/** The same relation read from its other end. */
const FLIPPED: Record<Cardinality, Cardinality> = {
  ONE_TO_ONE: "ONE_TO_ONE",
  ONE_TO_MANY: "MANY_TO_ONE",
  MANY_TO_ONE: "ONE_TO_MANY",
  MANY_TO_MANY: "MANY_TO_MANY",
};

function columnFlags(c: ColumnModel): string[] {
  return [
    c.pk ? "Primary key" : null,
    c.unique ? "Unique" : null,
    c.increment ? "Auto increment" : null,
    c.notNull ? "Not null" : c.pk ? null : "Nullable",
  ].filter((f): f is string => f !== null);
}

function indexLine(i: IndexModel): IndexLine {
  const flags = [i.pk ? "Primary key" : null, i.unique ? "Unique" : null].filter((f): f is string => f !== null);
  return { columns: `(${i.columns.join(", ")})`, flags, ...(i.name ? { name: i.name } : {}) };
}

/** Relations touching [table], optionally only those that include [column] on the table's side. */
function relationsOf(schema: SchemaModel, table: TableModel, column?: string): RelationLine[] {
  const nameOf = (key: string) => schema.tables.find((t) => t.key === key)?.name ?? key;
  const lines: RelationLine[] = [];
  for (const r of schema.relations) {
    const sides = [
      { here: r.fromTable, cols: r.fromColumns, there: r.toTable, far: r.toColumns, card: r.cardinality, dir: "out" as const },
      { here: r.toTable, cols: r.toColumns, there: r.fromTable, far: r.fromColumns, card: FLIPPED[r.cardinality], dir: "in" as const },
    ];
    for (const s of sides) {
      if (s.here !== table.key || (column !== undefined && !s.cols.includes(column))) continue;
      lines.push({
        direction: s.dir,
        local: s.cols.join(", "),
        remote: `${nameOf(s.there)}.${s.far.length > 1 ? `(${s.far.join(", ")})` : s.far[0]}`,
        cardinality: CARDINALITY[s.card],
      });
    }
  }
  return lines;
}

export function columnCard(schema: SchemaModel, tableKey: string, columnName: string): ColumnCard | null {
  const table = schema.tables.find((t) => t.key === tableKey);
  const column = table?.columns.find((c) => c.name === columnName);
  if (!table || !column) return null;
  return {
    kind: "column",
    title: column.name,
    subtitle: column.type,
    flags: columnFlags(column),
    ...(column.default ? { defaultValue: column.default } : {}),
    ...(column.note ? { note: column.note } : {}),
    relations: relationsOf(schema, table, column.name),
    indexes: table.indexes.filter((i) => i.columns.includes(column.name)).map(indexLine),
  };
}

export function tableCard(schema: SchemaModel, tableKey: string): TableCard | null {
  const table = schema.tables.find((t) => t.key === tableKey);
  if (!table) return null;
  const group = schema.groups.find((g) => g.tableKeys.includes(table.key));
  const count = `${table.columns.length} column${table.columns.length === 1 ? "" : "s"}`;
  return {
    kind: "table",
    title: table.alias ? `${table.name} (${table.alias})` : table.name,
    subtitle: group ? `${count} · ${group.name}` : count,
    ...(table.note ? { note: table.note } : {}),
    relations: relationsOf(schema, table),
    indexes: table.indexes.map(indexLine),
  };
}
