package nz.co.steelsky.dbmlplugin.edit

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SourceEditsTest {

    private fun apply(text: String, edit: SourceEdits.Edit?): String {
        requireNotNull(edit)
        return text.substring(0, edit.start) + edit.replacement + text.substring(edit.end)
    }

    @Test
    fun addsSettingsBlockWhenTableHasNone() {
        val src = "Table users {\n  id int\n}"
        val out = apply(src, SourceEdits.setTableHeaderColour(src, 6, "#AABBCC"))
        assertEquals("Table users [headercolor: #aabbcc] {\n  id int\n}", out)
    }

    @Test
    fun appendsToExistingSettings() {
        val src = "Table users as U [note: 'x'] {\n}"
        val out = apply(src, SourceEdits.setTableHeaderColour(src, 6, "#112233"))
        assertEquals("Table users as U [note: 'x', headercolor: #112233] {\n}", out)
    }

    @Test
    fun replacesExistingHeaderColour() {
        val src = "Table users [headercolor: #FFF, note: 'a'] {\n}"
        val out = apply(src, SourceEdits.setTableHeaderColour(src, 6, "#000000"))
        assertEquals("Table users [headercolor: #000000, note: 'a'] {\n}", out)
    }

    @Test
    fun ignoresBracketsInsideQuotedSettings() {
        val src = "Table t [note: 'a ] { b'] {\n}"
        val out = apply(src, SourceEdits.setTableHeaderColour(src, 6, "#123456"))
        assertEquals("Table t [note: 'a ] { b', headercolor: #123456] {\n}", out)
    }

    @Test
    fun groupColourDoesNotMatchHeadercolor() {
        val src = "TableGroup g [color: #111111] {\n  a\n}"
        val out = apply(src, SourceEdits.setGroupColour(src, 0, "#222222"))
        assertEquals("TableGroup g [color: #222222] {\n  a\n}", out)
    }

    @Test
    fun groupColourInsertedWhenAbsent() {
        val src = "TableGroup \"Billing\" {\n  a\n}"
        val out = apply(src, SourceEdits.setGroupColour(src, 0, "#222222"))
        assertEquals("TableGroup \"Billing\" [color: #222222] {\n  a\n}", out)
    }

    @Test
    fun rejectsInvalidColour() {
        assertNull(SourceEdits.setTableHeaderColour("Table t {}", 6, "red"))
    }

    @Test
    fun rejectsOffsetPastEnd() {
        assertNull(SourceEdits.setTableHeaderColour("Table t {}", 99, "#123456"))
    }

    @Test
    fun appendsStickyNoteAtEnd() {
        val src = "Table t {}"
        val out = apply(src, SourceEdits.appendStickyNote(src, "note_1", "Line 1\nLine 2"))
        assertEquals("Table t {}\n\nNote note_1 {\n  '''\n  Line 1\n  Line 2\n  '''\n}\n", out)
    }

    @Test
    fun stickyNoteEscapesTripleQuotes() {
        val src = "Table t {}\n"
        val out = apply(src, SourceEdits.appendStickyNote(src, "n", "a '''b'''"))
        assertEquals("Table t {}\n\nNote n {\n  '''\n  a \\'''b\\'''\n  '''\n}\n", out)
    }

    @Test
    fun rejectsInvalidNoteName() {
        assertNull(SourceEdits.appendStickyNote("", "bad name", "x"))
    }

    @Test
    fun removesStickyNoteAndItsBlankLine() {
        val src = "Table t {\n}\n\nNote note_1 {\n  '''\n  New note\n  '''\n}\n"
        val out = apply(src, SourceEdits.removeStickyNote(src, src.indexOf("Note note_1")))
        assertEquals("Table t {\n}\n", out)
    }

    @Test
    fun removesStickyNoteWhoseTextHasBracesAndApostrophes() {
        val src = "Note a {\n  '''\n  don't } close\n  '''\n}\nTable t {\n}"
        val out = apply(src, SourceEdits.removeStickyNote(src, 0))
        assertEquals("Table t {\n}", out)
    }

    @Test
    fun removesSingleQuotedStickyNoteInTheMiddle() {
        val src = "Table a {\n}\n  Note n { 'x }' }\nTable b {\n}"
        val out = apply(src, SourceEdits.removeStickyNote(src, src.indexOf("Note")))
        assertEquals("Table a {\n}\nTable b {\n}", out)
    }

    @Test
    fun refusesToRemoveSomethingThatIsNotANote() {
        val src = "Table t {\n}"
        assertNull(SourceEdits.removeStickyNote(src, 0))
        assertNull(SourceEdits.removeStickyNote(src, 99))
        assertNull(SourceEdits.removeStickyNote("Note n { 'unclosed'", 0))
    }

    @Test
    fun addsReplacesAndClearsANoteAnchorComment() {
        val src = "Table t {\n}\n\nNote n {\n  'x'\n}\n"
        val added = apply(src, SourceEdits.setNoteAnchor(src, src.indexOf("Note"), "table  t"))
        assertEquals("Table t {\n}\n\n// anchor: table t\nNote n {\n  'x'\n}\n", added)
        val replaced = apply(added, SourceEdits.setNoteAnchor(added, added.indexOf("Note"), "group core"))
        assertEquals("Table t {\n}\n\n// anchor: group core\nNote n {\n  'x'\n}\n", replaced)
        assertEquals(src, apply(replaced, SourceEdits.setNoteAnchor(replaced, replaced.indexOf("Note"), null)))
    }

    @Test
    fun rejectsABadAnchorOrANonNote() {
        val src = "Note n { 'x' }"
        assertNull(SourceEdits.setNoteAnchor(src, 0, "column x"))
        assertNull(SourceEdits.setNoteAnchor("Table t {\n}", 0, "diagram"))
        assertNull(SourceEdits.setNoteAnchor(src, 0, null))
    }

    @Test
    fun removingANoteRemovesItsAnchorComment() {
        val src = "Table t {\n}\n\n// anchor: table t\nNote n {\n  'x'\n}\nNote m { 'y' }"
        val out = apply(src, SourceEdits.removeStickyNote(src, src.indexOf("Note n")))
        assertEquals("Table t {\n}\nNote m { 'y' }", out)
    }
}
