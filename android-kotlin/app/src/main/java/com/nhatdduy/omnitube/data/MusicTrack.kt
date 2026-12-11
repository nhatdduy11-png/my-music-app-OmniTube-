package com.nhatdduy.omnitube.data

data class MusicTrack(
    val id: String,
    val title: String,
    val artist: String,
    val artworkUrl: String,
    val durationSeconds: Int,
)

fun formatTrackDuration(seconds: Int): String {
    val safeSeconds = seconds.coerceAtLeast(0)
    val minutes = safeSeconds / 60
    val remainingSeconds = safeSeconds % 60
    return if (minutes >= 60) {
        "%d:%02d:%02d".format(minutes / 60, minutes % 60, remainingSeconds)
    } else {
        "%d:%02d".format(minutes, remainingSeconds)
    }
}
