package com.nhatdduy.omnitube.ui

import android.webkit.WebView
import androidx.compose.foundation.background
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LibraryMusic
import androidx.compose.material.icons.filled.Lyrics
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PlaylistAdd
import androidx.compose.material.icons.filled.QueueMusic
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import coil.compose.AsyncImage
import com.nhatdduy.omnitube.data.LyricsRepository
import com.nhatdduy.omnitube.data.LyricsResult
import com.nhatdduy.omnitube.data.MusicPreferences
import com.nhatdduy.omnitube.data.MusicPlaylist
import com.nhatdduy.omnitube.data.MusicTrack
import com.nhatdduy.omnitube.data.YouTubeMusicRepository
import com.nhatdduy.omnitube.data.activeLyricIndex
import com.nhatdduy.omnitube.data.formatTrackDuration
import com.nhatdduy.omnitube.data.parseSyncedLyrics
import com.nhatdduy.omnitube.player.YouTubeEmbedPlayer
import kotlinx.coroutines.launch
import org.json.JSONException
import java.io.IOException

private enum class MusicDestination(val label: String) {
    HOME("Trang chủ"),
    SEARCH("Tìm kiếm"),
    LIBRARY("Thư viện"),
    LYRICS("Lời bài hát"),
}

private enum class LibraryFilter(val label: String) {
    LIKED("Đã thích"),
    RECENT("Gần đây"),
    PLAYLISTS("Danh sách"),
}

private data class MusicMood(
    val name: String,
    val query: String,
)

