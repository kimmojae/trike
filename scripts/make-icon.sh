#!/bin/sh
# Makes App/AppIcon.icns from the logo. Run again after changing the logo or scripts/icon.swift.
#   scripts/make-icon.sh [logo.svg]
set -eu
cd "$(dirname "$0")/.."

logo=${1:-App/Logo/trike-refined.svg}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# The logo's cream horns vanish on the light tile at Dock size, so the icon darkens them.
sed 's/#EDE5D9/#C7AE86/g' "$logo" > "$tmp/logo.svg"
swift scripts/icon.swift "$tmp/logo.svg" "$tmp/icon.png"
set_dir="$tmp/AppIcon.iconset"
mkdir "$set_dir"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$tmp/icon.png" --out "$set_dir/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z "$double" "$double" "$tmp/icon.png" --out "$set_dir/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$set_dir" -o App/AppIcon.icns
echo App/AppIcon.icns
