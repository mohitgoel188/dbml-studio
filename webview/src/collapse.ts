import type { GroupModel } from "./schema";
import type { FlowEdge, FlowNode } from "./transform";
import { tableNodeId } from "./transform";

export const collapsedGroupNodeId = (name: string): string => `group:${name}`;

/**
 * Folds every collapsed group into a single card node.
 *
 * Member tables are hidden and the card sits at the top-left of where they were. Edges into or out of
 * a collapsed group are re-pointed at the card (handle-less, so they attach to its sides); edges that
 * become internal to one card are dropped, and parallel edges between the same pair are merged.
 * A table claimed by several groups belongs to the first, matching layout.ts.
 */
export function applyCollapse(
  nodes: FlowNode[],
  edges: FlowEdge[],
  groups: GroupModel[],
  collapsed: ReadonlySet<string>,
): { nodes: FlowNode[]; edges: FlowEdge[] } {
  if (collapsed.size === 0) return { nodes, edges };

  const ownerByNode = new Map<string, GroupModel>();
  for (const g of groups) {
    for (const key of g.tableKeys) {
      const id = tableNodeId(key);
      if (!ownerByNode.has(id)) ownerByNode.set(id, g);
    }
  }
  const cardFor = (nodeId: string): string | undefined => {
    const g = ownerByNode.get(nodeId);
    return g && collapsed.has(g.name) ? collapsedGroupNodeId(g.name) : undefined;
  };

  const cards = new Map<string, { group: GroupModel; x: number; y: number; count: number }>();
  const outNodes: FlowNode[] = nodes.map((n) => {
    const card = cardFor(n.id);
    if (!card) return n;
    const group = ownerByNode.get(n.id)!;
    const prev = cards.get(card);
    cards.set(card, {
      group,
      x: prev ? Math.min(prev.x, n.position.x) : n.position.x,
      y: prev ? Math.min(prev.y, n.position.y) : n.position.y,
      count: (prev?.count ?? 0) + 1,
    });
    return { ...n, hidden: true };
  });

  for (const [id, c] of cards) {
    outNodes.push({
      id,
      type: "groupCard",
      position: { x: c.x, y: c.y },
      draggable: false,
      data: { group: c.group, tableCount: c.count },
    } as unknown as FlowNode);
  }

  const seen = new Set<string>();
  const outEdges: FlowEdge[] = [];
  for (const e of edges) {
    const sourceCard = cardFor(e.source);
    const targetCard = cardFor(e.target);
    if (!sourceCard && !targetCard) {
      outEdges.push(e);
      continue;
    }
    const source = sourceCard ?? e.source;
    const target = targetCard ?? e.target;
    if (source === target) continue;
    const id = `fold:${source}->${target}`;
    if (seen.has(id)) continue;
    seen.add(id);
    outEdges.push({
      ...e,
      id,
      source,
      target,
      sourceHandle: sourceCard ? undefined : e.sourceHandle,
      targetHandle: targetCard ? undefined : e.targetHandle,
    });
  }
  return { nodes: outNodes, edges: outEdges };
}
