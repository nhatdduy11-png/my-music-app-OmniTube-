# Omni Music Android (Kotlin)

This is the native Android app scaffold. The existing web app remains unchanged at the repository root; features will move here incrementally.

## Build a debug APK

From this directory, run:

```bash
./gradlew assembleDebug
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

## Download the CI APK

Pushes to the `kotlin` branch run the **Build Omni Music APK** GitHub Actions workflow. Open the successful workflow run and download the `Omni-Music-debug-APK` artifact from its **Artifacts** section.
