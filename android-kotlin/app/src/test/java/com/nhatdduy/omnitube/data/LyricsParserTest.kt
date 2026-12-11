package com.nhatdduy.omnitube.data

import org.junit.Assert.assertEquals
import org.junit.Test

class LyricsParserTest {
    @Test
    fun normalizeLyricsTitleRemovesVideoTagsAndFeaturingArtist() {
        assertEquals(
            "Em Của Ngày Hôm Qua",
            normalizeLyricsTitle("Em Của Ngày Hôm Qua [LỜI VIỆT] (Official MV) feat. Sơn Tùng"),
        )
    }

    @Test
    fun parseSyncedLyricsConvertsFractionalTimesAndMultipleTimestamps() {
        val lines = parseSyncedLyrics("[00:01.2][00:02.03]Xin chào\n[00:04.500]tạm biệt")

        assertEquals(
            listOf(
                LyricLine(1_200, "Xin chào"),
                LyricLine(2_030, "Xin chào"),
                LyricLine(4_500, "tạm biệt"),
            ),
            lines,
        )
    }

    @Test
    fun activeLyricIndexFindsTheLastLineAtOrBeforePlaybackTime() {
        val lines = listOf(
            LyricLine(1_000, "one"),
            LyricLine(3_000, "two"),
            LyricLine(5_000, "three"),
        )

        assertEquals(-1, activeLyricIndex(lines, 999))
        assertEquals(1, activeLyricIndex(lines, 4_000))
        assertEquals(2, activeLyricIndex(lines, 5_000))
    }
}
