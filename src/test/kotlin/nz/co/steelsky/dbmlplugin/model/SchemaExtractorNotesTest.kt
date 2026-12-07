package nz.co.steelsky.dbmlplugin.model

import com.intellij.testFramework.fixtures.BasePlatformTestCase

class SchemaExtractorNotesTest : BasePlatformTestCase() {

    private fun extract(src: String): SchemaModel =
        SchemaExtractor.extract(myFixture.configureByText("test.dbml", src))

    fun testExtractsStickyNoteWithTripleQuotedBody() {
        val model = extract(
            """
            Note todo_note {
              '''
              TODO 1: split users
              TODO 2: add audit
              '''
            }
            """.trimIndent(),
        )
        assertEquals(1, model.notes.size)
        assertEquals("todo_note", model.notes[0].name)
        assertEquals("TODO 1: split users\nTODO 2: add audit", model.notes[0].text)
    }

    fun testExtractsStickyNoteWithSingleQuotedBody() {
        val model = extract("Note hint {\n  'Keep it short'\n}")
        assertEquals("Keep it short", model.notes.single().text)
        assertEquals(0, model.notes.single().sourceOffset)
    }

    fun testTableGroupBlockNoteIsExtracted() {
        val model = extract(
            """
            Table a { id int }
            TableGroup billing [color: #1E69FD] {
              a
              Note: 'Invoices and payments'
            }
            """.trimIndent(),
        )
        val group = model.groups.single()
        assertEquals("Invoices and payments", group.note)
        assertEquals(listOf("a"), group.tableKeys)
    }

    fun testTableGroupSettingNoteIsExtracted() {
        val model = extract(
            """
            Table a { id int }
            TableGroup billing [note: 'From settings'] {
              a
            }
            """.trimIndent(),
        )
        assertEquals("From settings", model.groups.single().note)
    }

    fun testGroupWithoutNoteHasNull() {
        val model = extract("Table a { id int }\nTableGroup g {\n  a\n}")
        assertNull(model.groups.single().note)
    }

    fun testStickyNoteNameChangeChangesStructuralHash() {
        val a = extract("Note one {\n  'x'\n}").structuralHash()
        val b = extract("Note two {\n  'x'\n}").structuralHash()
        assertFalse(a == b)
    }

    fun testStickyNoteTextChangeKeepsStructuralHash() {
        val a = extract("Note one {\n  'x'\n}").structuralHash()
        val b = extract("Note one {\n  'y'\n}").structuralHash()
        assertEquals(a, b)
    }

    fun testStripsQuotesFromTableAndColumnNotes() {
        val model = extract(
            """
            Table a {
              id int [note: 'single \'quoted\'']
              Note: 'Table note'
            }
            Table b {
              id int [note: "double"]
              Note {
                '''
                Line one
                Line two
                '''
              }
            }
            """.trimIndent(),
        )
        val (a, b) = model.tables
        assertEquals("Table note", a.note)
        assertEquals("single 'quoted'", a.columns.single().note)
        assertEquals("Line one\nLine two", b.note)
        assertEquals("double", b.columns.single().note)
    }

    fun testReadsTheAnchorCommentAboveAStickyNote() {
        val model = extract("Table t {\n  id int\n}\n// anchor: table t\nNote n {\n  'x'\n}\nNote m {\n  'y'\n}\n")
        assertEquals(NoteAnchor("table", "t"), model.notes.single { it.name == "n" }.anchor)
        assertNull(model.notes.single { it.name == "m" }.anchor)
    }
}
