package com.quro.sql.data.local

import android.content.Context
import android.content.SharedPreferences
import com.quro.sql.BuildConfig
import com.quro.sql.data.model.DraftMergeItem
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.time.Instant

@Serializable
data class LocalDraftEntry(
    val text: String,
    val updatedAt: String,
)

class QuroPreferences(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("quro_android_prefs", Context.MODE_PRIVATE)

    private val json = Json { ignoreUnknownKeys = true }

    fun getBaseUrl(): String {
        val raw = prefs.getString(KEY_BASE_URL, BuildConfig.DEFAULT_BASE_URL) ?: BuildConfig.DEFAULT_BASE_URL
        return normalizeBaseUrl(raw)
    }

    fun setBaseUrl(url: String) {
        prefs.edit().putString(KEY_BASE_URL, normalizeBaseUrl(url)).apply()
    }

    fun getTheme(): String {
        return prefs.getString(KEY_THEME, "dark") ?: "dark"
    }

    fun setTheme(theme: String) {
        val safe = if (theme in setOf("dark", "light", "system")) theme else "dark"
        prefs.edit().putString(KEY_THEME, safe).apply()
    }

    fun getCookiesJson(host: String): String? {
        return prefs.getString("$KEY_COOKIES_PREFIX$host", null)
    }

    fun setCookiesJson(host: String, value: String) {
        prefs.edit().putString("$KEY_COOKIES_PREFIX$host", value).apply()
    }

    fun saveDraft(key: String, text: String) {
        val map = loadDraftMap().toMutableMap()
        map[key] = LocalDraftEntry(text = text, updatedAt = Instant.now().toString())
        prefs.edit().putString(KEY_DRAFTS, json.encodeToString(map)).apply()
    }

    fun readDraft(key: String): LocalDraftEntry? {
        return loadDraftMap()[key]
    }

    fun exportAllDraftsForMerge(): List<DraftMergeItem> {
        return loadDraftMap().entries.map { (key, entry) ->
            DraftMergeItem(key = key, draftText = entry.text, updatedAt = entry.updatedAt)
        }
    }

    fun clearDrafts() {
        prefs.edit().remove(KEY_DRAFTS).apply()
    }

    private fun loadDraftMap(): Map<String, LocalDraftEntry> {
        val raw = prefs.getString(KEY_DRAFTS, null) ?: return emptyMap()
        return runCatching { json.decodeFromString<Map<String, LocalDraftEntry>>(raw) }
            .getOrDefault(emptyMap())
    }

    companion object {
        const val PLAYGROUND_DRAFT_KEY = "__playground__"
        private const val KEY_BASE_URL = "base_url"
        private const val KEY_THEME = "theme"
        private const val KEY_COOKIES_PREFIX = "cookies_"
        private const val KEY_DRAFTS = "local_drafts"

        fun normalizeBaseUrl(raw: String): String {
            val trimmed = raw.trim().trimEnd('/')
            return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                trimmed
            } else {
                BuildConfig.DEFAULT_BASE_URL
            }
        }
    }
}
