#!/usr/bin/env bash
# Export each .canvas in a social HTML file to PNG with headless Chrome.
# Usage: brand/render.sh <page> <count> <width> <height> <out dir> <name prefix>
# Example: brand/render.sh brand/instagram/carousel.html 10 1080 1350 brand/instagram/export carousel
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PAGE="$ROOT/$1"; COUNT="$2"; W="$3"; H="$4"; OUT="$ROOT/$5"; PREFIX="$6"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

mkdir -p "$OUT"
for i in $(seq 1 "$COUNT"); do
  n=$(printf "%02d" "$i")
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars \
    --window-size="$W,$H" --virtual-time-budget=6000 \
    --screenshot="$OUT/${PREFIX}-$n.png" \
    "file://$PAGE?s=$i" >/dev/null 2>&1
  echo "wrote ${PREFIX}-$n.png"
done
