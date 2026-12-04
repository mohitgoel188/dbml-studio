import { describe, expect, it } from "vitest";
import { relationColumns, visibleColumns } from "./detail";
import type { ColumnModel, SchemaModel, TableModel } from "./schema";

const col = (name: string, pk = false): ColumnModel => ({
  name,
  type: "int",
  pk,
  unique: false,
  notNull: false,
  increment: false,
  sourceOffset: 0,
});

const posts: TableModel = {
  key: "posts",
  name: "posts",
  columns: [col("id", true), col("user_id"), col("title")],
  indexes: [],
  sourceOffset: 0,
};

const schema: SchemaModel = {
  tables: [posts],
  enums: [],
  groups: [],
  parseErrorCount: 0,
  relations: [
    {
      fromTable: "posts",
      fromColumns: ["user_id"],
      toTable: "users",
      toColumns: ["id"],
      cardinality: "MANY_TO_ONE",
      resolved: true,
      sourceOffset: 0,
    },
  ],
};

describe("detail levels", () => {
  const keys = relationColumns(schema);

  it("collects both endpoints of every relation", () => {
    expect([...(keys.get("posts") ?? [])]).toEqual(["user_id"]);
    expect([...(keys.get("users") ?? [])]).toEqual(["id"]);
  });

  it("shows every column at 'all'", () => {
    expect(visibleColumns(posts, keys.get("posts"), "all").map((c) => c.name)).toEqual(["id", "user_id", "title"]);
  });

  it("shows primary and relation columns at 'keys'", () => {
    expect(visibleColumns(posts, keys.get("posts"), "keys").map((c) => c.name)).toEqual(["id", "user_id"]);
  });

  it("shows no columns at 'names'", () => {
    expect(visibleColumns(posts, keys.get("posts"), "names")).toEqual([]);
  });
});
