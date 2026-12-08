#!/usr/bin/env node
/**
 * Codingpass Switch 改品牌脚本：把上游 cc-switch 的名字、标识、协议、数据目录、更新地址、图标换成自己的。
 *
 * 幂等，可以反复跑。合并上游之后：品牌相关的冲突一律取上游版本（git checkout --theirs），再跑一遍本脚本。
 *
 *   node scripts/codingpass/rebrand.mjs            # 改品牌（不重新生成图标）
 *   node scripts/codingpass/rebrand.mjs --icons    # 同时用 scripts/codingpass/icon.png 重新生成应用图标
 *
 * 环境变量：
 *   CP_GITHUB_REPO   发布用的 GitHub 仓库（owner/name），默认见下方 DEFAULT_REPO
 *   CP_UPDATER_PUBKEY_FILE  更新签名公钥文件，默认 ~/.tauri/codingpass-switch.key.pub（不存在就保留现有公钥并提示）
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const HERE = path.join(ROOT, "scripts/codingpass");

// ── 配置 ─────────────────────────────────────────────────────────────────
const DEFAULT_REPO = "codingpass-ai/codingpass-switch";
const REPO = process.env.CP_GITHUB_REPO || DEFAULT_REPO;
const PRODUCT = "Codingpass Switch";
const IDENTIFIER = "ai.codingpass.switch";
const SCHEME = "codingpassswitch";
const BIN = "codingpass-switch";
const DATA_DIR = ".codingpass-switch";
const SITE = "https://codingpass.ai";
const PUBKEY_FILE =
  process.env.CP_UPDATER_PUBKEY_FILE ||
  path.join(os.homedir(), ".tauri/codingpass-switch.key.pub");
const REPO_URL = `https://github.com/${REPO}`;

// ── 工具 ─────────────────────────────────────────────────────────────────
let changedFiles = 0;
const formatQueue = [];
const rel = (p) => path.relative(ROOT, p);

function rewrite(file, fn) {
  const abs = path.join(ROOT, file);
  if (!fs.existsSync(abs)) {
    console.warn(`  ! 不存在，跳过：${file}`);
    return;
  }
  const before = fs.readFileSync(abs, "utf8");
  const after = fn(before);
  if (after !== before) {
    fs.writeFileSync(abs, after);
    changedFiles++;
    if (/\.(ts|tsx|js|mjs)$/.test(file) && !file.startsWith("src-tauri/")) {
      formatQueue.push(file);
    }
  }
}

function editJson(file, fn) {
  rewrite(file, (text) => {
    const data = JSON.parse(text);
    fn(data);
    return JSON.stringify(data, null, 2) + "\n";
  });
}

function trackedFiles(...pathspecs) {
  return execFileSync("git", ["ls-files", "-z", "--", ...pathspecs], {
    cwd: ROOT,
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
}

// ── 1. 全局文本替换（应用代码、测试、界面文案） ────────────────────────────
// 只碰用户能看到的名字和身份相关的值；内部模块名、环境变量名、写进各工具配置里的
// 内部 id（如 Codex 的 `cc-switch-official`）都不动，免得和上游的逻辑 / 测试对不上。
const TEXT_RULES = [
  // 上游仓库的发布页、仓库主页 → 自己的仓库（注释里的 issue 引用不动）
  [
    /https:\/\/github\.com\/farion1231\/cc-switch\/releases/g,
    `${REPO_URL}/releases`,
  ],
  [/https:\/\/github\.com\/farion1231\/cc-switch(?=["'`])/g, REPO_URL],
  // 便携版压缩包文件名
  [/CC-Switch-v/g, "Codingpass-Switch-v"],
  // 官网更新日志 → GitHub Releases（测试里写死的地址也跟着改，和 whatsNew.ts 的规则一致）
  [
    /https:\/\/(?:ccswitch\.io|codingpass\.ai)\/(?:zh|en|ja)\/changelog\/([0-9][0-9A-Za-z.-]*)/g,
    `${REPO_URL}/releases/tag/v$1`,
  ],
  [
    /https:\/\/(?:ccswitch\.io|codingpass\.ai)\/(?:zh|en|ja)\/changelog/g,
    `${REPO_URL}/releases`,
  ],
  // 官网 → codingpass.ai
  [
    /https:\/\/ccswitch\.io\/\$\{siteLanguage\}\/changelog/g,
    `${REPO_URL}/releases`,
  ],
  [/https:\/\/ccswitch\.io/g, SITE],
  // 「启动时访问 dl.ccswitch.io（备用 github.com）」类文案：只剩 github.com
  [/dl\.ccswitch\.io\s*[（(][^）)]*github\.com[^）)]*[）)]/g, "github.com"],
  [/dl\.ccswitch\.io/g, "github.com"],
  // 深链协议
  [/ccswitch:\/\//g, `${SCHEME}://`],
  // 名字
  [/CC Switch/g, PRODUCT],
  // 数据目录 ~/.cc-switch（前面不能紧挨标识符字符，避免改到 `model_providers.cc-switch-official` 这类内部 id）
  [/(?<![A-Za-z0-9_])\.cc-switch/g, DATA_DIR],
];

const TEXT_FILES = trackedFiles(
  "src",
  "src-tauri/src",
  "src-tauri/tests",
  "tests",
  "src-tauri/Info.plist",
  "src-tauri/desktop",
  "src-tauri/tauri.windows.conf.json",
).filter(
  (f) =>
    /\.(ts|tsx|js|mjs|rs|json|html|hbs|plist|css)$/.test(f) &&
    !f.startsWith("scripts/codingpass/") &&
    !f.startsWith("src/components/codingpass/"),
);

console.log(`文本替换：扫描 ${TEXT_FILES.length} 个文件`);
for (const file of TEXT_FILES) {
  rewrite(file, (text) =>
    TEXT_RULES.reduce((acc, [re, to]) => acc.replace(re, to), text),
  );
}

// whatsNew：官网更新日志 → 对应版本的 GitHub Release
rewrite("src/lib/whatsNew.ts", (t) =>
  t.replace(
    /  const siteLanguage = language === "zh-TW" \? "zh" : language;\n  const base = `[^`]*`;\n  return version \? `\$\{base\}\/\$\{version\}` : base;/,
    "  void language;\n  const base = `" +
      REPO_URL +
      "/releases`;\n  return version ? `${base}/tag/v${version}` : base;",
  ),
);

// ── 2. 深链协议校验（parser.rs）和 Info.plist 里的协议名 ─────────────────────
rewrite("src-tauri/src/deeplink/parser.rs", (t) =>
  t
    .replace(/scheme != "ccswitch"/g, `scheme != "${SCHEME}"`)
    .replace(/expected 'ccswitch'/g, `expected '${SCHEME}'`),
);
rewrite("src-tauri/Info.plist", (t) =>
  t.replace(/<string>ccswitch<\/string>/g, `<string>${SCHEME}</string>`),
);

// ── 3. tauri.conf.json ───────────────────────────────────────────────────
let pubkey = null;
if (fs.existsSync(PUBKEY_FILE)) {
  pubkey = fs.readFileSync(PUBKEY_FILE, "utf8").trim();
} else {
  console.warn(
    `  ! 没找到更新签名公钥 ${PUBKEY_FILE}，tauri.conf.json 的 updater.pubkey 保持不变。\n` +
      "    先运行：pnpm tauri signer generate -w ~/.tauri/codingpass-switch.key",
  );
}
editJson("src-tauri/tauri.conf.json", (c) => {
  c.productName = PRODUCT;
  c.identifier = IDENTIFIER;
  c.plugins ??= {};
  c.plugins["deep-link"] = { desktop: { schemes: [SCHEME] } };
  c.plugins.updater ??= {};
  c.plugins.updater.endpoints = [
    `${REPO_URL}/releases/latest/download/latest.json`,
  ];
  if (pubkey) c.plugins.updater.pubkey = pubkey;
  // 我们只在 macOS 上交叉打 Windows NSIS 包；MSI 用固定的 upgradeCode，免得和 CC Switch 的 MSI 互相升级
  c.bundle.windows ??= {};
  c.bundle.windows.wix ??= {};
  c.bundle.windows.wix.upgradeCode = "6b0f5f3e-4d2a-4c1e-9a3b-c0d1a9e5f7b2";
});

// ── 4. 二进制名（Cargo [[bin]]、WiX 关进程目标、Linux 名称） ────────────────
rewrite("src-tauri/Cargo.toml", (t) =>
  t.replace(/(\[\[bin\]\]\s*\nname = )"cc-switch"/, `$1"${BIN}"`),
);
rewrite("src-tauri/wix/per-user-main.wxs", (t) =>
  t.replace(/Target="cc-switch\.exe"/g, `Target="${BIN}.exe"`),
);
editJson("src-tauri/tauri.linux.conf.json", (c) => {
  c.productName = BIN;
});

// ── 5. 界面 logo、macOS 菜单栏图标、应用图标 ────────────────────────────────
function copyAsset(from, to) {
  const src = path.join(HERE, from);
  const dst = path.join(ROOT, to);
  if (
    !fs
      .readFileSync(src)
      .equals(fs.existsSync(dst) ? fs.readFileSync(dst) : Buffer.alloc(0))
  ) {
    fs.copyFileSync(src, dst);
    changedFiles++;
  }
}
copyAsset("logo.svg", "src/assets/icons/logo.svg");
copyAsset("tray.png", "src-tauri/icons/tray/macos/statusbar_template_3x.png");

if (process.argv.includes("--icons")) {
  console.log("重新生成应用图标（pnpm tauri icon）…");
  execFileSync("pnpm", ["tauri", "icon", path.join(HERE, "icon.png")], {
    cwd: ROOT,
    stdio: "inherit",
  });
}

// 替换后行变长，按仓库的 prettier 配置重新格式化
if (formatQueue.length > 0) {
  execFileSync("pnpm", ["exec", "prettier", "--write", ...formatQueue], {
    cwd: ROOT,
    stdio: "ignore",
  });
}

// ── 6. 检查：不该残留的东西 ───────────────────────────────────────────────
let leftovers = "";
try {
  leftovers = execFileSync(
    "git",
    [
      "grep",
      "-n",
      "-I",
      "-E",
      "CC Switch|ccswitch://|dl\\.ccswitch\\.io|com\\.ccswitch\\.desktop",
      "--",
      "src",
      "src-tauri/src",
      "src-tauri/tauri.conf.json",
      "src-tauri/Info.plist",
    ],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ).trim();
} catch {
  // git grep 没有匹配时退出码为 1
}
console.log(`完成：改动 ${changedFiles} 个文件；仓库 ${REPO}`);
if (leftovers) {
  console.warn("仍有残留（看一下是否需要处理）：\n" + leftovers);
}
