package nz.co.steelsky.dbmlplugin.preview

import java.net.URLDecoder
import java.util.Base64

/** Decodes the `data:` URLs the webview produces when exporting the diagram as an image. */
object ImageExport {

    data class Image(val extension: String, val bytes: ByteArray)

    private val SUPPORTED = mapOf("image/png" to "png", "image/svg+xml" to "svg")

    /** Returns null for anything that is not a PNG or SVG data URL. */
    fun decode(dataUrl: String): Image? {
        if (!dataUrl.startsWith("data:")) return null
        val comma = dataUrl.indexOf(',').takeIf { it > 0 } ?: return null
        val meta = dataUrl.substring(5, comma).split(';')
        val extension = SUPPORTED[meta.first().lowercase()] ?: return null
        val payload = dataUrl.substring(comma + 1)
        val bytes = runCatching {
            if (meta.any { it.equals("base64", ignoreCase = true) }) {
                Base64.getDecoder().decode(payload)
            } else {
                URLDecoder.decode(payload.replace("+", "%2B"), Charsets.UTF_8).toByteArray(Charsets.UTF_8)
            }
        }.getOrNull() ?: return null
        return Image(extension, bytes)
    }
}
