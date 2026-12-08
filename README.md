<div align="center">

<img src="scripts/codingpass/icon.png" width="96" alt="Codingpass Switch">

# Codingpass Switch

**粘贴一把 CodingPass API Key，一键配好 Claude Code、Codex 等 AI 编程工具。**

[下载](../../releases/latest) · [CodingPass 官网](https://codingpass.ai) · [English](#english)

</div>

Codingpass Switch 是基于开源项目 [CC Switch](https://github.com/farion1231/cc-switch)（MIT）的桌面客户端，在它全部功能的基础上加了一个「CodingPass」页面：

- **粘贴 API Key**：到 [CodingPass 控制台](https://codingpass.ai/app/keys) 复制 Key，粘贴后显示套餐、到期时间和 5 小时 / 本周 / 本月剩余额度
- **一键配置**：勾选 Claude Code、Codex、Claude Desktop、OpenCode 等工具，点一下就写好配置并切换过去
- **卡片上看额度**：配置好的「CodingPass」供应商卡片直接显示剩余额度
- 其余供应商管理、MCP、Skills、提示词、会话、用量统计等功能和 CC Switch 一致

## 下载安装

到 [Releases](../../releases/latest) 下载：

| 平台 | 安装文件 | 如何选择 |
| --- | --- | --- |
| macOS Apple 芯片 | `codingpass-switch-macos-arm64.dmg` | M 系列芯片 |
| macOS Intel | `codingpass-switch-macos-x64.dmg` | Intel 处理器 |
| Windows x64 | `codingpass-switch-windows-x64.exe` / `.msi` | Intel / AMD 64 位电脑 |
| Linux x64 | `codingpass-switch-linux-x64.AppImage` / `.deb` / `.rpm` | 按发行版选择安装格式 |

macOS 最低 12.0。

安装包没有经过 Apple / 微软的开发者签名，第一次打开会被系统拦一下：

- **macOS**：打开 DMG，把应用拖进「应用程序」。第一次打开如果提示「无法验证开发者」，到「系统设置 → 隐私与安全性」，在页面下方点「仍要打开」。
  也可以在终端执行 `xattr -dr com.apple.quarantine "/Applications/Codingpass Switch.app"` 后再打开。
- **Windows**：如果出现 SmartScreen 蓝色提示，点「更多信息 → 仍要运行」。

装好之后应用会自动检查新版本（设置 → 关于）。

## 使用

1. 打开应用，点侧栏的 **CodingPass**
2. 粘贴 API Key，点「保存并校验」
3. 在「一键配置到工具」里勾选要用的工具，点「一键配置」
4. 回到终端或编辑器插件里正常使用 `claude`、`codex` 等工具；如果工具正在运行，重启一下让新配置生效

> 一键配置会改写各工具自己的配置文件（例如 `~/.claude/settings.json`、`~/.codex/config.toml`）。想换回原来的线路，在对应工具的供应商列表里切换即可。

Key 只保存在本机（`~/.codingpass-switch/codingpass.json`），只发给 codingpass.ai。

## 和 CC Switch 的关系

- 代码基于 CC Switch，遵循 MIT 协议，保留原作者版权声明（见 [LICENSE](LICENSE)）
- 应用名、标识、数据目录（`~/.codingpass-switch`）、深链协议（`codingpassswitch://`）都和 CC Switch 分开，两者可以同时安装，互不影响
- 维护方式见 [CODINGPASS.md](CODINGPASS.md)

---

## English

Codingpass Switch is a desktop app based on [CC Switch](https://github.com/farion1231/cc-switch) (MIT). On top of everything CC Switch does, it adds a **CodingPass** page: paste your CodingPass API key to see your plan and remaining quota, then set up Claude Code, Codex, Claude Desktop, OpenCode and more in one click.

Download the latest build from [Releases](../../releases/latest). The installers are not signed with an Apple or Microsoft developer certificate: on macOS use *System Settings → Privacy & Security → Open Anyway*; on Windows choose *More info → Run anyway* in SmartScreen.
