package com.quro.sql.data.network

import com.quro.sql.data.model.ApiEnvelope
import com.quro.sql.data.model.AuthMePayload
import com.quro.sql.data.model.AuthMethodsPayload
import com.quro.sql.data.model.AuthUserPayload
import com.quro.sql.data.model.CurriculumLevel
import com.quro.sql.data.model.DashboardData
import com.quro.sql.data.model.DatasetMeta
import com.quro.sql.data.model.DraftMergeItem
import com.quro.sql.data.model.DraftResponse
import com.quro.sql.data.model.HintResponse
import com.quro.sql.data.model.PlaygroundProvisionPayload
import com.quro.sql.data.model.PlaygroundResetPayload
import com.quro.sql.data.model.PlaygroundRunPayload
import com.quro.sql.data.model.PlaygroundStatusPayload
import com.quro.sql.data.model.QuestionDetail
import com.quro.sql.data.model.QuestionSchemaPayload
import com.quro.sql.data.model.RunQueryResponse
import com.quro.sql.data.model.SaveBookmarkResponse
import com.quro.sql.data.model.SessionUser
import com.quro.sql.data.model.SettingsPayload
import com.quro.sql.data.model.SolutionResponse
import com.quro.sql.data.model.SolutionsResponse
import com.quro.sql.data.model.StaticCatalogFallback
import com.quro.sql.data.model.SubmitResponse
import com.quro.sql.data.model.TablePreviewPayload
import com.quro.sql.data.model.TopicMeta
import com.quro.sql.data.model.TopicQuestionsPayload
import com.quro.sql.data.model.UserSettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.net.URI
import java.util.UUID
import java.util.concurrent.TimeUnit

sealed interface ApiOutcome<out T> {
    data class Success<T>(val value: T) : ApiOutcome<T>
    data class Failure(
        val message: String,
        val code: String? = null,
        val httpStatus: Int? = null,
    ) : ApiOutcome<Nothing>
}

@Serializable
private data class QueryBody(val query: String)

@Serializable
private data class SubmitBody(val query: String, val submissionId: String)

@Serializable
private data class ConfirmBody(val confirm: Boolean = true)

@Serializable
private data class DraftBody(val draftText: String)

@Serializable
private data class PreviewBody(val table: String)

@Serializable
private data class PlaygroundRunBody(val sql: String)

@Serializable
private data class LoginBody(val identifier: String, val password: String)

@Serializable
private data class RegisterBody(
    val email: String,
    val password: String,
    val displayName: String,
    val username: String? = null,
)

@Serializable
private data class MobileExchangeBody(val code: String, val codeVerifier: String)

@Serializable
private data class MergeGuestBody(val drafts: List<DraftMergeItem>)

@Serializable
private data class SettingsPatchBody(
    val display_name: String? = null,
    val timezone: String? = null,
    val theme: String? = null,
    val practice_mode: Boolean? = null,
)

