import { describe, expect, it } from "vitest";
import { buildDisplay, positionsForMissing } from "./display";
import type { FlowNode } from "./transform";

const table = (id: string): FlowNode =>
  ({
    id,
    type: "table",
    position: { x: 0, y: 0 },
    data: { table: { key: id, name: id, columns: [], indexes: [], sourceOffset: 0 }, keyColumns: [] },
  }) as FlowNode;

describe("positionsForMissing", () => {
  it("asks for a full layout when nothing is known", () => {
    expect(positionsForMissing([table("a")], new Map(), "all")).toBeNull();
  });

  it("returns nothing when every node is known", () => {
    expect(positionsForMissing([table("a")], new Map([["a", { x: 1, y: 2 }]]), "all")?.size).toBe(0);
  });

  it("places only the new node, right of the known one", () => {
    const out = positionsForMissing([table("a"), table("b")], new Map([["a", { x: 0, y: 0 }]]), "all")!;
    expect([...out.keys()]).toEqual(["b"]);
    expect(out.get("b")!.x).toBeGreaterThan(240);
  });
});

describe("buildDisplay", () => {
  const prev = [{ ...table("a"), measured: { width: 240, height: 60 } } as FlowNode];

  it("applies stored positions and keeps measured sizes", () => {
    const out = buildDisplay([table("a")], [], [], new Map([["a", { x: 5, y: 6 }]]), new Set(), prev, true);
    expect(out.nodes[0].position).toEqual({ x: 5, y: 6 });
    expect(out.nodes[0].measured).toEqual({ width: 240, height: 60 });
  });

  it("drops measured sizes when asked to re-measure", () => {
    const out = buildDisplay([table("a")], [], [], new Map(), new Set(), prev, false);
    expect(out.nodes[0].measured).toBeUndefined();
  });
});
