package com.nhatdduy.omnitube.player

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.nhatdduy.omnitube.data.MusicTrack

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun YouTubeEmbedPlayer(
    track: MusicTrack,
    modifier: Modifier = Modifier,
    onProgress: (positionMillis: Long, durationMillis: Long) -> Unit,
    onPlayingChanged: (Boolean) -> Unit,
    onPlayerViewCreated: (WebView?) -> Unit,
) {
    val progressCallback = rememberUpdatedState(onProgress)
    val playingCallback = rememberUpdatedState(onPlayingChanged)
    val viewCallback = rememberUpdatedState(onPlayerViewCreated)
    var embeddedView by remember { mutableStateOf<WebView?>(null) }
    val bridge = remember {
        PlayerBridge(
            onProgress = { position, duration -> progressCallback.value(position, duration) },
            onPlayingChanged = { playing -> playingCallback.value(playing) },
        )
    }

    AndroidView(
        modifier = modifier,
        factory = { context ->
            WebView(context).apply {
                setBackgroundColor(Color.BLACK)
                overScrollMode = View.OVER_SCROLL_NEVER
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.javaScriptCanOpenWindowsAutomatically = false
                settings.setSupportMultipleWindows(false)
                webChromeClient = WebChromeClient()
                webViewClient = WebViewClient()
                addJavascriptInterface(bridge, "OmniMusicAndroid")
                embeddedView = this
                viewCallback.value(this)
            }
        },
        update = { webView ->
            if (webView.tag != track.id) {
                webView.tag = track.id
                webView.loadDataWithBaseURL(
                    PLAYER_ORIGIN,
                    playerHtml(track.id),
                    "text/html",
                    "UTF-8",
                    null,
                )
            }
        },
    )

    DisposableEffect(Unit) {
        onDispose {
            embeddedView?.let { view ->
                view.evaluateJavascript("window.omniMusicPause && window.omniMusicPause();", null)
                view.stopLoading()
                view.destroy()
            }
            embeddedView = null
            viewCallback.value(null)
        }
    }
}

private class PlayerBridge(
    private val onProgress: (Long, Long) -> Unit,
    private val onPlayingChanged: (Boolean) -> Unit,
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun onTimeUpdate(positionSeconds: Double, durationSeconds: Double) {
        if (!positionSeconds.isFinite() || !durationSeconds.isFinite()) return
        mainHandler.post {
            onProgress(
                (positionSeconds * 1_000).toLong().coerceAtLeast(0),
                (durationSeconds * 1_000).toLong().coerceAtLeast(0),
            )
        }
    }

    @JavascriptInterface
    fun onPlaybackState(state: Int) {
        mainHandler.post { onPlayingChanged(state == STATE_PLAYING) }
    }

    private companion object {
        const val STATE_PLAYING = 1
    }
}

private fun playerHtml(videoId: String): String {
    require(VIDEO_ID.matches(videoId))
    return """
        <!doctype html>
        <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
            <style>
              html, body, #player { width: 100%; height: 100%; margin: 0; background: #000; overflow: hidden; }
            </style>
          </head>
          <body>
            <div id="player"></div>
            <script src="https://www.youtube.com/iframe_api"></script>
            <script>
              var player;
              window.omniMusicPause = function() { if (player) player.pauseVideo(); };
              window.omniMusicPlay = function() { if (player) player.playVideo(); };
              function onYouTubeIframeAPIReady() {
                player = new YT.Player('player', {
                  width: '100%',
                  height: '100%',
                  videoId: '$videoId',
                  playerVars: {
                    autoplay: 1,
                    controls: 1,
                    playsinline: 1,
                    rel: 0,
                    origin: '$PLAYER_ORIGIN'
                  },
                  events: {
                    onReady: function() {
                      setInterval(function() {
                        if (player && player.getCurrentTime) {
                          window.OmniMusicAndroid.onTimeUpdate(
                            player.getCurrentTime(),
                            player.getDuration()
                          );
                        }
                      }, 500);
                    },
                    onStateChange: function(event) {
                      window.OmniMusicAndroid.onPlaybackState(event.data);
                    }
                  }
                });
              }
            </script>
          </body>
        </html>
    """.trimIndent()
}

private const val PLAYER_ORIGIN = "https://www.youtube-nocookie.com"
private val VIDEO_ID = Regex("^[A-Za-z0-9_-]{11}$")
