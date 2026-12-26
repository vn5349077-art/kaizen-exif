# Kaizen Exif — Android + iOS

Built fresh from the supplied `EXIF_Scrambler.html` and app logo. Kaizen Exif removes hidden photo metadata on the device. It does not upload photos and does not need internet access; the bundled page makes no network requests (Google Fonts links were removed so it works fully offline).

## What it removes

- GPS/location data
- Camera, lens and serial-number details
- Timestamps
- Author/software tags
- EXIF, XMP and IPTC blocks
- Comments and PNG text chunks
- Embedded thumbnails (including JFIF/JFXX)
- ICC colour profiles in JPEG, PNG and WebP
- Trailing data appended after the image

JPEG, PNG, WebP and GIF files are stripped at byte level when possible, preserving the image data. Other supported images are re-encoded. **Deep scrub** re-encodes the pixels too, which can remove unusual embedded data but may slightly change quality or animation. Photo rotation (EXIF orientation) is baked into the pixels when needed.

Cleaned files receive random scrambled filenames (toggleable). The app re-scans cleaned files before marking them clean. Single download and ZIP-of-all download both work; a demo photo with fake EXIF is included for testing.

## Android APK

Install `EXIF-Scrambler.apk` directly on Android 7.0/API 24 or newer.

- Package: `com.ladu.exifscrambler`
- Version: `1.0` (version code 1)
- Internet permission: none
- Storage permission: none
- Photo access: Android system photo/file picker
- Saved files: `Downloads/EXIF Scrambler`

Android may warn that the APK was installed outside Google Play. This build is signed with a debug key for direct installation, not with a Play Store release key. For Google Play, create a release keystore and build a signed Android App Bundle (`.aab`) instead.

To rebuild after installing JDK 17 plus Android SDK platform 35/build-tools 35.0.1:

```bash
./android/build-apk.sh
```

The script uses `EXIF_MOBILE_TOOLS` if set; otherwise it looks in `~/workspace/tools/exif-mobile`. It also respects `JAVA_HOME` and `ANDROID_HOME`.

## iOS app

The `ios` folder contains a complete SwiftUI/WKWebView Xcode project.

1. Copy/unzip the iOS project on a Mac.
2. Open `ios/EXIFScrambler.xcodeproj` in Xcode.
3. Select the **EXIFScrambler** target.
4. In **Signing & Capabilities**, choose your Apple ID/team.
5. If Xcode says the bundle identifier is unavailable, change `com.ladu.exifscrambler` to a unique identifier you control.
6. Connect an iPhone/iPad or choose a simulator, then press **Run**.

Minimum iOS version: 16.0.

An installable `.ipa` cannot be produced on this Linux machine. Apple requires Xcode on macOS and code signing with an Apple developer identity/provisioning profile. A free Apple ID can usually install a development build on your own device from Xcode; TestFlight/App Store distribution requires the paid Apple Developer Program.

On iOS, **Download clean copy** opens the system share sheet, where the user can save to Files/Photos or share the cleaned copy.

## Project layout

```text
web/index.html       Shared on-device cleaning engine and UI
branding/            App logo artwork (metadata-stripped re-encodes)
android/             Native Android WebView wrapper + APK build script
ios/                 Native SwiftUI/WKWebView Xcode project
dist/                Built Android APK
```

The Android and iOS wrappers load the same bundled `index.html`; no server is involved.