class QuroApiClient(
    private val cookieStore: QuroCookieStore,
    private val baseUrlProvider: () -> String,
) {
    val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
    }

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val client: OkHttpClient = OkHttpClient.Builder()
        .cookieJar(cookieStore)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    fun currentBaseUrl(): String = baseUrlProvider().trimEnd('/')

    private fun originOf(url: String): String {
        return runCatching {
            val uri = URI(url)
            val portPart = if (uri.port != -1) ":${uri.port}" else ""
            "${uri.scheme}://${uri.host}$portPart"
        }.getOrDefault(url)
    }

    suspend fun getLevels(): ApiOutcome<List<CurriculumLevel>> =
        getEnvelope("/api/levels")

    suspend fun getTopics(): ApiOutcome<List<TopicMeta>> {
        val result: ApiOutcome<List<TopicMeta>> = getEnvelope("/api/topics")
        return if (result is ApiOutcome.Failure && result.httpStatus == 404) {
            ApiOutcome.Success(StaticCatalogFallback.topics)
        } else {
            result
        }
    }

    suspend fun getDatasets(): ApiOutcome<List<DatasetMeta>> {
        val result: ApiOutcome<List<DatasetMeta>> = getEnvelope("/api/datasets")
        return if (result is ApiOutcome.Failure && result.httpStatus == 404) {
            ApiOutcome.Success(StaticCatalogFallback.datasets)
        } else {
            result
        }
    }

    suspend fun getTopicQuestions(slug: String): ApiOutcome<TopicQuestionsPayload> =
        getEnvelope("/api/topics/$slug")

    suspend fun getQuestion(slug: String): ApiOutcome<QuestionDetail> =
        getEnvelope("/api/questions/$slug")

    suspend fun getQuestionSchema(slug: String): ApiOutcome<QuestionSchemaPayload> =
        getEnvelope("/api/questions/$slug/schema")

    suspend fun previewTable(slug: String, table: String): ApiOutcome<TablePreviewPayload> =
        postEnvelope("/api/questions/$slug/preview", json.encodeToString(PreviewBody(table)))

    suspend fun runQuestion(slug: String, query: String): ApiOutcome<RunQueryResponse> =
        postDirect("/api/questions/$slug/run", json.encodeToString(QueryBody(query)))

    suspend fun submitQuestion(
        slug: String,
        query: String,
        submissionId: String = UUID.randomUUID().toString(),
    ): ApiOutcome<SubmitResponse> =
        postDirect("/api/questions/$slug/submit", json.encodeToString(SubmitBody(query, submissionId)))

    suspend fun unlockHint(slug: String, hintIndex: Int): ApiOutcome<HintResponse> =
        postDirect("/api/questions/$slug/hints/$hintIndex", "{}")

    suspend fun revealSolution(slug: String): ApiOutcome<SolutionResponse> =
        postDirect("/api/questions/$slug/solution", json.encodeToString(ConfirmBody(true)))

    suspend fun saveQuestion(slug: String): ApiOutcome<SaveBookmarkResponse> =
        postDirect("/api/questions/$slug/save", "{}")

    suspend fun unsaveQuestion(slug: String): ApiOutcome<SaveBookmarkResponse> =
        requestDirect("DELETE", "/api/questions/$slug/save", "{}")

    suspend fun getQuestionDraft(slug: String): ApiOutcome<DraftResponse> =
        getDirect("/api/questions/$slug/draft")

    suspend fun saveQuestionDraft(slug: String, draftText: String): ApiOutcome<Unit> {
        return when (val res = requestDirect<JsonObject>("PUT", "/api/questions/$slug/draft", json.encodeToString(DraftBody(draftText)))) {
            is ApiOutcome.Success -> ApiOutcome.Success(Unit)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun getPlaygroundStatus(): ApiOutcome<PlaygroundStatusPayload> =
        getEnvelope("/api/playground")

    suspend fun provisionPlayground(): ApiOutcome<PlaygroundProvisionPayload> =
        postEnvelope("/api/playground/provision", "{}")

    suspend fun runPlayground(sql: String): ApiOutcome<PlaygroundRunPayload> =
        postEnvelope("/api/playground/run", json.encodeToString(PlaygroundRunBody(sql)))

    suspend fun resetPlayground(): ApiOutcome<PlaygroundResetPayload> =
        postEnvelope("/api/playground/reset", "{}")

    suspend fun getPlaygroundDraft(): ApiOutcome<DraftResponse> =
        getEnvelope("/api/playground/draft")

    suspend fun savePlaygroundDraft(draftText: String): ApiOutcome<Unit> {
        return when (val res = requestEnvelope<JsonObject>("PUT", "/api/playground/draft", json.encodeToString(DraftBody(draftText)))) {
            is ApiOutcome.Success -> ApiOutcome.Success(Unit)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun getAuthMe(): ApiOutcome<SessionUser?> {
        return when (val res = getEnvelope<AuthMePayload>("/api/auth/me")) {
            is ApiOutcome.Success -> ApiOutcome.Success(res.value.user)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun getAuthMethods(): ApiOutcome<AuthMethodsPayload> {
        val res: ApiOutcome<AuthMethodsPayload> = getEnvelope("/api/auth/methods")
        return if (res is ApiOutcome.Failure && res.httpStatus == 404) {
            ApiOutcome.Success(AuthMethodsPayload(googleSignIn = true, passwordSignIn = false))
        } else {
            res
        }
    }

    suspend fun login(identifier: String, password: String): ApiOutcome<SessionUser> {
        return when (val res = postEnvelope<AuthUserPayload>("/api/auth/login", json.encodeToString(LoginBody(identifier, password)))) {
            is ApiOutcome.Success -> ApiOutcome.Success(res.value.user)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun register(
        email: String,
        password: String,
        displayName: String,
        username: String?,
    ): ApiOutcome<SessionUser> {
        val body = RegisterBody(
            email = email,
            password = password,
            displayName = displayName,
            username = username?.takeIf { it.isNotBlank() },
        )
        return when (val res = postEnvelope<AuthUserPayload>("/api/auth/register", json.encodeToString(body))) {
            is ApiOutcome.Success -> ApiOutcome.Success(res.value.user)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun exchangeGoogleMobileCode(code: String, codeVerifier: String): ApiOutcome<SessionUser> {
        return when (
            val res = postEnvelope<AuthUserPayload>(
                "/api/auth/google/mobile/exchange",
                json.encodeToString(MobileExchangeBody(code, codeVerifier)),
            )
        ) {
            is ApiOutcome.Success -> ApiOutcome.Success(res.value.user)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun mergeGuestData(drafts: List<DraftMergeItem>): ApiOutcome<Unit> {
        return when (val res = postEnvelope<JsonObject>("/api/auth/merge-guest", json.encodeToString(MergeGuestBody(drafts)))) {
            is ApiOutcome.Success -> ApiOutcome.Success(Unit)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun logout(): ApiOutcome<Unit> {
        val res = postEnvelope<JsonObject>("/api/auth/logout", "{}")
        val host = runCatching { URI(currentBaseUrl()).host }.getOrNull()
        if (host != null) {
            cookieStore.clearAllForHost(host)
        }
        return when (res) {
            is ApiOutcome.Success -> ApiOutcome.Success(Unit)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun getDashboard(): ApiOutcome<DashboardData> =
        getEnvelope("/api/dashboard")

    suspend fun getSolutions(page: Int = 1, pageSize: Int = 20): ApiOutcome<SolutionsResponse> =
        getDirect("/api/solutions?page=$page&pageSize=$pageSize")

    suspend fun getSettings(): ApiOutcome<UserSettings> {
        return when (val res = getEnvelope<SettingsPayload>("/api/settings")) {
            is ApiOutcome.Success -> ApiOutcome.Success(res.value.settings)
            is ApiOutcome.Failure -> res
        }
    }

    suspend fun updateSettings(
        displayName: String? = null,
        timezone: String? = null,
        theme: String? = null,
        practiceMode: Boolean? = null,
    ): ApiOutcome<UserSettings> {
        val body = json.encodeToString(SettingsPatchBody(displayName, timezone, theme, practiceMode))
        return when (val res = requestEnvelope<SettingsPayload>("PATCH", "/api/settings", body)) {
            is ApiOutcome.Success -> ApiOutcome.Success(res.value.settings)
            is ApiOutcome.Failure -> res
        }
    }

    private suspend inline fun <reified T> getEnvelope(path: String): ApiOutcome<T> =
        requestEnvelope("GET", path, null)

    private suspend inline fun <reified T> postEnvelope(path: String, jsonBody: String): ApiOutcome<T> =
        requestEnvelope("POST", path, jsonBody)

    private suspend inline fun <reified T> getDirect(path: String): ApiOutcome<T> =
        requestDirect("GET", path, null)

    private suspend inline fun <reified T> postDirect(path: String, jsonBody: String): ApiOutcome<T> =
        requestDirect("POST", path, jsonBody)

    private suspend inline fun <reified T> requestEnvelope(
        method: String,
        path: String,
        jsonBody: String?,
    ): ApiOutcome<T> = withContext(Dispatchers.IO) {
        executeRaw(method, path, jsonBody) { status, body ->
            val env = json.decodeFromString<ApiEnvelope<T>>(body)
            if (env.ok && env.data != null) {
                ApiOutcome.Success(env.data)
            } else {
                ApiOutcome.Failure(
                    message = env.error?.message ?: "Request failed ($status)",
                    code = env.error?.code,
                    httpStatus = status,
                )
            }
        }
    }

    private suspend inline fun <reified T> requestDirect(
        method: String,
        path: String,
        jsonBody: String?,
    ): ApiOutcome<T> = withContext(Dispatchers.IO) {
        executeRaw(method, path, jsonBody) { status, body ->
            if (status in 200..299) {
                ApiOutcome.Success(json.decodeFromString<T>(body))
            } else {
                parseErrorBody(status, body)
            }
        }
    }

    private inline fun <T> executeRaw(
        method: String,
        path: String,
        jsonBody: String?,
        parser: (status: Int, body: String) -> ApiOutcome<T>,
    ): ApiOutcome<T> {
        val base = currentBaseUrl()
        val url = "$base$path"
        val origin = originOf(base)

        val builder = Request.Builder()
            .url(url)
            .header("Accept", "application/json")
            .header("User-Agent", "QuroAndroid/1.0")

        if (method == "GET") {
            builder.get()
        } else {
            builder.header("Origin", origin)
            builder.header("Referer", "$origin/")
            val body = (jsonBody ?: "{}").toRequestBody(jsonMediaType)
            builder.method(method, body)
        }

        return try {
            client.newCall(builder.build()).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                if (raw.isBlank()) {
                    return ApiOutcome.Failure(
                        message = "Empty response (${response.code})",
                        httpStatus = response.code,
                    )
                }
                runCatching { parser(response.code, raw) }.getOrElse { parseErr ->
                    parseErrorBody(response.code, raw, parseErr.message)
                }
            }
        } catch (io: IOException) {
            ApiOutcome.Failure(
                message = "Network error: ${io.localizedMessage ?: "Unable to reach $base"}",
                code = "NETWORK_ERROR",
            )
        }
    }

    private fun parseErrorBody(status: Int, raw: String, fallback: String? = null): ApiOutcome.Failure {
        val obj = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull()
        val nestedError = runCatching { obj?.get("error")?.jsonObject }.getOrNull()
        val message = nestedError?.get("message")?.jsonPrimitive?.contentOrNull
            ?: obj?.get("message")?.jsonPrimitive?.contentOrNull
            ?: obj?.get("error")?.jsonPrimitive?.contentOrNull
            ?: fallback
            ?: "HTTP $status"
        val code = nestedError?.get("code")?.jsonPrimitive?.contentOrNull
            ?: obj?.get("error")?.jsonPrimitive?.contentOrNull
        return ApiOutcome.Failure(message = message, code = code, httpStatus = status)
    }
}
