import { describe, expect, it } from "vitest";
import { EMPTY_LAYOUT, parseLayout, placeMissing, serializeLayout, viewFor } from "./layoutFile";

describe("parseLayout", () => {
  it("returns the empty layout for null, garbage and non-objects", () => {
    expect(parseLayout(null)).toEqual(EMPTY_LAYOUT);
    expect(parseLayout("{oops")).toEqual(EMPTY_LAYOUT);
    expect(parseLayout("[1]").nodes).toEqual({});
  });

  it("reads a DBML Canvas sidecar (version, empty nodes, viewport)", () => {
    const layout = parseLayout('{"version":1,"nodes":{},"viewport":{"x":-5.3,"y":184.6,"zoom":0.54}}');
    expect(layout.viewport).toEqual({ x: -5.3, y: 184.6, zoom: 0.54 });
    expect(layout.nodes).toEqual({});
  });

  it("drops malformed node entries and unknown detail levels", () => {
    const layout = parseLayout(
      JSON.stringify({ nodes: { a: { x: 1, y: 2 }, b: { x: "1", y: 2 }, c: null }, detailLevel: "huge" }),
    );
    expect(layout.nodes).toEqual({ a: { x: 1, y: 2 } });
    expect(layout.detailLevel).toBeUndefined();
  });

  it("rejects a zero zoom", () => {
    expect(parseLayout('{"viewport":{"x":0,"y":0,"zoom":0}}').viewport).toBeUndefined();
  });

  it("round-trips through serializeLayout", () => {
    const original = {
      version: 1 as const,
      nodes: { users: { x: 10.123, y: 20 }, "enum:status": { x: 0, y: 0 } },
      viewport: { x: 1, y: 2, zoom: 0.5 },
      detailLevel: "keys" as const,
      collapsedGroups: ["billing"],
    };
    const parsed = parseLayout(serializeLayout(original));
    expect(parsed.nodes.users).toEqual({ x: 10.12, y: 20 });
    expect(parsed.detailLevel).toBe("keys");
    expect(parsed.collapsedGroups).toEqual(["billing"]);
  });

  it("serializes node keys sorted for stable diffs", () => {
    const text = serializeLayout({ version: 1, nodes: { b: { x: 0, y: 0 }, a: { x: 0, y: 0 } } });
    expect(text.indexOf('"a"')).toBeLessThan(text.indexOf('"b"'));
  });
});

describe("per-level views", () => {
  it("round-trips compact-level views and keeps all at the top level", () => {
    const text = serializeLayout({
      version: 1,
      nodes: { users: { x: 0, y: 0 } },
      views: { names: { nodes: { users: { x: 5, y: 6 } }, viewport: { x: 1, y: 1, zoom: 2 } } },
    });
    const parsed = parseLayout(text);
    expect(viewFor(parsed, "all")?.nodes.users).toEqual({ x: 0, y: 0 });
    expect(viewFor(parsed, "names")).toEqual({ nodes: { users: { x: 5, y: 6 } }, viewport: { x: 1, y: 1, zoom: 2 } });
    expect(viewFor(parsed, "keys")).toBeUndefined();
  });

  it("ignores views for unknown levels and treats an empty all-level as unarranged", () => {
    const parsed = parseLayout(JSON.stringify({ nodes: {}, views: { huge: { nodes: {} } } }));
    expect(parsed.views).toBeUndefined();
    expect(viewFor(parsed, "all")).toBeUndefined();
  });
});

describe("placeMissing", () => {
  it("starts at the origin on an empty canvas", () => {
    const out = placeMissing(new Map(), [{ id: "a", width: 240, height: 100 }]);
    expect(out.get("a")).toEqual({ x: 0, y: 0 });
  });

  it("stacks new nodes to the right of the placed ones", () => {
    const placed = new Map([["t", { x: 0, y: 50, width: 240, height: 100 }]]);
    const out = placeMissing(placed, [
      { id: "a", width: 240, height: 100 },
      { id: "b", width: 240, height: 40 },
    ]);
    expect(out.get("a")).toEqual({ x: 360, y: 50 });
    expect(out.get("b")).toEqual({ x: 360, y: 210 });
  });
});
