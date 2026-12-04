# DBML Studio

A fork of [steelsky's DBML plugin](https://github.com/LiamClarkeNZ/dbml-plugin) (MIT) that adds a dbdiagram.io-style
interactive canvas. Language support (lexer, parser, highlighting) comes from upstream unchanged; the canvas,
layout persistence, export and diagram-to-source edits are the additions. Upstream is kept as the `upstream`
remote so its fixes can be merged in.

> Install either this plugin or upstream `DBML`, not both: they register the same `.dbml` file type.

<!-- Plugin description -->
[DBML](https://dbml.dbdiagram.io/) editor and interactive ER canvas for JetBrains IDEs: no account, no paid tier, everything stays in your repository.

- Split editor: DBML source beside a live diagram that updates as you type (editor, split, or diagram-only)
- Drag tables freely; positions, viewport, detail level and collapsed groups persist in `<file>.dbml.layout.json` beside the source, so the layout is versioned with the schema
- Auto-layout (ELK) on demand; tables added later are placed beside the existing layout instead of reshuffling it
- Detail levels: table names only, keys only (PK + relation columns), or all fields
- TableGroups drawn as coloured regions; click the label to collapse a group into one card (its relations re-attach to the card), hover for the group note
- Sticky notes from DBML `Note name { ... }`; add one from the toolbar or by double-clicking the canvas
- Right-click a table header or group label to pick a colour; it is written back to the DBML as `headercolor` / `color` (undoable)
- Export the whole diagram as PNG or SVG
- Click the diagram to jump to the matching table, column, enum, group or note in the source
- Syntax highlighting, error highlighting, colour preview and picker, brace matching, commenting
<!-- Plugin description end -->

## Local auto-update channel

The IDE follows a local folder rather than the Marketplace:

1. Once per clone: `scripts/install-git-hooks.sh`. After every commit or merge, a background
   `./gradlew publishLocal -PlocalChannel=true` rebuilds into `dist/` (log: `dist/publish.log`).
   Local builds are versioned `<pluginVersion>.<commit count>`, so each commit is newer to the IDE.
2. Once per IDE: *Settings → Plugins → ⚙ → Manage Plugin Repositories → +* and add
   `file:///<path-to-clone>/dist/updatePlugins.xml`. Install "DBML Studio" from the Marketplace tab.
3. Updates arrive on the IDE's periodic check, or at once via *⚙ → Check for Updates*. Enable
   *Settings → Appearance & Behavior → System Settings → Updates → Update plugins automatically*
   to skip the prompt.

## Screenshots

### Diagram Preview

![Entity-relationship diagram preview](screenshots/er-preview.png)

### Syntax Highlighting and Colour Preview

![Syntax highlighting and colour preview](screenshots/highlighting-and-colours.png)

### Error Highlighting

![Error highlighting](screenshots/errors.png)

## Installation

- <kbd>Settings</kbd> > <kbd>Plugins</kbd> > <kbd>Marketplace</kbd> > search for **"DBML"** > <kbd>Install</kbd>

- Or download from [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/30905-dbml) and install via
  <kbd>Settings</kbd> > <kbd>Plugins</kbd> > <kbd>Install plugin from disk...</kbd>

## Supported Constructs

Tables, columns, enums, refs, indexes, table groups, table partials, named notes, and project definitions — the full [DBML specification](https://dbml.dbdiagram.io/docs/).

## Known Limitations

- The diagram preview needs JCEF (the IDE's embedded browser). In an IDE without JCEF, the preview pane shows a notice instead.
- In very large files, clicking a colour swatch immediately after editing may show an error. This is a platform limitation — wait a moment for the highlighting pass to complete and the swatch will work again.

## Links

- [Source code](https://github.com/LiamClarkeNZ/dbml-plugin)
- [Issue tracker](https://github.com/LiamClarkeNZ/dbml-plugin/issues)
- [DBML documentation](https://dbml.dbdiagram.io/docs/)

## Licence

Source code: [MIT](LICENSE)

The DBML logo is used with permission from the [DBML maintainers](https://github.com/holistics/dbml/discussions/845) under the terms of the [Apache 2.0 licence](https://github.com/holistics/dbml/blob/master/LICENSE).
