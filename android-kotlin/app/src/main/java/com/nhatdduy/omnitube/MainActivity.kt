package com.nhatdduy.omnitube

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import com.nhatdduy.omnitube.ui.theme.OmniMusicTheme
import com.nhatdduy.omnitube.ui.OmniMusicApp

class MainActivity : ComponentActivity() {
    private var embeddedPlayer: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            OmniMusicTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    OmniMusicApp(onPlayerViewCreated = { embeddedPlayer = it })
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        embeddedPlayer?.onResume()
    }

    override fun onStop() {
        embeddedPlayer?.evaluateJavascript(
            "window.omniMusicPause && window.omniMusicPause();",
            null,
        )
        embeddedPlayer?.onPause()
        super.onStop()
    }
}
