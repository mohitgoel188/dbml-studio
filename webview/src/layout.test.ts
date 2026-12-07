import { describe, expect, it } from "vitest";
import sample from "./fixtures/sample-schema.json";
import { estimateSize, layout, readabilityScore } from "./layout";
import type {
  ColumnModel,
  EnumModel,
  GroupModel,
  RelationModel,
  SchemaModel,
  TableModel,
} from "./schema";
import { tableNodeId, toFlow } from "./transform";

describe("layout", () => {
  it("assigns a distinct position to every node", async () => {
    const { nodes, edges } = toFlow(sample as SchemaModel);
    const positioned = await layout(nodes, edges, (sample as SchemaModel).groups);

    expect(positioned).toHaveLength(nodes.length);
    for (const n of positioned) {
      expect(Number.isFinite(n.position.x)).toBe(true);
      expect(Number.isFinite(n.position.y)).toBe(true);
    }
    const coords = new Set(positioned.map((n) => `${n.position.x},${n.position.y}`));
    expect(coords.size).toBe(positioned.length); // no two nodes stacked
  });

  it("places an edge source before its target along the flow (left of, or above)", async () => {
    const { nodes, edges } = toFlow(sample as SchemaModel);
    const positioned = await layout(nodes, edges, (sample as SchemaModel).groups);
    const byId = new Map(positioned.map((n) => [n.id, n]));
    // relation edge is source=posts -> target=users
    const posts = byId.get("posts")!.position;
    const users = byId.get("users")!.position;
    expect(posts.x < users.x || posts.y < users.y).toBe(true);
  });
});

// --- group-aware layout ---------------------------------------------------

const col = (name: string, type = "int"): ColumnModel => ({
  name,
  type,
  pk: false,
  unique: false,
  notNull: false,
  increment: false,
  sourceOffset: 0,
});

const table = (key: string, columns: ColumnModel[]): TableModel => ({
  key,
  name: key,
  columns,
  indexes: [],
  sourceOffset: 0,
});

const enumModel = (key: string, values: string[]): EnumModel => ({
  key,
  name: key,
  values,
  sourceOffset: 0,
});

const relation = (
  fromTable: string,
  fromColumn: string,
  toTable: string,
  toColumn: string,
): RelationModel => ({
  fromTable,
  fromColumns: [fromColumn],
  toTable,
  toColumns: [toColumn],
  cardinality: "MANY_TO_ONE",
  resolved: true,
  sourceOffset: 0,
});

/**
 * Mirrors the reported bug: a "core" group (users, orders, order_items) and a "catalogue"
 * group (products, wishlists), with relations interleaved between them so a flat ELK graph
 * has every incentive to interleave their members positionally.
 */
