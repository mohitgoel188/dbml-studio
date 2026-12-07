import ELK, { type ElkNode } from "elkjs/lib/elk.bundled.js";
import { type DetailLevel, visibleColumns } from "./detail";
import { HULL_PAD, HULL_PAD_TOP } from "./groups/hulls";
import type { GroupModel } from "./schema";
import type { FlowEdge, FlowNode } from "./transform";
import { tableNodeId } from "./transform";

const elk = new ELK();

const NODE_WIDTH = 240;
const TABLE_HEADER = 36;
const TABLE_ROW = 24;
const ENUM_HEADER = 28;
const ENUM_ROW = 22;
const PADDING = 12;
const NOTE_WIDTH = 280;
const NOTE_HEADER = 28;
const NOTE_LINE = 18;
/** Characters per wrapped line in a sticky note body (280px less padding, 12px monospace). */
const NOTE_CHARS_PER_LINE = 35;
/** Index footer (nodes.css .dbml-node__indexes / .dbml-index): 4px padding each side, rows of 11px text. */
const INDEX_FOOTER_PAD = 9;
const INDEX_LINE = 19;
/** Usable width of an index row and the width of one 11px monospace character, for wrapping. */
const INDEX_TEXT_WIDTH = 200;
const INDEX_CHAR = 6.8;
const INDEX_BADGE = 22;

/** Canvas shape the layout aims for when the caller does not know the real one. */
export const DEFAULT_ASPECT_RATIO = 1.6;

/** Id of the box standing in for the group at this index in the root pass. Prefixed so it cannot
 * collide with a real node id (table keys are used verbatim; enum ids are "enum:<key>"). */
const groupBoxId = (index: number): string => `__group__${index}`;

type Direction = "RIGHT" | "DOWN";

export interface Size {
  width: number;
  height: number;
}

interface Placed {
  positions: Map<string, { x: number; y: number }>;
  width: number;
  height: number;
}

interface SimpleEdge {
  id: string;
  source: string;
  target: string;
}

export function estimateSize(node: FlowNode, level: DetailLevel = "all"): Size {
  switch (node.type) {
    case "table": {
      const t = node.data.table;
      const columns = visibleColumns(t, new Set(node.data.keyColumns ?? []), level).length;
      const footer = level === "all" && t.indexes.length > 0 ? indexFooterHeight(t.indexes) : 0;
      return { width: NODE_WIDTH, height: TABLE_HEADER + columns * TABLE_ROW + footer + PADDING };
    }
    case "enum": {
      const values = level === "all" ? node.data.enum.values.length : 0;
      return { width: NODE_WIDTH, height: ENUM_HEADER + values * ENUM_ROW + PADDING };
    }
    case "note": {
      const lines = node.data.note.text
        .split("\n")
        .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / NOTE_CHARS_PER_LINE)), 0);
      return { width: NOTE_WIDTH, height: NOTE_HEADER + lines * NOTE_LINE + PADDING };
    }
    default:
      return { width: NODE_WIDTH, height: 64 };
  }
}

/** The index footer wraps long column lists, so count wrapped lines rather than indexes. */
function indexFooterHeight(indexes: { columns: string[]; pk: boolean; unique: boolean }[]): number {
  const lines = indexes.reduce((sum, ix) => {
    const badges = (ix.pk ? INDEX_BADGE : 0) + (ix.unique ? INDEX_BADGE : 0);
    const text = ix.columns.join(", ").length * INDEX_CHAR + badges;
    return sum + Math.max(1, Math.ceil(text / INDEX_TEXT_WIDTH));
  }, 0);
  return INDEX_FOOTER_PAD + lines * INDEX_LINE;
}

/**
 * How small text gets when a box of this size is fitted to a canvas of the target aspect ratio:
 * the negative log of the fit-to-view zoom (up to a constant). Lower is better: a lower score means
 * a larger zoom, so table text stays legible without panning.
 */
export function readabilityScore(width: number, height: number, target: number): number {
  const w = Math.max(width, 1);
  const h = Math.max(height, 1);
  return Math.max(Math.log(w / target), Math.log(h));
}

/** Component-packing ratios tried, relative to the canvas: ELK's packer under- or over-shoots. */
const PACKING_FACTORS = [0.5, 1, 2] as const;
const DIRECTIONS: readonly Direction[] = ["RIGHT", "DOWN"];

