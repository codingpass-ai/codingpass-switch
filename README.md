<div align="center">

<img src="scripts/codingpass/icon.png" width="96" alt="Codingpass Switch">

# Codingpass Switch

**Paste one CodingPass API key and set up Claude Code, Codex and other AI coding tools in one click.**

[Download](../../releases/latest) · [CodingPass](https://codingpass.ai) · English | [简体中文](README_ZH.md)

</div>

Codingpass Switch is a desktop app built on the open-source [CC Switch](https://github.com/farion1231/cc-switch) (MIT). It keeps everything CC Switch does and adds a **CodingPass** page:

- **Paste your API key**: copy a key from the [CodingPass console](https://codingpass.ai/app/keys) and see your plan, renewal date and what's left of your 5-hour, weekly and monthly quota
- **One-click setup**: pick Claude Code, Codex, Claude Desktop, OpenCode and more; the app writes their config and switches them to CodingPass
- **Quota at a glance**: the CodingPass account card at the top of the sidebar and each configured provider card show your remaining quota
- Everything else (providers, MCP, Skills, prompts, sessions, usage stats) works the same as in CC Switch

## Download

Get the latest build from [Releases](../../releases/latest):

| Platform | File | Choose if |
| --- | --- | --- |
| macOS, Apple silicon | `codingpass-switch-macos-arm64.dmg` | M-series chip |
| macOS, Intel | `codingpass-switch-macos-x64.dmg` | Intel processor |
| Windows x64 | `codingpass-switch-windows-x64.exe` / `.msi` | Intel / AMD 64-bit PC |
| Linux x64 | `codingpass-switch-linux-x64.AppImage` / `.deb` / `.rpm` | Pick the format for your distro |

Requires macOS 12 or later.

The installers are not signed with an Apple or Microsoft developer certificate, so the system asks once before the first launch:

- **macOS**: open the DMG and drag the app into Applications. If macOS says it can't verify the developer, go to *System Settings → Privacy & Security* and click *Open Anyway* near the bottom.
  You can also run `xattr -dr com.apple.quarantine "/Applications/Codingpass Switch.app"` in Terminal and open it again.
- **Windows**: if SmartScreen shows a blue warning, click *More info → Run anyway*.

Once installed, the app checks for updates by itself (*Settings → About*).

## Getting started

1. Open the app. Until you add a key it opens on the **CodingPass** page; later, click the CodingPass card at the top of the sidebar
2. Paste your API key and click *Save & verify*
3. Under *Set up tools*, select the tools you use and click *Set up*
4. Use `claude`, `codex` and the other tools in your terminal or editor as usual. Restart a tool that is already running so it picks up the new config

> One-click setup rewrites each tool's own config file (for example `~/.claude/settings.json` and `~/.codex/config.toml`). To go back to your previous setup, switch providers in that tool's provider list.

Your key stays on this computer (`~/.codingpass-switch/codingpass.json`) and is only sent to codingpass.ai. *Sign out* removes it.

## Relationship to CC Switch

- Based on CC Switch under the MIT license, with the original copyright notice kept (see [LICENSE](LICENSE))
- App name, bundle identifier, data folder (`~/.codingpass-switch`) and deep-link scheme (`codingpassswitch://`) are all separate from CC Switch, so both can be installed side by side
- Maintenance notes (rebranding, merging upstream, releasing): [CODINGPASS.md](CODINGPASS.md)
