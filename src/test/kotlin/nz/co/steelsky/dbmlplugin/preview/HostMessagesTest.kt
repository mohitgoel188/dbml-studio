package nz.co.steelsky.dbmlplugin.preview

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HostMessagesTest {

    @Test
    fun parsesReady() = assertEquals(HostMessage.Ready, HostMessage.parse("""{"type":"ready"}"""))

    @Test
    fun parsesToggleFullscreen() =
        assertEquals(HostMessage.ToggleFullscreen, HostMessage.parse("""{"type":"toggleFullscreen"}"""))

    @Test
    fun parsesNavigate() =
        assertEquals(HostMessage.Navigate(42), HostMessage.parse("""{"type":"navigate","kind":"table","offset":42}"""))

    @Test
    fun parsesSaveLayout() =
        assertEquals(HostMessage.SaveLayout("{}"), HostMessage.parse("""{"type":"saveLayout","layout":"{}"}"""))

    @Test
    fun parsesHeaderColour() = assertEquals(
        HostMessage.SetHeaderColour(6, "#aabbcc"),
        HostMessage.parse("""{"type":"setHeaderColour","offset":6,"colour":"#aabbcc"}"""),
    )

    @Test
    fun parsesStickyNoteWithDefaultText() =
        assertEquals(HostMessage.AddStickyNote("n1", ""), HostMessage.parse("""{"type":"addStickyNote","name":"n1"}"""))

    @Test
    fun parsesDeleteStickyNote() =
        assertEquals(HostMessage.DeleteStickyNote(12), HostMessage.parse("""{"type":"deleteStickyNote","offset":12}"""))

    @Test
    fun parsesSetNoteAnchorWithAndWithoutAValue() {
        assertEquals(HostMessage.SetNoteAnchor(3, "table t"), HostMessage.parse("""{"type":"setNoteAnchor","offset":3,"anchor":"table t"}"""))
        assertEquals(HostMessage.SetNoteAnchor(3, null), HostMessage.parse("""{"type":"setNoteAnchor","offset":3}"""))
    }

    @Test
    fun rejectsWrongFieldType() = assertNull(HostMessage.parse("""{"type":"navigate","offset":"x"}"""))

    @Test
    fun rejectsUnknownType() = assertNull(HostMessage.parse("""{"type":"rm -rf"}"""))

    @Test
    fun rejectsGarbage() = assertNull(HostMessage.parse("not json"))
}
