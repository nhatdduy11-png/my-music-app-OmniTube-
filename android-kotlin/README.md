# Omni Music Android (Kotlin)

This is the native Kotlin/Jetpack Compose Android app. The existing web app remains unchanged at the repository root. Omni Music supports YouTube search through a configured HTTPS server, embedded video playback, LRCLIB lyrics, and local favorites, listening history, and playlists.

## Build a debug APK

From this directory, run:

```bash
./gradlew testDebugUnitTest assembleDebug
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

## Download the CI APK

Pushes to the `kotlin` branch run the **Build Omni Music APK** GitHub Actions workflow. Open the successful workflow run and download the `Omni-Music-debug-APK` artifact from its **Artifacts** section.

## Configure YouTube search

The Android app does not contain a YouTube API key. Set `YOUTUBE_API_KEY` in the environment of the server running this repository, then set that server's HTTPS base URL in Omni Music **Settings**. The server exposes `GET /api/v1/music/search?q=...` and keeps the key server-side.

Restrict the key to the YouTube Data API v3. If the server has a stable egress IP, restrict the key to that IP as well. Android package/signing-certificate restrictions are for client-side keys; they do not apply to a server-side key.
