package com.nhatdduy.omnitube.data

import java.util.Locale

data class LyricLine(
    val timeMillis: Long,
    val text: String,
)

fun normalizeLyricsTitle(value: String): String {
    return value
        .replace(Regex("""\[[^\]]*(?:lời|lyrics?|official|mv|4k|hd)[^\]]*]""", RegexOption.IGNORE_CASE), " ")
        .replace(Regex("""\([^)]*(?:official|music video|lyrics?|mv|remix|cover|feat\.?)[^)]*\)""", RegexOption.IGNORE_CASE), " ")
        .replace(Regex("""\b(?:feat(?:uring)?\.?|ft\.?)\s+[^,;|]+""", RegexOption.IGNORE_CASE), " ")
        .replace(Regex("""\b(?:official\s*(?:music\s*)?video|official\s*audio|lyric\s*video|lyrics?|lời)\b""", RegexOption.IGNORE_CASE), " ")
        .replace(Regex("""[^\p{L}\p{N}\s']+"""), " ")
        .replace(Regex("""\s+"""), " ")
        .trim()
}

fun parseSyncedLyrics(value: String): List<LyricLine> {
    val timestampPattern = Regex("""\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?]""")
    return value.lineSequence()
        .flatMap { line ->
            val timestamps = timestampPattern.findAll(line).toList()
            if (timestamps.isEmpty()) return@flatMap emptySequence()
            val text = timestampPattern.replace(line, "").trim()
            if (text.isEmpty()) return@flatMap emptySequence()
            timestamps.asSequence().mapNotNull { match ->
                val minutes = match.groupValues[1].toLongOrNull() ?: return@mapNotNull null
                val seconds = match.groupValues[2].toLongOrNull() ?: return@mapNotNull null
                if (seconds > 59) return@mapNotNull null
                val fraction = match.groupValues[3].padEnd(3, '0').take(3)
                val millis = fraction.toLongOrNull() ?: 0L
                LyricLine((minutes * 60 + seconds) * 1_000 + millis, text)
            }
        }
        .sortedBy(LyricLine::timeMillis)
        .toList()
}

fun activeLyricIndex(lines: List<LyricLine>, positionMillis: Long): Int {
    var low = 0
    var high = lines.lastIndex
    var active = -1
    while (low <= high) {
        val middle = (low + high) ushr 1
        if (lines[middle].timeMillis <= positionMillis) {
            active = middle
            low = middle + 1
        } else {
            high = middle - 1
        }
    }
    return active
}

fun lyricsSearchQuery(title: String, artist: String): String {
    val normalizedTitle = normalizeLyricsTitle(title).lowercase(Locale.ROOT)
    val normalizedArtist = normalizeLyricsTitle(artist).lowercase(Locale.ROOT)
    return listOf(normalizedTitle, normalizedArtist).filter(String::isNotBlank).joinToString(" ")
}