function twoGroupSchema(): {
  schema: SchemaModel;
  flow: ReturnType<typeof toFlow>;
} {
  const tables = [
    table("users", [col("id")]),
    table("orders", [col("id"), col("user_id"), col("status", "order_status")]),
    table("order_items", [col("id"), col("order_id"), col("product_id")]),
    table("products", [col("id")]),
    table("wishlists", [col("id"), col("user_id"), col("product_id")]),
    table("audit_logs", [col("id"), col("user_id")]),
  ];
  const enums = [enumModel("order_status", ["pending", "shipped"])];
  const relations = [
    relation("orders", "user_id", "users", "id"), // within core
    relation("order_items", "order_id", "orders", "id"), // within core
    relation("order_items", "product_id", "products", "id"), // core -> catalogue
    relation("wishlists", "user_id", "users", "id"), // catalogue -> core
    relation("wishlists", "product_id", "products", "id"), // within catalogue
    relation("audit_logs", "user_id", "users", "id"), // ungrouped -> core
  ];
  const groups: GroupModel[] = [
    { name: "core", tableKeys: ["users", "orders", "order_items"], sourceOffset: 0 },
    { name: "catalogue", tableKeys: ["products", "wishlists"], sourceOffset: 0 },
  ];
  const schema: SchemaModel = { tables, enums, relations, groups, parseErrorCount: 0 };
  return { schema, flow: toFlow(schema) };
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function boundingBox(
  keys: string[],
  positioned: Awaited<ReturnType<typeof layout>>,
): Box {
  const byId = new Map(positioned.map((n) => [n.id, n]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const key of keys) {
    const n = byId.get(tableNodeId(key));
    if (!n) continue;
    const w = n.width ?? 0;
    const h = n.height ?? 0;
    minX = Math.min(minX, n.position.x);
    minY = Math.min(minY, n.position.y);
    maxX = Math.max(maxX, n.position.x + w);
    maxY = Math.max(maxY, n.position.y + h);
  }
  return { minX, minY, maxX, maxY };
}

function intersects(a: Box, b: Box): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
}

describe("group-aware layout", () => {
  it("keeps two interleaved-relation groups from overlapping", async () => {
    const { schema, flow } = twoGroupSchema();
    const positioned = await layout(flow.nodes, flow.edges, schema.groups);

    const core = boundingBox(["users", "orders", "order_items"], positioned);
    const catalogue = boundingBox(["products", "wishlists"], positioned);

    expect(intersects(core, catalogue)).toBe(false);
  });

  it("still gives ungrouped tables and enums finite, distinct positions", async () => {
    const { schema, flow } = twoGroupSchema();
    const positioned = await layout(flow.nodes, flow.edges, schema.groups);
    const byId = new Map(positioned.map((n) => [n.id, n]));

    const auditLogs = byId.get("audit_logs")!; // ungrouped table
    const orderStatus = byId.get("enum:order_status")!; // enum, never grouped

    for (const n of [auditLogs, orderStatus]) {
      expect(Number.isFinite(n.position.x)).toBe(true);
      expect(Number.isFinite(n.position.y)).toBe(true);
    }
    expect(`${auditLogs.position.x},${auditLogs.position.y}`).not.toBe(
      `${orderStatus.position.x},${orderStatus.position.y}`,
    );
  });

  it("places a table listed in two groups exactly once, without crashing", async () => {
    const { schema, flow } = twoGroupSchema();
    // "products" is genuinely claimed by catalogue already; also list it under core to
    // exercise the "table in two groups" rule (first group claiming it wins).
    const groups: GroupModel[] = [
      schema.groups[0],
      { ...schema.groups[0], name: "core-dup", tableKeys: ["products"] },
      schema.groups[1],
    ];

    const positioned = await layout(flow.nodes, flow.edges, groups);

    const productNodes = positioned.filter((n) => n.id === "products");
    expect(productNodes).toHaveLength(1);
    expect(Number.isFinite(productNodes[0].position.x)).toBe(true);
    expect(Number.isFinite(productNodes[0].position.y)).toBe(true);
  });
});

// --- readability: avoid the single tall column a fan-in star used to produce ------------------

describe("readability", () => {
  it("scores a shape matching the target better than a column", () => {
    expect(readabilityScore(1600, 1000, 1.6)).toBeLessThan(readabilityScore(300, 4000, 1.6));
  });

  it("lays a 20-table fan-in out wider than tall", async () => {
    const sources = Array.from({ length: 20 }, (_, i) => table(`raw_${i}`, [col("id"), col("k"), col("a"), col("b")]));
    const hub = table("manifest", [col("k")]);
    const relations: RelationModel[] = sources.map((t) => ({
      fromTable: t.key,
      fromColumns: ["k"],
      toTable: "manifest",
      toColumns: ["k"],
      cardinality: "MANY_TO_ONE",
      resolved: true,
      sourceOffset: 0,
    }));
    const schema: SchemaModel = { tables: [...sources, hub], enums: [], relations, groups: [], parseErrorCount: 0 };
    const { nodes, edges } = toFlow(schema);
    const positioned = await layout(nodes, edges, []);
    const ids = positioned.map((n) => n.id);
    const box = boundingBox(ids, positioned);
    expect(box.maxX - box.minX).toBeGreaterThan(box.maxY - box.minY);
  });

  it("keeps every group box clear of the others, hull padding included", async () => {
    const { schema, flow } = twoGroupSchema();
    const positioned = await layout(flow.nodes, flow.edges, schema.groups);
    const pad = (b: Box): Box => ({ minX: b.minX - 28, minY: b.minY - 48, maxX: b.maxX + 28, maxY: b.maxY + 28 });
    const core = pad(boundingBox(["users", "orders", "order_items"], positioned));
    const catalogue = pad(boundingBox(["products", "wishlists"], positioned));
    expect(intersects(core, catalogue)).toBe(false);
  });
});

describe("node sizes", () => {
  const boxes = (positioned: Awaited<ReturnType<typeof layout>>, size: (id: string) => { width: number; height: number }) =>
    positioned.map((n) => {
      const { width, height } = size(n.id);
      return { id: n.id, minX: n.position.x, minY: n.position.y, maxX: n.position.x + width, maxY: n.position.y + height };
    });

  it("lays out from measured sizes when given them, so taller-than-estimated tables do not overlap", async () => {
    const tables = ["a", "b", "c", "d"].map((k) => table(k, [col("id"), col("ref_id")]));
    const schema: SchemaModel = {
      tables,
      enums: [],
      relations: [relation("b", "ref_id", "a", "id"), relation("c", "ref_id", "a", "id"), relation("d", "ref_id", "a", "id")],
      groups: [{ name: "g", tableKeys: ["a", "b", "c", "d"], sourceOffset: 0 }],
      parseErrorCount: 0,
    };
    const { nodes, edges } = toFlow(schema);
    // Real nodes four times taller than the estimate, as with long wrapped index footers.
    const measured = new Map(nodes.map((n) => [n.id, { width: 240, height: 400 }]));
    const positioned = await layout(nodes, edges, schema.groups, "all", 1.6, measured);
    const placed = boxes(positioned, (id) => measured.get(id)!);
    for (const a of placed) for (const b of placed) if (a.id < b.id) expect(intersects(a, b), `${a.id} vs ${b.id}`).toBe(false);
  });

  it("sizes a sticky note for all of its wrapped text, with no cap", () => {
    const note = (text: string) =>
      toFlow({ tables: [], enums: [], relations: [], groups: [], parseErrorCount: 0, notes: [{ name: "n", text, sourceOffset: 0 }] }).nodes[0];
    const short = estimateSize(note("one line")).height;
    const wrapped = estimateSize(note("x".repeat(35 * 3))).height;
    const long = estimateSize(note(Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n"))).height;
    expect(wrapped).toBeGreaterThan(short);
    expect(long).toBeGreaterThan(30 * 18);
  });

  it("counts wrapped lines in the index footer", () => {
    const longIndex = { columns: ["po_id", "valid_from_publish_id"], pk: true, unique: false, sourceOffset: 0 };
    const short = { ...table("t", [col("id")]), indexes: [{ columns: ["id"], pk: false, unique: false, sourceOffset: 0 }] };
    const long = { ...table("t", [col("id")]), indexes: [longIndex] };
    const node = (t: TableModel) => toFlow({ tables: [t], enums: [], relations: [], groups: [], parseErrorCount: 0 }).nodes[0];
    expect(estimateSize(node(long)).height).toBeGreaterThan(estimateSize(node(short)).height);
  });
});

describe("sticky notes", () => {
  it("pins notes in a column at the top right of the laid-out diagram", async () => {
    const schema: SchemaModel = {
      tables: ["a", "b", "c"].map((k) => table(k, [col("id"), col("ref_id")])),
      enums: [],
      relations: [relation("b", "ref_id", "a", "id"), relation("c", "ref_id", "a", "id")],
      groups: [{ name: "g", tableKeys: ["a", "b"], sourceOffset: 0 }],
      parseErrorCount: 0,
      notes: [
        { name: "legend", text: "one\ntwo\nthree", sourceOffset: 0 },
        { name: "todo", text: "later", sourceOffset: 0 },
      ],
    };
    const { nodes, edges } = toFlow(schema);
    const laid = await layout(nodes, edges, schema.groups);
    const byId = new Map(laid.map((n) => [n.id, n]));
    const tables = laid.filter((n) => n.type === "table");
    const right = Math.max(...tables.map((n) => n.position.x + (n.width ?? 0)));
    const top = Math.min(...tables.map((n) => n.position.y));
    const legend = byId.get("note:legend")!;
    const todo = byId.get("note:todo")!;
    expect(legend.position.x).toBeGreaterThan(right);
    expect(legend.position.y).toBeLessThanOrEqual(top);
    expect(todo.position.x).toBe(legend.position.x);
    expect(todo.position.y).toBeGreaterThanOrEqual(legend.position.y + (legend.height ?? 0));
  });

  it("puts notes at the origin when there is nothing else", async () => {
    const { nodes, edges } = toFlow({ tables: [], enums: [], relations: [], groups: [], parseErrorCount: 0, notes: [{ name: "n", text: "x", sourceOffset: 0 }] });
    expect((await layout(nodes, edges))[0].position).toEqual({ x: 0, y: 0 });
  });
});
