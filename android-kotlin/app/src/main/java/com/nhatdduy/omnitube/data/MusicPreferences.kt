package com.nhatdduy.omnitube.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.util.UUID

class MusicPreferences(context: Context) {
    private val preferences = context.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE)

    fun backendBaseUrl(): String = preferences.getString(KEY_BACKEND_URL, "").orEmpty()

    fun saveBackendBaseUrl(url: String) {
        preferences.edit().putString(KEY_BACKEND_URL, url.trim().trimEnd('/')).apply()
    }

    fun likedTracks(): List<MusicTrack> = readTracks(KEY_LIKED_TRACKS)

    fun recentTracks(): List<MusicTrack> = readTracks(KEY_RECENT_TRACKS)

    fun playlists(): List<MusicPlaylist> = readPlaylists()

    fun saveLikedTracks(tracks: List<MusicTrack>) {
        writeTracks(KEY_LIKED_TRACKS, tracks.take(MAX_SAVED_TRACKS))
    }

    fun saveRecentTrack(track: MusicTrack): List<MusicTrack> {
        val updated = (listOf(track) + recentTracks().filterNot { it.id == track.id })
            .take(MAX_SAVED_TRACKS)
        writeTracks(KEY_RECENT_TRACKS, updated)
        return updated
    }

    fun createPlaylist(name: String, initialTracks: List<MusicTrack> = emptyList()): List<MusicPlaylist> {
        val cleanName = normalizePlaylistName(name)
        val existing = playlists()
        require(existing.size < MAX_PLAYLISTS) { "Đã đạt giới hạn $MAX_PLAYLISTS danh sách." }
        require(existing.none { it.name.equals(cleanName, ignoreCase = true) }) {
            "Tên danh sách này đã được sử dụng."
        }
        val now = System.currentTimeMillis()
        val created = MusicPlaylist(
            id = UUID.randomUUID().toString(),
            name = cleanName,
            tracks = initialTracks.distinctBy(MusicTrack::id).take(MAX_TRACKS_PER_PLAYLIST),
            createdAtMillis = now,
        )
        return (listOf(created) + existing).also(::savePlaylists)
    }

    fun addTrackToPlaylist(playlistId: String, track: MusicTrack): List<MusicPlaylist> {
        var found = false
        val updated = playlists().map { playlist ->
            if (playlist.id != playlistId) return@map playlist
            found = true
            if (playlist.tracks.any { it.id == track.id }) return@map playlist
            require(playlist.tracks.size < MAX_TRACKS_PER_PLAYLIST) {
                "Danh sách đã đạt giới hạn $MAX_TRACKS_PER_PLAYLIST bài."
            }
            playlist.copy(tracks = playlist.tracks + track)
        }
        require(found) { "Không tìm thấy danh sách nhạc." }
        return updated.also(::savePlaylists)
    }

    fun removeTrackFromPlaylist(playlistId: String, trackId: String): List<MusicPlaylist> {
        val updated = playlists().map { playlist ->
            if (playlist.id == playlistId) {
                playlist.copy(tracks = playlist.tracks.filterNot { it.id == trackId })
            } else {
                playlist
            }
        }
        savePlaylists(updated)
        return updated
    }

    fun deletePlaylist(playlistId: String): List<MusicPlaylist> {
        val updated = playlists().filterNot { it.id == playlistId }
        savePlaylists(updated)
        return updated
    }

    private fun savePlaylists(playlists: List<MusicPlaylist>) {
        val array = JSONArray()
        playlists.take(MAX_PLAYLISTS).forEach { playlist ->
            val tracks = JSONArray()
            playlist.tracks.take(MAX_TRACKS_PER_PLAYLIST).forEach { track ->
                tracks.put(trackToJson(track))
            }
            array.put(
                JSONObject()
                    .put("id", playlist.id)
                    .put("name", playlist.name)
                    .put("createdAtMillis", playlist.createdAtMillis)
                    .put("tracks", tracks),
            )
        }
        preferences.edit().putString(KEY_PLAYLISTS, array.toString()).apply()
    }

    private fun readPlaylists(): List<MusicPlaylist> {
        val raw = preferences.getString(KEY_PLAYLISTS, null) ?: return emptyList()
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { index ->
                val item = array.optJSONObject(index) ?: return@mapNotNull null
                val id = item.optString("id")
                val name = item.optString("name").trim().take(MAX_PLAYLIST_NAME_LENGTH)
                if (id.isBlank() || name.isBlank()) return@mapNotNull null
                val tracks = item.optJSONArray("tracks") ?: JSONArray()
                MusicPlaylist(
                    id = id,
                    name = name,
                    tracks = (0 until tracks.length()).mapNotNull { trackIndex ->
                        parseTrack(tracks.optJSONObject(trackIndex))
                    }.distinctBy(MusicTrack::id).take(MAX_TRACKS_PER_PLAYLIST),
                    createdAtMillis = item.optLong("createdAtMillis"),
                )
            }.take(MAX_PLAYLISTS)
        } catch (_: JSONException) {
            preferences.edit().remove(KEY_PLAYLISTS).apply()
            emptyList()
        }
    }

    private fun readTracks(key: String): List<MusicTrack> {
        val raw = preferences.getString(key, null) ?: return emptyList()
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { index ->
                parseTrack(array.optJSONObject(index))
            }
        } catch (_: JSONException) {
            preferences.edit().remove(key).apply()
            emptyList()
        }
    }

    private fun writeTracks(key: String, tracks: List<MusicTrack>) {
        val array = JSONArray()
        tracks.forEach { track ->
            array.put(trackToJson(track))
        }
        preferences.edit().putString(key, array.toString()).apply()
    }

    private fun parseTrack(item: JSONObject?): MusicTrack? {
        item ?: return null
        val id = item.optString("id")
        val title = item.optString("title")
        if (!VIDEO_ID.matches(id) || title.isBlank()) return null
        return MusicTrack(
            id = id,
            title = title,
            artist = item.optString("artist", "YouTube"),
            artworkUrl = item.optString("artworkUrl"),
            durationSeconds = item.optInt("durationSeconds").coerceAtLeast(0),
        )
    }

    private fun trackToJson(track: MusicTrack) = JSONObject()
        .put("id", track.id)
        .put("title", track.title)
        .put("artist", track.artist)
        .put("artworkUrl", track.artworkUrl)
        .put("durationSeconds", track.durationSeconds)

    private companion object {
        const val PREFERENCES_NAME = "omni_music_preferences"
        const val KEY_BACKEND_URL = "backend_base_url"
        const val KEY_LIKED_TRACKS = "liked_tracks"
        const val KEY_RECENT_TRACKS = "recent_tracks"
        const val KEY_PLAYLISTS = "playlists"
        const val MAX_SAVED_TRACKS = 100
        const val MAX_PLAYLISTS = 30
        const val MAX_TRACKS_PER_PLAYLIST = 150
        val VIDEO_ID = Regex("^[A-Za-z0-9_-]{11}$")
    }
}
