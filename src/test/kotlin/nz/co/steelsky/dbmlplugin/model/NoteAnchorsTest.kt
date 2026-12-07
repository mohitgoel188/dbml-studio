package nz.co.steelsky.dbmlplugin.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NoteAnchorsTest {

    @Test
    fun parsesEachKind() {
        assertEquals(NoteAnchor("diagram"), NoteAnchors.parseValue("diagram"))
        assertEquals(NoteAnchor("table", "po_autom.po_header"), NoteAnchors.parseValue("Table  po_autom.po_header"))
        assertEquals(NoteAnchor("group", "my group"), NoteAnchors.parseValue("group \"my group\""))
        assertNull(NoteAnchors.parseValue("column x"))
        assertNull(NoteAnchors.parseValue("table"))
    }

    @Test
    fun findsTheAnchorInTheCommentBlockDirectlyAbove() {
        val src = "Table t {\n}\n// What the rules are\n// anchor: table t\nNote n {\n  'x'\n}\n"
        val found = NoteAnchors.find(src, src.indexOf("Note"))!!
        assertEquals(NoteAnchor("table", "t"), found.anchor)
        assertEquals("// anchor: table t\n", src.substring(found.start, found.end))
    }

    @Test
    fun ignoresAnAnchorSeparatedByCodeOrABlankLine() {
        assertNull(NoteAnchors.find("// anchor: table t\nTable t {\n}\nNote n { 'x' }", 30))
        val gap = "// anchor: table t\n\nNote n { 'x' }"
        assertNull(NoteAnchors.find(gap, gap.indexOf("Note")))
    }

    @Test
    fun formatsCanonically() {
        assertEquals("diagram", NoteAnchors.format(NoteAnchor("diagram")))
        assertEquals("group \"my group\"", NoteAnchors.format(NoteAnchor("group", "my group")))
    }
}
