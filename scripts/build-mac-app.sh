#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_NAME="Lean Reviewer.app"
APP_DIR="$ROOT_DIR/dist-app/$APP_NAME"
CONTENTS="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS/MacOS"
RES_DIR="$CONTENTS/Resources"

echo "==> Preparing bundle structure at $APP_DIR"
rm -rf "$APP_DIR" "$ROOT_DIR/dist-app/AppIcon.iconset"
mkdir -p "$MACOS_DIR" "$RES_DIR/web"

echo "==> Copying Vite web bundle"
cp -R "$ROOT_DIR/dist/"* "$RES_DIR/web/"

echo "==> Copying Info.plist"
cp "$ROOT_DIR/macos/Info.plist" "$CONTENTS/Info.plist"

echo "==> Generating macOS AppIcon.icns"
swift "$ROOT_DIR/scripts/generate-icon.swift" "$RES_DIR/AppIcon.icns"

echo "==> Compiling native Swift macOS executable"
swiftc -O \
  "$ROOT_DIR/macos/Sources/main.swift" \
  -framework Cocoa \
  -framework WebKit \
  -framework UniformTypeIdentifiers \
  -o "$MACOS_DIR/LeanReviewer"

echo "==> Ad-hoc code signing $APP_NAME"
codesign --force --deep --sign - "$APP_DIR"

echo "==> Done! Built: $APP_DIR"
du -sh "$APP_DIR"
