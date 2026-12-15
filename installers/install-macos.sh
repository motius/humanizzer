#!/usr/bin/env bash
# Humanizzer - Auto Installer for macOS
# Run with: curl -sL https://raw.githubusercontent.com/motius/humanizzer/main/installers/install-macos.sh | bash
# Or download this file and run: bash install-macos.sh

set -e

echo ""
echo "  ============================================"
echo "   Humanizzer - Auto Installer for macOS"
echo "  ============================================"
echo ""

# Check for Node.js
if ! command -v node &>/dev/null; then
  echo "  [ERROR] Node.js 22+ is required but not found."
  echo "  Install free from: https://nodejs.org/ or via Homebrew: brew install node"
  echo ""
  exit 1
fi

NODE_VER=$(node -v)
echo "  [OK] Found Node.js $NODE_VER"

# Install directory
INSTALL_DIR="$HOME/.local/share/humanizzer"
TARBALL_URL="https://github.com/motius/humanizzer/archive/refs/heads/main.tar.gz"

echo ""
echo "  Installing to: $INSTALL_DIR"
echo "  Downloading Humanizzer..."

mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

# Download and extract
curl -sL "$TARBALL_URL" | tar xz --strip-components=1

echo "  [OK] Extracted to $INSTALL_DIR"

# Install npm global command
echo "  Installing global 'humanizzer' command..."
cd "$INSTALL_DIR"
npm install -g . 2>/dev/null || echo "  [NOTE] Global npm install skipped. Run 'npm install -g .' manually later."

# Create launcher in ~/.local/bin
BIN_DIR="$HOME/.local/bin"
mkdir -p "$BIN_DIR"
cat > "$BIN_DIR/humanizzer" << 'LAUNCHER'
#!/usr/bin/env bash
cd "$HOME/.local/share/humanizzer"
exec node bin/humanizzer.mjs "$@"
LAUNCHER
chmod +x "$BIN_DIR/humanizzer"

echo "  [OK] Launcher created at $BIN_DIR/humanizzer"

# Create .app bundle for Launchpad
APP_DIR="$HOME/Applications/Humanizzer.app"
mkdir -p "$APP_DIR/Contents/MacOS"
mkdir -p "$APP_DIR/Contents/Resources"

cat > "$APP_DIR/Contents/MacOS/Humanizzer" << 'APPLAUNCHER'
#!/usr/bin/env bash
cd "$HOME/.local/share/humanizzer"
exec node bin/humanizzer.mjs --app
APPLAUNCHER
chmod +x "$APP_DIR/Contents/MacOS/Humanizzer"

cat > "$APP_DIR/Contents/Info.plist" << 'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Humanizzer</string>
  <key>CFBundleDisplayName</key><string>Humanizzer</string>
  <key>CFBundleIdentifier</key><string>com.motius.humanizzer</string>
  <key>CFBundleVersion</key><string>1.2.4</string>
  <key>CFBundleExecutable</key><string>Humanizzer</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>10.14</string>
</dict>
</plist>
PLIST

# Copy icon if available
if [ -f "$INSTALL_DIR/assets/icon-512.png" ]; then
  cp "$INSTALL_DIR/assets/icon-512.png" "$APP_DIR/Contents/Resources/icon.icns" 2>/dev/null || true
fi

echo "  [OK] App bundle created at $APP_DIR"

# Add ~/.local/bin to PATH if not already there
if [[ ":$PATH:" != *":$HOME/.local/bin:"* ]]; then
  echo ""
  echo "  [NOTE] Add $BIN_DIR to your PATH by adding this line to your ~/.zshrc:"
  echo "    export PATH=\"$HOME/.local/bin:$PATH\""
fi

echo ""
echo "  ============================================"
echo "   Installation complete!"
echo "  ============================================"
echo ""
echo "  Launch Humanizzer by:"
echo "    - Opening 'Humanizzer' from Applications (Launchpad)"
echo "    - Or typing: humanizzer"
echo "    - Or processing a file: humanizzer essay.docx --write"
echo ""
echo "  Enjoy! 100% offline, zero limits."
echo ""
