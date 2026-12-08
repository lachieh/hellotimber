#!/usr/bin/env bash
# Fetch two OFL monospace fonts (one glyf variable, one CFF static) and patch them both ways.
set -euo pipefail
cd "$(dirname "$0")/.."
in=fonts/in out=fonts/out
mkdir -p "$in" "$out"
fetch() { [ -f "$in/$2" ] || { curl -fsSL -o "$in/$1.zip" "$3" && unzip -q -o -j "$in/$1.zip" "$4" -d "$in" && rm "$in/$1.zip"; }; }
fetch cascadia CascadiaCode.ttf \
  https://github.com/microsoft/cascadia-code/releases/download/v2407.24/CascadiaCode-2407.24.zip 'ttf/CascadiaCode.ttf'
fetch scp SourceCodePro-Regular.otf \
  'https://github.com/adobe-fonts/source-code-pro/releases/download/2.042R-u%2F1.062R-i%2F1.026R-vf/OTF-source-code-pro-2.042R-u_1.062R-i.zip' 'OTF/SourceCodePro-Regular.otf'
for f in CascadiaCode.ttf SourceCodePro-Regular.otf; do
  stem=${f%.*} ext=${f##*.}
  uv run python -m secretmask "$in/$f" "$out/$stem-Masked.$ext" --always-on --suffix Masked
  uv run python -m secretmask "$in/$f" "$out/$stem-SM.$ext" --suffix SM
done
