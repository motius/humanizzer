#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
VERSION="${1:-1.1.0}"
OUT_DIR="${2:-$ROOT_DIR/dist}"
mkdir -p "$OUT_DIR"

# 1. Build Debian/Ubuntu .deb package
DEB_ROOT="$(mktemp -d)"
mkdir -p "$DEB_ROOT/DEBIAN" \
  "$DEB_ROOT/usr/lib/humanizzer" \
  "$DEB_ROOT/usr/bin" \
  "$DEB_ROOT/usr/share/applications" \
  "$DEB_ROOT/usr/share/icons/hicolor/512x512/apps" \
  "$DEB_ROOT/usr/share/icons/hicolor/192x192/apps"

cp "$ROOT_DIR/index.html" "$ROOT_DIR/styles.css" "$ROOT_DIR/app.js" \
   "$ROOT_DIR/manifest.webmanifest" "$ROOT_DIR/sw.js" "$ROOT_DIR/package.json" \
   "$ROOT_DIR/README.md" "$DEB_ROOT/usr/lib/humanizzer/"
cp -R "$ROOT_DIR/assets" "$ROOT_DIR/bin" "$ROOT_DIR/engine" "$DEB_ROOT/usr/lib/humanizzer/"

cp "$ROOT_DIR/assets/icon-512.png" "$DEB_ROOT/usr/share/icons/hicolor/512x512/apps/humanizzer.png"
cp "$ROOT_DIR/assets/icon-192.png" "$DEB_ROOT/usr/share/icons/hicolor/192x192/apps/humanizzer.png"

cat > "$DEB_ROOT/usr/bin/humanizzer" <<'EOF'
#!/usr/bin/env sh
exec node /usr/lib/humanizzer/bin/humanizzer.mjs "$@"
EOF
chmod 755 "$DEB_ROOT/usr/bin/humanizzer"

cat > "$DEB_ROOT/usr/share/applications/humanizzer.desktop" <<'EOF'
[Desktop Entry]
Name=Humanizzer
Comment=Clean invisible Unicode and humanize AI-written text locally
Exec=/usr/bin/humanizzer --app
Icon=humanizzer
Terminal=false
Type=Application
Categories=Utility;TextEditor;Office;
StartupNotify=true
EOF

cat > "$DEB_ROOT/DEBIAN/control" <<EOF
Package: humanizzer
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: all
Depends: nodejs (>= 18)
Maintainer: Motius <311002533+motius@users.noreply.github.com>
Homepage: https://github.com/motius/humanizzer
Description: AI Text Humanizer & Universal File Cleaner
 Installable local app based on Wikipedia's Signs of AI Writing guide.
 Cleans invisible Unicode, rewrites AI-sounding prose, and types words
 one by one in under an hour with zero usage limits.
EOF

dpkg-deb --build --root-owner-group "$DEB_ROOT" "$OUT_DIR/humanizzer_${VERSION}_all.deb"
rm -rf "$DEB_ROOT"

# 2. Build portable Linux .tar.gz (for Fedora, Arch, openSUSE, etc.)
TAR_ROOT="$(mktemp -d)"
PKG_DIR="$TAR_ROOT/humanizzer-v${VERSION}-linux"
mkdir -p "$PKG_DIR"

cp "$ROOT_DIR/index.html" "$ROOT_DIR/styles.css" "$ROOT_DIR/app.js" \
   "$ROOT_DIR/manifest.webmanifest" "$ROOT_DIR/sw.js" "$ROOT_DIR/package.json" \
   "$ROOT_DIR/README.md" "$ROOT_DIR/start-humanizzer.sh" "$PKG_DIR/"
cp -R "$ROOT_DIR/assets" "$ROOT_DIR/bin" "$ROOT_DIR/engine" "$PKG_DIR/"
chmod +x "$PKG_DIR/start-humanizzer.sh" "$PKG_DIR/bin/humanizzer.mjs"

cat > "$PKG_DIR/install.sh" <<'EOF'
#!/usr/bin/env sh
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
PREFIX="${HOME}/.local"
APP_DIR="${PREFIX}/share/humanizzer"
BIN_DIR="${PREFIX}/bin"
DESKTOP_DIR="${PREFIX}/share/applications"
ICON_DIR="${PREFIX}/share/icons/hicolor/512x512/apps"

mkdir -p "$APP_DIR" "$BIN_DIR" "$DESKTOP_DIR" "$ICON_DIR"
cp -R "$DIR"/* "$APP_DIR/"
cp "$DIR/assets/icon-512.png" "$ICON_DIR/humanizzer.png"

cat > "$BIN_DIR/humanizzer" <<WRAP
#!/usr/bin/env sh
exec node "$APP_DIR/bin/humanizzer.mjs" "\$@"
WRAP
chmod 755 "$BIN_DIR/humanizzer"

cat > "$DESKTOP_DIR/humanizzer.desktop" <<DESK
[Desktop Entry]
Name=Humanizzer
Comment=Clean invisible Unicode and humanize AI-written text locally
Exec=$BIN_DIR/humanizzer --app
Icon=humanizzer
Terminal=false
Type=Application
Categories=Utility;TextEditor;
DESK

echo "Installed Humanizzer to $APP_DIR and $BIN_DIR/humanizzer"
EOF
chmod +x "$PKG_DIR/install.sh"

tar -czf "$OUT_DIR/Humanizzer-v${VERSION}-linux.tar.gz" -C "$TAR_ROOT" "humanizzer-v${VERSION}-linux"
rm -rf "$TAR_ROOT"

echo "LINUX_PACKAGES_BUILT"
ls -lh "$OUT_DIR"
