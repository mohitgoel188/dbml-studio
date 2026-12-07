<!-- Keep a Changelog guide -> https://keepachangelog.com -->

# DBML Studio Changelog

## [Unreleased]

## [1.0.0] - 2026-12-07

### Changed

- Requires IntelliJ-based IDEs 2026.3 or later (build 263+), which run on Java 25. 2025.3 to 2026.2
  users stay on 0.4.2.
- Built with JDK 25.

## [0.4.2] - 2026-12-07

### Added

- Anchor a sticky note to a table or group with a plain comment above it (`// anchor: table orders`,
  `// anchor: group sales`); Auto-layout places it beside that element, clear of other tables and
  group outlines. Set it from the note's right-click menu (nearest table / group, or detach). The
  comment is ordinary DBML, so other tools ignore it
- `skills/dbml-readability`: an AI-assistant skill and stdlib checker for writing readable, standard DBML
- Demo schema with anchored notes; refreshed README and Marketplace screenshots, GIFs and video

### Fixed

- Auto-layout no longer overlaps tables whose index list wraps onto several lines: it lays out
  from the sizes the canvas measured, and a first layout made from estimates is redone once
  the tables are drawn
- Auto-layout pins sticky notes in a column at the diagram's top right instead of scattering them
- Sticky notes show their whole text (no more cut-off at about 12 lines) and are a little wider

## [0.4.1] - 2026-12-04

### Changed

- New plugin icon (the DBML logo stays as the `.dbml` file icon)
- Shorter Marketplace description, linking to the feature tour

## [0.4.0] - 2026-12-04

### Added

- Draggable tables, enums and notes; layout persisted to `<file>.dbml.layout.json` (positions, viewport, detail level, collapsed groups), reading DBML Canvas sidecars too
- New tables are placed beside the existing layout instead of triggering a full re-layout; an Auto-layout button re-runs ELK on demand
- Detail levels: table names, keys only, all fields
- Collapsible TableGroups with relation re-routing; group notes shown on hover
- Sticky notes rendered from top-level `Note name { ... }`; added from the toolbar or by double-clicking the canvas
- Right-click colour palette that writes `headercolor` / group `color` back into the DBML source
- PNG and SVG export
- Each detail level keeps its own arrangement and viewport; a level is laid out the first time it is shown
- Readability-first auto-layout: groups laid out as compact boxes, arrangement chosen to keep text largest at fit
- Hover cards for columns (type, constraints, default, note, relations, indexes) and tables; ⓘ mark on columns with a note
- Delete sticky notes with their × button, a right-click menu or the Delete key
- Canvas controls: zoom, fit, minimap, full screen (diagram only, tool windows hidden) and hide controls; redesigned toolbar with an export menu

### Fixed

- Table and column notes written as `'…'` or `'''…'''` no longer show their quotes

## [0.3.0] - 2026-10-12

### Added

- Data sample `Records` blocks, inside or outside a table, including the `[example]` setting ([#37](https://github.com/LiamClarkeNZ/dbml-plugin/issues/37))
- Check constraints: the column `check` setting and table-level `checks` blocks ([#33](https://github.com/LiamClarkeNZ/dbml-plugin/pull/33))

### Changed

- Requires IntelliJ IDEA 2025.3.1 or later, the first release with the `com.intellij.modules.jcef` dependency ID. 2025.2 users stay on 0.2.1 ([#48](https://github.com/LiamClarkeNZ/dbml-plugin/pull/48))

### Fixed

- Opening a `.dbml` file in IntelliJ IDEA 2026.2 no longer throws `NoClassDefFoundError: com/intellij/ui/jcef/JBCefApp` ([#46](https://github.com/LiamClarkeNZ/dbml-plugin/issues/46))
- `default: null` on a column no longer reports a syntax error ([#16](https://github.com/LiamClarkeNZ/dbml-plugin/pull/16))
- Braced notes spanning several lines, such as `Note {` on its own line, now parse ([#17](https://github.com/LiamClarkeNZ/dbml-plugin/pull/17))
- Notes inside a `TableGroup` no longer report a syntax error ([#17](https://github.com/LiamClarkeNZ/dbml-plugin/pull/17))
- `indexes` can be used as a column name ([#33](https://github.com/LiamClarkeNZ/dbml-plugin/pull/33))

## [0.2.1] - 2026-10-07

### Fixed

- Schema-qualified column types such as `customer.some_enum` no longer report a syntax error ([#39](https://github.com/LiamClarkeNZ/dbml-plugin/issues/39))

## [0.2.0] - 2026-10-05

### Added

- Live entity-relationship diagram preview for `.dbml` files, shown in a split editor alongside the source
- Diagram updates as you type
- Tables, enums, and table groups, with relations drawn as edges carrying cardinality markers
- Column badges for primary key, auto increment, unique, and not null, with full-name tooltips
- Click a table, column, or enum to jump to its definition in the source
- Click a column to highlight every relation that touches it, or click a relation to highlight it alone
- DBML colour settings are honoured: table `headercolor`, table group `color`, and ref `color`
- Diagram follows the editor colour scheme and font
- Pan by scrolling, zoom with the toolbar buttons or keyboard, and toggle the minimap

## [0.1.0]

### Added

- DBML language recognition for `.dbml` files across all JetBrains IDEs
- Syntax highlighting for keywords, strings, numbers, comments, operators, colour codes, and expressions
- Escape sequence highlighting in multi-line (triple-quoted) strings
- Colour preview gutter swatches and integrated colour picker for `headercolor` / `color` hex codes
- Parser-based structural validation with human-friendly error messages for malformed DBML
- Full DBML spec support: tables, columns, enums, refs, indexes, table groups, table partials, named notes, project definitions
- Configurable colour scheme under Settings > Editor > Color Scheme > DBML
- Brace matching and auto-close for `{}`, `[]`, `()`
- Line (`//`) and block (`/* */`) comment toggling
- DBML file type icon

[Unreleased]: https://github.com/LiamClarkeNZ/dbml-plugin/compare/0.3.0...HEAD
[0.3.0]: https://github.com/LiamClarkeNZ/dbml-plugin/compare/0.2.1...0.3.0
[0.2.1]: https://github.com/LiamClarkeNZ/dbml-plugin/compare/0.2.0...0.2.1
[0.2.0]: https://github.com/LiamClarkeNZ/dbml-plugin/compare/0.1.0...0.2.0
[0.1.0]: https://github.com/LiamClarkeNZ/dbml-plugin/commits/0.1.0
