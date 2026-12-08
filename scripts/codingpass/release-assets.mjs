#!/usr/bin/env node
/**
 * Codingpass Switch 发布产物整理（本机打包脚本和 GitHub Actions 共用）。
 *
 *   node scripts/codingpass/release-assets.mjs collect <平台> <输出目录>
 *     把 Tauri 打出来的安装包按固定文件名复制到输出目录（文件名不带版本号，和兔子助手一样，
 *     这样 `releases/latest/download/<文件名>` 永远指向最新版）。
 *     平台：macos-arm64 | macos-x64 | windows-x64 | linux-x64
 *
 *   node scripts/codingpass/release-assets.mjs manifest <输出目录> <owner/repo> <tag>
 *     按输出目录里已有的更新包和 .sig 生成自动更新清单 latest.json。
 *
 * 产物：
 *   codingpass-switch-macos-arm64.dmg            Apple 芯片
 *   codingpass-switch-macos-x64.dmg              Intel
 *   codingpass-switch-windows-x64.exe / .msi     Windows（exe 是 NSIS 安装包，也是自动更新包）
 *   codingpass-switch-linux-x64.AppImage / .deb / .rpm
 *   *.app.tar.gz / *.sig / latest.json           自动更新用
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const TARGET = path.join(ROOT, "src-tauri/target");
const PREFIX = "codingpass-switch";

/** 在若干个 bundle 目录里找第一个匹配的文件 */
function find(dirs, pattern) {
  for (const dir of dirs) {
    const abs = path.join(TARGET, dir);
    if (!fs.existsSync(abs)) continue;
    const hit = fs
      .readdirSync(abs)
      .filter((f) => pattern.test(f))
      .sort()
      .at(0);
    if (hit) return path.join(abs, hit);
  }
  return null;
}

function copy(src, out, name, { withSig = false, required = true } = {}) {
  if (!src) {
    if (required) throw new Error(`没找到 ${name} 的源文件`);
    return;
  }
  fs.copyFileSync(src, path.join(out, name));
  console.log(`  ${name}  ←  ${path.relative(ROOT, src)}`);
  if (withSig) {
    if (!fs.existsSync(`${src}.sig`))
      throw new Error(`缺少更新签名：${src}.sig`);
    fs.copyFileSync(`${src}.sig`, path.join(out, `${name}.sig`));
  }
}

function collect(platform, out) {
  fs.mkdirSync(out, { recursive: true });
  const mac = (triple, arch) => {
    const base = `${triple}/release/bundle`;
    copy(find([`${base}/dmg`], /\.dmg$/), out, `${PREFIX}-macos-${arch}.dmg`);
    copy(
      find([`${base}/macos`], /\.app\.tar\.gz$/),
      out,
      `${PREFIX}-macos-${arch}.app.tar.gz`,
      { withSig: true },
    );
  };
  switch (platform) {
    case "macos-arm64":
      return mac("aarch64-apple-darwin", "arm64");
    case "macos-x64":
      return mac("x86_64-apple-darwin", "x64");
    case "windows-x64": {
      // 本机交叉编译在 x86_64-pc-windows-msvc/ 下，Windows 上原生编译在 release/ 下
      const roots = ["x86_64-pc-windows-msvc/release/bundle", "release/bundle"];
      copy(
        find(
          roots.map((r) => `${r}/nsis`),
          /-setup\.exe$/,
        ),
        out,
        `${PREFIX}-windows-x64.exe`,
        { withSig: true },
      );
      // MSI 只能在 Windows 上打，本机交叉编译时没有
      copy(
        find(
          roots.map((r) => `${r}/msi`),
          /\.msi$/,
        ),
        out,
        `${PREFIX}-windows-x64.msi`,
        { required: process.platform === "win32" },
      );
      return;
    }
    case "linux-x64": {
      const base = "release/bundle";
      copy(
        find([`${base}/appimage`], /\.AppImage$/),
        out,
        `${PREFIX}-linux-x64.AppImage`,
        {
          withSig: true,
        },
      );
      copy(find([`${base}/deb`], /\.deb$/), out, `${PREFIX}-linux-x64.deb`);
      copy(find([`${base}/rpm`], /\.rpm$/), out, `${PREFIX}-linux-x64.rpm`);
      return;
    }
    default:
      throw new Error(`未知平台：${platform}`);
  }
}

function manifest(out, repo, tag) {
  const version = tag.replace(/^(codingpass-)?v/, "");
  const base = `https://github.com/${repo}/releases/download/${tag}`;
  const entry = (file) => {
    const p = path.join(out, file);
    if (!fs.existsSync(p) || !fs.existsSync(`${p}.sig`)) return null;
    return {
      signature: fs.readFileSync(`${p}.sig`, "utf8").trim(),
      url: `${base}/${file}`,
    };
  };
  const platforms = {};
  const add = (key, file) => {
    const e = entry(file);
    if (e) platforms[key] = e;
  };
  add("darwin-aarch64", `${PREFIX}-macos-arm64.app.tar.gz`);
  add("darwin-x86_64", `${PREFIX}-macos-x64.app.tar.gz`);
  add("windows-x86_64", `${PREFIX}-windows-x64.exe`);
  add("linux-x86_64", `${PREFIX}-linux-x64.AppImage`);
  if (Object.keys(platforms).length === 0) {
    throw new Error(`${out} 里没有任何带 .sig 的更新包`);
  }
  const data = {
    version,
    notes: `Codingpass Switch ${tag}`,
    pub_date: new Date().toISOString(),
    platforms,
  };
  fs.writeFileSync(
    path.join(out, "latest.json"),
    JSON.stringify(data, null, 2) + "\n",
  );
  console.log(`latest.json：${Object.keys(platforms).join(", ")}`);
}

const [cmd, ...args] = process.argv.slice(2);
try {
  if (cmd === "collect" && args.length === 2)
    collect(args[0], path.resolve(args[1]));
  else if (cmd === "manifest" && args.length === 3)
    manifest(path.resolve(args[0]), args[1], args[2]);
  else {
    console.error(
      "用法：release-assets.mjs collect <macos-arm64|macos-x64|windows-x64|linux-x64> <输出目录>\n" +
        "      release-assets.mjs manifest <输出目录> <owner/repo> <tag>",
    );
    process.exit(2);
  }
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exit(1);
}
