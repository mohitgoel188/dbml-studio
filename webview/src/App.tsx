import {
  applyNodeChanges,
  Background,
  MiniMap,
  type NodeChange,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Viewport as FlowViewport,
  ViewportPortal,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Component,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import "./App.css";
import "./theme.css";
import { CanvasControls } from "./CanvasControls";
import { ColourPalette, type ColourTarget } from "./ColourPalette";
import { ContextMenu, type MenuItem, type MenuTarget } from "./ContextMenu";
import { DETAIL_LEVELS, type DetailLevel } from "./detail";
import { DetailContext } from "./detailContext";
import { buildDisplay, positionsForMissing } from "./display";
import { MarkerDefs } from "./edges/markers";
import { applyEdgeStyling, withHighlight } from "./edges/cardinality";
import { customTokens } from "./edges/markerVariants";
import StubEdge from "./edges/StubEdge";
import { type ExportFormat, renderDiagram } from "./exportImage";
import { GroupHulls } from "./groups/GroupHulls";
import { computeHulls, HULL_PAD, HULL_PAD_TOP } from "./groups/hulls";
import { HighlightContext } from "./highlight";
import { HoverCard, useHoverCard } from "./HoverCard";
import { fitOptions } from "./fit";
import { postToHost } from "./host";
import { DEFAULT_ASPECT_RATIO, layout, type Size } from "./layout";
import {
  type LayoutFile,
  type LevelView,
  parseLayout,
  type Point,
  serializeLayout,
  type Viewport,
  viewFor,
} from "./layoutFile";
import { nearestTargets, placeNotes } from "./noteAnchors";
import { nodeTypes } from "./nodes";
import type { GroupModel, NoteAnchor, SchemaModel } from "./schema";
import { EMPTY_HIGHLIGHT, type Highlight, highlightFor } from "./selection";
import { applyTheme } from "./theme";
import { Toolbar } from "./Toolbar";
import { Tooltip, useTooltip } from "./tooltip";
import { type FlowEdge, type FlowNode, noteNodeId, toFlow } from "./transform";

declare global {
  interface Window {
    render: (json: string, structuralHash: string) => void;
    applyTheme: (vars: Record<string, string>) => void;
    loadLayout: (json: string | null) => void;
    setFullscreen?: (on: boolean) => void;
    __onNavigate?: (payload: { kind: string; offset: number }) => void;
    __dbmlReady?: boolean;
  }
}

const edgeTypes = { stub: StubEdge };

/*
 * Scroll pans and pinch zooms, following the IDE's own diagram editors.
 *
 * Wheel zoom is off deliberately. For an offscreen browser the IDE multiplies each wheel rotation by
 * `ide.browser.jcef.osr.wheelRotation.factor` (default 10), so every event in a trackpad's momentum
 * tail arrived amplified and the zoom kept stepping long after the gesture ended. Panning absorbs
 * momentum naturally, which is why it is the better home for the raw wheel.
 *
 * PAN_ON_SCROLL_SPEED divides that same multiplier back out: React Flow's own default is 0.5, tuned
 * for unamplified deltas. Tune this one constant if panning feels wrong.
 */
const PAN_ON_SCROLL_SPEED = 0.05;
const SAVE_DEBOUNCE_MS = 500;
const NOTE_NAME_PREFIX = "note_";
const UI_PREFS_KEY = "dbml-studio.ui";

interface UiPrefs {
  minimap: boolean;
  hidden: boolean;
}

/** Per-viewer chrome preferences. Browser storage may be unavailable in JCEF, so failures fall back. */
function readUiPrefs(): UiPrefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(UI_PREFS_KEY) ?? "{}") as Partial<UiPrefs>;
    return { minimap: raw.minimap !== false, hidden: raw.hidden === true };
  } catch {
    return { minimap: true, hidden: false };
  }
}

function writeUiPrefs(prefs: UiPrefs): void {
  try {
    window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage blocked: the preference simply lasts for this session.
  }
}

/** Width / height of the canvas, which the auto-layout aims to fill; clamped to sane shapes. */
function canvasAspectRatio(): number {
  const el = document.querySelector(".react-flow");
  const rect = el?.getBoundingClientRect();
  if (!rect || rect.width < 1 || rect.height < 1) return DEFAULT_ASPECT_RATIO;
  return Math.min(Math.max(rect.width / rect.height, 0.6), 3);
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return <div className="dbml-fallback">The diagram could not render.</div>;
    }
    return this.props.children;
  }
}

