import type { DetailLevel } from "./detail";
import { DETAIL_LEVELS } from "./detail";

export interface Point {
  x: number;
  y: number;
}

export interface Viewport extends Point {
  zoom: number;
}

/**
 * The `<name>.dbml.layout.json` sidecar. `version`, `nodes` and `viewport` keep the shape the DBML
 * Canvas plugin writes, so an existing sidecar is picked up; the remaining keys are ours and are
 * optional, so a file written by either tool stays readable by the other.
 */
export interface LayoutFile {
  version: 1;
  nodes: Record<string, Point>;
  viewport?: Viewport;
  detailLevel?: DetailLevel;
  collapsedGroups?: string[];
}

export const EMPTY_LAYOUT: LayoutFile = { version: 1, nodes: {} };

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const isPoint = (v: unknown): v is Point =>
  typeof v === "object" && v !== null && isFiniteNumber((v as Point).x) && isFiniteNumber((v as Point).y);

/** Parses a sidecar, dropping anything malformed rather than failing: a bad file must not blank the canvas. */
export function parseLayout(json: string | null | undefined): LayoutFile {
  if (!json) return EMPTY_LAYOUT;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return EMPTY_LAYOUT;
  }
  if (typeof raw !== "object" || raw === null) return EMPTY_LAYOUT;
  const obj = raw as Record<string, unknown>;

  const nodes: Record<string, Point> = {};
  if (typeof obj.nodes === "object" && obj.nodes !== null) {
    for (const [id, p] of Object.entries(obj.nodes as Record<string, unknown>)) {
      if (isPoint(p)) nodes[id] = { x: p.x, y: p.y };
    }
  }
  const vp = obj.viewport as Viewport | undefined;
  const viewport = isPoint(vp) && isFiniteNumber(vp.zoom) && vp.zoom > 0 ? { x: vp.x, y: vp.y, zoom: vp.zoom } : undefined;
  const detailLevel = DETAIL_LEVELS.includes(obj.detailLevel as DetailLevel)
    ? (obj.detailLevel as DetailLevel)
    : undefined;
  const collapsedGroups = Array.isArray(obj.collapsedGroups)
    ? obj.collapsedGroups.filter((g): g is string => typeof g === "string")
    : undefined;

  return { version: 1, nodes, viewport, detailLevel, collapsedGroups };
}

/** Serialises with rounded coordinates and sorted keys so the file diffs cleanly in version control. */
export function serializeLayout(layout: LayoutFile): string {
  const round = (n: number) => Math.round(n * 100) / 100;
  const nodes: Record<string, Point> = {};
  for (const id of Object.keys(layout.nodes).sort()) {
    const p = layout.nodes[id];
    nodes[id] = { x: round(p.x), y: round(p.y) };
  }
  const out: Record<string, unknown> = { version: 1, nodes };
  if (layout.viewport) {
    out.viewport = { x: round(layout.viewport.x), y: round(layout.viewport.y), zoom: round(layout.viewport.zoom) };
  }
  if (layout.detailLevel) out.detailLevel = layout.detailLevel;
  if (layout.collapsedGroups && layout.collapsedGroups.length > 0) {
    out.collapsedGroups = [...layout.collapsedGroups].sort();
  }
  return JSON.stringify(out, null, 2) + "\n";
}

interface Sized {
  id: string;
  width: number;
  height: number;
}

const PLACEMENT_GAP = 60;

/**
 * Positions for nodes the saved layout does not know about: stacked in a column to the right of
 * everything already placed, so a newly added table never lands on top of a hand-arranged one.
 */
export function placeMissing(
  placed: ReadonlyMap<string, Point & { width: number; height: number }>,
  missing: Sized[],
): Map<string, Point> {
  let maxX = 0;
  let minY = 0;
  let any = false;
  for (const p of placed.values()) {
    maxX = any ? Math.max(maxX, p.x + p.width) : p.x + p.width;
    minY = any ? Math.min(minY, p.y) : p.y;
    any = true;
  }
  const x = any ? maxX + PLACEMENT_GAP * 2 : 0;
  let y = minY;
  const out = new Map<string, Point>();
  for (const node of missing) {
    out.set(node.id, { x, y });
    y += node.height + PLACEMENT_GAP;
  }
  return out;
}
