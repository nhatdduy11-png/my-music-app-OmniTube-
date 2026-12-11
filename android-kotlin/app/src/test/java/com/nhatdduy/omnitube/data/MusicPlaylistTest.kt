package com.nhatdduy.omnitube.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class MusicPlaylistTest {
    @Test
    fun normalizesPlaylistNameWhitespace() {
        assertEquals("Chill & Lo-Fi", normalizePlaylistName("  Chill   &  Lo-Fi  "))
    }

    @Test
    fun rejectsBlankPlaylistNames() {
        assertThrows(IllegalArgumentException::class.java) {
            normalizePlaylistName("   ")
        }
    }

    @Test
    fun rejectsPlaylistNamesLongerThanSixtyCharacters() {
        assertThrows(IllegalArgumentException::class.java) {
            normalizePlaylistName("a".repeat(61))
        }
    }
}
