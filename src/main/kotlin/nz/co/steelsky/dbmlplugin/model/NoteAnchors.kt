package nz.co.steelsky.dbmlplugin.model

/**
 * Where auto-layout should place a sticky note. Written in the DBML as a plain comment on the
 * line(s) directly above the note, so the file stays standard DBML that every tool accepts:
 *
 * ```
 * // anchor: table po_autom.po_header
 * Note header_rules { '''…''' }
 * ```
 *
 * Values: `diagram` (the default: top-right column), `table <name>`, `group <name>`; a name may be
 * double-quoted. Anything else is ignored.
 */
object NoteAnchors {

    private val LINE = Regex("""^\s*//\s*anchor\s*:\s*(.+?)\s*$""", RegexOption.IGNORE_CASE)
    private val VALUE = Regex("""^(diagram|(table|group)\s+("[^"]+"|[^\s"]+))$""", RegexOption.IGNORE_CASE)

    /** Parses an anchor value such as `table orders`; null when it is not one. */
    fun parseValue(raw: String): NoteAnchor? {
        val m = VALUE.matchEntire(raw.trim()) ?: return null
        val kind = (m.groupValues[2].ifEmpty { m.groupValues[1] }).lowercase()
        val name = m.groupValues[3].takeIf { it.isNotEmpty() }?.removeSurrounding("\"")
        return NoteAnchor(kind, name)
    }

    /** Canonical comment value: `diagram`, `table orders`, `group "my group"`. */
    fun format(anchor: NoteAnchor): String {
        val name = anchor.name ?: return anchor.kind
        return "${anchor.kind} ${if (name.any { it.isWhitespace() || it == '"' }) "\"$name\"" else name}"
    }

    /** The anchor comment in the block of `//` lines directly above [offset], if any. */
    fun find(text: String, offset: Int): Found? {
        var lineEnd = lineStart(text, offset)
        while (lineEnd > 0) {
            val start = lineStart(text, lineEnd - 1)
            val line = text.substring(start, lineEnd - 1)
            if (!line.trimStart().startsWith("//")) return null
            LINE.matchEntire(line)?.let { m -> parseValue(m.groupValues[1])?.let { return Found(it, start, lineEnd) } }
            lineEnd = start
        }
        return null
    }

    /** Start of the line containing [offset]. */
    fun lineStart(text: String, offset: Int): Int {
        var i = offset.coerceIn(0, text.length)
        while (i > 0 && text[i - 1] != '\n') i--
        return i
    }

    /** An anchor comment and the `[start, end)` range of its whole line, newline included. */
    data class Found(val anchor: NoteAnchor, val start: Int, val end: Int)
}
