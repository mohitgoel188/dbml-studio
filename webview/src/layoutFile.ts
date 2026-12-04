import type { DetailLevel } from "./detail";
import { DETAIL_LEVELS } from "./detail";

export interface Point {
  x: number;
  y: number;
}

export interface Viewport extends Point {
  zoom: number;
}

/** Node positions and viewport for one detail level. */
export interface LevelView {
  nodes: Record<string, Point>;
  viewport?: Viewport;
}

/** Levels other than "all", whose views live under `views`; "all" keeps the top-level keys. */
export type CompactLevel = Exclude<DetailLevel, "all">;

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
  /**
   * Separate arrangements for the compact levels: table-names-only boxes pack far tighter than
   * full tables, so each level keeps its own positions. `nodes`/`viewport` above are the "all" view.
   */
  views?: Partial<Record<CompactLevel, LevelView>>;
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

  const { nodes, viewport } = parseView(obj);
  const detailLevel = DETAIL_LEVELS.includes(obj.detailLevel as DetailLevel)
    ? (obj.detailLevel as DetailLevel)
    : undefined;
  const collapsedGroups = Array.isArray(obj.collapsedGroups)
    ? obj.collapsedGroups.filter((g): g is string => typeof g === "string")
    : undefined;

  const views = parseViews(obj.views);

  return { version: 1, nodes, viewport, detailLevel, collapsedGroups, ...(views ? { views } : {}) };
}

function parseView(obj: Record<string, unknown>): LevelView {
  const nodes: Record<string, Point> = {};
  if (typeof obj.nodes === "object" && obj.nodes !== null) {
    for (const [id, p] of Object.entries(obj.nodes as Record<string, unknown>)) {
      if (isPoint(p)) nodes[id] = { x: p.x, y: p.y };
    }
  }
  const vp = obj.viewport as Viewport | undefined;
  const viewport = isPoint(vp) && isFiniteNumber(vp.zoom) && vp.zoom > 0 ? { x: vp.x, y: vp.y, zoom: vp.zoom } : undefined;
  return { nodes, viewport };
}

function parseViews(raw: unknown): Partial<Record<CompactLevel, LevelView>> | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const out: Partial<Record<CompactLevel, LevelView>> = {};
  for (const level of COMPACT_LEVELS) {
    const v = (raw as Record<string, unknown>)[level];
    if (typeof v === "object" && v !== null) out[level] = parseView(v as Record<string, unknown>);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const COMPACT_LEVELS: readonly CompactLevel[] = DETAIL_LEVELS.filter((l): l is CompactLevel => l !== "all");

/** The stored view for [level], or undefined when that level has never been arranged. */
export function viewFor(file: LayoutFile, level: DetailLevel): LevelView | undefined {
  if (level === "all") return Object.keys(file.nodes).length > 0 ? { nodes: file.nodes, viewport: file.viewport } : undefined;
  return file.views?.[level];
}

/** Serialises with rounded coordinates and sorted keys so the file diffs cleanly in version control. */
export function serializeLayout(layout: LayoutFile): string {
  const out: Record<string, unknown> = { version: 1, ...serializeView(layout) };
  if (layout.detailLevel) out.detailLevel = layout.detailLevel;
  if (layout.collapsedGroups && layout.collapsedGroups.length > 0) {
    out.collapsedGroups = [...layout.collapsedGroups].sort();
  }
  const views = COMPACT_LEVELS.filter((l) => layout.views?.[l]);
  if (views.length > 0) {
    out.views = Object.fromEntries(views.map((l) => [l, serializeView(layout.views![l]!)]));
  }
  return JSON.stringify(out, null, 2) + "\n";
}

const round = (n: number) => Math.round(n * 100) / 100;

function serializeView(view: LevelView): Record<string, unknown> {
  const nodes: Record<string, Point> = {};
  for (const id of Object.keys(view.nodes).sort()) {
    const p = view.nodes[id];
    nodes[id] = { x: round(p.x), y: round(p.y) };
  }
  const out: Record<string, unknown> = { nodes };
  if (view.viewport) {
    out.viewport = { x: round(view.viewport.x), y: round(view.viewport.y), zoom: round(view.viewport.zoom) };
  }
  return out;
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
