#!/usr/bin/env bash
# SynChat local deployment helper (Git Bash / macOS / Linux)
# Usage: ./local-deploy.sh [install|run|selftest|dist|adb]

set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DESKTOP="$ROOT/desktop"

# Electron must not be launched with ELECTRON_RUN_AS_NODE=1 in some environments
unset ELECTRON_RUN_AS_NODE

cmd="${1:-run}"

case "$cmd" in
  install)
    echo "[SynChat] Installing desktop dependencies..."
    cd "$DESKTOP"
    npm install --cache=.npmcache
    echo "[SynChat] Done. Engine binary: $DESKTOP/bin/syncthing.exe"
    ;;
  run)
    if [ ! -d "$DESKTOP/node_modules" ]; then
      echo "[SynChat] node_modules missing, installing first..."
      (cd "$DESKTOP" && npm install --cache=.npmcache)
    fi
    cd "$DESKTOP"
    if [ "${SYNCHAT_HEADLESS:-0}" = "1" ]; then
      echo "[SynChat] Starting in headless-safe mode..."
      exec ./node_modules/.bin/electron . \
        --no-sandbox --disable-gpu-sandbox --disable-gpu --disable-features=Vulkan
    else
      exec npm start
    fi
    ;;
  selftest)
    if [ ! -d "$DESKTOP/node_modules" ]; then
      (cd "$DESKTOP" && npm install --cache=.npmcache)
    fi
    echo "[SynChat] Running self-test (about 4 seconds)..."
    cd "$DESKTOP"
    SYNCHAT_SELFTEST=1 ./node_modules/.bin/electron . \
      --no-sandbox --disable-gpu-sandbox --disable-gpu --disable-features=Vulkan
    echo "[SynChat] Self-test report:"
    cat "${APPDATA:-$HOME/.config}/synchat/selftest-result.json" 2>/dev/null || true
    ;;
  dist)
    cd "$DESKTOP"
    npm run dist
    echo "[SynChat] Package output: $DESKTOP/dist/win-unpacked"
    ;;
  adb)
    ADB="${ANDROID_HOME:-$ROOT/../android-build/android-sdk}/platform-tools/adb.exe"
    if [ ! -f "$ADB" ]; then ADB="adb"; fi
    echo "[SynChat] Checking connected Android devices..."
    "$ADB" devices
    ;;
  *)
    echo "Usage: $0 [install|run|selftest|dist|adb]" >&2
    exit 1
    ;;
esac
