package nz.co.steelsky.dbmlplugin.preview

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ImageExportTest {

    @Test
    fun decodesBase64Png() {
        val image = ImageExport.decode("data:image/png;base64,AAEC")!!
        assertEquals("png", image.extension)
        assertArrayEquals(byteArrayOf(0, 1, 2), image.bytes)
    }

    @Test
    fun decodesUriEncodedSvgKeepingPlusSigns() {
        val image = ImageExport.decode("data:image/svg+xml;charset=utf-8,%3Csvg%3Ea+b%3C%2Fsvg%3E")!!
        assertEquals("svg", image.extension)
        assertEquals("<svg>a+b</svg>", String(image.bytes, Charsets.UTF_8))
    }

    @Test
    fun rejectsOtherTypes() = assertNull(ImageExport.decode("data:text/html,<b>x</b>"))

    @Test
    fun rejectsNonDataUrls() = assertNull(ImageExport.decode("https://example.com/a.png"))

    @Test
    fun layoutStoreAcceptsOnlyObjects() {
        assertTrue(LayoutStore.isJsonObject("""{"version":1}"""))
        assertFalse(LayoutStore.isJsonObject("[1,2]"))
        assertFalse(LayoutStore.isJsonObject("{oops"))
    }
}
