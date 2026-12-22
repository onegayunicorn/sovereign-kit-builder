#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="./GameAssets_Cyberpunk_City"
OUTPUT="GameAssets_Cyberpunk_City_v1.9.0.zip"
find "$ROOT_DIR" -name "*.DS_Store" -delete
zip -r "$OUTPUT" "$ROOT_DIR" -x "*.git*"
echo "Packaged $OUTPUT"
