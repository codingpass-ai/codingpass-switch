# CODINGPASS.md — Codingpass Switch 维护说明

本仓库 fork 自 [farion1231/cc-switch](https://github.com/farion1231/cc-switch)。自有改动尽量少碰上游文件，方便持续合并上游。

## 自有改动在哪

| 类别 | 位置 |
| --- | --- |
| 改品牌（名字、标识、协议、数据目录、更新地址、图标） | `scripts/codingpass/rebrand.mjs`（幂等，可反复跑）及其生成的改动 |
| 图标源文件 | `scripts/codingpass/icon.svg` → `icon.png`（应用图标）、`logo.svg`（界面 logo）、`tray.svg` → `tray.png`（macOS 菜单栏模板图）；改了 SVG 后跑 `scripts/codingpass/render-icons.sh && node scripts/codingpass/rebrand.mjs --icons`（用 Chrome 渲染透明背景，别用 qlmanage，会变成白底） |
| CodingPass 账户页 | `src/components/codingpass/CodingPassPanel.tsx`（页面）、`CodingPassSidebarCard.tsx`（侧栏顶部账户卡片）、`useCodingPass.ts`（共用查询）、`src/lib/api/codingpass.ts`、`src-tauri/src/codingpass.rs`；测试 `tests/codingpass/`，MSW 里加了 4 个 `codingpass_*` 命令的桩 |
| 接入上游的几行 | `src-tauri/src/lib.rs`（`mod codingpass` + 注册 4 个命令）、`src/lib/navigation.ts`（`GlobalPage` 加 `codingpass`）、`src/components/shell/Sidebar.tsx`（侧栏顶部账户卡片）、`src/App.tsx`（渲染页面；没填 Key 时启动直接打开 CodingPass 页），都带 `// Codingpass Switch` 注释 |
| 打包 | `scripts/codingpass/build-release.sh`（本机）、`scripts/codingpass/release-assets.mjs`（产物命名和 latest.json，本机与 Actions 共用） |
| 发版 workflow | `.github/workflows/codingpass-release.yml`（上游的 workflow 全部删除） |
| 删除的上游测试 | `tests/config/ciWorkflow.test.ts`（测上游 CI workflow）、`tests/config/readmeParity.test.ts`（测各语言 README 对齐），对应文件已删 / 重写 |
| 文档 | `README.md`（英文，默认）、`README_ZH.md`（中文），都重写；上游其他语言的 README 已删；`LICENSE`（追加一行版权）、本文件 |

## CodingPass 账户页怎么工作

- 不改 CodingPass 服务端：「登录」= 粘贴控制台的 API Key
- `GET https://codingpass.ai/v1/quota`（Bearer Key）查套餐、订阅、5 小时 / 周 / 月额度；401 = Key 无效
- `GET https://codingpass.ai/api/public/catalog` 公开目录，按 `plan.code` 取套餐里第一个 Anthropic / OpenAI 模型
- 一键配置对每个工具调一次 `import_from_deeplink_unified`（上游深链导入的后端），名字固定 `CodingPass`、立即切换，并预置用量脚本（同一个 `/v1/quota`）；之前导入过的同名供应商随后删除
- endpoint / model 规则和 CodingPass 控制台「导入到 CC Switch」一致（codingpass-honox `app/components/console/CcSwitch.tsx`）：Claude Code / Claude Desktop 用 `https://codingpass.ai`、不带模型；OpenCode 用 `/v1` + Anthropic 模型 + `apiFormat=anthropic`；Codex、Hermes、Pi、Kimi、DeepSeek Harness 用 `/v1` + OpenAI 模型
- Key 存 `~/.codingpass-switch/codingpass.json`（0600）
- 调试测试服：`CODINGPASS_ORIGIN=https://test-dev.codingpass.ai pnpm tauri dev`

## 合并上游

```bash
git fetch upstream --no-tags   # 不拉上游 tag，免得和我们的 codingpass-v* 混在一起
git merge upstream/main
# 冲突处理：
#  - 品牌类冲突（"CC Switch" ↔ "Codingpass Switch"、链接、tauri.conf.json、Info.plist 等）一律取上游：
#      git checkout --theirs <文件> && git add <文件>
#  - 上游又改了它自己的 .github/workflows/*：git rm 掉（只保留 codingpass-release.yml）
#  - README.md、README_ZH.md、LICENSE：保留我们的；上游其他语言的 README_*.md 又改了就 git rm 掉
#  - lib.rs / navigation.ts / Sidebar.tsx / App.tsx 的 Codingpass Switch 那几行：手工保留
node scripts/codingpass/rebrand.mjs        # 重新改品牌（会顺带 prettier 格式化改到的文件）
pnpm install && pnpm typecheck && pnpm test:unit
git commit
```

版本号直接沿用上游（`src-tauri/tauri.conf.json` 的 `version`），合并后自然升版。只发自己的修复、不合上游时，把三处版本号（`tauri.conf.json`、`src-tauri/Cargo.toml`、`package.json`）的补丁位加一。

## 发版

产物（文件名不带版本号，`releases/latest/download/<文件名>` 永远是最新版；规则在 `scripts/codingpass/release-assets.mjs`）：

| 平台 | 安装文件 | 自动更新包 |
| --- | --- | --- |
| macOS Apple 芯片 | `codingpass-switch-macos-arm64.dmg` | `codingpass-switch-macos-arm64.app.tar.gz` + `.sig` |
| macOS Intel | `codingpass-switch-macos-x64.dmg` | `codingpass-switch-macos-x64.app.tar.gz` + `.sig` |
| Windows x64 | `codingpass-switch-windows-x64.exe` / `.msi` | `.exe` + `.sig` |
| Linux x64 | `codingpass-switch-linux-x64.AppImage` / `.deb` / `.rpm` | `.AppImage` + `.sig` |

另有 `latest.json`（自动更新清单）。

### 正式发版：GitHub Actions（推荐，7 个安装包全有）

一次性：仓库 Settings → Secrets and variables → Actions，新建 secret `TAURI_SIGNING_PRIVATE_KEY`，值为 `~/.tauri/codingpass-switch.key` 的全部内容（`pbcopy < ~/.tauri/codingpass-switch.key`）。

每次发版：

```bash
git tag codingpass-v<版本>          # 版本必须和 src-tauri/tauri.conf.json 的 version 一致
git push origin codingpass-v<版本>   # 只推这一个 tag，别用 --tags（会把上游的 v4.0.x tag 也推上去）
```

`.github/workflows/codingpass-release.yml` 会在 macOS / Windows / Linux 上分别打包，最后建一个**非预发布**的 Release 并上传全部文件和 `latest.json`。Actions 页面手动触发（Run workflow）只打包不发布，产物在 workflow 的 Artifacts 里，用来试打。

### 本机打包（自测 / 应急）

MSI 和 Linux 包只能在 Windows / Linux 上打，本机（macOS）只能出 Mac 两个包和 Windows `.exe`：

```bash
# 一次性
rustup target add aarch64-apple-darwin x86_64-apple-darwin x86_64-pc-windows-msvc
brew install nsis llvm lld
cargo install --locked cargo-xwin

scripts/codingpass/build-release.sh                  # mac-arm64 + mac-x64 + win，产物在 release/codingpass-v<版本>/
scripts/codingpass/build-release.sh mac-arm64        # 只打一个
```

手动发布时到 GitHub 新建 Release，tag 填 `codingpass-v<版本>`，**不要勾 Set as a pre-release**（`/releases/latest` 会跳过预发布，自动更新就找不到），把 `release/codingpass-v<版本>/` 下的文件全部拖上去。

### 注意

- 更新签名私钥 `~/.tauri/codingpass-switch.key`（无密码）务必另外备份：丢了以后，已安装的用户收不到自动更新
- 没有 Apple / 微软开发者证书：Mac 包 ad-hoc 签名，用户第一次打开要在「隐私与安全性」里放行；Windows 有 SmartScreen 提示
- 上游 release profile 的 `strip = "symbols"` 在新版 macOS 上会把过程宏和 x86_64 主程序弄坏（`mis-aligned LINKEDIT string pool`），打包脚本和 workflow 在 macOS 上关掉 cargo 的 strip，改用链接器参数 `-Wl,-x,-S`，并用 `dyld_info` 校验
- 自动更新地址：`https://github.com/<仓库>/releases/latest/download/latest.json`（写在 `tauri.conf.json`，由 rebrand 脚本根据 `CP_GITHUB_REPO` 生成）

## 换 GitHub 仓库

```bash
CP_GITHUB_REPO=<owner>/<repo> node scripts/codingpass/rebrand.mjs
```

脚本里的 `DEFAULT_REPO` 也改成同一个值，免得以后忘了带环境变量。

## 已知问题

- 托盘面板在别的应用全屏时会被挡住（2026-12-08 反馈，暂不处理）。已排除：编译 SDK 版本（把程序记录的 SDK 改成 15.2 无效）、v4.0.47 之后上游 macOS 面板代码的改动（没有）。待验证的猜测：主窗口开着时应用是普通激活策略，弹面板激活应用会切到主窗口所在桌面；可对比「主窗口关着 / 开着」以及官方 CC Switch 在同样条件下的表现。
