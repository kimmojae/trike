#!/bin/sh
# Builds build/Trike.app: the web page, the Swift binary, Info.plist, an ad-hoc signature.
#   scripts/bundle.sh            debug build
#   scripts/bundle.sh release    release build
#   SKIP_WEB=1 scripts/bundle.sh  reuse the last web build
set -eu
cd "$(dirname "$0")/.."

config=${1:-debug}
app=build/Trike.app

if [ "${SKIP_WEB:-}" != 1 ]; then
  (cd web && npm run build)
fi
swift build -c "$config"

rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$(swift build -c "$config" --show-bin-path)/Trike" "$app/Contents/MacOS/Trike"
cp App/Info.plist "$app/Contents/Info.plist"
cp App/AppIcon.icns "$app/Contents/Resources/AppIcon.icns"
cp -R Sources/Trike/Resources/Web "$app/Contents/Resources/Web"
codesign --force --sign - "$app"

# So `open -b dev.kimmojae.trike` (bin/trike) finds this copy.
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$app"
echo "$app"
