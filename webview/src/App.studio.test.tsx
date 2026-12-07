import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import sample from "./fixtures/sample-schema.json";

const withExtras = {
  ...sample,
  groups: [{ name: "core", tableKeys: ["users", "posts"], sourceOffset: 7, color: "#1e69fd", note: "Core tables" }],
  notes: [{ name: "todo", text: "Split users\nAdd audit", sourceOffset: 400 }],
};

let host: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  host = vi.fn();
  window.__host = host;
});

afterEach(() => {
  vi.useRealTimers();
  delete window.__host;
});

async function mount(layout: string | null = null) {
  render(<App />);
  await act(async () => {
    window.loadLayout(layout);
    window.render(JSON.stringify(withExtras), "h");
  });
  await waitFor(() => expect(document.querySelector(".dbml-node")).not.toBeNull());
}

const sent = (type: string) => host.mock.calls.map((c) => c[0]).filter((m) => m.type === type);

describe("DBML Studio canvas", () => {
  it("renders sticky notes from the schema", async () => {
    await mount();
    expect(await screen.findByText("todo")).toBeInTheDocument();
    expect(screen.getByText(/Split users/)).toBeInTheDocument();
  });

  it("uses saved positions from the layout sidecar", async () => {
    await mount(JSON.stringify({ version: 1, nodes: { users: { x: 1234, y: 567 } } }));
    const users = document.querySelector('.react-flow__node[data-id="users"]') as HTMLElement;
    await waitFor(() => expect(users.style.transform).toContain("1234px"));
  });

  it("hides non-key columns at the keys level and saves the choice", async () => {
    await mount();
    expect(await screen.findByText("email")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Keys only" }));
    await waitFor(() => expect(screen.queryByText("email")).toBeNull());
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    const saved = JSON.parse(sent("saveLayout").slice(-1)[0].layout);
    expect(saved.detailLevel).toBe("keys");
    expect(saved.nodes.users).toBeDefined();
    expect(saved.views.keys.nodes.users).toBeDefined();
  });

  it("gives each detail level its own arrangement and returns to the saved one", async () => {
    const allPos = { x: 1234, y: 567 };
    const namesPos = { x: 42, y: 24 };
    await mount(
      JSON.stringify({ version: 1, nodes: { users: allPos }, views: { names: { nodes: { users: namesPos } } } }),
    );
    const users = () => document.querySelector('.react-flow__node[data-id="users"]') as HTMLElement;
    await waitFor(() => expect(users().style.transform).toContain("1234px"));
    fireEvent.click(screen.getByRole("radio", { name: "Table names" }));
    await waitFor(() => expect(users().style.transform).toContain("42px"));
    fireEvent.click(screen.getByRole("radio", { name: "All fields" }));
    await waitFor(() => expect(users().style.transform).toContain("1234px"));
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    const saved = JSON.parse(sent("saveLayout").slice(-1)[0].layout);
    expect(saved.nodes.users).toEqual(allPos);
    expect(saved.views.names.nodes.users).toEqual(namesPos);
  });

  it("lays out a level the first time it is shown", async () => {
    await mount(JSON.stringify({ version: 1, nodes: { users: { x: 1234, y: 567 } } }));
    fireEvent.click(screen.getByRole("radio", { name: "Table names" }));
    const users = () => document.querySelector('.react-flow__node[data-id="users"]') as HTMLElement;
    await waitFor(() => expect(users().style.transform).not.toContain("1234px"));
  });

  it("deletes a sticky note from its × button", async () => {
    await mount();
    await screen.findByText("todo");
    fireEvent.click(document.querySelector('[aria-label="Delete note todo"]') as HTMLElement);
    expect(sent("deleteStickyNote")).toEqual([{ type: "deleteStickyNote", offset: 400 }]);
  });

  it("offers delete from a note's right-click menu and suppresses the browser menu", async () => {
    await mount();
    const note = (await screen.findByText("todo")).closest("[data-note-offset]") as HTMLElement;
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
    note.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete note" }));
    expect(sent("deleteStickyNote")).toEqual([{ type: "deleteStickyNote", offset: 400 }]);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("collapses a group into a card when its chip is clicked", async () => {
    await mount();
    const chip = document.querySelector('[data-group-hull] [data-group-toggle="core"]') as HTMLElement;
    fireEvent.click(chip);
    await waitFor(() => expect(document.querySelector('.react-flow__node[data-id="group:core"]')).not.toBeNull());
    expect(screen.getByText("2 tables")).toBeInTheDocument();
  });

  it("asks the IDE to recolour a table header from the right-click palette", async () => {
    await mount();
    const header = document.querySelector('[data-colour-kind="table"]') as HTMLElement;
    fireEvent.contextMenu(header, { clientX: 10, clientY: 10 });
    fireEvent.click(screen.getByRole("button", { name: "#27ae60" }));
    expect(sent("setHeaderColour")[0]).toEqual({
      type: "setHeaderColour",
      offset: Number(header.getAttribute("data-colour-offset")),
      colour: "#27ae60",
    });
  });

  it("adds a sticky note with a fresh name", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    expect(sent("addStickyNote")[0]).toMatchObject({ name: "note_2", text: "New note" });
  });

  it("hides every control but one, and brings them back", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: "Hide controls" }));
    expect(screen.queryByRole("radiogroup", { name: "Detail level" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Zoom in (⌘ +)" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show controls" }));
    expect(screen.getByRole("radiogroup", { name: "Detail level" })).toBeInTheDocument();
  });

  it("asks the IDE for full screen and reflects the state it reports", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: /^Full screen/ }));
    expect(sent("toggleFullscreen")).toHaveLength(1);
    await act(async () => {
      window.setFullscreen?.(true);
    });
    expect(screen.getByRole("button", { name: "Exit full screen" })).toHaveAttribute("aria-pressed", "true");
  });

  it("offers PNG and SVG from the export menu", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    expect(screen.getByRole("menuitem", { name: /PNG/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /SVG/ })).toBeInTheDocument();
  });

  it("shows a detail card for a hovered column after a short pause", async () => {
    await mount();
    const row = document.querySelector('[data-card="column"][data-column="email"]') as HTMLElement;
    fireEvent.mouseOver(row);
    expect(screen.queryByRole("tooltip", { name: "Column email" })).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    const card = screen.getByRole("tooltip", { name: "Column email" });
    expect(card).toHaveTextContent("Indexes");
    fireEvent.mouseOver(document.querySelector(".react-flow__pane") as HTMLElement);
    expect(screen.queryByRole("tooltip", { name: "Column email" })).toBeNull();
  });

  it("shows a table card with its group from the header", async () => {
    await mount();
    fireEvent.mouseOver(document.querySelector('[data-card="table"][data-table="users"]') as HTMLElement);
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByRole("tooltip", { name: /^Table users/ })).toHaveTextContent("core");
  });

  it("attaches a note to the nearest table from its right-click menu", async () => {
    await mount();
    const note = (await screen.findByText("todo")).closest("[data-note-offset]") as HTMLElement;
    fireEvent.contextMenu(note, { clientX: 5, clientY: 5 });
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Attach to table / }));
    const [msg] = sent("setNoteAnchor");
    expect(msg).toMatchObject({ type: "setNoteAnchor", offset: 400 });
    expect(msg.anchor).toMatch(/^table \S+$/);
  });

  it("shows a note's anchor and offers to detach it", async () => {
    render(<App />);
    await act(async () => {
      window.loadLayout(null);
      window.render(
        JSON.stringify({ ...withExtras, notes: [{ ...withExtras.notes[0], anchor: { kind: "table", name: "users" } }] }),
        "h",
      );
    });
    expect(await screen.findByText("↳ users")).toBeInTheDocument();
    const note = screen.getByText("todo").closest("[data-note-offset]") as HTMLElement;
    fireEvent.contextMenu(note, { clientX: 5, clientY: 5 });
    fireEvent.click(await screen.findByRole("menuitem", { name: /^Detach/ }));
    expect(sent("setNoteAnchor")).toEqual([{ type: "setNoteAnchor", offset: 400 }]);
  });
});
