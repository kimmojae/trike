#!/bin/sh
# Runs the Vite dev server and opens Trike against it, so edits under web/ show at once.
#   scripts/dev.sh [path ...]
set -eu
cd "$(dirname "$0")/.."

[ -d build/Trike.app ] || scripts/bundle.sh
# The dev URL is read at launch, so start a fresh Trike.
osascript -e 'quit app id "dev.kimmojae.trike"' 2>/dev/null || true

(cd web && npm run dev) &
vite=$!
trap 'kill $vite 2>/dev/null' EXIT INT TERM
until curl -s -o /dev/null http://localhost:5173; do sleep 0.2; done

[ "$#" -eq 0 ] && set -- .
open --env TRIKE_DEV_URL=http://localhost:5173 -b dev.kimmojae.trike "$@"
wait $vite
