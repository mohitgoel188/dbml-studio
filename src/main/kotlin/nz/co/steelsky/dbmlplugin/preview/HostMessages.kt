package nz.co.steelsky.dbmlplugin.preview

import com.google.gson.JsonObject
import com.google.gson.JsonParser

/**
 * Messages the webview posts to the IDE through `window.__host(msg)`. Parsing is total: anything
 * malformed becomes null and is dropped, because the payload crosses a trust boundary (page script).
 */
sealed interface HostMessage {
    data object Ready : HostMessage
    data object ToggleFullscreen : HostMessage
    data class Navigate(val offset: Int) : HostMessage
    data class SaveLayout(val json: String) : HostMessage
    data class Export(val dataUrl: String) : HostMessage
    data class SetHeaderColour(val offset: Int, val colour: String) : HostMessage
    data class SetGroupColour(val offset: Int, val colour: String) : HostMessage
    data class AddStickyNote(val name: String, val text: String) : HostMessage
    data class DeleteStickyNote(val offset: Int) : HostMessage
    /** [anchor] null clears it (the note goes back to the diagram's top right). */
    data class SetNoteAnchor(val offset: Int, val anchor: String?) : HostMessage

    companion object {
        fun parse(payload: String): HostMessage? {
            val o = runCatching { JsonParser.parseString(payload).asJsonObject }.getOrNull() ?: return null
            return when (o.str("type")) {
                "ready" -> Ready
                "toggleFullscreen" -> ToggleFullscreen
                "navigate" -> o.int("offset")?.let(::Navigate)
                "saveLayout" -> o.str("layout")?.let(::SaveLayout)
                "export" -> o.str("dataUrl")?.let(::Export)
                "setHeaderColour" -> pair(o)?.let { (off, c) -> SetHeaderColour(off, c) }
                "setGroupColour" -> pair(o)?.let { (off, c) -> SetGroupColour(off, c) }
                "addStickyNote" -> {
                    val name = o.str("name") ?: return null
                    AddStickyNote(name, o.str("text") ?: "")
                }
                "deleteStickyNote" -> o.int("offset")?.let(::DeleteStickyNote)
                "setNoteAnchor" -> o.int("offset")?.let { SetNoteAnchor(it, o.str("anchor")) }
                else -> null
            }
        }

        private fun pair(o: JsonObject): Pair<Int, String>? {
            val offset = o.int("offset") ?: return null
            val colour = o.str("colour") ?: return null
            return offset to colour
        }

        private fun JsonObject.str(key: String): String? =
            get(key)?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isString }?.asString

        private fun JsonObject.int(key: String): Int? =
            get(key)?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isNumber }?.asInt
    }
}
