#!/usr/bin/env python3
"""Readability checker for a DBML file (stdlib only, read-only).

Usage: dbml_lint.py FILE.dbml [...]
Exit 0 when clean, 1 when anything is reported, 2 on usage errors.

A pragmatic scanner, not a full DBML parser: it strips comments and quoted strings, then reads
Table / TableGroup / Ref / sticky-note blocks with brace matching.
"""
from __future__ import annotations

import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

MAX_COLOURS = 6
RED = "#c0392b"


@dataclass
class Table:
    name: str
    headercolor: str | None
    has_note: bool
    has_inline_ref: bool
    columns: list[str] = field(default_factory=list)


@dataclass
class Group:
    name: str
    color: str | None
    has_note: bool
    tables: list[str] = field(default_factory=list)


def strip(text: str) -> str:
    """Blanks comments and string contents (keeping length and quotes) so braces inside them are ignored."""
    out, i, n = [], 0, len(text)
    while i < n:
        if text.startswith("'''", i):
            j = text.find("'''", i + 3)
            j = n if j < 0 else j + 3
            out.append("'''" + " " * (j - i - 6) + "'''" if j - i >= 6 else text[i:j])
            i = j
        elif text[i] in "'\"`":
            q, j = text[i], i + 1
            while j < n and text[j] != q:
                j += 2 if text[j] == "\\" else 1
            # Double quotes are identifiers in DBML ("schema"."table"): keep them readable.
            body = text[i + 1 : j] if q == '"' else re.sub(r"[^\n]", " ", text[i + 1 : j])
            out.append(q + body + q)
            i = j + 1
        elif text.startswith("//", i):
            j = text.find("\n", i)
            j = n if j < 0 else j
            out.append(" " * (j - i))
            i = j
        elif text.startswith("/*", i):
            j = text.find("*/", i + 2)
            j = n if j < 0 else j + 2
            out.append(re.sub(r"[^\n]", " ", text[i:j]))
            i = j
        else:
            out.append(text[i])
            i += 1
    return "".join(out)


def blocks(clean: str, keyword: str):
    """Yields (header, body) for each top-level `keyword ... { body }`."""
    for m in re.finditer(rf"(?im)^\s*{keyword}\b([^{{\n]*)\{{", clean):
        depth, j = 1, m.end()
        while j < len(clean) and depth:
            depth += {"{": 1, "}": -1}.get(clean[j], 0)
            j += 1
        yield m.group(1), clean[m.end() : j - 1]


def setting(header: str, key: str) -> str | None:
    m = re.search(rf"(?i)\b{key}\s*:\s*(#[0-9a-fA-F]{{3,8}})", header)
    return m.group(1).lower() if m else None


def norm(name: str) -> str:
    return name.strip().replace('"', "").lower()


def parse(text: str):
    clean = strip(text)
    tables: dict[str, Table] = {}
    for header, body in blocks(clean, "Table"):
        name = norm(re.split(r"\s+as\s+|\[", header.strip(), maxsplit=1, flags=re.I)[0])
        settings = header[header.find("[") :] if "[" in header else ""
        has_note = bool(re.search(r"(?im)^\s*note\s*[:{]", body)) or bool(re.search(r"(?i)\bnote\s*:", settings))
        cols = [norm(c) for c in re.findall(r'(?m)^\s*("?[A-Za-z_][\w]*"?)\s+[A-Za-z]', body)]
        tables[name] = Table(name, setting(settings, "headercolor"), has_note, "ref:" in body.lower(), cols)

    groups: list[Group] = []
    for header, body in blocks(clean, "TableGroup"):
        name = norm(header.split("[")[0])
        lines = [ln.strip() for ln in body.splitlines()]
        members = [norm(ln) for ln in lines if ln and not re.match(r"(?i)note\b", ln)]
        has_note = any(re.match(r"(?i)note\s*[:{]", ln) for ln in lines) or bool(re.search(r"(?i)\bnote\s*:", header))
        groups.append(Group(name, setting(header, "color"), has_note, members))

    refs = re.findall(r"(?im)^\s*Ref\b[^:{]*[:{]\s*([^\n}]+)", clean)
    referenced: set[str] = set()
    for r in refs:
        for side in re.split(r"\s*[<>-]+\s*", r.strip()):
            parts = side.strip().split(".")
            if len(parts) >= 2:
                referenced.add(norm(".".join(parts[:-1])))
    for t in tables.values():
        for m in re.finditer(r"(?i)ref\s*:\s*[<>-]+\s*([\w.\"]+)", clean):
            target = norm(".".join(m.group(1).split(".")[:-1]))
            referenced.add(target)
        if t.has_inline_ref:
            referenced.add(t.name)

    sticky = [h for h, _ in blocks(clean, "Note") if h.strip()]
    return tables, groups, referenced, sticky


ANCHOR = re.compile(r'(?im)^\s*//\s*anchor\s*:\s*(table|group)\s+("[^"]+"|\S+)\s*$')


def check(path: Path) -> list[str]:
    text = path.read_text(encoding="utf-8")
    tables, groups, referenced, sticky = parse(text)
    out: list[str] = []
    for kind, raw in ANCHOR.findall(text):
        name = norm(raw)
        if kind.lower() == "group":
            ok = any(g.name == name for g in groups)
        else:
            ok = name in tables or sum(1 for t in tables if t.split(".")[-1] == name) == 1
        if not ok:
            out.append(f"anchor comment names unknown {kind.lower()} {name}")
    membership: dict[str, list[str]] = {}
    for g in groups:
        for t in g.tables:
            membership.setdefault(t, []).append(g.name)
        if not g.color:
            out.append(f"group {g.name}: no color")
        if not g.has_note:
            out.append(f"group {g.name}: no note")
        for t in g.tables:
            if t not in tables:
                out.append(f"group {g.name}: lists unknown table {t}")
    for t in tables.values():
        owners = membership.get(t.name, [])
        if not owners:
            out.append(f"table {t.name}: in no TableGroup")
        elif len(owners) > 1:
            out.append(f"table {t.name}: in several groups ({', '.join(owners)})")
        else:
            gc = next(g.color for g in groups if g.name == owners[0])
            if gc and t.headercolor != gc:
                out.append(f"table {t.name}: headercolor {t.headercolor or 'missing'}, group {owners[0]} is {gc}")
        if not t.has_note:
            out.append(f"table {t.name}: no note")
        if t.name not in referenced:
            out.append(f"table {t.name}: no relation to any other table")
    colours = {g.color for g in groups if g.color} | {t.headercolor for t in tables.values() if t.headercolor}
    if len(colours) > MAX_COLOURS:
        out.append(f"{len(colours)} colours in use (keep to {MAX_COLOURS} or fewer)")
    if sum(1 for g in groups if g.color == RED) > 1:
        out.append("red is used on more than one group; keep it for 'be careful' tables")
    if groups and not sticky:
        out.append("no legend sticky note (Note legend { '''...''' })")
    return out


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__.strip().splitlines()[2], file=sys.stderr)
        return 2
    status = 0
    for arg in argv:
        path = Path(arg)
        findings = check(path)
        if findings:
            status = 1
            print(f"{path}: {len(findings)} finding(s)")
            for f in findings:
                print(f"  - {f}")
        else:
            print(f"{path}: clean")
    return status


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
