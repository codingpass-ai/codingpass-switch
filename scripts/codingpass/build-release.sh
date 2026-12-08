#!/usr/bin/env bash
# Codingpass Switch 本机打包（macOS 上跑）：Mac Apple 芯片、Mac Intel、Windows x64（.exe）。
# MSI 和 Linux 包只能在 Windows / Linux 上打，由 GitHub Actions（.github/workflows/codingpass-release.yml）负责；
# 推 v* tag 时 Actions 会把全部 7 个安装包一起打好并发布，平时用 Actions 就行，本脚本用于本机自测或应急。
#
#   scripts/codingpass/build-release.sh                 # mac-arm64 + mac-x64 + win
#   scripts/codingpass/build-release.sh mac-arm64 win   # 只打指定的
#
# 产物放在 release/codingpass-v<版本>/（文件名见 scripts/codingpass/release-assets.mjs），连同 latest.json 一起上传到
# GitHub Release（tag 为 codingpass-v<版本>，不要勾 pre-release）。
#
# 一次性准备：
#   rustup target add aarch64-apple-darwin x86_64-apple-darwin x86_64-pc-windows-msvc
#   brew install nsis llvm lld && cargo install --locked cargo-xwin
#   pnpm tauri signer generate -w ~/.tauri/codingpass-switch.key   （私钥务必另外备份）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
[ -f "$HOME/.cargo/env" ] && source "$HOME/.cargo/env"

TARGETS=("$@")
[ ${#TARGETS[@]} -eq 0 ] && TARGETS=(mac-arm64 mac-x64 win)

REPO="${CP_GITHUB_REPO:-$(node -e 'const c=require("./src-tauri/tauri.conf.json");console.log(c.plugins.updater.endpoints[0].split("/").slice(3,5).join("/"))')}"
VERSION="$(node -p 'require("./src-tauri/tauri.conf.json").version')"
TAG="codingpass-v${VERSION}"  # 和上游的 v<版本> tag 区分开
OUT="release/${TAG}"
KEY_FILE="${CP_UPDATER_KEY_FILE:-$HOME/.tauri/codingpass-switch.key}"

if [ ! -f "$KEY_FILE" ]; then
  echo "缺少更新签名私钥：$KEY_FILE（pnpm tauri signer generate -w $KEY_FILE）" >&2
  exit 1
fi
export TAURI_SIGNING_PRIVATE_KEY="$(cat "$KEY_FILE")"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}"

# 上游 release profile 开了 strip = "symbols"：新版 macOS 的 strip 会把过程宏 dylib 和主程序的 x86_64 切片
# 弄坏（dlopen / dyld_info 报 "mis-aligned LINKEDIT string pool"）。关掉 cargo 的 strip，
# Mac 主程序改由链接器（ld64 -x -S）去掉本地符号和调试信息，不经过 strip 工具。
export CARGO_PROFILE_RELEASE_STRIP=false
export CARGO_TARGET_AARCH64_APPLE_DARWIN_RUSTFLAGS="-C link-arg=-Wl,-x,-S"
export CARGO_TARGET_X86_64_APPLE_DARWIN_RUSTFLAGS="-C link-arg=-Wl,-x,-S"

# 先确认品牌是最新的（幂等）
node scripts/codingpass/rebrand.mjs >/dev/null

mkdir -p "$OUT"
echo "版本 ${VERSION} → ${OUT}（仓库 ${REPO}）：${TARGETS[*]}"

check_macho() {
  local app bin
  app="$(ls -d "src-tauri/target/$1/release/bundle/macos/"*.app | head -1)"
  bin="$app/Contents/MacOS/codingpass-switch"
  if dyld_info -platform "$bin" 2>&1 | grep -q "mis-aligned"; then
    echo "主程序 Mach-O 损坏（mis-aligned LINKEDIT）：$bin" >&2
    exit 1
  fi
}

build_mac() { # $1 = rust triple, $2 = 平台名
  echo "── macOS $2"
  # 没有 Apple 开发者证书：ad-hoc 签名封好整个 .app，下载后提示「无法验证开发者」而不是「已损坏」
  APPLE_SIGNING_IDENTITY="-" pnpm tauri build --target "$1" --bundles app,dmg
  check_macho "$1"
  node scripts/codingpass/release-assets.mjs collect "$2" "$OUT"
}

build_win() {
  echo "── Windows x64（NSIS，cargo-xwin 交叉编译）"
  PATH="$(brew --prefix llvm)/bin:$PATH" pnpm tauri build --runner cargo-xwin \
    --target x86_64-pc-windows-msvc --bundles nsis
  node scripts/codingpass/release-assets.mjs collect windows-x64 "$OUT"
}

for t in "${TARGETS[@]}"; do
  case "$t" in
    mac-arm64) build_mac aarch64-apple-darwin macos-arm64 ;;
    mac-x64) build_mac x86_64-apple-darwin macos-x64 ;;
    win) build_win ;;
    *) echo "未知目标：$t（可选 mac-arm64 / mac-x64 / win）" >&2; exit 2 ;;
  esac
done

node scripts/codingpass/release-assets.mjs manifest "$OUT" "$REPO" "$TAG"

echo
echo "完成，上传 ${OUT}/ 下的全部文件到 https://github.com/${REPO}/releases/new?tag=${TAG}"
ls -lh "$OUT"