private val musicMoods = listOf(
    MusicMood("V-Pop", "nhạc trẻ V-Pop mới nhất"),
    MusicMood("Chill", "nhạc chill lofi acoustic"),
    MusicMood("Ballad", "nhạc ballad Việt Nam"),
    MusicMood("K-Pop", "K-Pop official music video"),
    MusicMood("EDM", "nhạc EDM remix"),
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OmniMusicApp(
    onPlayerViewCreated: (WebView?) -> Unit,
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val preferences = remember(context) { MusicPreferences(context) }
    val youtubeRepository = remember { YouTubeMusicRepository() }
    val lyricsRepository = remember(context) { LyricsRepository(context) }
    val coroutineScope = rememberCoroutineScope()

    var selectedDestination by rememberSaveable { mutableStateOf(MusicDestination.HOME) }
    var libraryFilter by rememberSaveable { mutableStateOf(LibraryFilter.LIKED) }
    var query by rememberSaveable { mutableStateOf("") }
    var submittedQuery by rememberSaveable { mutableStateOf("") }
    var backendBaseUrl by remember { mutableStateOf(preferences.backendBaseUrl()) }
    var backendUrlDraft by remember { mutableStateOf("") }
    var showSettings by rememberSaveable { mutableStateOf(false) }
    var settingsError by remember { mutableStateOf<String?>(null) }
    var searchResults by remember { mutableStateOf(emptyList<MusicTrack>()) }
    var searchLoading by remember { mutableStateOf(false) }
    var searchError by remember { mutableStateOf<String?>(null) }
    var currentTrack by remember { mutableStateOf<MusicTrack?>(null) }
    var likedTracks by remember { mutableStateOf(preferences.likedTracks()) }
    var recentTracks by remember { mutableStateOf(preferences.recentTracks()) }
    var playlists by remember { mutableStateOf(preferences.playlists()) }
    var activePlaylistId by rememberSaveable { mutableStateOf<String?>(null) }
    var addToPlaylistTrack by remember { mutableStateOf<MusicTrack?>(null) }
    var createPlaylistInitialTrack by remember { mutableStateOf<MusicTrack?>(null) }
    var showCreatePlaylist by rememberSaveable { mutableStateOf(false) }
    var playlistNameDraft by remember { mutableStateOf("") }
    var playlistError by remember { mutableStateOf<String?>(null) }
    var playlistPendingDeletion by remember { mutableStateOf<MusicPlaylist?>(null) }
    var lyricsResult by remember { mutableStateOf<LyricsResult?>(null) }
    var lyricsLoading by remember { mutableStateOf(false) }
    var lyricsError by remember { mutableStateOf<String?>(null) }
    var playbackPositionMillis by remember { mutableLongStateOf(0L) }
    var playbackDurationMillis by remember { mutableLongStateOf(0L) }
    var isPlaying by remember { mutableStateOf(false) }
    var playerWebView by remember { mutableStateOf<WebView?>(null) }

    fun runSearch(rawQuery: String) {
        val cleanQuery = rawQuery.trim()
        if (cleanQuery.isEmpty()) {
            searchError = "Nhập tên bài hát hoặc nghệ sĩ để tìm kiếm."
            return
        }
        if (backendBaseUrl.isBlank()) {
            searchError = "Hãy cấu hình máy chủ tìm kiếm trong Cài đặt."
            backendUrlDraft = backendBaseUrl
            settingsError = null
            showSettings = true
            return
        }

        submittedQuery = cleanQuery
        searchResults = emptyList()
        searchError = null
        searchLoading = true
        coroutineScope.launch {
            try {
                searchResults = youtubeRepository.search(backendBaseUrl, cleanQuery)
            } catch (error: IOException) {
                searchError = error.message ?: "Không thể kết nối đến máy chủ tìm kiếm."
            } catch (error: IllegalArgumentException) {
                searchError = error.message ?: "URL máy chủ tìm kiếm không hợp lệ."
            } finally {
                searchLoading = false
            }
        }
    }

    fun playTrack(track: MusicTrack) {
        currentTrack = track
        recentTracks = preferences.saveRecentTrack(track)
        playbackPositionMillis = 0L
        playbackDurationMillis = track.durationSeconds * 1_000L
        selectedDestination = MusicDestination.LYRICS
    }

    fun toggleLiked(track: MusicTrack) {
        likedTracks = if (likedTracks.any { it.id == track.id }) {
            likedTracks.filterNot { it.id == track.id }
        } else {
            (listOf(track) + likedTracks).take(100)
        }
        preferences.saveLikedTracks(likedTracks)
    }

    fun openCreatePlaylist(initialTrack: MusicTrack? = null) {
        createPlaylistInitialTrack = initialTrack
        playlistNameDraft = ""
        playlistError = null
        addToPlaylistTrack = null
        showCreatePlaylist = true
    }

    fun openAddToPlaylist(track: MusicTrack) {
        playlistError = null
        if (playlists.isEmpty()) {
            openCreatePlaylist(track)
        } else {
            addToPlaylistTrack = track
        }
    }

    fun createPlaylist() {
        try {
            playlists = preferences.createPlaylist(
                playlistNameDraft,
                listOfNotNull(createPlaylistInitialTrack),
            )
            activePlaylistId = playlists.firstOrNull()?.id
            libraryFilter = LibraryFilter.PLAYLISTS
            selectedDestination = MusicDestination.LIBRARY
            showCreatePlaylist = false
            createPlaylistInitialTrack = null
        } catch (error: IllegalArgumentException) {
            playlistError = error.message ?: "Không thể tạo danh sách nhạc."
        }
    }

    fun addTrackToPlaylist(playlistId: String) {
        val track = addToPlaylistTrack ?: return
        try {
            playlists = preferences.addTrackToPlaylist(playlistId, track)
            addToPlaylistTrack = null
            playlistError = null
        } catch (error: IllegalArgumentException) {
            playlistError = error.message ?: "Không thể thêm bài hát vào danh sách."
        }
    }

    fun deletePlaylist(playlistId: String) {
        playlists = preferences.deletePlaylist(playlistId)
        if (activePlaylistId == playlistId) activePlaylistId = null
    }

    fun requestDeletePlaylist(playlistId: String) {
        playlistPendingDeletion = playlists.find { it.id == playlistId }
    }

    LaunchedEffect(currentTrack?.id) {
        val track = currentTrack ?: run {
            lyricsResult = null
            lyricsError = null
            lyricsLoading = false
            return@LaunchedEffect
        }
        lyricsResult = null
        lyricsError = null
        lyricsLoading = true
        try {
            lyricsResult = lyricsRepository.find(track)
        } catch (error: IOException) {
            lyricsError = error.message ?: "Không thể tải lời bài hát."
        } catch (error: JSONException) {
            lyricsError = "LRCLIB trả về dữ liệu không hợp lệ."
        } finally {
            lyricsLoading = false
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Omni Music", fontWeight = FontWeight.Bold)
                        Text(
                            text = "Nghe nhạc cùng video chính thức",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                actions = {
                    IconButton(
                        onClick = {
                            backendUrlDraft = backendBaseUrl
                            settingsError = null
                            showSettings = true
                        },
                    ) {
                        Icon(Icons.Default.Settings, contentDescription = "Cài đặt")
                    }
                },
            )
        },
        bottomBar = {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                shape = RoundedCornerShape(28.dp),
                color = Color(0xE817171A),
                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.13f)),
                shadowElevation = 18.dp,
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(6.dp),
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    MusicDestination.entries.forEach { destination ->
                        val selected = selectedDestination == destination
                        val enabled = destination != MusicDestination.LYRICS || currentTrack != null
                        val foreground = when {
                            !enabled -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f)
                            selected -> Color(0xFF171512)
                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                        }
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .height(56.dp)
                                .clip(RoundedCornerShape(21.dp))
                                .background(if (selected) Color(0xFFE9E2D5) else Color.Transparent)
                                .clickable(enabled = enabled) { selectedDestination = destination }
                                .padding(vertical = 6.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            Icon(
                                imageVector = when (destination) {
                                    MusicDestination.HOME -> Icons.Default.Home
                                    MusicDestination.SEARCH -> Icons.Default.Search
                                    MusicDestination.LIBRARY -> Icons.Default.LibraryMusic
                                    MusicDestination.LYRICS -> Icons.Default.Lyrics
                                },
                                contentDescription = destination.label,
                                modifier = Modifier.size(20.dp),
                                tint = foreground,
                            )
                            Text(
                                destination.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = foreground,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }
        },
    ) { contentPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(contentPadding),
        ) {
            currentTrack?.let { track ->
                YouTubeEmbedPlayer(
                    track = track,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(210.dp)
                        .padding(horizontal = 12.dp)
                        .clip(RoundedCornerShape(20.dp)),
                    onProgress = { position, duration ->
                        playbackPositionMillis = position
                        if (duration > 0) playbackDurationMillis = duration
                    },
                    onPlayingChanged = { isPlaying = it },
                    onPlayerViewCreated = {
                        playerWebView = it
                        onPlayerViewCreated(it)
                    },
                )
                PlayerDetails(
                    track = track,
                    isLiked = likedTracks.any { it.id == track.id },
                    isPlaying = isPlaying,
                    positionMillis = playbackPositionMillis,
                    durationMillis = playbackDurationMillis,
                    onToggleLike = { toggleLiked(track) },
                    onTogglePlayback = {
                        val action = if (isPlaying) "omniMusicPause" else "omniMusicPlay"
                        playerWebView?.evaluateJavascript(
                            "window.$action && window.$action();",
                            null,
                        )
                    },
                    onOpenLyrics = { selectedDestination = MusicDestination.LYRICS },
                )
            }

            when (selectedDestination) {
                MusicDestination.HOME -> HomeScreen(
                    modifier = Modifier.weight(1f),
                    query = query,
                    onQueryChange = { query = it },
                    onSearch = ::runSearch,
                    results = searchResults,
                    loading = searchLoading,
                    error = searchError,
                    recentTracks = recentTracks,
                    likedTracks = likedTracks,
                    onPlay = ::playTrack,
                    onToggleLike = ::toggleLiked,
                    isLiked = { track -> likedTracks.any { it.id == track.id } },
                    backendConfigured = backendBaseUrl.isNotBlank(),
                    onAddToPlaylist = ::openAddToPlaylist,
                )

                MusicDestination.SEARCH -> SearchScreen(
                    modifier = Modifier.weight(1f),
                    query = query,
                    onQueryChange = { query = it },
                    onSearch = ::runSearch,
                    submittedQuery = submittedQuery,
                    results = searchResults,
                    loading = searchLoading,
                    error = searchError,
                    onPlay = ::playTrack,
                    onToggleLike = ::toggleLiked,
                    isLiked = { track -> likedTracks.any { it.id == track.id } },
                    onAddToPlaylist = ::openAddToPlaylist,
                )

                MusicDestination.LIBRARY -> LibraryScreen(
                    modifier = Modifier.weight(1f),
                    filter = libraryFilter,
                    onFilterChange = { libraryFilter = it },
                    tracks = if (libraryFilter == LibraryFilter.LIKED) likedTracks else recentTracks,
                    playlists = playlists,
                    activePlaylist = playlists.find { it.id == activePlaylistId },
                    onOpenPlaylist = { activePlaylistId = it.id },
                    onClosePlaylist = { activePlaylistId = null },
                    onCreatePlaylist = { openCreatePlaylist() },
                    onDeletePlaylist = ::requestDeletePlaylist,
                    onRemoveFromPlaylist = { playlistId, track ->
                        playlists = preferences.removeTrackFromPlaylist(playlistId, track.id)
                    },
                    onPlay = ::playTrack,
                    onToggleLike = ::toggleLiked,
                    isLiked = { track -> likedTracks.any { it.id == track.id } },
                    onAddToPlaylist = ::openAddToPlaylist,
                )

                MusicDestination.LYRICS -> LyricsScreen(
                    modifier = Modifier.weight(1f),
                    track = currentTrack,
                    result = lyricsResult,
                    loading = lyricsLoading,
                    error = lyricsError,
                    positionMillis = playbackPositionMillis,
                )
            }
        }
    }

    if (showSettings) {
        AlertDialog(
            onDismissRequest = { showSettings = false },
            title = { Text("Cài đặt tìm kiếm") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        "Nhập URL HTTPS của máy chủ Omni Music. API key YouTube chỉ được lưu trên máy chủ, không nằm trong ứng dụng.",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    OutlinedTextField(
                        value = backendUrlDraft,
                        onValueChange = {
                            backendUrlDraft = it
                            settingsError = null
                        },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("URL máy chủ") },
                        placeholder = { Text("https://music.example.com") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Uri,
                            imeAction = ImeAction.Done,
                        ),
                        isError = settingsError != null,
                    )
                    settingsError?.let {
                        Text(it, color = MaterialTheme.colorScheme.error)
                    }
                    Text(
                        "Có thể để trống để xóa cấu hình máy chủ.",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        try {
                            val cleanUrl = if (backendUrlDraft.isBlank()) {
                                ""
                            } else {
                                YouTubeMusicRepository.normalizeBackendBaseUrl(backendUrlDraft)
                            }
                            backendBaseUrl = cleanUrl
                            preferences.saveBackendBaseUrl(cleanUrl)
                            showSettings = false
                        } catch (error: IllegalArgumentException) {
                            settingsError = error.message
                                ?: "Nhập URL HTTPS hợp lệ cho máy chủ tìm kiếm."
                        }
                    },
                ) {
                    Text("Lưu")
                }
            },
            dismissButton = {
                TextButton(onClick = { showSettings = false }) {
                    Text("Hủy")
                }
            },
        )
    }

    addToPlaylistTrack?.let { track ->
        AlertDialog(
            onDismissRequest = {
                addToPlaylistTrack = null
                playlistError = null
            },
            title = { Text("Thêm vào danh sách") },
            text = {
                Column {
                    Text(track.title, style = MaterialTheme.typography.bodyMedium)
                    LazyColumn(modifier = Modifier.height(240.dp)) {
                        items(playlists, key = MusicPlaylist::id) { playlist ->
                            TextButton(
                                onClick = { addTrackToPlaylist(playlist.id) },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Icon(Icons.Default.QueueMusic, contentDescription = null)
                                Spacer(Modifier.width(10.dp))
                                Text(
                                    "${playlist.name} (${playlist.tracks.size})",
                                    modifier = Modifier.weight(1f),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                    TextButton(onClick = { openCreatePlaylist(track) }) {
                        Text("Tạo danh sách mới")
                    }
                    playlistError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                }
            },
            confirmButton = {},
            dismissButton = {
                TextButton(onClick = { addToPlaylistTrack = null }) { Text("Đóng") }
            },
        )
    }

    if (showCreatePlaylist) {
        AlertDialog(
            onDismissRequest = {
                showCreatePlaylist = false
                createPlaylistInitialTrack = null
            },
            title = { Text("Tạo danh sách nhạc") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = playlistNameDraft,
                        onValueChange = {
                            playlistNameDraft = it.take(60)
                            playlistError = null
                        },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Tên danh sách") },
                        singleLine = true,
                        isError = playlistError != null,
                    )
                    createPlaylistInitialTrack?.let {
                        Text(
                            "Bài “${it.title}” sẽ được thêm vào danh sách.",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                    playlistError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                }
            },
            confirmButton = {
                TextButton(onClick = ::createPlaylist) { Text("Tạo") }
            },
            dismissButton = {
                TextButton(onClick = {
                    showCreatePlaylist = false
                    createPlaylistInitialTrack = null
                }) { Text("Hủy") }
            },
        )
    }

    playlistPendingDeletion?.let { playlist ->
        AlertDialog(
            onDismissRequest = { playlistPendingDeletion = null },
            title = { Text("Xóa danh sách nhạc?") },
            text = { Text("“${playlist.name}” và các bài hát trong danh sách sẽ bị xóa khỏi thiết bị.") },
            confirmButton = {
                TextButton(onClick = {
                    deletePlaylist(playlist.id)
                    playlistPendingDeletion = null
                }) { Text("Xóa") }
            },
            dismissButton = {
                TextButton(onClick = { playlistPendingDeletion = null }) { Text("Hủy") }
            },
        )
    }
}

@Composable
private fun HomeScreen(
    modifier: Modifier,
    query: String,
    onQueryChange: (String) -> Unit,
    onSearch: (String) -> Unit,
    results: List<MusicTrack>,
    loading: Boolean,
    error: String?,
    recentTracks: List<MusicTrack>,
    likedTracks: List<MusicTrack>,
    onPlay: (MusicTrack) -> Unit,
    onToggleLike: (MusicTrack) -> Unit,
    isLiked: (MusicTrack) -> Boolean,
    backendConfigured: Boolean,
    onAddToPlaylist: (MusicTrack) -> Unit,
) {
    val featuredTrack = recentTracks.firstOrNull() ?: likedTracks.firstOrNull()
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(
                    "ÂM NHẠC DÀNH CHO BẠN",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold,
                )
                Text("Khám phá âm nhạc", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                Text(
                    "Tìm giai điệu tiếp theo của bạn.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        item {
            MusicSearchField(query, onQueryChange) { onSearch(query) }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Chọn tâm trạng", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    items(musicMoods, key = MusicMood::name) { mood ->
                        androidx.compose.material3.Surface(
                            modifier = Modifier.clickable { onSearch(mood.query) },
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.78f),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f),
                            ),
                        ) {
                            Text(
                                mood.name,
                                modifier = Modifier.padding(horizontal = 15.dp, vertical = 9.dp),
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }
            }
        }
        if (results.isEmpty() && featuredTrack != null) {
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(238.dp)
                        .clip(RoundedCornerShape(28.dp))
                        .background(
                            Brush.linearGradient(
                                listOf(Color(0xFF3A3835), Color(0xFF17181D), Color(0xFF22232A)),
                            ),
                        ),
                ) {
                    AsyncImage(
                        model = featuredTrack.artworkUrl,
                        contentDescription = "Ảnh bìa ${featuredTrack.title}",
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Crop,
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(
                                Brush.verticalGradient(
                                    0f to Color.Transparent,
                                    0.32f to Color(0x2209090B),
                                    1f to Color(0xF209090B),
                                ),
                            ),
                    )
                    Column(
                        modifier = Modifier
                            .align(Alignment.BottomStart)
                            .fillMaxWidth()
                            .padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Text(
                            "NGHE TIẾP",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color(0xFFE9E2D5),
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            featuredTrack.title,
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            featuredTrack.artist,
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color.White.copy(alpha = 0.76f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Button(
                            onClick = { onPlay(featuredTrack) },
                            modifier = Modifier.padding(top = 7.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFFE9E2D5),
                                contentColor = Color(0xFF171512),
                            ),
                        ) {
                            Icon(Icons.Default.PlayArrow, contentDescription = null)
                            Spacer(Modifier.width(5.dp))
                            Text("Phát ngay", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
        if (loading) {
            item { LoadingRow() }
        }
        error?.let { message ->
            item { InlineMessage(message, isError = true) }
        }
        if (results.isNotEmpty()) {
            item {
                SectionHeading(if (query.isBlank()) "Gợi ý dành cho bạn" else "Kết quả tìm kiếm")
            }
            items(results, key = MusicTrack::id) { track ->
                TrackRow(track, isLiked(track), onPlay, onToggleLike, onAddToPlaylist)
            }
        } else if (!loading) {
            if (!backendConfigured) {
                item {
                    InlineMessage("Mở Cài đặt để kết nối máy chủ tìm kiếm YouTube.")
                }
            }
            if (recentTracks.isNotEmpty()) {
                item {
                    SectionHeading("Nghe gần đây")
                }
                items(recentTracks.take(8), key = { "recent-${it.id}" }) { track ->
                    TrackRow(track, isLiked(track), onPlay, onToggleLike, onAddToPlaylist)
                }
            } else if (likedTracks.isEmpty()) {
                item {
                    WelcomeCard()
                }
            }
        }
    }
}

@Composable
private fun SectionHeading(title: String) {
    Text(
        title,
        style = MaterialTheme.typography.titleLarge,
        fontWeight = FontWeight.Bold,
        color = MaterialTheme.colorScheme.onBackground,
    )
}

@Composable
private fun SearchScreen(
    modifier: Modifier,
    query: String,
    onQueryChange: (String) -> Unit,
    onSearch: (String) -> Unit,
    submittedQuery: String,
    results: List<MusicTrack>,
    loading: Boolean,
    error: String?,
    onPlay: (MusicTrack) -> Unit,
    onToggleLike: (MusicTrack) -> Unit,
    isLiked: (MusicTrack) -> Boolean,
    onAddToPlaylist: (MusicTrack) -> Unit,
) {
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Text("Tìm bài hát", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        }
        item { MusicSearchField(query, onQueryChange) { onSearch(query) } }
        if (submittedQuery.isNotBlank()) {
            item {
                Text(
                    "YouTube Music · “$submittedQuery”",
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        if (loading) item { LoadingRow() }
        error?.let { message -> item { InlineMessage(message, isError = true) } }
        if (!loading && error == null && submittedQuery.isNotBlank() && results.isEmpty()) {
            item { InlineMessage("Không tìm thấy bài hát phù hợp.") }
        }
        items(results, key = MusicTrack::id) { track ->
            TrackRow(track, isLiked(track), onPlay, onToggleLike, onAddToPlaylist)
        }
    }
}

@Composable
private fun LibraryScreen(
    modifier: Modifier,
    filter: LibraryFilter,
    onFilterChange: (LibraryFilter) -> Unit,
    tracks: List<MusicTrack>,
    playlists: List<MusicPlaylist>,
    activePlaylist: MusicPlaylist?,
    onOpenPlaylist: (MusicPlaylist) -> Unit,
    onClosePlaylist: () -> Unit,
    onCreatePlaylist: () -> Unit,
    onDeletePlaylist: (String) -> Unit,
    onRemoveFromPlaylist: (String, MusicTrack) -> Unit,
    onPlay: (MusicTrack) -> Unit,
    onToggleLike: (MusicTrack) -> Unit,
    isLiked: (MusicTrack) -> Boolean,
    onAddToPlaylist: (MusicTrack) -> Unit,
) {
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (filter == LibraryFilter.PLAYLISTS && activePlaylist != null) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = onClosePlaylist) {
                            Icon(Icons.Default.ArrowBack, contentDescription = "Quay lại thư viện")
                        }
                        Text(activePlaylist.name, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.weight(1f))
                        IconButton(onClick = { onDeletePlaylist(activePlaylist.id) }) {
                            Icon(Icons.Default.Delete, contentDescription = "Xóa danh sách")
                        }
                    }
                    Text(
                        "${activePlaylist.tracks.size} bài hát",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    Text("Thư viện của bạn", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text(
                        "Bài hát yêu thích, danh sách và lịch sử nghe được lưu trên thiết bị.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LibraryFilter.entries.forEach { option ->
                    FilterChip(
                        selected = option == filter,
                        onClick = { onFilterChange(option) },
                        label = { Text(option.label) },
                    )
                }
            }
        }
        if (filter == LibraryFilter.PLAYLISTS && activePlaylist == null) {
            item {
                Button(onClick = onCreatePlaylist, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.PlaylistAdd, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Tạo danh sách nhạc")
                }
            }
            if (playlists.isEmpty()) {
                item { InlineMessage("Danh sách nhạc cá nhân giúp bạn sắp xếp các bài đã tìm thấy.") }
            }
            items(playlists, key = MusicPlaylist::id) { playlist ->
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenPlaylist(playlist) },
                    shape = RoundedCornerShape(18.dp),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Default.QueueMusic, contentDescription = null, modifier = Modifier.size(30.dp))
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(playlist.name, fontWeight = FontWeight.SemiBold)
                            Text(
                                "${playlist.tracks.size} bài hát",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        IconButton(onClick = { onDeletePlaylist(playlist.id) }) {
                            Icon(Icons.Default.Delete, contentDescription = "Xóa danh sách")
                        }
                    }
                }
            }
        } else if (filter == LibraryFilter.PLAYLISTS && activePlaylist != null) {
            if (activePlaylist.tracks.isEmpty()) {
                item { InlineMessage("Danh sách này chưa có bài hát.") }
            }
            items(activePlaylist.tracks, key = MusicTrack::id) { track ->
                TrackRow(
                    track = track,
                    isLiked = isLiked(track),
                    onPlay = onPlay,
                    onToggleLike = onToggleLike,
                    onAddToPlaylist = onAddToPlaylist,
                    onRemoveFromPlaylist = { onRemoveFromPlaylist(activePlaylist.id, track) },
                )
            }
        } else {
            if (tracks.isEmpty()) {
                item {
                    InlineMessage(
                        if (filter == LibraryFilter.LIKED) {
                            "Chưa có bài hát yêu thích. Chạm biểu tượng trái tim để lưu bài hát."
                        } else {
                            "Các bài hát bạn mở sẽ xuất hiện ở đây."
                        },
                    )
                }
            }
            items(tracks, key = MusicTrack::id) { track ->
                TrackRow(track, isLiked(track), onPlay, onToggleLike, onAddToPlaylist)
            }
        }
    }
}

@Composable
private fun LyricsScreen(
    modifier: Modifier,
    track: MusicTrack?,
    result: LyricsResult?,
    loading: Boolean,
    error: String?,
    positionMillis: Long,
) {
    val syncedLines = remember(result?.syncedLyrics) {
        parseSyncedLyrics(result?.syncedLyrics.orEmpty())
    }
    val plainLines = remember(result?.plainLyrics) {
        result?.plainLyrics.orEmpty().lineSequence().map(String::trim).filter(String::isNotEmpty).toList()
    }
    val listState = rememberLazyListState()
    val activeIndex = remember(syncedLines, positionMillis) {
        activeLyricIndex(syncedLines, positionMillis)
    }

    LaunchedEffect(activeIndex) {
        if (activeIndex >= 0) listState.animateScrollToItem((activeIndex - 2).coerceAtLeast(0))
    }

    LazyColumn(
        modifier = modifier,
        state = listState,
        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                color = Color(0xE817171A),
                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.1f)),
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (track != null) {
                        AsyncImage(
                            model = track.artworkUrl,
                            contentDescription = "Ảnh bìa ${track.title}",
                            modifier = Modifier
                                .size(64.dp)
                                .clip(RoundedCornerShape(18.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant),
                            contentScale = ContentScale.Crop,
                        )
                    } else {
                        Box(
                            modifier = Modifier
                                .size(64.dp)
                                .clip(RoundedCornerShape(18.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                Icons.Default.Lyrics,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .padding(start = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Text(
                            "LỜI BÀI HÁT",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            track?.title ?: "Chưa chọn bài hát",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        track?.let {
                            Text(
                                it.artist,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }
        }
        result?.let {
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        if (syncedLines.isNotEmpty()) "LỜI ĐỒNG BỘ" else "LỜI THAM KHẢO",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        "Nguồn: ${it.provider}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        if (track == null) {
            item { InlineMessage("Chọn một bài hát để tìm lời.") }
        } else if (loading) {
            item { LoadingRow("Đang tìm lời trên LRCLIB…") }
        } else if (error != null) {
            item { InlineMessage(error, isError = true) }
        } else if (syncedLines.isNotEmpty()) {
            itemsIndexed(syncedLines, key = { index, line -> "$index-${line.timeMillis}" }) { index, line ->
                Text(
                    text = line.text,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .background(
                            if (index == activeIndex) {
                                Color.White.copy(alpha = 0.08f)
                            } else {
                                Color.Transparent
                            },
                        )
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    style = if (index == activeIndex) {
                        MaterialTheme.typography.titleLarge
                    } else {
                        MaterialTheme.typography.titleMedium
                    },
                    fontWeight = if (index == activeIndex) FontWeight.Bold else FontWeight.Normal,
                    color = if (index == activeIndex) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.62f)
                    },
                )
            }
        } else if (plainLines.isNotEmpty()) {
            items(plainLines) { line ->
                Text(
                    line,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(Color.White.copy(alpha = 0.045f))
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            item { InlineMessage("Chưa có lời") }
        }
    }
}

@Composable
private fun MusicSearchField(
    query: String,
    onQueryChange: (String) -> Unit,
    onSearch: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        OutlinedTextField(
            value = query,
            onValueChange = onQueryChange,
            modifier = Modifier.weight(1f),
            label = { Text("Bài hát hoặc nghệ sĩ") },
            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { onSearch() }),
        )
        Button(onClick = onSearch, contentPadding = PaddingValues(horizontal = 14.dp, vertical = 14.dp)) {
            Icon(Icons.Default.Search, contentDescription = "Tìm")
        }
    }
}

@Composable
private fun TrackRow(
    track: MusicTrack,
    isLiked: Boolean,
    onPlay: (MusicTrack) -> Unit,
    onToggleLike: (MusicTrack) -> Unit,
    onAddToPlaylist: ((MusicTrack) -> Unit)? = null,
    onRemoveFromPlaylist: (() -> Unit)? = null,
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onPlay(track) },
        shape = RoundedCornerShape(18.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            AsyncImage(
                model = track.artworkUrl,
                contentDescription = null,
                modifier = Modifier
                    .size(58.dp)
                    .clip(RoundedCornerShape(13.dp))
                    .background(MaterialTheme.colorScheme.surfaceVariant),
            )
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(track.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    "${track.artist} · ${formatTrackDuration(track.durationSeconds)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            IconButton(onClick = { onToggleLike(track) }) {
                Icon(
                    imageVector = if (isLiked) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                    contentDescription = if (isLiked) "Bỏ yêu thích" else "Yêu thích",
                    tint = if (isLiked) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            onAddToPlaylist?.let { addTrack ->
                IconButton(onClick = { addTrack(track) }) {
                    Icon(Icons.Default.PlaylistAdd, contentDescription = "Thêm vào danh sách")
                }
            }
            onRemoveFromPlaylist?.let { removeTrack ->
                IconButton(onClick = removeTrack) {
                    Icon(Icons.Default.Settings, contentDescription = "Xóa khỏi danh sách")
                }
            }
        }
    }
}

@Composable
private fun PlayerDetails(
    track: MusicTrack,
    isLiked: Boolean,
    isPlaying: Boolean,
    positionMillis: Long,
    durationMillis: Long,
    onToggleLike: () -> Unit,
    onTogglePlayback: () -> Unit,
    onOpenLyrics: () -> Unit,
) {
    val progress = if (durationMillis > 0) {
        (positionMillis.toFloat() / durationMillis).coerceIn(0f, 1f)
    } else {
        0f
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp),
        shape = RoundedCornerShape(24.dp),
        color = Color(0xE817171A),
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.12f)),
        shadowElevation = 12.dp,
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                AsyncImage(
                    model = track.artworkUrl,
                    contentDescription = "Ảnh bìa ${track.title}",
                    modifier = Modifier
                        .size(48.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant),
                    contentScale = ContentScale.Crop,
                )
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .padding(start = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        track.title,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        track.artist,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                IconButton(onClick = onOpenLyrics, modifier = Modifier.size(42.dp)) {
                    Icon(
                        Icons.Default.Lyrics,
                        contentDescription = "Lời bài hát",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(21.dp),
                    )
                }
                IconButton(onClick = onToggleLike, modifier = Modifier.size(42.dp)) {
                    Icon(
                        imageVector = if (isLiked) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        contentDescription = if (isLiked) "Bỏ yêu thích" else "Yêu thích",
                        tint = if (isLiked) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(21.dp),
                    )
                }
                IconButton(onClick = onTogglePlayback, modifier = Modifier.size(42.dp)) {
                    Icon(
                        imageVector = if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                        contentDescription = if (isPlaying) "Tạm dừng" else "Phát",
                        tint = Color(0xFF171512),
                        modifier = Modifier
                            .size(36.dp)
                            .clip(CircleShape)
                            .background(Color(0xFFE9E2D5))
                            .padding(7.dp),
                    )
                }
            }
            LinearProgressIndicator(
                progress = progress,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(3.dp)
                    .clip(CircleShape),
                color = MaterialTheme.colorScheme.primary,
                trackColor = Color.White.copy(alpha = 0.12f),
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    formatTrackDuration((positionMillis / 1_000).toInt()),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    formatTrackDuration((durationMillis / 1_000).toInt()),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun LoadingRow(message: String = "Đang tìm kiếm YouTube…") {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 12.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp)
        Spacer(Modifier.width(12.dp))
        Text(message, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun InlineMessage(message: String, isError: Boolean = false) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
    ) {
        Text(
            message,
            modifier = Modifier.padding(16.dp),
            color = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun WelcomeCard() {
    Card(shape = RoundedCornerShape(24.dp)) {
        Column(
            modifier = Modifier.padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(MaterialTheme.colorScheme.primaryContainer),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Default.LibraryMusic, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            }
            Text("Âm nhạc, video và lời bài hát", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(
                "Tìm một bài hát để bắt đầu. Video luôn hiển thị trong trình phát YouTube chính thức.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
