---
name: dbml-readability
description: Make a DBML schema file (.dbml) easy to read as a diagram and as text — TableGroups by role, a small consistent colour palette (group `color` + table `headercolor`), group/table/column notes, a legend sticky note, refs declared so "keys only" views work, and a tidy file order. Use whenever writing a new .dbml file, adding tables to one, or when the user asks to "make the dbml readable", "add colours/groups to the dbml", "tidy/organise the schema diagram", "the diagram is a mess", or mentions dbdiagram.io, DBML Studio or DBML Canvas styling. Includes a stdlib checker script that reports what is missing.
---

# DBML readability

A DBML file is read two ways: as text in review, and as a diagram (dbdiagram.io, DBML Studio,
DBML Canvas). Readability comes from **grouping by role, colour that means something, notes
that answer "what is this for", and relations the renderer can see.** Apply the rules below,
then run the checker.

## 1. Inventory first

Before editing, list: every table, what it is *for* (its role), its natural key, and which
tables reference it. Roles drive everything else. Typical roles:

| Role | Examples |
|---|---|
| Control / load log | load logs, job runs, audit |
| Dimensions / reference | lookup and master data |
| Core facts / current state | orders, lines, the tables people query |
| History / versions | `_history`, SCD rows |
| Staging / raw | landing copies of external data |
| Views / compatibility | views, legacy shapes kept for readers |

Never change semantics (columns, types, keys, refs) while doing a readability pass unless the
user asked; a readability diff must be reviewable as "presentation only".

## 2. TableGroups by role

- One `TableGroup` per role, 2–8 tables each. A one-table group is fine for a distinct role
  (a view, a log); a 15-table group is not — split it by sub-role.
- Every table in exactly one group (the checker flags orphans).
- Name groups in `snake_case` after the role, not the schema (`current_state`, not `sales`).
- Give each group a one-line note that says *why* those tables belong together:

```dbml
TableGroup current_state [color: #2980b9] {
  sales.orders
  sales.order_lines
  Note: 'Current version of each order and line; updated in place'
}
```

## 3. Colour with meaning

- **One colour per group**, and set the same colour as `headercolor` on each table in that
  group, so a table still reads as "dimension" when dragged out of its region.
