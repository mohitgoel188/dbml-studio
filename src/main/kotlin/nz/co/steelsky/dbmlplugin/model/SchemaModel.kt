package nz.co.steelsky.dbmlplugin.model

/** Relationship cardinality, derived from the DBML relation operator. */
enum class Cardinality {
    ONE_TO_ONE,   // -
    ONE_TO_MANY,  // <
    MANY_TO_ONE,  // >
    MANY_TO_MANY, // <>
}

data class ColumnModel(
    val name: String,
    val type: String,
    val pk: Boolean,
    val unique: Boolean,
    val notNull: Boolean,
    val increment: Boolean,
    val default: String?,
    val note: String?,
    val sourceOffset: Int,
)

data class IndexModel(
    val columns: List<String>,
    val pk: Boolean,
    val unique: Boolean,
    val name: String?,
    val sourceOffset: Int,
)

data class TableModel(
    /** Normalised identity key (unquoted, lower-cased, dotted qualifier preserved). */
    val key: String,
    /** Display name (last dotted segment, unquoted, original case). */
    val name: String,
    val alias: String?,
    val note: String?,
    val columns: List<ColumnModel>,
    val indexes: List<IndexModel>,
    val sourceOffset: Int,
    /** Lower-case `#rrggbb` from the DBML `headercolor` setting, or null when unset. */
    val headerColor: String? = null,
)

data class EnumModel(
    val key: String,
    val name: String,
    val values: List<String>,
    val sourceOffset: Int,
)

data class RelationModel(
    /** Resolved table key when the endpoint matched a known table; otherwise the normalised raw name. */
    val fromTable: String,
    val fromColumns: List<String>,
    val toTable: String,
    val toColumns: List<String>,
    val cardinality: Cardinality,
    /** True when both endpoints matched a table in this schema. */
    val resolved: Boolean,
    val sourceOffset: Int,
    /** Lower-case `#rrggbb` from a standalone Ref's `color` setting, or null. Inline refs cannot carry one. */
    val color: String? = null,
)

data class GroupModel(
    val name: String,
    val tableKeys: List<String>,
    val sourceOffset: Int,
    /** Lower-case `#rrggbb` from the DBML table group `color` setting, or null when unset. */
    val color: String? = null,
    /** Group note from a body `Note:` or a `[note: …]` setting, quotes stripped; null when absent. */
    val note: String? = null,
)

/** A top-level named note (`Note name { '''…''' }`), drawn as a sticky note on the canvas. */
data class StickyNoteModel(
    val name: String,
    val text: String,
    val sourceOffset: Int,
    /** Placement hint from a `// anchor: …` comment above the note; null means the diagram. */
    val anchor: NoteAnchor? = null,
)

/** [kind] is `diagram`, `table` or `group`; [name] is the table or group name for the latter two. */
data class NoteAnchor(val kind: String, val name: String? = null)

data class SchemaModel(
    val tables: List<TableModel>,
    val enums: List<EnumModel>,
    val relations: List<RelationModel>,
    val groups: List<GroupModel>,
    val parseErrorCount: Int,
    val notes: List<StickyNoteModel> = emptyList(),
)
