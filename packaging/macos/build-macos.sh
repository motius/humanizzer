#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
VERSION="${1:-1.1.0}"
OUT_DIR="${2:-$ROOT_DIR/dist}"
mkdir -p "$OUT_DIR"

WORK_DIR="$(mktemp -d)"
APP_BUNDLE="$WORK_DIR/Humanizzer.app"
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources/app"

# Copy app payload
cp "$ROOT_DIR/index.html" "$ROOT_DIR/styles.css" "$ROOT_DIR/app.js" \
   "$ROOT_DIR/manifest.webmanifest" "$ROOT_DIR/sw.js" "$ROOT_DIR/package.json" \
   "$ROOT_DIR/README.md" "$APP_BUNDLE/Contents/Resources/app/"
cp -R "$ROOT_DIR/assets" "$ROOT_DIR/bin" "$ROOT_DIR/engine" "$APP_BUNDLE/Contents/Resources/app/"

# Generate macOS .icns from assets/icon-512.png
ICONSET="$WORK_DIR/Humanizzer.iconset"
mkdir -p "$ICONSET"
SRC_PNG="$ROOT_DIR/assets/icon-512.png"
sips -z 16 16     "$SRC_PNG" --out "$ICONSET/icon_16x16.png"      >/dev/null
sips -z 32 32     "$SRC_PNG" --out "$ICONSET/icon_16x16@2x.png"   >/dev/null
sips -z 32 32     "$SRC_PNG" --out "$ICONSET/icon_32x32.png"      >/dev/null
sips -z 64 64     "$SRC_PNG" --out "$ICONSET/icon_32x32@2x.png"   >/dev/null
sips -z 128 128   "$SRC_PNG" --out "$ICONSET/icon_128x128.png"    >/dev/null
sips -z 256 256   "$SRC_PNG" --out "$ICONSET/icon_128x128@2x.png" >/dev/null
sips -z 256 256   "$SRC_PNG" --out "$ICONSET/icon_256x256.png"    >/dev/null
sips -z 512 512   "$SRC_PNG" --out "$ICONSET/icon_256x256@2x.png" >/dev/null
sips -z 512 512   "$SRC_PNG" --out "$ICONSET/icon_512x512.png"    >/dev/null
cp "$SRC_PNG" "$ICONSET/icon_512x512@2x.png"
iconutil -c icns "$ICONSET" -o "$APP_BUNDLE/Contents/Resources/Humanizzer.icns"

cat > "$APP_BUNDLE/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Humanizzer</string>
  <key>CFBundleDisplayName</key>
  <string>Humanizzer</string>
  <key>CFBundleIdentifier</key>
  <string>com.motius.humanizzer</string>
  <key>CFBundleVersion</key>
  <string>${VERSION}</string>
  <key>CFBundleShortVersionString</key>
  <string>${VERSION}</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>Humanizzer</string>
  <key>CFBundleIconFile</key>
  <string>Humanizzer</string>
  <key>LSMinimumSystemVersion</key>
  <string>11.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
EOF

cat > "$APP_BUNDLE/Contents/MacOS/Humanizzer" <<'EOF'
#!/usr/bin/env bash
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
RES_DIR="$(cd "$(dirname "$0")/../Resources/app" && pwd)"

if command -v node >/dev/null 2>&1; then
  # Reuse an already-running local Humanizzer server if port 8321 is live
  if curl -s -o /dev/null http://127.0.0.1:8321/ 2>/dev/null; then
    open "http://127.0.0.1:8321/"
    exit 0
  fi
  nohup node "$RES_DIR/bin/humanizzer.mjs" --app >/tmp/humanizzer.log 2>&1 &
  exit 0
fi

# Fallback if Node.js is not installed: start Python static server
if command -v python3 >/dev/null 2>&1; then
  nohup python3 -m http.server 8321 --bind 127.0.0.1 --directory "$RES_DIR" >/tmp/humanizzer.log 2>&1 &
  sleep 0.6
  open "http://127.0.0.1:8321/"
  exit 0
fi

osascript -e 'display dialog "Humanizzer requires Node.js or Python 3 to start its local server." buttons {"OK"} default button 1'
EOF
chmod +x "$APP_BUNDLE/Contents/MacOS/Humanizzer"

# Build .dmg with Applications drag link
DMG_STAGE="$WORK_DIR/dmg"
mkdir -p "$DMG_STAGE"
cp -R "$APP_BUNDLE" "$DMG_STAGE/"
ln -s /Applications "$DMG_STAGE/Applications"

hdiutil create -volname "Humanizzer" -srcfolder "$DMG_STAGE" -ov -format UDZO "$OUT_DIR/Humanizzer-v${VERSION}-macos.dmg"
tar -czf "$OUT_DIR/Humanizzer-v${VERSION}-macos.tar.gz" -C "$WORK_DIR" "Humanizzer.app"
rm -rf "$WORK_DIR"

echo "MACOS_PACKAGES_BUILT"
ls -lh "$OUT_DIR"
