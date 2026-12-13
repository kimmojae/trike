#!/bin/sh
# Builds build/Trike.app (the web page, the Swift binary, Info.plist, an ad-hoc signature) and
# installs it in ~/Applications, where Spotlight and Launchpad find it.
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
# SwiftPM records the deployment target (14.0) as the SDK the binary was built with, and
# AppKit then draws the old controls (small traffic lights). Record the real SDK instead.
sdk=$(xcrun --sdk macosx --show-sdk-version)
swift build -c "$config" -Xlinker -platform_version -Xlinker macos -Xlinker 14.0 -Xlinker "$sdk"

rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$(swift build -c "$config" --show-bin-path)/Trike" "$app/Contents/MacOS/Trike"
cp App/Info.plist "$app/Contents/Info.plist"
# The Icon Composer icon: Assets.car for the Liquid Glass look, AppIcon.icns for older macOS.
xcrun actool App/AppIcon.icon --compile "$app/Contents/Resources" --platform macosx \
  --minimum-deployment-target 14.0 --app-icon AppIcon \
  --output-partial-info-plist "build/icon-info.plist" >/dev/null
cp -R Sources/Trike/Resources/Web "$app/Contents/Resources/Web"
# The trike command; Settings links /usr/local/bin/trike to it.
mkdir -p "$app/Contents/Resources/bin"
cp bin/trike "$app/Contents/Resources/bin/trike"
codesign --force --sign - "$app"

# One copy is the app: the one in ~/Applications, which `open -b dev.kimmojae.trike` (bin/trike,
# Rex's shortcut) and Spotlight find. The build is only what it's copied from.
installed="$HOME/Applications/Trike.app"
lsregister=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
mkdir -p "$HOME/Applications"
rm -rf "$installed"
ditto "$app" "$installed"
"$lsregister" -u "$app" 2>/dev/null || true
"$lsregister" -f "$installed"
echo "$installed"
