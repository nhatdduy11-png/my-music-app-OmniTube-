package com.nhatdduy.omnitube.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

class MusicPreferences(context: Context) {
    private val preferences = context.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE)

    fun backendBaseUrl(): String = preferences.getString(KEY_BACKEND_URL, "").orEmpty()

    fun saveBackendBaseUrl(url: String) {
        preferences.edit().putString(KEY_BACKEND_URL, url.trim().trimEnd('/')).apply()
    }

    fun likedTracks(): List<MusicTrack> = readTracks(KEY_LIKED_TRACKS)

    fun recentTracks(): List<MusicTrack> = readTracks(KEY_RECENT_TRACKS)

    fun saveLikedTracks(tracks: List<MusicTrack>) {
        writeTracks(KEY_LIKED_TRACKS, tracks.take(MAX_SAVED_TRACKS))
    }

    fun saveRecentTrack(track: MusicTrack): List<MusicTrack> {
        val updated = (listOf(track) + recentTracks().filterNot { it.id == track.id })
            .take(MAX_SAVED_TRACKS)
        writeTracks(KEY_RECENT_TRACKS, updated)
        return updated
    }

    private fun readTracks(key: String): List<MusicTrack> {
        val raw = preferences.getString(key, null) ?: return emptyList()
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { index ->
                val item = array.optJSONObject(index) ?: return@mapNotNull null
                val id = item.optString("id")
                val title = item.optString("title")
                if (!VIDEO_ID.matches(id) || title.isBlank()) return@mapNotNull null
                MusicTrack(
                    id = id,
                    title = title,
                    artist = item.optString("artist", "YouTube"),
                    artworkUrl = item.optString("artworkUrl"),
                    durationSeconds = item.optInt("durationSeconds").coerceAtLeast(0),
                )
            }
        } catch (_: JSONException) {
            preferences.edit().remove(key).apply()
            emptyList()
        }
    }

    private fun writeTracks(key: String, tracks: List<MusicTrack>) {
        val array = JSONArray()
        tracks.forEach { track ->
            array.put(
                JSONObject()
                    .put("id", track.id)
                    .put("title", track.title)
                    .put("artist", track.artist)
                    .put("artworkUrl", track.artworkUrl)
                    .put("durationSeconds", track.durationSeconds),
            )
        }
        preferences.edit().putString(key, array.toString()).apply()
    }

    private companion object {
        const val PREFERENCES_NAME = "omni_music_preferences"
        const val KEY_BACKEND_URL = "backend_base_url"
        const val KEY_LIKED_TRACKS = "liked_tracks"
        const val KEY_RECENT_TRACKS = "recent_tracks"
        const val MAX_SAVED_TRACKS = 100
        val VIDEO_ID = Regex("^[A-Za-z0-9_-]{11}$")
    }
}
