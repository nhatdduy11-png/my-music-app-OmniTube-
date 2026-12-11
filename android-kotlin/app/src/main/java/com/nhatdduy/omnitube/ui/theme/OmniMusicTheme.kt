package com.nhatdduy.omnitube.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

@Composable
fun OmniMusicTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = Color(0xFFE9E2D5),
            onPrimary = Color(0xFF171512),
            primaryContainer = Color(0xFF564D40),
            onPrimaryContainer = Color(0xFFF3EBDD),
            secondary = Color(0xFFC6BBA8),
            onSecondary = Color(0xFF1E1A15),
            background = Color(0xFF0B0B0E),
            onBackground = Color(0xFFF4F1EA),
            surface = Color(0xFF151519),
            onSurface = Color(0xFFF4F1EA),
            surfaceVariant = Color(0xFF222228),
            onSurfaceVariant = Color(0xFFB4B0A8),
            outline = Color(0xFF514D47),
            outlineVariant = Color(0xFF343238),
        ),
        content = content,
    )
}
