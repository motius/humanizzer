#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
VERSION="${1:-1.1.0}"
OUT_DIR="${2:-$ROOT_DIR/dist}"
mkdir -p "$OUT_DIR"

SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
BUILD_TOOLS="$(ls -d "$SDK_ROOT"/build-tools/* 2>/dev/null | sort -V | tail -n1)"
PLATFORM_DIR="$(ls -d "$SDK_ROOT"/platforms/android-* 2>/dev/null | sort -V | tail -n1)"
ANDROID_JAR="$PLATFORM_DIR/android.jar"

if [[ -z "$BUILD_TOOLS" || ! -f "$ANDROID_JAR" ]]; then
  echo "Android SDK build-tools or platform android.jar not found under $SDK_ROOT"
  exit 1
fi

WORK="$(mktemp -d)"
mkdir -p "$WORK/res/drawable" "$WORK/assets/www" "$WORK/obj" "$WORK/gen" "$WORK/dex"

# Copy app resources & web bundle
cp "$ROOT_DIR/assets/icon-512.png" "$WORK/res/drawable/ic_launcher.png"
cp "$ROOT_DIR/index.html" "$ROOT_DIR/styles.css" "$ROOT_DIR/app.js" \
   "$ROOT_DIR/manifest.webmanifest" "$WORK/assets/www/"
cp -R "$ROOT_DIR/assets" "$ROOT_DIR/engine" "$WORK/assets/www/"

# Update manifest version dynamically
sed "s/android:versionName=\"[^\"]*\"/android:versionName=\"${VERSION}\"/" \
  "$ROOT_DIR/packaging/android/AndroidManifest.xml" > "$WORK/AndroidManifest.xml"

# 1. Compile resources & link base APK
"$BUILD_TOOLS/aapt2" compile --dir "$WORK/res" -o "$WORK/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -o "$WORK/unsigned-unaligned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$WORK/AndroidManifest.xml" \
  -A "$WORK/assets" \
  --java "$WORK/gen" \
  "$WORK/res.zip"

# 2. Compile Java source
mkdir -p "$WORK/classes"
javac --release 8 -cp "$ANDROID_JAR" -d "$WORK/classes" \
  "$ROOT_DIR/packaging/android/MainActivity.java" \
  "$WORK/gen/com/motius/humanizzer/R.java"

# 3. Dex classes
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --output "$WORK/dex" $(find "$WORK/classes" -name "*.class")

# 4. Add classes.dex into APK
(cd "$WORK/dex" && zip -q "$WORK/unsigned-unaligned.apk" classes.dex)

# 5. Align & sign APK
"$BUILD_TOOLS/zipalign" -f -p 4 "$WORK/unsigned-unaligned.apk" "$WORK/unsigned-aligned.apk"

KEYSTORE="$WORK/release-key.jks"
keytool -genkeypair -v -keystore "$KEYSTORE" -alias humanizzer \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass humanizzer -keypass humanizzer \
  -dname "CN=Motius, O=Humanizzer, C=KE" >/dev/null 2>&1

FINAL_APK="$OUT_DIR/Humanizzer-v${VERSION}-android.apk"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:humanizzer \
  --key-pass pass:humanizzer \
  --out "$FINAL_APK" \
  "$WORK/unsigned-aligned.apk"

rm -rf "$WORK"
echo "ANDROID_APK_BUILT: $FINAL_APK"
ls -lh "$FINAL_APK"
