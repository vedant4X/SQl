package com.quro.sql.data.network

import com.quro.sql.data.local.QuroPreferences
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import java.util.concurrent.ConcurrentHashMap

@Serializable
data class StoredCookie(
    val name: String,
    val value: String,
    val expiresAt: Long,
    val domain: String,
    val path: String,
    val secure: Boolean,
    val httpOnly: Boolean,
    val hostOnly: Boolean,
) {
    fun toOkHttpCookie(): Cookie {
        val builder = Cookie.Builder()
            .name(name)
            .value(value)
            .expiresAt(expiresAt)
            .path(path)
        if (hostOnly) builder.hostOnlyDomain(domain) else builder.domain(domain)
        if (secure) builder.secure()
        if (httpOnly) builder.httpOnly()
        return builder.build()
    }

    companion object {
        fun from(cookie: Cookie): StoredCookie = StoredCookie(
            name = cookie.name,
            value = cookie.value,
            expiresAt = cookie.expiresAt,
            domain = cookie.domain,
            path = cookie.path,
            secure = cookie.secure,
            httpOnly = cookie.httpOnly,
            hostOnly = cookie.hostOnly,
        )
    }
}

interface CookiePersistence {
    fun read(host: String): String?
    fun write(host: String, serialized: String)
}

class PrefsCookiePersistence(private val prefs: QuroPreferences) : CookiePersistence {
    override fun read(host: String): String? = prefs.getCookiesJson(host)
    override fun write(host: String, serialized: String) = prefs.setCookiesJson(host, serialized)
}

class QuroCookieStore(private val persistence: CookiePersistence? = null) : CookieJar {
    private val json = Json { ignoreUnknownKeys = true }
    private val cache = ConcurrentHashMap<String, MutableList<StoredCookie>>()

    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val host = url.host.lowercase()
        val current = loadHostCookies(host).toMutableList()
        val now = System.currentTimeMillis()

        for (incoming in cookies) {
            current.removeAll { it.name == incoming.name && it.path == incoming.path && it.domain == incoming.domain }
            if (incoming.expiresAt > now && incoming.value.isNotEmpty()) {
                current.add(StoredCookie.from(incoming))
            }
        }

        cache[host] = current
        persistence?.write(host, json.encodeToString(current))
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val host = url.host.lowercase()
        val now = System.currentTimeMillis()
        val list = loadHostCookies(host)
        val active = list.filter { it.expiresAt > now }
        if (active.size != list.size) {
            cache[host] = active.toMutableList()
            persistence?.write(host, json.encodeToString(active))
        }
        return active.map { it.toOkHttpCookie() }.filter { it.matches(url) }
    }

    @Synchronized
    fun clearAllForHost(host: String) {
        val key = host.lowercase()
        cache[key] = mutableListOf()
        persistence?.write(key, "[]")
    }

    @Synchronized
    fun hasCookie(host: String, name: String): Boolean {
        val now = System.currentTimeMillis()
        return loadHostCookies(host.lowercase()).any { it.name == name && it.expiresAt > now }
    }

    private fun loadHostCookies(host: String): List<StoredCookie> {
        cache[host]?.let { return it }
        val raw = persistence?.read(host) ?: return emptyList()
        val parsed = runCatching { json.decodeFromString<List<StoredCookie>>(raw) }.getOrDefault(emptyList())
        cache[host] = parsed.toMutableList()
        return parsed
    }
}
