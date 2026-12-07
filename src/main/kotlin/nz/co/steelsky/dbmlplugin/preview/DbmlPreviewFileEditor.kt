package nz.co.steelsky.dbmlplugin.preview

import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.ActionPlaces
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.command.WriteCommandAction
import com.intellij.openapi.diagnostic.thisLogger
import com.intellij.openapi.editor.colors.EditorColorsListener
import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.openapi.editor.event.DocumentEvent
import com.intellij.openapi.editor.event.DocumentListener
import com.intellij.openapi.fileChooser.FileChooserFactory
import com.intellij.openapi.fileChooser.FileSaverDescriptor
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorState
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.Messages
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.util.UserDataHolderBase
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.psi.PsiDocumentManager
import com.intellij.ui.jcef.JBCefApp
import com.intellij.ui.jcef.JBCefBrowser
import com.intellij.ui.jcef.JBCefBrowserBase
import com.intellij.ui.jcef.JBCefJSQuery
import com.intellij.util.Alarm
import nz.co.steelsky.dbmlplugin.edit.SourceEdits
import nz.co.steelsky.dbmlplugin.model.SchemaExtractor
import nz.co.steelsky.dbmlplugin.model.structuralHash
import nz.co.steelsky.dbmlplugin.model.toJson
import org.cef.browser.CefBrowser
import org.cef.browser.CefFrame
import org.cef.handler.CefLoadHandlerAdapter
import java.beans.PropertyChangeListener
import java.io.IOException
import javax.swing.JComponent
import javax.swing.JLabel

/**
 * The diagram half of the split editor: a JCEF webview fed with the extracted schema, plus the
 * host side of the webview's messages (navigation, layout persistence, image export and the small
 * set of source edits the canvas can make).
 */
