package com.nhatdduy.omnitube.data

data class MusicPlaylist(
    val id: String,
    val name: String,
    val tracks: List<MusicTrack>,
    val createdAtMillis: Long,
)

fun normalizePlaylistName(value: String): String {
    val normalized = value.replace(Regex("""\s+"""), " ").trim()
    require(normalized.isNotEmpty()) { "Vui lòng nhập tên danh sách nhạc." }
    require(normalized.length <= MAX_PLAYLIST_NAME_LENGTH) {
        "Tên danh sách tối đa $MAX_PLAYLIST_NAME_LENGTH ký tự."
    }
    return normalized
}

internal const val MAX_PLAYLIST_NAME_LENGTH = 60
