# Kaizen Exif v1.0

Remove hidden photo metadata on your device — GPS location, camera/lens and serial details, timestamps, author/software tags, EXIF, XMP, IPTC, comments, PNG text chunks, embedded thumbnails, ICC colour profiles and trailing data appended after the image.

## Highlights

- 100% on-device and offline: no uploads, no network requests, no Android permissions
- JPEG, PNG, WebP and GIF stripped at byte level (pixels untouched); other images re-encoded clean
- Deep scrub mode re-encodes pixels for maximum removal
- EXIF orientation baked in so cleaned photos don't display sideways
- Random scrambled filenames (toggleable)
- Cleaned files are re-scanned and verified before download
- Single download and ZIP-of-all download
- Built-in demo photo with fake EXIF to try it safely

## Downloads

- `EXIF-Scrambler.apk` — Android 7.0+ (API 24+), direct install, debug-signed. Cleaned photos save to `Downloads/EXIF Scrambler`.
- `EXIF-Scrambler-iOS-Xcode.zip` — iOS 16+ SwiftUI/WKWebView Xcode project. Open in Xcode on a Mac, choose your team in Signing & Capabilities, and Run. No installable .ipa is included (Apple signing required).
- `EXIF-Scrambler-mobile-source.zip` — full source (web core, Android, iOS, tests).
- `SHA256SUMS.txt` — checksums for the files above.

## Notes

- Android may warn that the APK was installed outside Google Play; this build is debug-signed for direct installation, not a Play Store release build.
- All 27 functional tests pass (`node tests/test-functions.js`).
