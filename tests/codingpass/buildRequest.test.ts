// Codingpass Switch：一键配置的导入参数要和 CodingPass 控制台「导入到 CC Switch」的规则一致
import { describe, expect, it } from "vitest";
import {
  TOOLS,
  buildRequest,
  usageScriptFor,
} from "@/components/codingpass/CodingPassPanel";

const ORIGIN = "https://codingpass.ai";
const MODELS = { anthropic: "claude-sonnet-5-5", openai: "gpt-6.2-sol" };
const tool = (app: string) => TOOLS.find((t) => t.app === app)!;

describe("buildRequest", () => {
  it("Claude Code / Claude Desktop 用网关根、不带模型", () => {
    for (const app of ["claude", "claude-desktop"]) {
      const r = buildRequest(tool(app), ORIGIN, "cp-live-x", MODELS);
      expect(r.endpoint).toBe(ORIGIN);
      expect(r.model).toBeUndefined();
      expect(r.apiFormat).toBeUndefined();
    }
  });

  it("OpenCode 走 Anthropic 协议，带 /v1 和 Anthropic 模型", () => {
    const r = buildRequest(tool("opencode"), ORIGIN, "cp-live-x", MODELS);
    expect(r.endpoint).toBe(`${ORIGIN}/v1`);
    expect(r.model).toBe(MODELS.anthropic);
    expect(r.apiFormat).toBe("anthropic");
  });

  it("其余工具走 OpenAI 协议，带 /v1 和 OpenAI 模型", () => {
    for (const app of ["codex", "hermes", "pi", "kimi", "dsh"]) {
      const r = buildRequest(tool(app), ORIGIN, "cp-live-x", MODELS);
      expect(r.endpoint).toBe(`${ORIGIN}/v1`);
      expect(r.model).toBe(MODELS.openai);
    }
  });

  it("名字固定、立即启用、带额度脚本", () => {
    const r = buildRequest(tool("codex"), ORIGIN, "cp-live-x", MODELS);
    expect(r).toMatchObject({
      resource: "provider",
      name: "CodingPass",
      apiKey: "cp-live-x",
      enabled: true,
      usageEnabled: true,
    });
    const decoded = new TextDecoder().decode(
      Uint8Array.from(atob(r.usageScript!), (c) => c.charCodeAt(0)),
    );
    expect(decoded).toBe(usageScriptFor(ORIGIN));
  });
});

describe("usageScriptFor", () => {
  it("把 /v1/quota 的三档额度拆成三行", () => {
    // eslint-disable-next-line no-eval
    const script = (0, eval)(usageScriptFor(ORIGIN));
    expect(script.request.url).toBe(`${ORIGIN}/v1/quota`);
    const w = (used: number) => ({
      limit_usd: 10,
      used_usd: used,
      remaining_usd: 10 - used,
      reset_at: null,
    });
    const rows = script.extractor({
      plan: { name: "Plus" },
      quota: { window_5h: w(2.5), week: w(4), month: w(1) },
    });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      planName: "Plus · 5h",
      remaining: 7.5,
      total: 10,
      unit: "USD",
    });
    expect(script.extractor({ plan: null, quota: null }).isValid).toBe(false);
  });
});