- Use a **small mid-tone palette** that keeps header text readable in light and dark themes
  (these are DBML Studio's presets):

  | Hex | Suggested role |
  |---|---|
  | `#2980b9` blue | core facts / current state |
  | `#16a085` teal | dimensions / reference |
  | `#8e44ad` purple | history / versions |
  | `#d35400` orange | money, sales, orders |
  | `#27ae60` green | outputs, published / served data |
  | `#c0392b` red | deprecated, to be removed, problem tables |
  | `#34495e` slate | control, logs, config |
  | `#7f8c8d` grey | views, compatibility, external |
  | `#f1c40f` yellow, `#c2185b` magenta, `#e67e22` amber, `#1e69fd` bright blue | extra roles |

- At most ~6 colours in one file. If two roles share a colour, readers merge them.
- Red only for "be careful" (deprecated, broken, PII). Do not use it decoratively.
- Colour values: `#rrggbb`, lower case.

## 4. Notes that answer questions

- `Project { Note: '''…''' }`: what the schema is, who it is for, the load/flow order in a few
  lines. Not a design doc — link to one instead.
- Table `Note`: purpose in one sentence, then grain ("one row per order line per day") and any
  physical setting (distribution, sort keys, partitioning) the reader needs.
- Column `note`: only where the name does not say it — units, enum meanings, provenance,
  "null means …". Keep each under ~200 characters; renderers clamp long notes (DBML Studio's
  hover card shows 14 lines).
- Use `'''…'''` for multi-line notes; it is dedented on render.
- A legend **sticky note** (`Note legend { '''…''' }`, top level) mapping each colour to its role
  and stating the reading order. Readers open the diagram, not the file header.
  DBML Studio's Auto-layout pins sticky notes in a column at the diagram's top right, so the
  legend is the first thing beside the schema; put the legend first among the sticky notes.

### Anchoring sticky notes

A sticky note can say *what it is about* with a plain comment on the line directly above it:

```dbml
// anchor: group history
Note history_semantics {
  '''
  A row only when the order changes; valid_to null = current version.
  '''
}
```

Values: `diagram` (the default), `table <name>` (schema-qualified or unique short name),
`group <name>`; quote names with spaces. It is an ordinary comment, so dbdiagram.io, the DBML
CLI and other renderers ignore it and the file stays standard DBML. DBML Studio's Auto-layout
places an anchored note beside its table or group (right, above, left, below — the first spot
clear of other tables and group outlines) and unanchored notes in the top-right column. Use one
note per idea, anchored to the narrowest thing it explains; keep the legend unanchored.

## 5. Make relations visible

- Declare every relationship as a `Ref` (or inline `ref:`), even when the database does not
  enforce it — say so once in the Project note. Unreferenced tables float alone and "keys
  only" views (PK + relation columns) show nothing useful.
- Mark natural keys with `indexes { … [unique] }` and primary keys with `pk`; detail-level
  views and hover cards are built from these flags.
- Put standalone `Ref:` lines together in one section, grouped by source table.

## 6. File order

Top to bottom: header comment (why the schema exists) → `Project` → enums → tables in
**group order** (each group under a `// ---- Role ----` banner) → `Ref:` section →
`TableGroup`s → sticky notes. Within a table: keys first, then business columns, then audit /
bookkeeping columns (`created_at`, `updated_at`, load ids, hashes), then `indexes`, then `Note`.

## 7. Check

Run the checker; it is read-only and prints what is missing:

```bash
python3 <this skill's folder>/scripts/dbml_lint.py path/to/schema.dbml
```

It reports: tables in no group, tables in two groups, groups without `color` or note, tables
whose `headercolor` differs from their group colour (or is missing), tables without a note,
tables with no relation at all, more than 6 colours, a missing legend sticky note, red used
on more than one group, and `// anchor:` comments naming a table or group that does not exist. Exit 1 when anything is reported. Fix, rerun until clean — or state
which findings are deliberate.

Syntax check with the official DBML CLI (`@dbml/cli`; `dbml2sql` on PATH, else ask before
installing it): it exits non-zero on a parse error. Pick any dialect; it only has to parse.

```bash
dbml2sql --postgres path/to/schema.dbml -o "${TMPDIR:-/tmp}/dbml-check.sql"
```

In a JetBrains IDE with DBML Studio, the split preview also shows parse errors in its banner.

## 8. Layout (diagram positions)

Positions are not DBML: renderers keep them beside the file (DBML Studio and DBML Canvas:
`<file>.dbml.layout.json`; dbdiagram.io: in its cloud). After a readability pass:

- Tables you added have no saved position and are parked beside the existing ones; groups you
  re-shaped keep stale positions. Tell the user to press **Auto-layout** once per detail level
  (each level keeps its own arrangement in DBML Studio), then commit the sidecar with the DBML.
- Never hand-edit or regenerate the sidecar to "fix" a layout; it is the user's arrangement.
  Deleting it is only for a deliberate fresh start, and only with the user's OK.
- **Overlapping boxes after Auto-layout** usually mean the renderer under-estimated table
  heights: long index lists that wrap, or very long notes. DBML Studio 0.4.2+ lays out from the
  measured sizes; on older versions or other renderers, keep `indexes` column lists short and
  column notes brief, and drag the overlapping tables apart once.
- Group size drives layout quality: a group of 2–8 tables lays out as a compact box; one giant
  group becomes a tall column that cannot be read at fit-to-view zoom.

## Gotchas

- Schema-qualified names (`sales.orders`) must be written the same way in groups and refs.
- `headercolor` goes in the table settings list: `Table t [headercolor: #2980b9] { … }`; a
  table with a settings list already gets it appended (`[note: 'x', headercolor: #…]`).
- A group's `color` setting is `TableGroup g [color: #…]`; a body `Note:` and a `[note: '…']`
  setting are both valid — use the body form.
- Do not add colour to a layout sidecar (`*.dbml.layout.json`); colour lives in the DBML so
  every renderer shows it.

## Source

Maintained with the DBML Studio JetBrains plugin: https://github.com/mohitgoel188/dbml-studio
(`skills/dbml-readability`). The checker is stdlib-only Python 3.9+; the rules apply to any
DBML renderer.
