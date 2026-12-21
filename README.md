# <picture><source media="(prefers-color-scheme: dark)" srcset="src/main/resources/META-INF/pluginIcon_dark.svg"><img src="src/main/resources/META-INF/pluginIcon.svg" width="36" height="36" alt=""></picture> DBML Studio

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
Write [DBML](https://dbml.dbdiagram.io/) as text and see it as an interactive ER diagram beside it. Free and local: no account, and the layout is saved next to your schema.

- Split editor with a live diagram that updates as you type
- Drag tables, auto-layout, and saved layouts for each detail level (names, keys, all fields)
- TableGroups, sticky notes, and header and group colours, written back to your DBML
- Sticky notes can be anchored to a table or group and auto-layout keeps them beside it
- Hover cards for columns and tables; click any item to jump to its source
- PNG and SVG export

Everything it writes is standard DBML, so the same file still works in dbdiagram.io and the DBML CLI.
An AI-assistant skill for writing readable DBML ships in the repository.

[Feature tour with screenshots](https://github.com/mohitgoel188/dbml-studio#features)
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

### Sticky notes that stay with what they explain

A note can be anchored to a table or group with an ordinary comment above it. Other tools see
just a comment, so the file stays standard DBML:

```dbml
// anchor: table books
Note pricing {
  '''
  price_cents is the list price.
  Discounts live on order_lines.
  '''
}
```

Auto-layout places an anchored note beside its table or group (right, above, left or below,
whichever is clear) and keeps unanchored notes in a column at the top right. Right-click a note
to attach it to the nearest table or group, or to detach it. Notes show their whole text.

![Anchored sticky notes](docs/media/notes.gif)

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

## Readable DBML with an AI assistant

[`skills/dbml-readability`](skills/dbml-readability) is an agent skill that writes and tidies DBML
for people and diagrams: TableGroups by role, a small palette where group and header colours
mean the same thing, notes that answer "what is this for", a legend, declared relations, note
anchors and a sensible file order. It only uses standard DBML, so the result reads well in any
renderer, not just this plugin.

- **Claude Code:** copy the folder into your skills directory, then ask for "make this DBML readable":

  ```bash
  git clone --depth 1 https://github.com/mohitgoel188/dbml-studio
  cp -R dbml-studio/skills/dbml-readability ~/.claude/skills/
  ```

- **Other assistants:** `SKILL.md` is plain Markdown; give it to the assistant as instructions.
- **Checker on its own:** `python3 skills/dbml-readability/scripts/dbml_lint.py schema.dbml` lists tables
  outside any group, missing colours and notes, mismatched header colours, unknown anchors and
  more (Python 3.9+, no dependencies). The [demo schema](docs/demo/shop.dbml) passes it cleanly.

## Installation

- **JetBrains Marketplace:** <kbd>Settings</kbd> › <kbd>Plugins</kbd> › <kbd>Marketplace</kbd>, search for
  **DBML Studio** (once it has passed JetBrains' review).
- **From a release:** download the plugin zip from
  [Releases](https://github.com/mohitgoel188/dbml-studio/releases), then
  <kbd>Settings</kbd> › <kbd>Plugins</kbd> › <kbd>⚙</kbd> › <kbd>Install Plugin from Disk…</kbd>.
- **From source:** JDK 25, then `./gradlew buildPlugin` and install `build/distributions/dbml-studio-*.zip`
  the same way.

Works in IntelliJ-based IDEs (IntelliJ IDEA, PyCharm, WebStorm, GoLand, …). Pick the release that
matches your IDE (<kbd>Help</kbd> › <kbd>About</kbd> shows the version):

| Your IDE version | Build | Download |
|---|---|---|
| 2026.3 or later | 263+ | [1.0.0](https://github.com/mohitgoel188/dbml-studio/releases/tag/v1.0.0) (latest) |
| 2025.3.1 to 2026.2 | 253 to 262 | [0.4.2](https://github.com/mohitgoel188/dbml-studio/releases/tag/v0.4.2) |

0.4.2 has every feature up to 1.0.0; 1.0.0 only moves to the 2026.3 platform (Java 25). New
features land in 1.x only. The Marketplace and the IDE's plugin manager pick the right one for you.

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
| Check against an installed IDE | `./gradlew verifyPlugin -PverifyIde=/Applications/PyCharm.app` |
| Publish to the Marketplace | add a `## [x.y.z]` heading to `CHANGELOG.md`, set `pluginVersion`, then `JET_BRAINS_TOKEN=… ./gradlew publishPlugin` (token from Marketplace › My Tokens) |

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
