import { describe, expect, it } from "vitest";
import { columnCard, tableCard } from "./cardModel";
import type { SchemaModel } from "./schema";

const col = (name: string, extra: Partial<SchemaModel["tables"][0]["columns"][0]> = {}) => ({
  name,
  type: "int",
  pk: false,
  unique: false,
  notNull: false,
  increment: false,
  sourceOffset: 0,
  ...extra,
});

const schema: SchemaModel = {
  tables: [
    {
      key: "users",
      name: "users",
      note: "People",
      columns: [col("id", { pk: true, increment: true, type: "bigint" }), col("email", { unique: true, notNull: true, note: "Login" })],
      indexes: [{ columns: ["email"], pk: false, unique: true, name: "users_email", sourceOffset: 0 }],
      sourceOffset: 0,
    },
    { key: "posts", name: "posts", columns: [col("user_id")], indexes: [], sourceOffset: 0 },
  ],
  enums: [],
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
  groups: [{ name: "core", tableKeys: ["users"], sourceOffset: 0 }],
  parseErrorCount: 0,
};

describe("columnCard", () => {
  it("lists the constraints, note and indexes of a column", () => {
    const card = columnCard(schema, "users", "email")!;
    expect(card).toMatchObject({ title: "email", subtitle: "int", flags: ["Unique", "Not null"], note: "Login" });
    expect(card.indexes).toEqual([{ columns: "(email)", flags: ["Unique"], name: "users_email" }]);
    expect(card.relations).toEqual([]);
  });

  it("does not call a primary key nullable", () => {
    expect(columnCard(schema, "users", "id")!.flags).toEqual(["Primary key", "Auto increment"]);
  });

  it("shows references from both ends, cardinality read from the hovered side", () => {
    expect(columnCard(schema, "posts", "user_id")!.relations).toEqual([
      { direction: "out", local: "user_id", remote: "users.id", cardinality: "* : 1" },
    ]);
    expect(columnCard(schema, "users", "id")!.relations).toEqual([
      { direction: "in", local: "id", remote: "posts.user_id", cardinality: "1 : *" },
    ]);
  });

  it("returns null for an unknown table or column", () => {
    expect(columnCard(schema, "nope", "id")).toBeNull();
    expect(columnCard(schema, "users", "nope")).toBeNull();
  });
});

describe("tableCard", () => {
  it("summarises columns, group, note, indexes and relations", () => {
    const card = tableCard(schema, "users")!;
    expect(card).toMatchObject({ title: "users", subtitle: "2 columns · core", note: "People" });
    expect(card.indexes).toHaveLength(1);
    expect(card.relations).toHaveLength(1);
  });
});
