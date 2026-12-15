#!/bin/bash
# install.sh — idempotent installer for the Worf server watch.
# Run ON the server as the ubuntu user (uses sudo only to place and
# enable the systemd units). Safe to re-run: code and config are copied,
# the service token is created once and never overwritten or printed,
# and a live config is never clobbered (a fresh one is written only if
# none exists — edit config/watch.json on the server, not here).
set -euo pipefail

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${WORF_HOME:-/home/ubuntu/worf}"

mkdir -p "$DEST/src" "$DEST/config" "$DEST/state/findings" "$DEST/tests"
cp -r "$SRC_DIR/src/worfwatch" "$DEST/src/"
cp -r "$SRC_DIR/tests/." "$DEST/tests/"
cp "$SRC_DIR/deploy/worf.service" "$SRC_DIR/deploy/worf-watch.service" \
   "$SRC_DIR/deploy/worf-watch.timer" "$DEST/"

# Service token: created once, mode 600, value never printed.
TOKEN_FILE="$DEST/state/service-token.txt"
if [ ! -f "$TOKEN_FILE" ]; then
  umask 077
  openssl rand -hex 32 > "$TOKEN_FILE"
  echo "service token created at $TOKEN_FILE (value not shown)"
else
  echo "service token already exists — left untouched"
fi
chmod 600 "$TOKEN_FILE"

if [ ! -f "$DEST/config/watch.json" ]; then
  echo "NO live config at $DEST/config/watch.json — create it from" \
       "config/watch.example.json before starting the units."
fi

sudo cp "$DEST/worf.service" "$DEST/worf-watch.service" \
        "$DEST/worf-watch.timer" /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now worf.service
sudo systemctl enable --now worf-watch.timer
echo "installed: worf.service (running), worf-watch.timer (every 6h)"
systemctl --no-pager status worf.service | head -5 || true
systemctl --no-pager list-timers worf-watch.timer | head -4 || true
