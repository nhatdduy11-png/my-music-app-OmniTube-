package com.nhatdduy.omnitube.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

class YouTubeMusicRepository {
    private val client = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .callTimeout(15, TimeUnit.SECONDS)
        .build()

    suspend fun search(baseUrl: String, query: String): List<MusicTrack> = withContext(Dispatchers.IO) {
        val cleanQuery = query.trim().take(MAX_QUERY_LENGTH)
        require(cleanQuery.isNotEmpty()) { "Nhập tên bài hát hoặc nghệ sĩ để tìm kiếm." }

        val endpoint = validatedBaseUrl(baseUrl)
            .newBuilder()
            .addPathSegments("api/v1/music/search")
            .addQueryParameter("q", cleanQuery)
            .build()
        val request = Request.Builder()
            .url(endpoint)
            .header("Accept", "application/json")
            .get()
            .build()

        client.newCall(request).execute().use { response ->
            val body = response.body?.string().orEmpty()
            val payload = body.takeIf(String::isNotBlank)?.let(::JSONObject)
            if (!response.isSuccessful) {
                val message = payload?.optString("error")
                    ?.takeIf(String::isNotBlank)
                    ?: "Tìm kiếm YouTube thất bại (HTTP ${response.code})."
                throw IOException(message)
            }

            val items = payload?.optJSONArray("items") ?: return@withContext emptyList()
            buildList {
                for (index in 0 until items.length()) {
                    val item = items.optJSONObject(index) ?: continue
                    val id = item.optString("id")
                    val title = item.optString("title").trim()
                    if (!VIDEO_ID.matches(id) || title.isEmpty()) continue
                    add(
                        MusicTrack(
                            id = id,
                            title = title,
                            artist = item.optString("author").ifBlank { "YouTube" },
                            artworkUrl = item.optString("cover"),
                            durationSeconds = item.optDouble("duration", 0.0)
                                .takeIf(Double::isFinite)
                                ?.toInt()
                                ?.coerceAtLeast(0)
                                ?: 0,
                        ),
                    )
                }
            }
        }
    }

    companion object {
        private const val MAX_QUERY_LENGTH = 120
        private val VIDEO_ID = Regex("^[A-Za-z0-9_-]{11}$")

        fun normalizeBackendBaseUrl(value: String): String =
            validatedBaseUrl(value).toString().trimEnd('/')

        private fun validatedBaseUrl(value: String) =
            value.trim().trimEnd('/').toHttpUrlOrNull()
                ?.takeIf { it.isHttps && it.username.isEmpty() && it.password.isEmpty() }
                ?: throw IllegalArgumentException("Nhập URL HTTPS hợp lệ cho máy chủ tìm kiếm.")
    }
}
