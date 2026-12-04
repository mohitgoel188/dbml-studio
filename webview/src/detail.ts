import type { ColumnModel, SchemaModel, TableModel } from "./schema";

/** dbdiagram-style detail levels: table names only, keys (PK + FK) only, or every column. */
export type DetailLevel = "names" | "keys" | "all";

export const DETAIL_LEVELS: readonly DetailLevel[] = ["names", "keys", "all"];

export const DETAIL_LABELS: Record<DetailLevel, string> = {
  names: "Table names",
  keys: "Keys only",
  all: "All fields",
};

/** Column names per table key that take part in any relation, i.e. the foreign keys and their targets. */
export function relationColumns(schema: SchemaModel): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const add = (table: string, columns: string[]) => {
    const set = out.get(table) ?? new Set<string>();
    for (const c of columns) set.add(c);
    out.set(table, set);
  };
  for (const r of schema.relations) {
    add(r.fromTable, r.fromColumns);
    add(r.toTable, r.toColumns);
  }
  return out;
}

/** The columns a table shows at the given detail level. */
export function visibleColumns(
  table: TableModel,
  keyColumns: ReadonlySet<string> | undefined,
  level: DetailLevel,
): ColumnModel[] {
  if (level === "all") return table.columns;
  if (level === "names") return [];
  return table.columns.filter((c) => c.pk || (keyColumns?.has(c.name) ?? false));
}
