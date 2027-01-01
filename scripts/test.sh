#!/bin/sh
# Runs every local check: Blood check, tests and lint, builds, and parity.
set -eu
cd "$(dirname "$0")/.."
blood --version
blood check
blood test
blood lint
mkdir -p build
blood build cli.main -o build/series-match
blood build wasm.sm_run --emit cdylib --target wasm32-unknown-unknown --opt z -o build/series-match.wasm
node reference/parity.mjs --count "${PARITY_CASES:-600}"
