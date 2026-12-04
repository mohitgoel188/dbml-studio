package nz.co.steelsky.dbmlplugin.model

import org.junit.Assert.assertEquals
import org.junit.Test

class DbmlStringsTest {

    @Test
    fun stripsSingleQuotes() = assertEquals("hello", DbmlStrings.literalText("'hello'"))

    @Test
    fun stripsDoubleQuotes() = assertEquals("hello", DbmlStrings.literalText("\"hello\""))

    @Test
    fun dedentsTripleQuotedBlock() =
        assertEquals("a\n  b", DbmlStrings.literalText("'''\n    a\n      b\n    '''"))

    @Test
    fun unescapesSingleQuote() = assertEquals("it's", DbmlStrings.literalText("'it\\'s'"))

    @Test
    fun leavesBareTextAlone() = assertEquals("plain", DbmlStrings.literalText("  plain "))
}
