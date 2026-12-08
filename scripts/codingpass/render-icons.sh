#!/usr/bin/env bash
# 把 scripts/codingpass/icon.svg、tray.svg 渲染成带透明背景的 PNG（用本机 Chrome 无头模式）。
# 不能用 qlmanage：它渲染出来的是白底不透明图，应用图标四角发白、菜单栏模板图变成一个白方块。
#
#   scripts/codingpass/render-icons.sh && node scripts/codingpass/rebrand.mjs --icons
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

render() { # $1 = svg, $2 = 输出 png, $3 = 最终边长
  local svg="$HERE/$1"
  cat >"$TMP/page.html" <<HTML
<!doctype html><html><head><style>html,body{margin:0;background:transparent}
img{display:block;width:1024px;height:1024px}</style></head>
<body><img src="file://$svg"></body></html>
HTML
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --default-background-color=00000000 --window-size=1024,1024 \
    --screenshot="$TMP/out.png" "file://$TMP/page.html" >/dev/null 2>&1
  if [ "$3" = 1024 ]; then
    cp "$TMP/out.png" "$HERE/$2"
  else
    sips -z "$3" "$3" "$TMP/out.png" --out "$HERE/$2" >/dev/null
  fi
  echo "  $2（${3}px）"
}

render icon.svg icon.png 1024
render tray.svg tray.png 72
