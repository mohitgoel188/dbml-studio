import type { GroupModel, NoteAnchor, StickyNoteModel } from "./schema";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Group outline padding (mirrors groups/hulls.ts: HULL_PAD sides, HULL_PAD_TOP for the label). */
export interface HullPadding {
  pad: number;
  padTop: number;
}

const GAP = 32;
const CLEARANCE = 8;

const norm = (s: string) => s.trim().replace(/^"|"$/g, "").toLowerCase();

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + CLEARANCE &&
  b.x < a.x + a.width + CLEARANCE &&
  a.y < b.y + b.height + CLEARANCE &&
  b.y < a.y + a.height + CLEARANCE;

function union(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.width));
  const btm = Math.max(...boxes.map((b) => b.y + b.height));
  return { x, y, width: r - x, height: btm - y };
}

/** Group outlines around their member boxes, as GroupHulls draws them. */
export function hullBoxes(groups: GroupModel[], boxes: ReadonlyMap<string, Box>, p: HullPadding): Map<string, Box> {
  const out = new Map<string, Box>();
  for (const g of groups) {
    const u = union(g.tableKeys.flatMap((k) => (boxes.has(k) ? [boxes.get(k)!] : [])));
    if (u) out.set(g.name, { x: u.x - p.pad, y: u.y - p.padTop, width: u.width + p.pad * 2, height: u.height + p.padTop + p.pad });
  }
  return out;
}

/** Table node id for an anchor name: exact key, else a unique unqualified table name. */
function tableIdFor(name: string, boxes: ReadonlyMap<string, Box>): string | null {
  const n = norm(name);
  if (boxes.has(n)) return n;
  const bySuffix = [...boxes.keys()].filter((k) => !k.includes(":") && k.split(".").pop() === n);
  return bySuffix.length === 1 ? bySuffix[0] : null;
}

function targetOf(
  anchor: NoteAnchor | undefined,
  boxes: ReadonlyMap<string, Box>,
  hulls: ReadonlyMap<string, Box>,
  groups: GroupModel[],
): { box: Box; ownHull?: string } | null {
  if (!anchor?.name || anchor.kind === "diagram") return null;
  if (anchor.kind === "group") {
    const g = groups.find((x) => norm(x.name) === norm(anchor.name!));
    const box = g && hulls.get(g.name);
    return box ? { box } : null;
  }
  const id = tableIdFor(anchor.name, boxes);
  if (!id) return null;
  const owner = groups.find((g) => g.tableKeys.includes(id));
  return { box: boxes.get(id)!, ownHull: owner?.name };
}

/** Right, above, left, below: the order a reader's eye looks for a callout. */
function candidates(t: Box, w: number, h: number): Box[] {
  return [
    { x: t.x + t.width + GAP, y: t.y, width: w, height: h },
    { x: t.x, y: t.y - h - GAP, width: w, height: h },
    { x: t.x - w - GAP, y: t.y, width: w, height: h },
    { x: t.x, y: t.y + t.height + GAP, width: w, height: h },
  ];
}

/**
 * Positions for sticky notes around an already laid-out diagram. A note anchored to a table or
 * group takes the first spot beside it (right, above, left, below) that clears every table and
 * group outline; anything else (no anchor, `diagram`, an unknown name, or no free spot) is stacked
 * in a column at the diagram's top right.
 */
export function placeNotes(
  notes: { id: string; note: StickyNoteModel; width: number; height: number }[],
  boxes: ReadonlyMap<string, Box>,
  groups: GroupModel[],
  padding: HullPadding,
): Map<string, { x: number; y: number }> {
  const hulls = hullBoxes(groups, boxes, padding);
  const placed = new Map<string, { x: number; y: number }>();
  const taken: Box[] = [];
  const corner: typeof notes = [];

  for (const n of notes) {
    const target = targetOf(n.note.anchor, boxes, hulls, groups);
    if (!target) {
      corner.push(n);
      continue;
    }
    const obstacles = [
      ...boxes.values(),
      ...[...hulls].filter(([name]) => name !== target.ownHull).map(([, b]) => b),
      ...taken,
    ];
    const spot = candidates(target.box, n.width, n.height).find((c) => !obstacles.some((o) => overlaps(c, o)));
    if (!spot) {
      corner.push(n);
      continue;
    }
    placed.set(n.id, { x: spot.x, y: spot.y });
    taken.push(spot);
  }

  const all = union([...boxes.values(), ...hulls.values(), ...taken]);
  const x = all ? all.x + all.width + GAP : 0;
  let y = all ? all.y : 0;
  for (const n of corner) {
    placed.set(n.id, { x, y });
    y += n.height + GAP / 2;
  }
  return placed;
}

/** Anchor targets for the right-click menu: the table nearest the note and the group around it. */
export function nearestTargets(
  note: Box,
  tables: { key: string; box: Box }[],
  hulls: { name: string; box: Box }[],
): { table?: string; group?: string } {
  const cx = note.x + note.width / 2;
  const cy = note.y + note.height / 2;
  const dist = (b: Box) => {
    const dx = Math.max(b.x - cx, 0, cx - (b.x + b.width));
    const dy = Math.max(b.y - cy, 0, cy - (b.y + b.height));
    return Math.hypot(dx, dy);
  };
  const nearest = <T extends { box: Box }>(items: T[]) =>
    items.reduce<T | undefined>((best, it) => (best === undefined || dist(it.box) < dist(best.box) ? it : best), undefined);
  return { table: nearest(tables)?.key, group: nearest(hulls)?.name };
}
