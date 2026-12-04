import { describe, expect, it } from "vitest";
import { applyCollapse, collapsedGroupNodeId } from "./collapse";
import type { GroupModel } from "./schema";
import type { FlowEdge, FlowNode } from "./transform";

const node = (id: string, x: number, y: number): FlowNode =>
  ({ id, type: "table", position: { x, y }, data: {} }) as unknown as FlowNode;

const edge = (source: string, target: string, sh = "c", th = "d"): FlowEdge => ({
  id: `${source}.${sh}->${target}.${th}`,
  source,
  target,
  sourceHandle: sh,
  targetHandle: th,
  type: "stub",
  data: { cardinality: "MANY_TO_ONE", kind: "relation" },
});

const groups: GroupModel[] = [{ name: "billing", tableKeys: ["a", "b"], sourceOffset: 0 }];
const nodes = [node("a", 100, 50), node("b", 40, 200), node("c", 500, 0)];

describe("applyCollapse", () => {
  it("is the identity when nothing is collapsed", () => {
    const edges = [edge("a", "c")];
    const out = applyCollapse(nodes, edges, groups, new Set());
    expect(out.nodes).toBe(nodes);
    expect(out.edges).toBe(edges);
  });

  it("hides members and adds a card at their top-left corner", () => {
    const out = applyCollapse(nodes, [], groups, new Set(["billing"]));
    expect(out.nodes.filter((n) => n.hidden).map((n) => n.id)).toEqual(["a", "b"]);
    const card = out.nodes.find((n) => n.id === collapsedGroupNodeId("billing"))!;
    expect(card.position).toEqual({ x: 40, y: 50 });
    expect((card.data as { tableCount: number }).tableCount).toBe(2);
  });

  it("re-points external edges at the card, merges duplicates and drops internal ones", () => {
    const out = applyCollapse(
      nodes,
      [edge("a", "c"), edge("b", "c", "x", "y"), edge("a", "b")],
      groups,
      new Set(["billing"]),
    );
    expect(out.edges).toHaveLength(1);
    expect(out.edges[0].source).toBe("group:billing");
    expect(out.edges[0].sourceHandle).toBeUndefined();
    expect(out.edges[0].targetHandle).toBe("d");
  });
});
