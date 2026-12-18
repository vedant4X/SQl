package com.quro.sql.data.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

@Serializable
data class ApiErrorDetail(
    val code: String? = null,
    val message: String? = null,
    val fields: Map<String, String>? = null,
    val requestId: String? = null,
)

@Serializable
data class ApiEnvelope<T>(
    val ok: Boolean,
    val data: T? = null,
    val error: ApiErrorDetail? = null,
)

@Serializable
data class CurriculumLevel(
    val level: Int,
    val title: String,
    val subtitle: String,
    val description: String,
    val topicCount: Int,
    val questionCount: Int,
)

@Serializable
data class TopicMeta(
    val slug: String,
    val title: String,
    val subtitle: String,
    val description: String,
    val level: Int,
    val order: Int,
    val icon: String = "Database",
    val questionCount: Int = 0,
)

@Serializable
data class DatasetMeta(
    val name: String,
    val displayName: String,
    val category: String,
    val description: String,
    val tableCount: Int,
)

@Serializable
data class QuestionSummary(
    val slug: String,
    val title: String,
    val topic: String,
    val level: Int,
    val difficulty: String,
    val dataset: String,
    val order: Int,
    val status: String? = null,
)

@Serializable
data class TopicQuestionsPayload(
    val topic: TopicMeta,
    val questions: List<QuestionSummary>,
)

@Serializable
data class QuestionCompareMode(
    val columns: String = "names",
    val rows: String = "unordered",
)

@Serializable
data class QuestionUserProgress(
    val status: String,
    val attempts: Int = 0,
    val hintsUsed: Int = 0,
    val solutionViewed: Boolean = false,
    val bestRuntimeMs: Int? = null,
)

@Serializable
data class QuestionDetail(
    val slug: String,
    val title: String,
    val topic: String,
    val level: Int,
    val difficulty: String,
    val dataset: String,
    val order: Int,
    val descriptionMarkdown: String,
    val starterQuery: String,
    val compare: QuestionCompareMode = QuestionCompareMode(),
    val tags: List<String> = emptyList(),
    val hintCount: Int = 3,
    val userProgress: QuestionUserProgress? = null,
)

@Serializable
data class SchemaColumn(
    val name: String,
    val type: String,
    val nullable: Boolean,
    val isPrimary: Boolean = false,
    val key: String? = null,
)

@Serializable
data class SchemaTable(
    val name: String,
    val columns: List<SchemaColumn>,
)

@Serializable
data class QuestionSchemaPayload(
    val dataset: String,
    val tables: List<SchemaTable>,
)

@Serializable
data class TablePreviewPayload(
    val dataset: String,
    val table: String,
    val columns: List<String>,
    val rows: List<JsonObject>,
)

@Serializable
data class SqlErrorInfo(
    val code: String = "SQL_ERROR",
    val message: String = "Query execution failed.",
)

@Serializable
data class RunQueryResponse(
    val success: Boolean = false,
    val columns: List<String> = emptyList(),
    val rows: List<JsonArray> = emptyList(),
    val rowCount: Int = 0,
    val truncated: Boolean = false,
    val executionTimeMs: Int = 0,
    val error: SqlErrorInfo? = null,
)

@Serializable
data class SampleDiff(
    val reason: String? = null,
    val actualColumns: List<String> = emptyList(),
    val expectedColumns: List<String> = emptyList(),
    val actualRows: List<JsonArray> = emptyList(),
    val expectedRows: List<JsonArray> = emptyList(),
    val actualRowCount: Int = 0,
    val expectedRowCount: Int = 0,
)

@Serializable
data class SubmitResponse(
    val verdict: String = "error",
    val passed: Int = 0,
    val total: Int = 3,
    val runtimeMs: Int = 0,
    val xpAwarded: Int = 0,
    val solutionSaved: Boolean = false,
    val savedAt: String? = null,
    val sampleDiff: SampleDiff? = null,
    val error: SqlErrorInfo? = null,
    val message: String? = null,
    val idempotentReplay: Boolean = false,
)

@Serializable
data class HintResponse(
    val hint: String,
    val hintsUsed: Int,
    val xpPenaltyPercent: Int,
)

@Serializable
data class SolutionResponse(
    val referenceQuery: String,
    val solutionExplanation: String,
    val solutionViewed: Boolean,
)

@Serializable
data class SaveBookmarkResponse(
    val saved: Boolean,
)

@Serializable
data class DraftResponse(
    val draftText: String? = null,
    val updatedAt: String? = null,
)

