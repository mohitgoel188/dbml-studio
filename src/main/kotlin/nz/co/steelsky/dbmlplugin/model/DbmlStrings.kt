package nz.co.steelsky.dbmlplugin.model

/** Converts DBML string-literal source text into the display text it denotes. */
object DbmlStrings {

    private const val TRIPLE = "'''"

    /**
     * Strips the quotes from a `'…'`, `"…"` or `'''…'''` literal. Triple-quoted blocks are dedented by
     * their smallest common indentation and lose their leading and trailing blank lines, which is how
     * DBML renders multi-line notes. Anything unquoted is returned trimmed.
     */
    fun literalText(raw: String): String {
        val s = raw.trim()
        return when {
            s.length >= 6 && s.startsWith(TRIPLE) && s.endsWith(TRIPLE) ->
                dedent(s.substring(3, s.length - 3)).replace("\\'", "'")
            s.length >= 2 && s.startsWith("'") && s.endsWith("'") ->
                s.substring(1, s.length - 1).replace("\\'", "'")
            s.length >= 2 && s.startsWith("\"") && s.endsWith("\"") ->
                s.substring(1, s.length - 1).replace("\\\"", "\"")
            else -> s
        }
    }

    private fun dedent(body: String): String {
        val lines = body.lines().dropWhile { it.isBlank() }.dropLastWhile { it.isBlank() }
        val indent = lines.filter { it.isNotBlank() }.minOfOrNull { line -> line.takeWhile { it == ' ' || it == '\t' }.length } ?: 0
        return lines.joinToString("\n") { if (it.length >= indent) it.substring(indent) else it.trimStart() }
    }
}