class DbmlPreviewFileEditor(
    private val project: Project,
    private val file: VirtualFile,
) : UserDataHolderBase(), FileEditor {

    private val browser: JBCefBrowser? = if (JBCefApp.isSupported()) JBCefBrowser() else null
    private val fallback = JLabel("DBML preview requires JCEF, which is not available in this IDE.")
    private val alarm = Alarm(Alarm.ThreadToUse.SWING_THREAD, this)
    private val document = FileDocumentManager.getInstance().getDocument(file)
    private val layoutStore = LayoutStore(file)

    /** The split editor hosting this preview; set by the provider so full screen can change its layout. */
    var splitEditor: TextEditorWithPreview? = null

    /** Split layout to restore when leaving full screen; null while not in full screen. */
    private var layoutBeforeFullscreen: TextEditorWithPreview.Layout? = null

    init {
        val b = browser
        if (b != null) {
            Disposer.register(this, b)

            val hostQuery = JBCefJSQuery.create(b as JBCefBrowserBase)
            hostQuery.addHandler { payload ->
                HostMessage.parse(payload)?.let(::handle)
                null
            }

            // Install the bridge AFTER the page loads. Injecting before loadHTML would
            // register the hooks on the pre-load document and lose them once our HTML
            // loads. The ready-flag/event pair wins the race in either order.
            b.jbCefClient.addLoadHandler(
                object : CefLoadHandlerAdapter() {
                    override fun onLoadEnd(cefBrowser: CefBrowser, frame: CefFrame, httpStatusCode: Int) {
                        if (!frame.isMain) return
                        cefBrowser.executeJavaScript(
                            "window.__host = (m) => { ${hostQuery.inject("JSON.stringify(m)")} };" +
                                "window.__onNavigate = (p) => window.__host(Object.assign({type:'navigate'}, p));" +
                                "(function(){var f=function(){ window.__host({type:'ready'}) };" +
                                "if(window.__dbmlReady){f();}else{" +
                                "window.addEventListener('dbml-webview-ready',f,{once:true});}})();",
                            cefBrowser.url,
                            0,
                        )
                    }
                },
                b.cefBrowser,
            )

            b.loadHTML(WebviewHtml.load())

            document?.addDocumentListener(
                object : DocumentListener {
                    override fun documentChanged(event: DocumentEvent) {
                        alarm.cancelAllRequests()
                        alarm.addRequest({ pushRender() }, DEBOUNCE_MS)
                    }
                },
                this,
            )

            val connection = project.messageBus.connect(this)
            connection.subscribe(
                EditorColorsManager.TOPIC,
                EditorColorsListener { pushTheme() },
            )
        }
    }

    private fun handle(message: HostMessage) {
        when (message) {
            HostMessage.Ready -> {
                pushLayout()
                pushRender()
                pushTheme()
            }
            HostMessage.ToggleFullscreen -> toggleFullscreen()
            is HostMessage.Navigate -> navigate(message.offset)
            is HostMessage.SaveLayout -> layoutStore.write(message.json)
            is HostMessage.Export -> exportImage(message.dataUrl)
            is HostMessage.SetHeaderColour -> applyEdit("Set Table Header Colour") {
                SourceEdits.setTableHeaderColour(it, message.offset, message.colour)
            }
            is HostMessage.SetGroupColour -> applyEdit("Set Table Group Colour") {
                SourceEdits.setGroupColour(it, message.offset, message.colour)
            }
            is HostMessage.AddStickyNote -> applyEdit("Add Sticky Note") {
                SourceEdits.appendStickyNote(it, message.name, message.text)
            }
            is HostMessage.DeleteStickyNote -> applyEdit("Delete Sticky Note") {
                SourceEdits.removeStickyNote(it, message.offset)
            }
            is HostMessage.SetNoteAnchor -> applyEdit("Attach Sticky Note") {
                SourceEdits.setNoteAnchor(it, message.offset, message.anchor)
            }
        }
    }

    private fun execute(script: String) {
        val b = browser ?: return
        ApplicationManager.getApplication().invokeLater {
            if (!project.isDisposed) b.cefBrowser.executeJavaScript(script, b.cefBrowser.url, 0)
        }
    }

    private fun pushLayout() {
        ApplicationManager.getApplication().invokeLater {
            if (!project.isDisposed) execute(RenderBridge.loadLayoutCall(layoutStore.read()))
        }
    }

    /** Re-extracts the schema and pushes it to the webview. Runs on the EDT (PSI reads require it). */
    private fun pushRender() {
        val doc = document ?: return
        ApplicationManager.getApplication().invokeLater {
            if (project.isDisposed) return@invokeLater
            val psiManager = PsiDocumentManager.getInstance(project)
            psiManager.commitDocument(doc)
            val psiFile = psiManager.getPsiFile(doc) ?: return@invokeLater
            val model = SchemaExtractor.extract(psiFile)
            execute(RenderBridge.renderCall(model.toJson(), model.structuralHash()))
        }
    }

    private fun pushTheme() {
        ApplicationManager.getApplication().invokeLater {
            if (!project.isDisposed) execute(RenderBridge.applyThemeCall(ThemeVars.currentThemeVars()))
        }
    }

    /**
     * Diagram-only editor plus every tool window hidden, and back. Real browser full screen is not
     * available in JCEF's offscreen mode, so this is the IDE's equivalent: the canvas gets the
     * whole editor area. The tool windows are restored by the same toggle action that hid them.
     */
    private fun toggleFullscreen() {
        ApplicationManager.getApplication().invokeLater {
            val split = splitEditor ?: return@invokeLater
            if (project.isDisposed) return@invokeLater
            val previous = layoutBeforeFullscreen
            val entering = previous == null
            if (entering) {
                layoutBeforeFullscreen = split.getLayout()
                split.setLayout(TextEditorWithPreview.Layout.SHOW_PREVIEW)
            } else {
                layoutBeforeFullscreen = null
                split.setLayout(previous)
            }
            ActionManager.getInstance().getAction(HIDE_ALL_WINDOWS_ACTION)?.let { action ->
                ActionManager.getInstance().tryToExecute(action, null, component, ActionPlaces.UNKNOWN, true)
            }
            execute(RenderBridge.fullscreenCall(entering))
        }
    }

    private fun navigate(offset: Int) {
        ApplicationManager.getApplication().invokeLater {
            if (project.isDisposed) return@invokeLater
            OpenFileDescriptor(project, file, offset).navigate(true)
        }
    }

    /** Applies one computed edit as an undoable command; the document listener re-renders after. */
    private fun applyEdit(name: String, compute: (String) -> SourceEdits.Edit?) {
        val doc = document ?: return
        ApplicationManager.getApplication().invokeLater {
            if (project.isDisposed || !doc.isWritable) return@invokeLater
            val edit = compute(doc.text) ?: return@invokeLater
            WriteCommandAction.runWriteCommandAction(project, name, null, {
                doc.replaceString(edit.start, edit.end, edit.replacement)
            })
        }
    }

    private fun exportImage(dataUrl: String) {
        val image = ImageExport.decode(dataUrl) ?: return
        ApplicationManager.getApplication().invokeLater {
            if (project.isDisposed) return@invokeLater
            val descriptor = FileSaverDescriptor("Export Diagram", "Save the diagram image", image.extension)
            val target = FileChooserFactory.getInstance().createSaveFileDialog(descriptor, project)
                .save(file.parent, "${file.nameWithoutExtension}.${image.extension}") ?: return@invokeLater
            try {
                target.file.writeBytes(image.bytes)
                LocalFileSystem.getInstance().refreshAndFindFileByIoFile(target.file)
            } catch (e: IOException) {
                thisLogger().warn("Diagram export to ${target.file} failed", e)
                Messages.showErrorDialog(project, "Could not save the image: ${e.message}", "Export Diagram")
            }
        }
    }

    override fun getComponent(): JComponent = browser?.component ?: fallback
    override fun getPreferredFocusedComponent(): JComponent? = browser?.component
    override fun getName(): String = "DBML Preview"
    override fun setState(state: FileEditorState) {}
    override fun isModified(): Boolean = false
    override fun isValid(): Boolean = true
    override fun addPropertyChangeListener(listener: PropertyChangeListener) {}
    override fun removePropertyChangeListener(listener: PropertyChangeListener) {}
    override fun getFile(): VirtualFile = file
    override fun dispose() {}

    private companion object {
        const val DEBOUNCE_MS = 250
        const val HIDE_ALL_WINDOWS_ACTION = "HideAllWindows"
    }
}
