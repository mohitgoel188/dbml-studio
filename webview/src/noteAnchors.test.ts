import { describe, expect, it } from "vitest";
import { type Box, nearestTargets, placeNotes } from "./noteAnchors";
import type { GroupModel, StickyNoteModel } from "./schema";

const PAD = { pad: 28, padTop: 48 };
const box = (x: number, y: number, width = 240, height = 200): Box => ({ x, y, width, height });
const note = (name: string, anchor?: StickyNoteModel["anchor"]) => ({
  id: `note:${name}`,
  note: { name, text: "", sourceOffset: 0, anchor },
  width: 280,
  height: 100,
});
const hit = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("placeNotes", () => {
  const boxes = new Map([
    ["orders", box(0, 0)],
    ["lines", box(400, 0)],
  ]);

  it("puts an unanchored note in the top-right column", () => {
    const at = placeNotes([note("legend")], boxes, [], PAD).get("note:legend")!;
    expect(at.x).toBeGreaterThan(640);
    expect(at.y).toBe(0);
  });

  it("puts a table-anchored note beside its table, clear of other tables", () => {
    const at = placeNotes([note("n", { kind: "table", name: "orders" })], boxes, [], PAD).get("note:n")!;
    const placed = { ...at, width: 280, height: 100 };
    for (const b of boxes.values()) expect(hit(placed, b)).toBe(false);
    expect(Math.abs(at.x - 0) + Math.abs(at.y - 0)).toBeLessThan(400); // near orders, not in the corner
  });

  it("resolves an unqualified table name and a group by name", () => {
    const qualified = new Map([["sales.orders", box(0, 0)]]);
    expect(placeNotes([note("n", { kind: "table", name: "orders" })], qualified, [], PAD).get("note:n")!.x).toBe(272);
    const groups: GroupModel[] = [{ name: "Sales", tableKeys: ["orders"], sourceOffset: 0 }];
    const at = placeNotes([note("g", { kind: "group", name: "sales" })], boxes, groups, PAD).get("note:g")!;
    expect(at.y).toBeLessThan(-48); // above the outline: the right side is blocked by "lines"
  });

  it("falls back to the corner for an unknown anchor", () => {
    const at = placeNotes([note("n", { kind: "table", name: "nope" })], boxes, [], PAD).get("note:n")!;
    expect(at.x).toBeGreaterThan(640);
  });

  it("does not stack two notes anchored to the same table", () => {
    const placed = placeNotes([note("a", { kind: "table", name: "lines" }), note("b", { kind: "table", name: "lines" })], boxes, [], PAD);
    const a = { ...placed.get("note:a")!, width: 280, height: 100 };
    const b = { ...placed.get("note:b")!, width: 280, height: 100 };
    expect(hit(a, b)).toBe(false);
  });
});

describe("nearestTargets", () => {
  it("picks the closest table and group", () => {
    const out = nearestTargets(
      box(500, 0, 100, 50),
      [{ key: "a", box: box(0, 0) }, { key: "b", box: box(620, 0) }],
      [{ name: "g1", box: box(-30, -50, 300, 300) }, { name: "g2", box: box(590, -50, 300, 300) }],
    );
    expect(out).toEqual({ table: "b", group: "g2" });
  });
});