@Serializable
data class SandboxColumnMeta(
    val name: String,
    val type: String,
    val nullable: Boolean,
    val key: String = "",
)

@Serializable
data class SandboxTableMeta(
    val name: String,
    val columns: List<SandboxColumnMeta> = emptyList(),
)

@Serializable
data class SandboxState(
    val id: String,
    val ownerType: String,
    val tableCount: Int,
    val maxTables: Int,
    val storageBytesUsed: Long,
    val maxBytes: Long,
    val tables: List<SandboxTableMeta> = emptyList(),
)

@Serializable
data class PlaygroundQuotas(
    val maxBytes: Long = 10L * 1024L * 1024L,
    val maxTables: Int = 20,
)

@Serializable
data class PlaygroundStatusPayload(
    val sandbox: SandboxState? = null,
    val quotas: PlaygroundQuotas = PlaygroundQuotas(),
)

@Serializable
data class PlaygroundProvisionPayload(
    val sandbox: SandboxState,
    val createdNewly: Boolean = false,
)

@Serializable
data class PlaygroundResetPayload(
    val sandbox: SandboxState,
)

@Serializable
data class StatementOutcome(
    val statementIndex: Int = 0,
    val command: String = "QUERY",
    val affectedRows: Int = 0,
    val hasResultSet: Boolean = false,
    val rowCount: Int = 0,
)

@Serializable
data class PlaygroundRunPayload(
    val statementResults: List<StatementOutcome> = emptyList(),
    val columns: List<String> = emptyList(),
    val rows: List<JsonArray> = emptyList(),
    val rowCount: Int = 0,
    val truncated: Boolean = false,
    val executionTimeMs: Int = 0,
    val sandbox: SandboxState,
)

@Serializable
data class SessionUser(
    val id: String,
    val email: String,
    val username: String? = null,
    val displayName: String,
    val role: String = "user",
    val timezone: String = "UTC",
    val createdAt: String = "",
)

@Serializable
data class AuthMePayload(
    val user: SessionUser? = null,
)

@Serializable
data class AuthUserPayload(
    val user: SessionUser,
)

@Serializable
data class AuthMethodsPayload(
    val googleSignIn: Boolean = true,
    val passwordSignIn: Boolean = false,
)

@Serializable
data class SavedQuestionItem(
    val slug: String,
    val title: String,
    val topicSlug: String,
    val topicTitle: String,
    val difficulty: String,
    val dataset: String,
    val status: String? = null,
    val savedAt: String,
)

@Serializable
data class RecommendedQuestionItem(
    val slug: String,
    val title: String,
    val topicSlug: String,
    val topicTitle: String,
    val level: Int,
    val difficulty: String,
    val dataset: String,
    val status: String? = null,
)

@Serializable
data class DashboardData(
    val totalXp: Int,
    val level: Int,
    val currentLevelFloorXp: Int,
    val nextLevelXp: Int,
    val streak: Int,
    val timezone: String,
    val attempts: Int,
    val correctAttempts: Int,
    val accuracy: Int? = null,
    val solvedCount: Int,
    val totalQuestions: Int,
    val savedQuestions: List<SavedQuestionItem> = emptyList(),
    val recommendedQuestions: List<RecommendedQuestionItem> = emptyList(),
)

@Serializable
data class SolvedSolutionItem(
    val questionId: String,
    val title: String,
    val topicSlug: String,
    val difficulty: String,
    val attempts: Int,
    val hintsUsed: Int,
    val firstSolvedAt: String? = null,
    val bestRuntimeMs: Int? = null,
    val lastSolvedQuery: String,
    val lastSolvedAt: String? = null,
)

@Serializable
data class SolutionsResponse(
    val solutions: List<SolvedSolutionItem> = emptyList(),
    val page: Int = 1,
    val pageSize: Int = 20,
    val total: Int = 0,
    val totalPages: Int = 0,
)

@Serializable
data class UserSettings(
    val display_name: String,
    val timezone: String,
    val theme: String,
    val practice_mode: Boolean,
)

@Serializable
data class SettingsPayload(
    val settings: UserSettings,
)

@Serializable
data class DraftMergeItem(
    val key: String,
    val draftText: String,
    val updatedAt: String? = null,
)

fun JsonElement?.formatCell(): String {
    if (this == null) return "NULL"
    if (this is JsonPrimitive) {
        return if (isString) content else contentOrNull ?: "NULL"
    }
    return toString()
}
