#!/bin/sh
# Makes App/AppIcon.icon, an Icon Composer icon, from the logo: one layer per part (horns and
# eye, body, frill) on a light fill, so macOS gives it the Liquid Glass look of its own icons.
# The logo sits in the bottom-right corner, cut off by the icon's edge as it is at its bottom
# and right. scripts/bundle.sh compiles it with actool. Run again after changing the logo.
#   scripts/make-icon.sh
set -eu
cd "$(dirname "$0")/.."

logo=App/Logo/trike-refined.svg
out=App/AppIcon.icon
rm -rf "$out"
mkdir -p "$out/Assets"

path() { sed -n "s/.*id=\"$1\"[^>]* d=\"\([^\"]*\)\".*/\1/p" "$logo"; }

# The logo (viewBox 415 425 515 515) at 95% of the 1024 pt canvas, its body's right and
# bottom edges (x 921, y 929) a little past the canvas's so no seam shows.
unit=$(echo "0.95 * 1024 / 515" | bc -l)
x=$(echo "1028 - (921 - 415) * $unit" | bc -l)
y=$(echo "1028 - (929 - 425) * $unit" | bc -l)
transform="translate($x $y) scale($unit) translate(-415 -425)"

layer() { # name, then the SVG shapes in logo coordinates
  printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><g transform="%s">%s</g></svg>\n' \
    "$transform" "$2" > "$out/Assets/$1.svg"
}

# Colours: the logo's, a touch deeper so they hold up under the glass.
layer frill "<path fill=\"#A7ABB4\" d=\"$(path frill)\"/>"
# The body's rounded bottom-right corner is squared off; the icon's own corner rounds it.
layer body "<rect x=\"786\" y=\"793\" width=\"200\" height=\"200\" fill=\"#262A31\"/><path fill=\"#262A31\" d=\"$(path body)\"/><path fill=\"#B9BCC4\" d=\"$(path beak)\"/>"
layer horns "<path fill=\"#D6BC8B\" d=\"$(path far-horn)\"/><path fill=\"#D6BC8B\" d=\"$(path main-horn)\"/><path fill=\"#D6BC8B\" d=\"$(path nose-horn)\"/><rect x=\"586\" y=\"662\" width=\"18\" height=\"50\" rx=\"9\" fill=\"#F6EFE4\"/>"

group() { # layer name: one group each, so each part catches the light on its own
  printf '    {\n      "layers" : [ { "image-name" : "%s.svg", "name" : "%s" } ],\n      "shadow" : { "kind" : "neutral", "opacity" : 0.5 },\n      "translucency" : { "enabled" : false, "value" : 0.5 }\n    }' "$1" "$1"
}

# Groups run from the front to the back.
cat > "$out/icon.json" <<EOF
{
  "fill" : {
    "automatic-gradient" : "extended-srgb:0.96078,0.96471,0.97255,1.00000"
  },
  "groups" : [
$(group horns),
$(group body),
$(group frill)
  ],
  "supported-platforms" : {
    "squares" : [ "macOS" ]
  }
}
EOF
echo "$out"
