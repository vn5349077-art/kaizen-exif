#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$PROJECT_DIR/android"
APP_DIR="$ANDROID_DIR/app/src/main"
BUILD_DIR="$ANDROID_DIR/build/manual"
OUTPUT_DIR="$PROJECT_DIR/dist"
TOOLS_DIR="${EXIF_MOBILE_TOOLS:-$HOME/workspace/tools/exif-mobile}"
JAVA_HOME="${JAVA_HOME:-$TOOLS_DIR/jdk}"
ANDROID_HOME="${ANDROID_HOME:-$TOOLS_DIR/android-sdk}"
BUILD_TOOLS="$ANDROID_HOME/build-tools/35.0.1"
ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
KEYSTORE="${KEYSTORE:-$ANDROID_DIR/signing/debug.keystore}"
KEY_ALIAS="${KEY_ALIAS:-androiddebugkey}"
KEY_PASS="${KEY_PASS:-android}"
VERSION_CODE="${VERSION_CODE:-1}"
VERSION_NAME="${VERSION_NAME:-1.0}"
FINAL_APK="${FINAL_APK:-$OUTPUT_DIR/EXIF-Scrambler.apk}"

export JAVA_HOME ANDROID_HOME
export PATH="$JAVA_HOME/bin:$BUILD_TOOLS:$PATH"

for required in \
  "$JAVA_HOME/bin/java" \
  "$JAVA_HOME/bin/javac" \
  "$JAVA_HOME/bin/keytool" \
  "$BUILD_TOOLS/aapt2" \
  "$BUILD_TOOLS/d8" \
  "$BUILD_TOOLS/zipalign" \
  "$BUILD_TOOLS/apksigner" \
  "$ANDROID_JAR"; do
  if [[ ! -e "$required" ]]; then
    echo "Missing build tool: $required" >&2
    echo "Install JDK 17 and Android SDK build-tools 35.0.1/platform 35, or set EXIF_MOBILE_TOOLS." >&2
    exit 1
  fi
done

rm -rf "$BUILD_DIR"
mkdir -p \
  "$BUILD_DIR/compiled" \
  "$BUILD_DIR/generated" \
  "$BUILD_DIR/classes" \
  "$BUILD_DIR/dex" \
  "$APP_DIR/assets" \
  "$OUTPUT_DIR" \
  "$(dirname "$KEYSTORE")"

cp "$PROJECT_DIR/web/index.html" "$APP_DIR/assets/index.html"

"$BUILD_TOOLS/aapt2" compile \
  --dir "$APP_DIR/res" \
  -o "$BUILD_DIR/compiled/resources.zip"

"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$APP_DIR/AndroidManifest.xml" \
  -A "$APP_DIR/assets" \
  --java "$BUILD_DIR/generated" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  "$BUILD_DIR/compiled/resources.zip"

mapfile -t JAVA_SOURCES < <(
  find "$APP_DIR/java" "$BUILD_DIR/generated" -name '*.java' -type f | sort
)

"$JAVA_HOME/bin/javac" \
  -source 8 \
  -target 8 \
  -classpath "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" \
  "${JAVA_SOURCES[@]}"

mapfile -t CLASS_FILES < <(
  find "$BUILD_DIR/classes" -name '*.class' -type f | sort
)

"$BUILD_TOOLS/d8" \
  --lib "$ANDROID_JAR" \
  --min-api 24 \
  --output "$BUILD_DIR/dex" \
  "${CLASS_FILES[@]}"

(
  cd "$BUILD_DIR/dex"
  zip -q "$BUILD_DIR/unsigned.apk" classes.dex
)

"$BUILD_TOOLS/zipalign" -f -p 4 \
  "$BUILD_DIR/unsigned.apk" \
  "$BUILD_DIR/aligned.apk"

if [[ ! -f "$KEYSTORE" ]]; then
  "$JAVA_HOME/bin/keytool" -genkeypair \
    -keystore "$KEYSTORE" \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Android Debug,O=EXIF Scrambler,C=IN" >/dev/null
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$FINAL_APK" \
  "$BUILD_DIR/aligned.apk"

"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$FINAL_APK"
"$BUILD_TOOLS/aapt2" dump badging "$FINAL_APK" | head -20
ls -lh "$FINAL_APK"
echo "APK ready: $FINAL_APK"
