package com.nhatdduy.omnitube.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.Locale
import java.util.concurrent.TimeUnit

data class LyricsResult(
    val syncedLyrics: String,
    val plainLyrics: String,
    val provider: String = "LRCLIB",
)

class LyricsRepository(context: Context) {
    private val preferences = context.getSharedPreferences("omni_music_preferences", Context.MODE_PRIVATE)
    private val client = OkHttpClient.Builder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(8, TimeUnit.SECONDS)
        .callTimeout(12, TimeUnit.SECONDS)
        .build()

    suspend fun find(track: MusicTrack): LyricsResult? = withContext(Dispatchers.IO) {
        val cacheKey = listOf(
            normalizeLyricsTitle(track.title).lowercase(Locale.ROOT),
            normalizeLyricsTitle(track.artist).lowercase(Locale.ROOT),
            track.durationSeconds.toString(),
        ).joinToString("|")
        readCache(cacheKey)?.let { return@withContext it }

        val title = normalizeLyricsTitle(track.title)
        val artist = normalizeLyricsTitle(track.artist)
        val query = URLEncoder.encode(lyricsSearchQuery(title, artist), StandardCharsets.UTF_8.name())
        val request = Request.Builder()
            .url("https://lrclib.net/api/search?q=$query")
            .header("Accept", "application/json")
            .header("User-Agent", "OmniMusic/1.0 (Android)")
            .get()
            .build()

        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) {
                throw IOException("LRCLIB returned HTTP ${response.code}.")
            }
            val rows = response.body?.string()?.let(::JSONArray) ?: JSONArray()
            val expectedTitle = normalizeLyricsTitle(title).lowercase(Locale.ROOT)
            val expectedArtist = normalizeLyricsTitle(artist).lowercase(Locale.ROOT)
            val candidates = (0 until rows.length()).mapNotNull { index ->
                val row = rows.optJSONObject(index) ?: return@mapNotNull null
                val candidateTitle = normalizeLyricsTitle(row.optString("trackName")).lowercase(Locale.ROOT)
                val candidateArtist = normalizeLyricsTitle(row.optString("artistName")).lowercase(Locale.ROOT)
                val titleScore = matchScore(expectedTitle, candidateTitle)
                val artistScore = matchScore(expectedArtist, candidateArtist)
                val duration = row.optDouble("duration", 0.0)
                val durationScore = if (
                    track.durationSeconds > 0 &&
                    duration.isFinite() &&
                    duration > 0 &&
                    kotlin.math.abs(duration - track.durationSeconds) <= 3
                ) 1 else 0
                val result = LyricsResult(
                    syncedLyrics = row.optString("syncedLyrics"),
                    plainLyrics = row.optString("plainLyrics"),
                )
                if (
                    titleScore < 2 ||
                    titleScore + artistScore + durationScore < 4 ||
                    result.syncedLyrics.isBlank() && result.plainLyrics.isBlank()
                ) {
                    null
                } else {
                    Candidate(result, titleScore + artistScore + durationScore)
                }
            }
            val result = candidates
                .sortedWith(
                    compareByDescending<Candidate> { it.score }
                        .thenByDescending { it.result.syncedLyrics.isNotBlank() },
                )
                .firstOrNull()
                ?.result
            if (result != null) writeCache(cacheKey, result)
            result
        }
    }

    private fun matchScore(expected: String, actual: String): Int {
        if (expected.isBlank() || actual.isBlank()) return 0
        return when {
            actual == expected -> 4
            actual.contains(expected) || expected.contains(actual) -> 2
            else -> 0
        }
    }

    private fun readCache(key: String): LyricsResult? {
        val raw = preferences.getString(CACHE_KEY, null) ?: return null
        return try {
            val cache = JSONObject(raw)
            val entry = cache.optJSONObject(key) ?: return null
            if (System.currentTimeMillis() - entry.optLong("savedAt") > CACHE_TTL_MILLIS) {
                cache.remove(key)
                preferences.edit().putString(CACHE_KEY, cache.toString()).apply()
                return null
            }
            LyricsResult(
                syncedLyrics = entry.optString("syncedLyrics"),
                plainLyrics = entry.optString("plainLyrics"),
            ).takeIf { it.syncedLyrics.isNotBlank() || it.plainLyrics.isNotBlank() }
        } catch (_: JSONException) {
            preferences.edit().remove(CACHE_KEY).apply()
            null
        }
    }

    private fun writeCache(key: String, result: LyricsResult) {
        try {
            val cache = JSONObject(preferences.getString(CACHE_KEY, "{}").orEmpty())
            cache.put(
                key,
                JSONObject()
                    .put("savedAt", System.currentTimeMillis())
                    .put("syncedLyrics", result.syncedLyrics)
                    .put("plainLyrics", result.plainLyrics),
            )
            if (cache.length() > MAX_CACHE_ENTRIES) {
                val oldest = cache.keys().asSequence()
                    .mapNotNull { cacheKey ->
                        cache.optJSONObject(cacheKey)?.optLong("savedAt")?.let { cacheKey to it }
                    }
                    .sortedBy { it.second }
                    .take(cache.length() - MAX_CACHE_ENTRIES)
                    .map { it.first }
                    .toList()
                oldest.forEach(cache::remove)
            }
            preferences.edit().putString(CACHE_KEY, cache.toString()).apply()
        } catch (_: JSONException) {
            preferences.edit().remove(CACHE_KEY).apply()
        }
    }

    private data class Candidate(
        val result: LyricsResult,
        val score: Int,
    )

    private companion object {
        const val CACHE_KEY = "lrclib_cache"
        const val MAX_CACHE_ENTRIES = 100
        const val CACHE_TTL_MILLIS = 14L * 24 * 60 * 60 * 1_000
    }
}
