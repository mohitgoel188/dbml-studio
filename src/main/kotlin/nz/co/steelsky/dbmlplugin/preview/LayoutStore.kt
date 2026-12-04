package nz.co.steelsky.dbmlplugin.preview

import com.google.gson.JsonParser
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.application.WriteAction
import com.intellij.openapi.diagnostic.thisLogger
import com.intellij.openapi.vfs.VfsUtil
import com.intellij.openapi.vfs.VirtualFile
import java.io.IOException

/**
 * Reads and writes the diagram layout sidecar, `<name>.dbml.layout.json`, beside the DBML file.
 *
 * The JSON is owned by the webview (node positions, viewport, detail level, collapsed groups); this
 * class only checks that it is a JSON object before persisting it, so a malformed payload can never
 * overwrite a good layout.
 */
class LayoutStore(private val dbmlFile: VirtualFile) {

    private val sidecarName: String get() = "${dbmlFile.name}$SUFFIX"

    fun read(): String? {
        val sidecar = dbmlFile.parent?.findChild(sidecarName) ?: return null
        return try {
            VfsUtil.loadText(sidecar).takeIf(::isJsonObject)
        } catch (e: IOException) {
            thisLogger().warn("Could not read DBML layout ${sidecar.path}", e)
            null
        }
    }

    /** Persists [json] on the EDT under a write action. Returns false when it was rejected. */
    fun write(json: String): Boolean {
        if (!isJsonObject(json)) return false
        val parent = dbmlFile.parent ?: return false
        ApplicationManager.getApplication().invokeLater {
            try {
                WriteAction.run<IOException> {
                    val sidecar = parent.findChild(sidecarName) ?: parent.createChildData(this, sidecarName)
                    if (VfsUtil.loadText(sidecar) != json) VfsUtil.saveText(sidecar, json)
                }
            } catch (e: IOException) {
                thisLogger().warn("Could not write DBML layout beside ${dbmlFile.path}", e)
            }
        }
        return true
    }

    companion object {
        const val SUFFIX = ".layout.json"

        fun isJsonObject(json: String): Boolean =
            runCatching { JsonParser.parseString(json).isJsonObject }.getOrDefault(false)
    }
}
