#!/bin/sh
# Builds the CLI, the WASM matcher and the static site into dist/.
set -eu
cd "$(dirname "$0")/.."
mkdir -p build dist/worker
blood build cli.main -o build/series-match
blood build wasm.sm_run --emit cdylib --target wasm32-unknown-unknown --opt z -o build/series-match.wasm
blood build site.main -o build/site
./build/site dist/assets
cp worker/index.js dist/worker/index.js
echo "built dist/assets and dist/worker/index.js"
