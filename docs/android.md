# Building the Android APK

The app uses the same Vite production output as the website. The Java host in `android/app/src/main` serves assets from the APK at a private WebView origin, handles Back, and saves user-requested PNGs through MediaStore. It requests no permissions. The app ID is `com.inkandbreath.calligraphy`. This is a separate installation from the legacy AI Studio prototype.

## Development

Install Node 24, JDK 21, Android SDK Platform 36 and Build Tools 35.0.0. If you already use the SDK command-line tools, run `sdkmanager "platforms;android-36" "build-tools;35.0.0"`. Set `ANDROID_HOME` to the SDK root. Set `JAVA_HOME` to the JDK or put its tools on PATH.

From the project root run the following commands.

```sh
npm ci
npm test
npm run apk
```

The build uses aapt2, javac, D8, jar, zipalign and apksigner directly. It verifies the web asset paths, APK signature and alignment and writes a development APK and SHA-256 file to `output/`. The development signing key is local and disposable. Use a separate test device or profile if the release build is already installed since the two signing keys differ.

## Releases

Before each update, change the package version in `package.json` and `package-lock.json`, and increase the Android version code in `scripts/apk.mjs`. Always reuse the original release key for updates. Never publish the keystore or password.

On Windows, run `.\scripts\release-apk.ps1` from PowerShell to rebuild the web app and sign with the existing key. Only for the very first release of a new app, pass `-CreateKey`. The script stores `release.p12` and a Windows user-protected password in `$HOME\.android\ink-and-breath`. The DPAPI file depends on the original Windows profile. Back up both the keystore and its password securely, with the password in a separate password manager, before migrating systems.

On other platforms, provide `INK_KEYSTORE` and `INK_KEY_PASSWORD` through a secure environment for a keystore containing the alias `ink-and-breath`. Use the same password for the private key and the store. Run `npm run apk -- --release`. Only distribute the verified, signed `Ink-Breath-<version>.apk` and its `.sha256` file.

## Device checks

- Launch offline. Confirm the lesson, paper and inkstone appear. Watch a stroke and draw with touch or a pen.
- Choose **Physical** and trace a short line. Lift your finger and check that a dashed path appears without using ink. Hold **Advance** to move at steady pressure. Release for several seconds and check that the brush position and pressure stay fixed. Tap **Press** to move a small step and add pressure. Hold **Lift** until the tip leaves the paper or reaches the end. Replay the stroke in **Brush lab** and check that it skips the wait.
- Trace another line, hold **Press** briefly and choose **Retry**. Check that the same path is ready at the starting pressure. Tap **Cancel** and verify that the unfinished stroke leaves no mark.
- Change languages with ink on the page, then rotate the device. Check the drawing, controls and language stay in place. Restart to check the language preference.
- Change brushes, then open help and the brush lab. Back should dismiss help or return to the desk. Back at the desk should background the app.
- In Free write, draw, apply a seal and export. Open the PNG in Pictures / Ink & Breath. Check that the guide and grid are absent and that saving again creates a new file.
- Verify the downloaded APK against its SHA-256 file before installing an update.
