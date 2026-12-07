package nz.co.steelsky.dbmlplugin.edit

import nz.co.steelsky.dbmlplugin.model.NoteAnchors

/**
 * Pure text edits that the diagram asks for: header colours, group colours and new sticky notes.
 *
 * Each function returns one [Edit] (a replacement of `[start, end)`) or null when the request is
 * invalid, so the caller can apply it as a single undoable document change. They work on raw text
 * rather than PSI so they stay testable without an IDE and tolerate a file with parse errors.
 */
object SourceEdits {

    data class Edit(val start: Int, val end: Int, val replacement: String)

    private const val TRIPLE_QUOTE = "'''"
    private val HEX = Regex("^#[0-9a-fA-F]{6}$")
    private val NOTE_NAME = Regex("^[A-Za-z_][A-Za-z0-9_]*$")
    private val HEADERCOLOR_SETTING = Regex("""(?i)\bheadercolor\s*:\s*#[0-9a-f]+""")
    private val COLOR_SETTING = Regex("""(?i)(?<![A-Za-z_])color\s*:\s*#[0-9a-f]+""")

    /** Sets `headercolor` on the table whose name starts at [offset]. */
    fun setTableHeaderColour(text: String, offset: Int, colour: String): Edit? =
        setColourSetting(text, offset, colour, "headercolor", HEADERCOLOR_SETTING)

    /** Sets `color` on the table group whose declaration starts at [offset]. */
    fun setGroupColour(text: String, offset: Int, colour: String): Edit? =
        setColourSetting(text, offset, colour, "color", COLOR_SETTING)

    /** Appends `Note <name> { '''<body>''' }` to the end of the file. */
    fun appendStickyNote(text: String, name: String, body: String): Edit? {
        if (!NOTE_NAME.matches(name)) return null
        val lines = body.replace("'''", "\\'''").lines().joinToString("\n") { "  $it".trimEnd() }
        val lead = when {
            text.isEmpty() -> ""
            text.endsWith("\n") -> "\n"
            else -> "\n\n"
        }
        return Edit(text.length, text.length, "${lead}Note $name {\n  '''\n$lines\n  '''\n}\n")
    }

    /**
     * Removes the `Note <name> { … }` block that starts at [offset], along with its line's leading
     * indent, its trailing newline and one blank line before it. Null unless [offset] is a sticky note.
     */
    fun removeStickyNote(text: String, offset: Int): Edit? {
        if (offset !in text.indices || !startsStickyNote(text, offset)) return null
        val open = indexOutsideQuotes(text, offset, '{') ?: return null
        val close = indexOutsideQuotes(text, open + 1, '}') ?: return null
        var start = offset
        while (start > 0 && (text[start - 1] == ' ' || text[start - 1] == '\t')) start--
        if (start > 0 && text[start - 1] != '\n') start = offset
        // Its anchor comment goes too, or it would attach itself to whatever follows.
        NoteAnchors.find(text, offset)?.let { start = minOf(start, it.start) }
        if (start >= 2 && text[start - 1] == '\n' && text[start - 2] == '\n') start--
        var end = close + 1
        if (end < text.length && text[end] == '\n') end++
        return Edit(start, end, "")
    }

    /**
     * Sets or clears (null) the `// anchor: …` comment above the sticky note starting at [offset].
     * A plain comment keeps the file standard DBML. Null when the request is invalid.
     */
    fun setNoteAnchor(text: String, offset: Int, anchor: String?): Edit? {
        if (offset !in text.indices || !startsStickyNote(text, offset)) return null
        val value = if (anchor == null) null else NoteAnchors.format(NoteAnchors.parseValue(anchor) ?: return null)
        val existing = NoteAnchors.find(text, offset)
        val lineStart = NoteAnchors.lineStart(text, offset)
        val indent = text.substring(lineStart, offset).takeWhile { it == ' ' || it == '\t' }
        val line = value?.let { "$indent// anchor: $it\n" }
        return when {
            existing != null -> Edit(existing.start, existing.end, line ?: "")
            line != null -> Edit(lineStart, lineStart, line)
            else -> null
        }
    }

    private fun startsStickyNote(text: String, offset: Int): Boolean =
        text.regionMatches(offset, "Note", 0, 4, ignoreCase = true) &&
            text.getOrNull(offset + 4)?.isWhitespace() == true

    private fun setColourSetting(text: String, offset: Int, colour: String, key: String, pattern: Regex): Edit? {
        if (!HEX.matches(colour) || offset !in text.indices) return null
        val value = colour.lowercase()
        val brace = indexOutsideQuotes(text, offset, '{') ?: return null
        val open = indexOutsideQuotes(text, offset, '[', until = brace)
        if (open == null) {
            // No settings list: insert one just before the body, keeping a single space either side.
            val insertAt = trimEndIndex(text, offset, brace)
            return Edit(insertAt, brace, " [$key: $value] ")
        }
        val close = indexOutsideQuotes(text, open + 1, ']', until = brace) ?: return null
        val settings = text.substring(open + 1, close)
        val existing = pattern.find(settings)
        return if (existing != null) {
            val start = open + 1 + existing.range.first
            Edit(start, open + 1 + existing.range.last + 1, "$key: $value")
        } else {
            val sep = if (settings.isBlank()) "" else ", "
            val insertAt = trimEndIndex(text, open + 1, close)
            Edit(insertAt, close, "$sep$key: $value")
        }
    }

    /** End of the text in `[from, to)` with trailing whitespace dropped. */
    private fun trimEndIndex(text: String, from: Int, to: Int): Int {
        var i = to
        while (i > from && text[i - 1].isWhitespace()) i--
        return i
    }

    /**
     * First index of [target] at or after [from] (and before [until]) that is not inside a quoted
     * string. `'''` strings are skipped whole, so an apostrophe inside one does not end it.
     */
    private fun indexOutsideQuotes(text: String, from: Int, target: Char, until: Int = text.length): Int? {
        var quote: Char? = null
        var i = from
        while (i < until) {
            val c = text[i]
            if (quote == null && text.startsWith(TRIPLE_QUOTE, i)) {
                val endQuote = text.indexOf(TRIPLE_QUOTE, i + TRIPLE_QUOTE.length)
                if (endQuote < 0) return null
                i = endQuote + TRIPLE_QUOTE.length
                continue
            }
            when {
                quote != null && c == '\\' -> i++
                quote != null && c == quote -> quote = null
                quote == null && (c == '\'' || c == '"' || c == '`') -> quote = c
                quote == null && c == target -> return i
            }
            i++
        }
        return null
    }
}
