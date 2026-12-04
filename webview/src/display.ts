import { applyCollapse } from "./collapse";
import { estimateSize } from "./layout";
import type { DetailLevel } from "./detail";
import { placeMissing, type Point } from "./layoutFile";
import type { GroupModel } from "./schema";
import type { FlowEdge, FlowNode } from "./transform";

/**
 * Positions for nodes the store does not know yet, or null when it knows none of them (a first
 * open with no sidecar), in which case the caller runs a full auto-layout instead.
 */
export function positionsForMissing(
  nodes: FlowNode[],
  known: ReadonlyMap<string, Point>,
  level: DetailLevel,
): Map<string, Point> | null {
  const missing = nodes.filter((n) => !known.has(n.id));
  if (missing.length === 0) return new Map();
  if (missing.length === nodes.length) return null;
  const placed = new Map(
    nodes
      .filter((n) => known.has(n.id))
      .map((n) => [n.id, { ...known.get(n.id)!, ...estimateSize(n, level) }] as const),
  );
  return placeMissing(
    placed,
    missing.map((n) => ({ id: n.id, ...estimateSize(n, level) })),
  );
}

/**
 * The node and edge lists handed to React Flow: model nodes at their stored positions, with
 * collapsed groups folded into cards. `measured` sizes are carried over from the previous display
 * (React Flow v12 re-measures any controlled node that arrives without one) unless the detail level
 * changed, when every size is stale and must be re-measured.
 */
export function buildDisplay(
  nodes: FlowNode[],
  edges: FlowEdge[],
  groups: GroupModel[],
  positions: ReadonlyMap<string, Point>,
  collapsed: ReadonlySet<string>,
  previous: FlowNode[],
  keepMeasured: boolean,
): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const prevById = new Map(previous.map((n) => [n.id, n]));
  const carry = (n: FlowNode): FlowNode => {
    const measured = keepMeasured ? prevById.get(n.id)?.measured : undefined;
    return measured ? ({ ...n, measured } as FlowNode) : n;
  };
  const placed = nodes.map((n) => carry({ ...n, position: positions.get(n.id) ?? n.position } as FlowNode));
  const folded = applyCollapse(placed, edges, groups, collapsed);
  return { nodes: folded.nodes.map((n) => (n.type === "groupCard" ? carry(n) : n)), edges: folded.edges };
}
