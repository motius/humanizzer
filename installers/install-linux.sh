#!/usr/bin/env bash
# Humanizzer - Auto Installer for Linux
# Run with: curl -sL https://raw.githubusercontent.com/motius/humanizzer/main/installers/install-linux.sh | bash
# Or download this file and run: bash install-linux.sh

set -e

echo ""
echo "  ============================================"
echo "   Humanizzer - Auto Installer for Linux"
echo "  ============================================"
echo ""

# Check for Node.js
if ! command -v node &>/dev/null; then
  echo "  [ERROR] Node.js 22+ is required but not found."
  echo "  Install via your package manager, e.g.:"
  echo "    Ubuntu/Debian: curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs"
  echo "    Fedora: sudo dnf install nodejs"
  echo "    Arch: sudo pacman -S nodejs"
  echo ""
  exit 1
fi

NODE_VER=$(node -v)
echo "  [OK] Found Node.js $NODE_VER"

# Check for curl
if ! command -v curl &>/dev/null; then
  echo "  [ERROR] curl is required but not found. Install via your package manager."
  exit 1
fi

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
npm install -g . 2>/dev/null || echo "  [NOTE] Global npm install skipped. Run 'sudo npm install -g .' manually later."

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

# Create .desktop entry for app menu
DESKTOP_DIR="$HOME/.local/share/applications"
mkdir -p "$DESKTOP_DIR"
cat > "$DESKTOP_DIR/humanizzer.desktop" << 'DESKTOP'
[Desktop Entry]
Name=Humanizzer
Comment=AI Text Humanizer & File Cleaner
Exec=node /home/%USER/.local/share/humanizzer/bin/humanizzer.mjs --app
Path=/home/%USER/.local/share/humanizzer
Icon=/home/%USER/.local/share/humanizzer/assets/icon-512.png
Terminal=false
Type=Application
Categories=Utility;Office;TextEditor;
DESKTOP

# Replace %USER placeholder with actual username
sed -i "s|%USER|$USER|g" "$DESKTOP_DIR/humanizzer.desktop"

echo "  [OK] Desktop entry created (find Humanizzer in your app menu)"

# Add ~/.local/bin to PATH if not already there
if [[ ":$PATH:" != *":$HOME/.local/bin:"* ]]; then
  # Try to add it to .bashrc or .zshrc
  SHELL_RC="$HOME/.bashrc"
  if [[ "$SHELL" == */zsh ]]; then
    SHELL_RC="$HOME/.zshrc"
  fi
  if [ -f "$SHELL_RC" ]; then
    echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$SHELL_RC"
    echo "  [OK] Added $BIN_DIR to PATH in $SHELL_RC"
    echo "  Run 'source $SHELL_RC' or open a new terminal to use 'humanizzer'."
  else
    echo "  [NOTE] Add $BIN_DIR to your PATH manually:"
    echo "    export PATH=\"$HOME/.local/bin:$PATH\""
  fi
fi

echo ""
echo "  ============================================"
echo "   Installation complete!"
echo "  ============================================"
echo ""
echo "  Launch Humanizzer by:"
echo "    - Finding 'Humanizzer' in your application menu"
echo "    - Or typing: humanizzer"
echo "    - Or processing a file: humanizzer essay.docx --write"
echo ""
echo "  Enjoy! 100% offline, zero limits."
echo ""
