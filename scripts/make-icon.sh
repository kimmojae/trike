#!/bin/sh
# Makes App/AppIcon.icon, an Icon Composer icon, from the logo: one layer per part (horns and
# eye, head) on a light fill, so macOS gives it the Liquid Glass look of its own icons.
# scripts/bundle.sh compiles it with actool; web/public/app-icon.png, the start page's logo,
# comes from it too. Run again after changing the logo.
#   scripts/make-icon.sh
set -eu
cd "$(dirname "$0")/.."

logo=App/Logo/triceratops.svg
out=App/AppIcon.icon
rm -rf "$out"
mkdir -p "$out/Assets"

path() { sed -n "s/.*id=\"$1\"[^>]* d=\"\([^\"]*\)\".*/\1/p" "$logo"; }
# The logo's gradients, which span several lines.
defs=$(tr -d '\n' < "$logo" | sed 's/.*\(<defs>.*<\/defs>\).*/\1/')

# The drawn logo (x 169–1119, y 125–1071 in its own coordinates) at 88% of the 1024 pt
# canvas, centred.
unit=$(echo "0.88 * 1024 / 950" | bc -l)
transform="translate(512 512) scale($unit) translate(-644 -598)"

layer() { # name, then the SVG shapes in logo coordinates
  printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">%s<g transform="%s">%s</g></svg>\n' \
    "$defs" "$transform" "$2" > "$out/Assets/$1.svg"
}

layer head "<path fill=\"url(#base)\" d=\"$(path Head)\"/><path fill=\"url(#light)\" d=\"$(path Head-highlight)\"/><path fill=\"#20202A\" d=\"$(path Eye)\"/>"
layer horns "<path fill=\"url(#ivory)\" d=\"$(path Horn-1)\"/><path fill=\"url(#ivory)\" d=\"$(path Horn-2)\"/><path fill=\"url(#ivory)\" d=\"$(path Horn-3)\"/>"

# The head runs on under the horns; macOS would show it round their softened edges, so the
# hidden part is cut away (scripts/icon-head.swift) and the head goes in as a PNG, one pixel
# to a point of the 1024 pt canvas.
tmp=$(mktemp -d)
sips -s format png -z 1024 1024 "$out/Assets/head.svg" --out "$tmp/head.png" >/dev/null
sips -s format png -z 1024 1024 "$out/Assets/horns.svg" --out "$tmp/horns.png" >/dev/null
swift scripts/icon-head.swift "$tmp/head.png" "$tmp/horns.png" "$out/Assets/head.png"
rm -rf "$tmp" "$out/Assets/head.svg"

group() { # layer image: one group each, so each part catches the light on its own. No specular
  # highlight: on these shapes it reads as an outline drawn round them.
  printf '    {\n      "layers" : [ { "image-name" : "%s", "name" : "%s" } ],\n      "shadow" : { "kind" : "neutral", "opacity" : 0.5 },\n      "specular" : false,\n      "translucency" : { "enabled" : false, "value" : 0.5 }\n    }' "$1" "${1%.*}"
}

# Groups run from the front to the back.
cat > "$out/icon.json" <<EOF
{
  "fill" : {
    "automatic-gradient" : "extended-srgb:0.90196,0.88235,0.83922,1.00000"
  },
  "groups" : [
$(group horns.svg),
$(group head.png)
  ],
  "supported-platforms" : {
    "squares" : [ "macOS" ]
  }
}
EOF

# The start page shows the icon as macOS draws it, at 128 px (64 pt on a Retina screen).
tmp=$(mktemp -d)
xcrun actool "$out" --compile "$tmp" --platform macosx --minimum-deployment-target 14.0 \
  --app-icon AppIcon --output-partial-info-plist "$tmp/info.plist" >/dev/null
sips -s format png -Z 128 "$tmp/AppIcon.icns" --out web/public/app-icon.png >/dev/null
# The faded logo of a folder's empty card.
sips -Z 256 App/Logo/triceratops.png --out web/public/logo.png >/dev/null
rm -rf "$tmp"
echo "$out"
