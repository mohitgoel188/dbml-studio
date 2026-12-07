package nz.co.steelsky.dbmlplugin.model

import com.intellij.testFramework.fixtures.BasePlatformTestCase
import java.io.File

/**
 * Keeps `docs/demo/shop.dbml` (the README screenshot schema) parsing cleanly, and writes its
 * extracted JSON to `build/demo-schema.json` for the webview's dev harness (`?fixture=demo`).
 */
class DemoSchemaTest : BasePlatformTestCase() {

    fun testDemoSchemaParsesCleanly() {
        val source = File("docs/demo/shop.dbml").readText()
        val model = SchemaExtractor.extract(myFixture.configureByText("shop.dbml", source))
        assertEquals(0, model.parseErrorCount)
        assertEquals(11, model.tables.size)
        assertEquals(3, model.groups.size)
        assertEquals(listOf("release_plan", "payments_flow", "pricing"), model.notes.map { it.name })
        assertEquals(listOf(null, NoteAnchor("group", "sales"), NoteAnchor("table", "books")), model.notes.map { it.anchor })
        assertTrue(model.relations.all { it.resolved })
        File("build/demo-schema.json").writeText(model.toJson())
    }

    /**
     * Dev aid: `DBML_EXPORT=/path/file.dbml ./gradlew test --tests '*DemoSchemaTest'` writes that
     * file's schema JSON to `build/export-schema.json`, for the harness (`?schemaUrl=/@fs/...`).
     */
    fun testExportsExternalSchemaWhenAsked() {
        val path = System.getenv("DBML_EXPORT") ?: return
        val model = SchemaExtractor.extract(myFixture.configureByText("export.dbml", File(path).readText()))
        File("build/export-schema.json").writeText(model.toJson())
    }
}