interface Model {
  schema: SchemaModel | null;
  nodes: FlowNode[];
  edges: FlowEdge[];
  banner: string | null;
}

const EMPTY_MODEL: Model = { schema: null, nodes: [], edges: [], banner: null };

interface LevelState {
  positions: Map<string, Point>;
  viewport?: Viewport;
}

/**
 * Canvas state that must survive re-renders without triggering them: node positions, the viewport
 * and whether a sidecar exists. Positions are the source of truth for where nodes sit; React Flow's
 * own node list is rebuilt from them.
 *
 * Each detail level keeps its own arrangement (names-only boxes pack far tighter than full tables).
 * `positions`/`viewport` always hold the current level's; `level` names it, and the other levels
 * wait in `others` until switched to.
 */
function useLayoutState(model: Model, collapsed: ReadonlySet<string>) {
  const positions = useRef(new Map<string, Point>());
  const viewport = useRef<Viewport | undefined>(undefined);
  const level = useRef<DetailLevel>("all");
  const others = useRef(new Map<DetailLevel, LevelState>());
  const hasSidecar = useRef(false);
  const latest = useRef({ model, collapsed });
  latest.current = { model, collapsed };
  const timer = useRef<number | undefined>(undefined);

  /** Makes [next] the current level, stashing the current one. */
  const switchLevel = useCallback((next: DetailLevel) => {
    if (next === level.current) return;
    others.current.set(level.current, { positions: positions.current, viewport: viewport.current });
    const restored = others.current.get(next);
    others.current.delete(next);
    positions.current = restored?.positions ?? new Map();
    viewport.current = restored?.viewport;
    level.current = next;
  }, []);

  /** Replaces every level from a parsed sidecar, starting at its saved level. */
  const load = useCallback((saved: LayoutFile) => {
    const current = saved.detailLevel ?? "all";
    others.current = new Map();
    for (const l of DETAIL_LEVELS) {
      const view = viewFor(saved, l);
      const state: LevelState = { positions: new Map(Object.entries(view?.nodes ?? {})), viewport: view?.viewport };
      if (l === current) {
        positions.current = state.positions;
        viewport.current = state.viewport;
      } else if (view) {
        others.current.set(l, state);
      }
    }
    level.current = current;
  }, []);

  const save = useCallback(() => {
    hasSidecar.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const { model: m, collapsed: c } = latest.current;
      // Mid-edit parse errors can make a table vanish for a moment; keep its position until the
      // file parses cleanly again, and only then drop entries for nodes that are really gone.
      const prune = m.schema !== null && m.schema.parseErrorCount === 0;
      const ids = new Set(m.nodes.map((n) => n.id));
      const viewOf = (l: DetailLevel): LevelView | undefined => {
        const st = l === level.current ? { positions: positions.current, viewport: viewport.current } : others.current.get(l);
        if (!st || st.positions.size === 0) return undefined;
        const nodes = Object.fromEntries([...st.positions].filter(([id]) => !prune || ids.has(id)));
        return { nodes, viewport: st.viewport };
      };
      const all = viewOf("all");
      const names = viewOf("names");
      const keys = viewOf("keys");
      const file: LayoutFile = {
        version: 1,
        nodes: all?.nodes ?? {},
        viewport: all?.viewport,
        detailLevel: level.current,
        collapsedGroups: [...c],
        views: { ...(names ? { names } : {}), ...(keys ? { keys } : {}) },
      };
      postToHost({ type: "saveLayout", layout: serializeLayout(file) });
    }, SAVE_DEBOUNCE_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { positions, viewport, level, hasSidecar, save, switchLevel, load };
}

/**
 * Fills [positions] for every node of [nodes] at [level]: a full auto-layout when none is placed
 * yet, otherwise new nodes go beside the existing arrangement. Returns true when it ran a full
 * layout, which was sized from estimates and is worth refining once the nodes are measured.
 */
async function arrange(
  positions: Map<string, Point>,
  nodes: FlowNode[],
  edges: FlowEdge[],
  groups: GroupModel[],
  level: DetailLevel,
): Promise<boolean> {
  const missing = positionsForMissing(nodes, positions, level);
  if (missing === null) {
    const laid = await layout(nodes, edges, groups, level, canvasAspectRatio());
    for (const n of laid) positions.set(n.id, n.position);
    return true;
  }
  for (const [id, p] of missing) positions.set(id, p);
  return false;
}

/** Rendered sizes React Flow has measured, by node id (collapsed-group cards excluded). */
function measuredSizes(nodes: FlowNode[]): Map<string, Size> {
  const out = new Map<string, Size>();
  for (const n of nodes) {
    if (n.type !== "groupCard" && n.measured?.width && n.measured?.height) {
      out.set(n.id, { width: n.measured.width, height: n.measured.height });
    }
  }
  return out;
}

function Diagram() {
  const [model, setModel] = useState<Model>(EMPTY_MODEL);
  const [display, setDisplay] = useState<{ nodes: FlowNode[]; edges: FlowEdge[] }>({ nodes: [], edges: [] });
  const [detail, setDetail] = useState<DetailLevel>("all");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [layoutTick, setLayoutTick] = useState(0);
  const [highlight, setHighlight] = useState<Highlight>(EMPTY_HIGHLIGHT);
  const [ui, setUi] = useState<UiPrefs>(readUiPrefs);
  const [fullscreen, setFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [palette, setPalette] = useState<ColourTarget | null>(null);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const noteMenuRef = useRef<(name: string, offset: number) => MenuItem[]>(() => []);
  const { positions, viewport, level, hasSidecar, save, switchLevel, load } = useLayoutState(model, collapsed);
  const measuredDetail = useRef(detail);
  const pendingViewport = useRef<Viewport | undefined>(undefined);
  const fitted = useRef(false);
  /** Set when the view should move once the current nodes are measured (a level switch or re-layout). */
  const pendingFit = useRef<{ viewport?: Viewport } | null>(null);
  /** A layout was computed from estimated sizes; redo it once with the measured ones. */
  const needsRefine = useRef(false);
  const refining = useRef(false);
  const rf = useReactFlow();
  const nodesInitialized = useNodesInitialized();

  const doRender = useCallback(async (json: string) => {
    let schema: SchemaModel;
    try {
      schema = JSON.parse(json) as SchemaModel;
    } catch {
      setModel((m) => ({ ...m, banner: "Could not render: invalid schema data." }));
      return;
    }
    try {
      const { nodes, edges, danglingCount } = toFlow(schema);
      const styledEdges = edges.map(applyEdgeStyling);
      const parts: string[] = [];
      if (schema.parseErrorCount > 0) parts.push(`${schema.parseErrorCount} parse error(s)`);
      if (danglingCount > 0) parts.push(`${danglingCount} unresolved relation(s)`);

      if (await arrange(positions.current, nodes, styledEdges, schema.groups, level.current)) needsRefine.current = true;
      setModel({ schema, nodes, edges: styledEdges, banner: parts.length ? parts.join(", ") : null });
    } catch (e) {
      // Surface transform/layout failures instead of leaving a blank canvas.
      setModel((m) => ({ ...m, banner: `Render error: ${String(e)}` }));
    }
  }, [positions, level]);

  const loadLayout = useCallback((json: string | null) => {
    const saved = parseLayout(json);
    hasSidecar.current = json !== null;
    load(saved);
    pendingViewport.current = viewport.current;
    fitted.current = false;
    setDetail(level.current);
    setCollapsed(new Set(saved.collapsedGroups ?? []));
  }, [load, viewport, level, hasSidecar]);

  useEffect(() => {
    window.render = (json) => void doRender(json);
    window.applyTheme = (vars) => applyTheme(vars);
    window.loadLayout = loadLayout;
    window.setFullscreen = setFullscreen;
    // Handshake: set a flag AND dispatch the event so the host wins either race
    // (host attaches its listener before or after this effect runs).
    window.__dbmlReady = true;
    window.dispatchEvent(new Event("dbml-webview-ready"));
  }, [doRender, loadLayout]);

  useEffect(() => {
    const keepMeasured = measuredDetail.current === detail;
    measuredDetail.current = detail;
    const groups = model.schema?.groups ?? [];
    setDisplay((prev) =>
      buildDisplay(model.nodes, model.edges, groups, positions.current, collapsed, prev.nodes, keepMeasured),
    );
  }, [model, collapsed, detail, layoutTick, positions]);

  // First paint: restore the saved viewport, or fit everything when there is none.
  useEffect(() => {
    if (!nodesInitialized || fitted.current || display.nodes.length === 0) return;
    fitted.current = true;
    if (pendingViewport.current) void rf.setViewport(pendingViewport.current);
    else void rf.fitView(fitOptions());
  }, [nodesInitialized, display.nodes.length, rf]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setDisplay((d) => ({ ...d, nodes: applyNodeChanges(changes, d.nodes) as FlowNode[] }));
  }, []);

  const onNodeDragStop = useCallback(
    (_: MouseEvent | TouchEvent, _node: FlowNode, dragged: FlowNode[]) => {
      for (const n of dragged) if (n.type !== "groupCard") positions.current.set(n.id, n.position);
      save();
    },
    [positions, save],
  );

  const onMoveEnd = useCallback(
    (_: MouseEvent | TouchEvent | null, vp: FlowViewport) => {
      viewport.current = vp;
      if (hasSidecar.current) save();
    },
    [viewport, hasSidecar, save],
  );

  const toggleGroup = useCallback(
    (name: string) => {
      setCollapsed((prev) => {
        const next = new Set(prev);
        if (!next.delete(name)) next.add(name);
        return next;
      });
      save();
    },
    [save],
  );

  /**
   * Switches detail level together with that level's own arrangement: a compact level gets a
   * compact layout (computed the first time, then kept and saved), and the view moves to its saved
   * viewport or fits the diagram.
   */
  const changeDetail = useCallback(
    async (next: DetailLevel) => {
      if (next === level.current) return;
      switchLevel(next);
      setBusy(true);
      try {
        if (await arrange(positions.current, model.nodes, model.edges, model.schema?.groups ?? [], next)) {
          needsRefine.current = true;
        }
      } catch (e) {
        setModel((m) => ({ ...m, banner: `Layout failed: ${String(e)}` }));
      } finally {
        setBusy(false);
      }
      pendingFit.current = { viewport: viewport.current };
      setDetail(next);
      setLayoutTick((t) => t + 1);
      save();
    },
    [level, switchLevel, positions, viewport, model, save],
  );

  // A level switch changes every node's size; fitting before React Flow has measured the new sizes
  // frames the old, larger boxes. Wait until every displayed node carries a measurement.
  useEffect(() => {
    if (display.nodes.length === 0 || refining.current) return;
    if (!display.nodes.every((n) => n.measured?.width && n.measured?.height)) return;
    if (needsRefine.current) {
      // Estimates can run short (wrapped index footers, long notes) and leave boxes overlapping:
      // lay out again from the real sizes, then fit. The rebuilt display re-enters this effect.
      needsRefine.current = false;
      refining.current = true;
      const { nodes, edges, schema } = model;
      void layout(nodes, edges, schema?.groups ?? [], level.current, canvasAspectRatio(), measuredSizes(display.nodes))
        .then((laid) => {
          for (const n of laid) positions.current.set(n.id, n.position);
          pendingFit.current = {};
          setLayoutTick((t) => t + 1);
          if (hasSidecar.current) save();
        })
        .catch((e) => setModel((m) => ({ ...m, banner: `Layout failed: ${String(e)}` })))
        .finally(() => {
          refining.current = false;
        });
      return;
    }
    const fit = pendingFit.current;
    if (!fit) return;
    pendingFit.current = null;
    if (fit.viewport) void rf.setViewport(fit.viewport, { duration: 250 });
    else void rf.fitView(fitOptions(300));
  }, [display.nodes, rf, model, level, positions, hasSidecar, save]);

  const autoLayout = useCallback(async () => {
    setBusy(true);
    try {
      const laid = await layout(
        model.nodes,
        model.edges,
        model.schema?.groups ?? [],
        level.current,
        canvasAspectRatio(),
        measuredSizes(display.nodes),
      );
      positions.current = new Map(laid.map((n) => [n.id, n.position]));
      pendingFit.current = {};
      setLayoutTick((t) => t + 1);
      save();
    } catch (e) {
      setModel((m) => ({ ...m, banner: `Auto-layout failed: ${String(e)}` }));
    } finally {
      setBusy(false);
    }
  }, [model, level, positions, save, display.nodes]);

  const addNote = useCallback(
    (at?: Point) => {
      const taken = new Set((model.schema?.notes ?? []).map((n) => n.name));
      let i = taken.size + 1;
      while (taken.has(`${NOTE_NAME_PREFIX}${i}`)) i += 1;
      const name = `${NOTE_NAME_PREFIX}${i}`;
      const pos = at ?? rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 3 });
      // Record the position first: the note arrives with the next render, after the IDE edits the file.
      positions.current.set(noteNodeId(name), pos);
      save();
      postToHost({ type: "addStickyNote", name, text: "New note" });
    },
    [model.schema, positions, save, rf],
  );

  /** Removes notes from the file, last first so earlier offsets stay valid while the IDE edits. */
  const deleteNotes = useCallback((offsets: number[]) => {
    for (const offset of [...offsets].sort((a, b) => b - a)) postToHost({ type: "deleteStickyNote", offset });
  }, []);

  const exportAs = useCallback(
    async (format: ExportFormat) => {
      setBusy(true);
      try {
        const dataUrl = await renderDiagram(format, display.nodes);
        if (window.__host) {
          postToHost({ type: "export", dataUrl });
        } else {
          const a = document.createElement("a");
          a.href = dataUrl;
          a.download = `diagram.${format}`;
          a.click();
        }
      } catch (e) {
        setModel((m) => ({ ...m, banner: `Export failed: ${String(e)}` }));
      } finally {
        setBusy(false);
      }
    },
    [display.nodes],
  );

  const updateUi = useCallback((change: Partial<UiPrefs>) => {
    setUi((prev) => {
      const next = { ...prev, ...change };
      writeUiPrefs(next);
      return next;
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    // The IDE owns full screen (diagram-only split + tool windows hidden) and reports the new state
    // back through window.setFullscreen; outside the IDE only the button state changes.
    if (window.__host) postToHost({ type: "toggleFullscreen" });
    else setFullscreen((f) => !f);
  }, []);

  const onClickCapture = useCallback(
    (e: ReactMouseEvent) => {
      const target = e.target as HTMLElement;
      const del = target.closest("[data-note-delete]");
      if (del) {
        e.stopPropagation();
        deleteNotes([Number(del.getAttribute("data-note-delete"))]);
        return;
      }
      const toggle = target.closest("[data-group-toggle]");
      if (toggle) {
        e.stopPropagation();
        toggleGroup(toggle.getAttribute("data-group-toggle") ?? "");
        return;
      }
      const el = target.closest("[data-kind]") as HTMLElement | null;
      if (!el) return;
      const kind = el.getAttribute("data-kind") ?? "";
      const offset = Number(el.getAttribute("data-offset"));
      if (Number.isFinite(offset) && window.__onNavigate) window.__onNavigate({ kind, offset });

      const table = el.getAttribute("data-table");
      const column = el.getAttribute("data-column");
      if (kind === "column" && table && column && model.schema) {
        setHighlight(highlightFor(model.schema, { kind: "column", table, column }));
      }
    },
    [toggleGroup, model.schema, deleteNotes],
  );

  /**
   * Writes the note's `// anchor:` comment and moves it beside the new anchor now, rather than
   * waiting for the next auto-layout. [anchor] undefined detaches it (back to the top right).
   */
  const attachNote = useCallback(
    (name: string, anchor: NoteAnchor | undefined) => {
      const note = model.schema?.notes?.find((n) => n.name === name);
      if (!note) return;
      const value = anchor?.name ? `${anchor.kind} ${/\s/.test(anchor.name) ? `"${anchor.name}"` : anchor.name}` : undefined;
      postToHost({ type: "setNoteAnchor", offset: note.sourceOffset, ...(value ? { anchor: value } : {}) });
      const id = noteNodeId(name);
      const boxes = new Map(
        display.nodes
          .filter((n) => n.type !== "note" && n.type !== "groupCard")
          .map((n) => [n.id, { x: n.position.x, y: n.position.y, width: n.measured?.width ?? 240, height: n.measured?.height ?? 0 }]),
      );
      const self = display.nodes.find((n) => n.id === id);
      const size = { width: self?.measured?.width ?? 280, height: self?.measured?.height ?? 100 };
      const at = placeNotes([{ id, note: { ...note, anchor }, ...size }], boxes, model.schema?.groups ?? [], {
        pad: HULL_PAD,
        padTop: HULL_PAD_TOP,
      }).get(id);
      if (at) {
        positions.current.set(id, at);
        setLayoutTick((t) => t + 1);
        save();
      }
    },
    [model.schema, display.nodes, positions, save],
  );

  const onContextMenu = useCallback(
    (e: ReactMouseEvent) => {
      const target = e.target as HTMLElement;
      // Keep the browser menu for text fields (copy/paste); elsewhere it only offers Back/Print.
      if (target.closest("input, textarea")) return;
      e.preventDefault();
      const note = target.closest("[data-note-offset]");
      if (note) {
        const offset = Number(note.getAttribute("data-note-offset"));
        const name = note.getAttribute("data-note-name") ?? "";
        setMenu({ x: e.clientX, y: e.clientY, items: noteMenuRef.current(name, offset) });
        return;
      }
      const el = target.closest("[data-colour-kind]");
      if (!el) return;
      const offset = Number(el.getAttribute("data-colour-offset"));
      if (!Number.isFinite(offset)) return;
      const kind = el.getAttribute("data-colour-kind") === "group" ? "group" : "table";
      setPalette({ kind, offset, x: e.clientX, y: e.clientY });
    },
    [deleteNotes],
  );

  /** Attach (nearest table / group), detach, edit and delete, for the note's right-click menu. */
  function noteMenuItems(name: string, offset: number): MenuItem[] {
    const current = model.schema?.notes?.find((n) => n.name === name)?.anchor;
    const self = display.nodes.find((n) => n.id === noteNodeId(name));
    const items: MenuItem[] = [];
    if (self) {
      const box = (n: FlowNode) => ({ x: n.position.x, y: n.position.y, width: n.measured?.width ?? 240, height: n.measured?.height ?? 0 });
      const near = nearestTargets(
        box(self),
        display.nodes.filter((n) => n.type === "table").map((n) => ({ key: n.id, box: box(n) })),
        hulls.map((h) => ({ name: h.name, box: h })),
      );
      const same = (kind: string, value?: string) => current?.kind === kind && current.name?.toLowerCase() === value?.toLowerCase();
      if (near.table && !same("table", near.table)) {
        items.push({ label: `Attach to table ${near.table.split(".").pop()}`, onSelect: () => attachNote(name, { kind: "table", name: near.table }) });
      }
      if (near.group && !same("group", near.group)) {
        items.push({ label: `Attach to group ${near.group}`, onSelect: () => attachNote(name, { kind: "group", name: near.group }) });
      }
    }
    if (current?.name) items.push({ label: "Detach (top-right corner)", onSelect: () => attachNote(name, undefined) });
    items.push({ label: "Edit in source", onSelect: () => window.__onNavigate?.({ kind: "note", offset }) });
    items.push({ label: "Delete note", onSelect: () => deleteNotes([offset]), danger: true });
    return items;
  }

  // The memoised right-click handler reads the latest builder (current positions and hulls).
  noteMenuRef.current = noteMenuItems;

  // Delete/Backspace removes selected sticky notes from the file. Tables and enums are never
  // deleted from the canvas: the file is the source of truth and dropping a table is a text edit.
  const onBeforeDelete = useCallback(
    async ({ nodes }: { nodes: FlowNode[] }) => {
      const offsets = nodes.flatMap((n) => (n.type === "note" ? [n.data.note.sourceOffset] : []));
      if (offsets.length > 0) deleteNotes(offsets);
      return false;
    },
    [deleteNotes],
  );

  const onPickColour = useCallback(
    (colour: string) => {
      if (palette) {
        const type = palette.kind === "table" ? "setHeaderColour" : "setGroupColour";
        postToHost({ type, offset: palette.offset, colour });
      }
      setPalette(null);
    },
    [palette],
  );

  const onDoubleClick = useCallback(
    (e: ReactMouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".react-flow__pane") || target.closest(".react-flow__node")) return;
      addNote(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
    },
    [addNote, rf],
  );

  // Typed on the id alone: ReactFlow infers its onEdgeClick parameter from the edges prop, and
  // narrowing to FlowEdge here can trip variance. Only the id is needed.
  const onEdgeClick = useCallback(
    (_: ReactMouseEvent, edge: { id: string }) => {
      if (model.schema) setHighlight(highlightFor(model.schema, { kind: "edge", id: edge.id }));
    },
    [model.schema],
  );

  const clearHighlight = useCallback(() => setHighlight(EMPTY_HIGHLIGHT), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setHighlight(EMPTY_HIGHLIGHT);
        if (fullscreen) toggleFullscreen();
        return;
      }
      // Zoom is deliberately keyboard- and button-only; see PAN_ON_SCROLL_SPEED above for why no
      // gesture drives it.
      if (!e.metaKey && !e.ctrlKey) return;
      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        void rf.zoomIn();
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        void rf.zoomOut();
      } else if (e.key === "0") {
        e.preventDefault();
        void rf.fitView(fitOptions());
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [rf, fullscreen, toggleFullscreen]);

  const { tip, onMouseOver: onTipMouseOver, onMouseOut: onTipMouseOut } = useTooltip();
  const card = useHoverCard(model.schema);
  const onMouseOver = useCallback(
    (e: ReactMouseEvent) => {
      onTipMouseOver(e);
      card.onMouseOver(e);
    },
    [onTipMouseOver, card.onMouseOver],
  );

  const hulls = useMemo(() => {
    const open = (model.schema?.groups ?? []).filter((g) => !collapsed.has(g.name));
    return computeHulls(open, display.nodes);
  }, [model.schema, collapsed, display.nodes]);

  const edges = display.edges.map((e) => (highlight.edges.has(e.id) ? withHighlight(e) : e));

  return (
    <HighlightContext.Provider value={highlight}>
      <DetailContext.Provider value={detail}>
        <div
          className="dbml-app"
          onClickCapture={onClickCapture}
          onContextMenu={onContextMenu}
          onDoubleClick={onDoubleClick}
          onMouseOver={onMouseOver}
          onMouseOut={onTipMouseOut}
          onMouseLeave={card.hide}
          onMouseDownCapture={card.hide}
          onWheelCapture={card.hide}
        >
          {model.banner ? <div className="dbml-banner">{model.banner}</div> : null}
          <Tooltip tip={tip} />
          <HoverCard anchor={card.anchor} />
          {palette ? <ColourPalette target={palette} onPick={onPickColour} onClose={() => setPalette(null)} /> : null}
          {menu ? <ContextMenu target={menu} onClose={() => setMenu(null)} /> : null}
          <ReactFlow
            nodes={display.nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onNodeDragStop={onNodeDragStop}
            onMoveEnd={onMoveEnd}
            onEdgeClick={onEdgeClick}
            onPaneClick={clearHighlight}
            onBeforeDelete={onBeforeDelete}
            nodesConnectable={false}
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            panOnScroll
            panOnScrollSpeed={PAN_ON_SCROLL_SPEED}
            zoomOnPinch={false}
            minZoom={0.05}
            proOptions={{ hideAttribution: true }}
          >
            <Background />
            {ui.hidden ? null : (
              <Toolbar
                detail={detail}
                onDetail={(l) => void changeDetail(l)}
                onAutoLayout={() => void autoLayout()}
                onAddNote={() => addNote()}
                onExport={(f) => void exportAs(f)}
                busy={busy}
              />
            )}
            <CanvasControls
              hidden={ui.hidden}
              onHiddenChange={(hidden) => updateUi({ hidden })}
              minimap={ui.minimap}
              onMinimapChange={(minimap) => updateUi({ minimap })}
              fullscreen={fullscreen}
              onToggleFullscreen={toggleFullscreen}
            />
            {ui.minimap && !ui.hidden ? <MiniMap pannable zoomable /> : null}
            <ViewportPortal>
              {/* Inside the viewport so image export, which clones this element, keeps the markers. */}
              <MarkerDefs tokens={customTokens(display.edges)} />
              <GroupHulls hulls={hulls} />
            </ViewportPortal>
          </ReactFlow>
        </div>
      </DetailContext.Provider>
    </HighlightContext.Provider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ReactFlowProvider>
        <Diagram />
      </ReactFlowProvider>
    </ErrorBoundary>
  );
}
