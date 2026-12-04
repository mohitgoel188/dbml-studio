# DBML Studio

**A free, local [DBML](https://dbml.dbdiagram.io/) editor and ER diagram canvas for JetBrains IDEs.**
Write the schema as text, see it as a diagram beside it, and keep both in your repository. No account,
no paid tier, nothing leaves your machine.

![DBML Studio canvas](docs/media/overview-dark.png)

DBML Studio is a fork of [steelsky's DBML plugin](https://github.com/LiamClarkeNZ/dbml-plugin) (MIT).
The language support (lexer, parser, highlighting, error checks) comes from upstream; the interactive
canvas is new: saved layouts, auto-layout, detail levels, TableGroups, sticky notes, colours, hover
cards and export, with diagram edits written back to the `.dbml` source.

> Install either this plugin or upstream **DBML**, not both: they register the same `.dbml` file type.

<!-- Plugin description -->
[DBML](https://dbml.dbdiagram.io/) editor and interactive ER canvas for JetBrains IDEs: no account, no paid tier, everything stays in your repository.

- Split editor: DBML source beside a live diagram that updates as you type (editor, split, or diagram-only)
- Drag tables freely; positions, viewport, detail level and collapsed groups persist in `<file>.dbml.layout.json` beside the source, so the layout is versioned with the schema
- Each detail level keeps its own arrangement: names-only boxes pack tightly instead of keeping gaps sized for full tables
- Auto-layout (ELK) on demand; tables added later are placed beside the existing layout instead of reshuffling it
- Detail levels: table names only, keys only (PK + relation columns), or all fields
- TableGroups drawn as coloured regions; click the label to collapse a group into one card (its relations re-attach to the card), hover for the group note
- Hover a column or table for a detail card: type, constraints, default, note, relations with cardinality, and indexes; columns with a note carry a ⓘ mark
- Sticky notes from DBML `Note name { ... }`; add one from the toolbar or by double-clicking the canvas, delete one with its ×, the right-click menu or the Delete key
- Right-click a table header or group label to pick a colour; it is written back to the DBML as `headercolor` / `color` (undoable)
- Export the whole diagram as PNG or SVG
- Canvas controls: zoom, fit, minimap, full screen (diagram only, tool windows hidden) and a hide-everything toggle
- Click the diagram to jump to the matching table, column, enum, group or note in the source
- Syntax highlighting, error highlighting, colour preview and picker, brace matching, commenting
<!-- Plugin description end -->

## Features

### Detail levels, each with its own layout

Switch between table names, keys only (primary keys and relation columns) and all fields. Each level
keeps its own arrangement and zoom, so the compact views pack tightly instead of keeping the gaps sized
for full tables.

![Switching detail levels](docs/media/detail-levels.gif)

### Hover cards

Rest the pointer on a column for its type, constraints, default, note, relations (with cardinality read
from that side) and the indexes that include it. A table header shows its column count, group, note,
relations and indexes. Columns with a note carry a ⓘ mark. Clicking jumps to the source line.

![Hover cards](docs/media/hover.gif)

### TableGroups

Groups are drawn as coloured regions with their note on hover. Click a group's label to collapse it
into a single card; its relations re-attach to the card.

![Collapsing and expanding groups](docs/media/groups.gif)

### Drag, saved layout and auto-layout

Positions are saved to `<file>.dbml.layout.json` beside the source, so the layout is versioned with
the schema. **Auto-layout** re-arranges everything with ELK, choosing the arrangement that keeps the
text largest when fitted to the canvas. Tables added later are placed beside the existing layout
instead of reshuffling it.

![Dragging tables and auto-layout](docs/media/drag-autolayout.gif)

### Colours and export

Right-click a table header or group label to pick a colour; it is written to the DBML as
`headercolor` / `color` and can be undone like any edit. Export the whole diagram as a PNG (2×) or SVG.

| Header and group colours | Export |
|---|---|
| ![Colour palette](docs/media/colour-palette.png) | ![Export menu](docs/media/export-menu.png) |

### Light themes too

The canvas follows the editor's colour scheme.

![Light theme](docs/media/overview-light.png)

### Editor

From upstream: syntax and error highlighting, colour preview and picker, brace matching and commenting.

| Highlighting and colour preview | Error highlighting |
|---|---|
| ![Syntax highlighting and colour preview](screenshots/highlighting-and-colours.png) | ![Error highlighting](screenshots/errors.png) |

The schema in the canvas images is [`docs/demo/shop.dbml`](docs/demo/shop.dbml), an invented bookshop.

## Installation

DBML Studio is not on the JetBrains Marketplace yet.

- **From a release:** download the plugin zip from
  [Releases](https://github.com/mohitgoel188/dbml-studio/releases), then
  <kbd>Settings</kbd> › <kbd>Plugins</kbd> › <kbd>⚙</kbd> › <kbd>Install Plugin from Disk…</kbd>.
- **From source:** JDK 21, then `./gradlew buildPlugin` and install `build/distributions/dbml-studio-*.zip`
  the same way.

Works in IntelliJ-based IDEs 2025.3 and later (IntelliJ IDEA, PyCharm, WebStorm, GoLand, …).

### Local auto-update channel (for development)

To have the IDE pick up every commit you make:

1. Once per clone: `scripts/install-git-hooks.sh`. After every commit or merge, a background
   `./gradlew publishLocal -PlocalChannel=true` rebuilds into `dist/` (log: `dist/publish.log`).
   Local builds are versioned `<pluginVersion>.<commit count>`, so each commit is newer to the IDE.
2. Once per IDE: <kbd>Settings</kbd> › <kbd>Plugins</kbd> › <kbd>⚙</kbd> › <kbd>Manage Plugin Repositories</kbd> › <kbd>+</kbd>
   and add `file:///<path-to-clone>/dist/updatePlugins.xml`. Install "DBML Studio" from the Marketplace tab.
3. Updates arrive on the IDE's periodic check, or at once via <kbd>⚙</kbd> › <kbd>Check for Updates</kbd>.

## Development

| | |
|---|---|
| Plugin (Kotlin) | `src/main/kotlin`; tests with `./gradlew test` |
| Canvas (React + React Flow + ELK) | `webview/`; `npm test`, `npx tsc --noEmit` |
| Canvas in a browser | `cd webview && npm run dev`, then open `/?fixture=demo&theme=dark` |
| Run in a sandbox IDE | `./gradlew runIde` |

The Kotlin package stays `nz.co.steelsky` so upstream fixes merge cleanly (`git fetch upstream`).

## Supported constructs

Tables, columns, enums, refs, indexes, table groups, table partials, named notes, and project
definitions: the full [DBML specification](https://dbml.dbdiagram.io/docs/).

## Known limitations

- The diagram needs JCEF (the IDE's embedded browser). Without it, the preview pane shows a notice instead.
- Full screen is the IDE's equivalent (diagram-only editor, tool windows hidden); JCEF's offscreen mode
  cannot enter true browser full screen.
- In very large files, clicking a colour swatch immediately after editing may show an error. This is a
  platform limitation: wait a moment for the highlighting pass to finish and the swatch works again.

## Links

- [Issue tracker](https://github.com/mohitgoel188/dbml-studio/issues)
- [Upstream plugin](https://github.com/LiamClarkeNZ/dbml-plugin)
- [DBML documentation](https://dbml.dbdiagram.io/docs/)

## Licence

Source code: [MIT](LICENSE), as upstream.

The DBML logo is used with permission from the [DBML maintainers](https://github.com/holistics/dbml/discussions/845)
under the terms of the [Apache 2.0 licence](https://github.com/holistics/dbml/blob/master/LICENSE).