interface Mode {
  direction: Direction;
  packing: number;
}

/**
 * ELK Layered with the settings that matter for reading an ER diagram: generous spacing between
 * layers (room for edges to fan out), network-simplex placement (straighter edges), and
 * disconnected components packed in rows towards the target aspect ratio instead of one column.
 */
function layeredOptions(direction: Direction, aspectRatio: number): Record<string, string> {
  return {
    "elk.algorithm": "layered",
    "elk.direction": direction,
    "elk.aspectRatio": aspectRatio.toFixed(2),
    "elk.separateConnectedComponents": "true",
    "elk.spacing.componentComponent": "90",
    "elk.spacing.nodeNode": "60",
    "elk.layered.spacing.nodeNodeBetweenLayers": "140",
    "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
    "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
    "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
    "elk.padding": "[top=0.0,left=0.0,right=0.0,bottom=0.0]",
  };
}

async function runLayered(
  children: { id: string; width: number; height: number }[],
  edges: SimpleEdge[],
  direction: Direction,
  aspectRatio: number,
): Promise<Placed> {
  const result = await elk.layout({
    id: "root",
    layoutOptions: layeredOptions(direction, aspectRatio),
    children,
    edges: edges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
  });
  return normalise(result.children ?? [], children);
}

/** Shifts positions so the bounding box starts at (0, 0) and reports its size. */
function normalise(laid: ElkNode[], sized: { id: string; width: number; height: number }[]): Placed {
  const sizes = new Map(sized.map((s) => [s.id, s]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of laid) {
    const s = sizes.get(n.id)!;
    minX = Math.min(minX, n.x ?? 0);
    minY = Math.min(minY, n.y ?? 0);
    maxX = Math.max(maxX, (n.x ?? 0) + s.width);
    maxY = Math.max(maxY, (n.y ?? 0) + s.height);
  }
  if (laid.length === 0) return { positions: new Map(), width: 0, height: 0 };
  const positions = new Map(laid.map((n) => [n.id, { x: (n.x ?? 0) - minX, y: (n.y ?? 0) - minY }]));
  return { positions, width: maxX - minX, height: maxY - minY };
}

function modes(aspectRatio: number): Mode[] {
  return DIRECTIONS.flatMap((direction) => PACKING_FACTORS.map((f) => ({ direction, packing: aspectRatio * f })));
}

function best<T extends { width: number; height: number }>(candidates: T[], aspectRatio: number): T {
  return candidates.reduce((a, c) =>
    readabilityScore(c.width, c.height, aspectRatio) < readabilityScore(a.width, a.height, aspectRatio) ? c : a,
  );
}

/** Tries every direction and packing ratio and keeps the layout that fits the canvas best. */
async function bestLayered(
  children: { id: string; width: number; height: number }[],
  edges: SimpleEdge[],
  aspectRatio: number,
): Promise<Placed> {
  if (children.length === 0) return { positions: new Map(), width: 0, height: 0 };
  const candidates = await Promise.all(
    modes(aspectRatio).map((m) => runLayered(children, edges, m.direction, m.packing)),
  );
  return best(candidates, aspectRatio);
}

/**
 * The upstream one-pass layout, kept as a candidate: groups as ELK parents with cross-hierarchy
 * routing. For a few groups with relations between them it is often the more compact result.
 */
async function hierarchical(
  nodes: FlowNode[],
  edges: FlowEdge[],
  owner: Map<string, number>,
  sizes: Map<string, Size>,
  direction: Direction,
  aspectRatio: number,
): Promise<{ positions: Map<string, { x: number; y: number }>; width: number; height: number }> {
  const padding = `[top=${HULL_PAD_TOP}.0,left=${HULL_PAD}.0,right=${HULL_PAD}.0,bottom=${HULL_PAD}.0]`;
  const byGroup = new Map<number, ElkNode[]>();
  const rootChildren: ElkNode[] = [];
  for (const n of nodes) {
    const child: ElkNode = { id: n.id, ...sizes.get(n.id)! };
    const index = owner.get(n.id);
    if (index === undefined) rootChildren.push(child);
    else byGroup.set(index, [...(byGroup.get(index) ?? []), child]);
  }
  const parents: ElkNode[] = [...byGroup].map(([index, children]) => ({
    id: groupBoxId(index),
    layoutOptions: { "elk.padding": padding },
    children,
  }));
  const result = await elk.layout({
    id: "root",
    layoutOptions: {
      ...layeredOptions(direction, aspectRatio),
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
    },
    children: [...parents, ...rootChildren],
    edges: edges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
  });
  const absolute: ElkNode[] = [];
  for (const child of result.children ?? []) {
    if (child.id.startsWith("__group__")) {
      for (const member of child.children ?? []) {
        absolute.push({ ...member, x: (child.x ?? 0) + (member.x ?? 0), y: (child.y ?? 0) + (member.y ?? 0) });
      }
    } else {
      absolute.push(child);
    }
  }
  const placed = normalise(absolute, nodes.map((n) => ({ id: n.id, ...sizes.get(n.id)! })));
  // Hull padding lies outside the members; count it so the score compares like with like.
  const groupedPad = owner.size > 0 ? 1 : 0;
  return { ...placed, width: placed.width + groupedPad * HULL_PAD * 2, height: placed.height + groupedPad * (HULL_PAD_TOP + HULL_PAD) };
}

/** Group index per node id. A table listed in several groups belongs to the first that claims it. */
function assignGroups(nodes: FlowNode[], groups: GroupModel[]): Map<string, number> {
  const ids = new Set(nodes.map((n) => n.id));
  const owner = new Map<string, number>();
  groups.forEach((group, index) => {
    for (const key of group.tableKeys) {
      const id = tableNodeId(key);
      if (ids.has(id) && !owner.has(id)) owner.set(id, index);
    }
  });
  return owner;
}

/**
 * Two-pass layout tuned for readability.
 *
 * 1. Each TableGroup is laid out on its own (its internal relations only), giving a compact box.
 * 2. Group boxes and ungrouped nodes are laid out together, with cross-group relations lifted to
 *    box-to-box edges. A star such as twenty raw tables feeding one manifest table would otherwise
 *    become a single very tall layer.
 *
 * Both passes try each flow direction and several component-packing ratios; the complete diagram
 * that fits a canvas of shape [aspectRatio] at the largest zoom wins, so fit-to-view keeps text
 * as legible as the schema allows.
 * Group boxes include the hull padding drawn by GroupHulls, so hulls never overlap.
 */
export async function layout(
  nodes: FlowNode[],
  edges: FlowEdge[],
  groups: GroupModel[] = [],
  level: DetailLevel = "all",
  aspectRatio: number = DEFAULT_ASPECT_RATIO,
  measured?: ReadonlyMap<string, Size>,
): Promise<FlowNode[]> {
  // Sticky notes are commentary, not schema: kept out of the search (they have no relations and
  // would be scattered as loose singletons) and pinned in a column at the diagram's top right.
  const notes = nodes.filter((n) => n.type === "note");
  const schemaNodes = nodes.filter((n) => n.type !== "note");
  const laid = schemaNodes.length > 0 ? await layoutSchema(schemaNodes, edges, groups, level, aspectRatio, measured) : [];
  const placedNotes = pinNotesTopRight(laid, notes, groups, level, measured);
  const byId = new Map([...laid, ...placedNotes].map((n) => [n.id, n]));
  return nodes.map((n) => byId.get(n.id)!);
}

const NOTE_GAP_X = 48;
const NOTE_GAP_Y = 24;

/** Notes stacked top to bottom just right of everything laid out, aligned with its top edge. */
function pinNotesTopRight(
  laid: FlowNode[],
  notes: FlowNode[],
  groups: GroupModel[],
  level: DetailLevel,
  measured?: ReadonlyMap<string, Size>,
): FlowNode[] {
  if (notes.length === 0) return [];
  const grouped = new Set(assignGroups(laid, groups).keys());
  let right = 0;
  let top = 0;
  laid.forEach((n, i) => {
    // Group outlines extend beyond their tables; keep the notes clear of them too.
    const padX = grouped.has(n.id) ? HULL_PAD : 0;
    const padTop = grouped.has(n.id) ? HULL_PAD_TOP : 0;
    const r = n.position.x + (n.width ?? NODE_WIDTH) + padX;
    const t = n.position.y - padTop;
    right = i === 0 ? r : Math.max(right, r);
    top = i === 0 ? t : Math.min(top, t);
  });
  const x = laid.length > 0 ? right + NOTE_GAP_X : 0;
  let y = top;
  return notes.map((n) => {
    const size = measured?.get(n.id) ?? estimateSize(n, level);
    const placed = { ...n, position: { x, y }, width: size.width, height: size.height, style: { width: size.width } };
    y += size.height + NOTE_GAP_Y;
    return placed as FlowNode;
  });
}

/** The readability search over tables and enums; see [layout]. */
async function layoutSchema(
  nodes: FlowNode[],
  edges: FlowEdge[],
  groups: GroupModel[] = [],
  level: DetailLevel = "all",
  aspectRatio: number = DEFAULT_ASPECT_RATIO,
  measured?: ReadonlyMap<string, Size>,
): Promise<FlowNode[]> {
  // Real rendered sizes when the caller has them (React Flow measured the nodes at this level);
  // estimates only for nodes not drawn yet. Estimates that run short are what make boxes overlap.
  const sizes = new Map(nodes.map((n) => [n.id, measured?.get(n.id) ?? estimateSize(n, level)]));
  const owner = assignGroups(nodes, groups);
  const sized = (id: string) => ({ id, ...sizes.get(id)! });
  const groupIndexes = [...new Set(owner.values())];

  // Cross-group relations lifted to box-to-box edges, de-duplicated.
  const boxOf = (id: string) => (owner.has(id) ? groupBoxId(owner.get(id)!) : id);
  const lifted = new Map<string, SimpleEdge>();
  for (const e of edges) {
    const source = boxOf(e.source);
    const target = boxOf(e.target);
    const id = `${source}->${target}`;
    if (source !== target && !lifted.has(id)) lifted.set(id, { id, source, target });
  }
  const ungrouped = nodes.filter((n) => !owner.has(n.id)).map((n) => sized(n.id));

  // One full candidate per inner mode: every group laid out the same way, then the root searched.
  // Group shapes interact through the root packing, so the whole diagram is what gets scored.
  const candidates = await Promise.all(
    (groupIndexes.length === 0 ? [undefined] : modes(aspectRatio)).map(async (mode) => {
      const inner = new Map<number, Placed>();
      for (const index of groupIndexes) {
        const members = nodes.filter((n) => owner.get(n.id) === index).map((n) => sized(n.id));
        const internal = edges.filter((e) => owner.get(e.source) === index && owner.get(e.target) === index);
        inner.set(index, await runLayered(members, internal, mode!.direction, mode!.packing));
      }
      const boxes = [...inner].map(([index, placed]) => ({
        id: groupBoxId(index),
        width: placed.width + HULL_PAD * 2,
        height: placed.height + HULL_PAD_TOP + HULL_PAD,
      }));
      const root = await bestLayered([...boxes, ...ungrouped], [...lifted.values()], aspectRatio);
      return { inner, root, width: root.width, height: root.height };
    }),
  );
  const twoPass = best(candidates, aspectRatio);
  const onePass = await Promise.all(
    DIRECTIONS.map((d) => hierarchical(nodes, edges, owner, sizes, d, aspectRatio).catch(() => null)),
  );
  const flat = onePass.filter((c): c is NonNullable<typeof c> => c !== null);
  const flatBest = flat.length > 0 ? best(flat, aspectRatio) : null;
  if (
    flatBest &&
    readabilityScore(flatBest.width, flatBest.height, aspectRatio) <
      readabilityScore(twoPass.width, twoPass.height, aspectRatio)
  ) {
    return nodes.map((n) => {
      const size = sizes.get(n.id)!;
      const position = flatBest.positions.get(n.id) ?? { x: 0, y: 0 };
      return { ...n, position, width: size.width, height: size.height, style: { width: size.width } };
    });
  }
  const { inner, root } = twoPass;

  return nodes.map((n) => {
    const size = sizes.get(n.id)!;
    const index = owner.get(n.id);
    let position = root.positions.get(n.id) ?? { x: 0, y: 0 };
    if (index !== undefined) {
      const box = root.positions.get(groupBoxId(index)) ?? { x: 0, y: 0 };
      const rel = inner.get(index)!.positions.get(n.id) ?? { x: 0, y: 0 };
      position = { x: box.x + HULL_PAD + rel.x, y: box.y + HULL_PAD_TOP + rel.y };
    }
    return { ...n, position, width: size.width, height: size.height, style: { width: size.width } };
  });
}
