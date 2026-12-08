/**
 * Codingpass Switch：CodingPass 账户页（侧栏「CodingPass」）。
 *
 * - 粘贴 CodingPass 控制台的 API Key → 用 `/v1/quota` 校验，显示套餐、到期时间、5 小时 / 周 / 月额度
 * - 「一键配置」：对勾选的每个工具调用一次深链导入命令（`import_from_deeplink_unified`），
 *   由 cc-switch 后端拼各工具的配置并立即切换；之前导入过的同名「CodingPass」供应商随后删除，不会越积越多
 * - endpoint / model 规则与 CodingPass 控制台的「导入到 CC Switch」一致
 *   （codingpass-honox `app/components/console/CcSwitch.tsx`）：
 *   Claude Code / Claude Desktop 用网关根、不带模型；OpenCode 走 Anthropic 协议带 /v1；其余走 OpenAI 协议带 /v1
 * - 每个导入的供应商都预置用量脚本（同一个 `/v1/quota`），供应商卡片上直接显示剩余额度
 *
 * 文案只做中文和英文（其余语言显示英文），不进 i18n 词典，免得和上游的语言文件冲突。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  RefreshCw,
  Wand2,
  XCircle,
} from "lucide-react";
import { AppPageHeader } from "@/components/shell/AppPageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import { settingsApi, type AppId } from "@/lib/api";
import { providersApi } from "@/lib/api/providers";
import { deeplinkApi, type DeepLinkImportRequest } from "@/lib/api/deeplink";
import {
  codingpassApi,
  type CodingPassQuota,
  type PlanModels,
  type QuotaWindow,
} from "@/lib/api/codingpass";
import { codingpassQuotaKey, codingpassStateKey } from "./useCodingPass";
import { appHas } from "@/config/appSpecs";
import { refreshAdditiveLiveState } from "@/lib/query/additiveLiveState";
import { cn } from "@/lib/utils";

const PROVIDER_NAME = "CodingPass";

type ModelKind = "anthropic" | "openai";

interface ToolDef {
  app: NonNullable<DeepLinkImportRequest["app"]> & AppId;
  label: string;
  /** 需要套餐里有哪家的模型 */
  needs: ModelKind;
  defaultOn?: boolean;
}

export const TOOLS: ToolDef[] = [
  { app: "claude", label: "Claude Code", needs: "anthropic", defaultOn: true },
  { app: "codex", label: "Codex", needs: "openai", defaultOn: true },
  { app: "claude-desktop", label: "Claude Desktop", needs: "anthropic" },
  { app: "opencode", label: "OpenCode", needs: "anthropic" },
  { app: "hermes", label: "Hermes", needs: "openai" },
  { app: "pi", label: "Pi", needs: "openai" },
  { app: "kimi", label: "Kimi Code", needs: "openai" },
  { app: "dsh", label: "DeepSeek Harness", needs: "openai" },
];

const TEXT = {
  zh: {
    title: "CodingPass",
    keyTitle: "填写 CodingPass API Key",
    intro:
      "粘贴 CodingPass 的 API Key，即可查看套餐额度，并一键配置到 Claude Code、Codex 等工具。",
    keyLabel: "API Key",
    keyPlaceholder: "cp-live-…",
    getKey: "去控制台获取 Key",
    save: "保存并校验",
    checking: "校验中…",
    invalidKey: "Key 无效或已吊销，请到控制台复制一把有效的 Key",
    networkError: "连不上 CodingPass，请检查网络或代理设置",
    change: "更换 Key",
    remove: "移除 Key",
    refresh: "刷新",
    plan: "套餐",
    noPlan: "这把 Key 所在账户没有生效中的套餐",
    subscribe: "去订阅",
    status: "状态",
    expires: "本期到",
    window5h: "5 小时",
    week: "本周",
    month: "本月",
    memberBudget: "团队给你的月上限",
    wallet: "团队余额",
    remaining: "剩余",
    resetsAt: "重置",
    toolsTitle: "一键配置到工具",
    toolsHint:
      "会为勾选的工具添加名为「CodingPass」的供应商并立即切换；之前一键配置过的会被替换。",
    unavailable: "套餐不含所需模型",
    configure: "一键配置",
    configuring: "配置中…",
    configured: "已配置",
    failed: "失败",
    doneAll: "已全部配置完成",
    donePartial: "部分工具配置失败",
    nothingSelected: "先勾选要配置的工具",
    statuses: {
      active: "生效中",
      trialing: "试用中",
      past_due: "待付款",
      canceled: "已取消",
      expired: "已过期",
    } as Record<string, string>,
  },
  en: {
    title: "CodingPass",
    keyTitle: "Add your CodingPass API key",
    intro:
      "Paste your CodingPass API key to see your plan and quota, and set up Claude Code, Codex and more in one click.",
    keyLabel: "API key",
    keyPlaceholder: "cp-live-…",
    getKey: "Get a key in the console",
    save: "Save & verify",
    checking: "Verifying…",
    invalidKey:
      "This key is invalid or revoked. Copy an active key from the console.",
    networkError:
      "Can't reach CodingPass. Check your network or proxy settings.",
    change: "Change key",
    remove: "Remove key",
    refresh: "Refresh",
    plan: "Plan",
    noPlan: "The account behind this key has no active plan",
    subscribe: "Subscribe",
    status: "Status",
    expires: "Current period ends",
    window5h: "5 hours",
    week: "This week",
    month: "This month",
    memberBudget: "Team monthly cap",
    wallet: "Team balance",
    remaining: "left",
    resetsAt: "resets",
    toolsTitle: "Set up tools",
    toolsHint:
      "Adds a provider named “CodingPass” to each selected tool and switches to it. A previous one-click setup is replaced.",
    unavailable: "Plan has no matching models",
    configure: "Set up",
    configuring: "Setting up…",
    configured: "Done",
    failed: "Failed",
    doneAll: "All tools are set up",
    donePartial: "Some tools could not be set up",
    nothingSelected: "Select at least one tool",
    statuses: {} as Record<string, string>,
  },
};

type Texts = (typeof TEXT)["zh"];

/** 每个供应商卡片上的额度：同一个 /v1/quota，三档各一行 */
export function usageScriptFor(origin: string): string {
  return `({
  request: {
    url: "${origin}/v1/quota",
    method: "GET",
    headers: { "Authorization": "Bearer {{apiKey}}" }
  },
  extractor: function (r) {
    if (!r || !r.plan || !r.quota) {
      return { isValid: false, invalidMessage: "No active CodingPass plan" };
    }
    var round = function (v) { return Math.round((v || 0) * 100) / 100; };
    var row = function (label, w) {
      return {
        planName: r.plan.name + " · " + label,
        remaining: round(w.remaining_usd),
        used: round(w.used_usd),
        total: round(w.limit_usd),
        unit: "USD"
      };
    };
    return [row("5h", r.quota.window_5h), row("Week", r.quota.week), row("Month", r.quota.month)];
  }
})`;
}

function base64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

export function buildRequest(
  tool: ToolDef,
  origin: string,
  apiKey: string,
  models: PlanModels,
): DeepLinkImportRequest {
  const anthropicTool = tool.app === "claude" || tool.app === "claude-desktop";
  const request: DeepLinkImportRequest = {
    version: "v1",
    resource: "provider",
    app: tool.app,
    name: PROVIDER_NAME,
    homepage: origin,
    endpoint: anthropicTool ? origin : `${origin}/v1`,
    apiKey,
    enabled: true,
    usageEnabled: true,
    usageScript: base64Utf8(usageScriptFor(origin)),
    usageAutoInterval: 5,
  };
  if (tool.app === "opencode") {
    request.model = models.anthropic ?? undefined;
    request.apiFormat = "anthropic";
  } else if (!anthropicTool) {
    request.model = models.openai ?? undefined;
  }
  return request;
}

function fmtUsd(v: number | undefined | null): string {
  return `$${(Math.round((v ?? 0) * 100) / 100).toFixed(2)}`;
}

function fmtTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function errorText(err: unknown, tx: Texts): string {
  const msg =
    typeof err === "string" ? err : String((err as Error)?.message ?? err);
  if (msg === "invalid_key") return tx.invalidKey;
  if (msg.startsWith("network:")) return tx.networkError;
  return msg;
}

function QuotaBar({
  label,
  w,
  tx,
  locale,
}: {
  label: string;
  w: QuotaWindow;
  tx: Texts;
  locale: string;
}) {
  const pct =
    w.limit_usd > 0
      ? Math.min(100, Math.max(0, (w.used_usd / w.limit_usd) * 100))
      : 0;
  const tone =
    pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-warning" : "bg-primary";
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-body">
        <span className="text-fg-1">{label}</span>
        <span className="text-fg-2 tabular-nums">
          {tx.remaining} {fmtUsd(w.remaining_usd)} / {fmtUsd(w.limit_usd)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
        <div
          className={cn("h-full rounded-full", tone)}
          style={{ width: `${pct}%` }}
        />
      </div>
      {w.reset_at && (
        <div className="text-caption text-fg-3">
          {tx.resetsAt} {fmtTime(w.reset_at, locale)}
        </div>
      )}
    </div>
  );
}

type ToolResult = { ok: true } | { ok: false; error: string };

export function CodingPassPanel() {
  const { i18n } = useTranslation();
  const lang = i18n.language?.startsWith("zh") ? "zh" : "en";
  const tx: Texts = { ...TEXT.en, ...TEXT[lang] };
  const locale = lang === "zh" ? "zh-CN" : "en-US";
  const queryClient = useQueryClient();

  const [origin, setOrigin] = useState("https://codingpass.ai");
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quota, setQuota] = useState<CodingPassQuota | null>(null);
  const [models, setModels] = useState<PlanModels | null>(null);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(TOOLS.filter((t) => t.defaultOn).map((t) => t.app)),
  );
  const [configuring, setConfiguring] = useState(false);
  const [results, setResults] = useState<Record<string, ToolResult>>({});

  const verify = useCallback(
    async (key: string) => {
      setChecking(true);
      setError(null);
      try {
        const q = await codingpassApi.checkKey(key);
        setQuota(q);
        // 侧栏账户卡片读的是同一份缓存
        queryClient.setQueryData(codingpassQuotaKey(key), q);
        setModels(
          q.plan?.code
            ? await codingpassApi
                .planModels(q.plan.code)
                .catch(() => ({ anthropic: null, openai: null }))
            : { anthropic: null, openai: null },
        );
        return true;
      } catch (err) {
        setQuota(null);
        setModels(null);
        setError(errorText(err, tx));
        return false;
      } finally {
        setChecking(false);
      }
    },
    [lang, queryClient],
  );

  useEffect(() => {
    let cancelled = false;
    void codingpassApi
      .getState()
      .then(async (state) => {
        if (cancelled) return;
        setOrigin(state.origin);
        setSavedKey(state.apiKey);
        if (state.apiKey) await verify(state.apiKey);
        else setEditing(true);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [verify]);

  const save = async () => {
    const key = draft.trim();
    if (!key) return;
    if (await verify(key)) {
      await codingpassApi.setKey(key);
      await queryClient.invalidateQueries({ queryKey: codingpassStateKey });
      setSavedKey(key);
      setDraft("");
      setEditing(false);
      setResults({});
    }
  };

  const removeKey = async () => {
    await codingpassApi.setKey(null);
    await queryClient.invalidateQueries({ queryKey: codingpassStateKey });
    setSavedKey(null);
    setQuota(null);
    setModels(null);
    setError(null);
    setResults({});
    setEditing(true);
  };

  const available = useCallback(
    (tool: ToolDef) => Boolean(models && models[tool.needs]),
    [models],
  );

  const toConfigure = useMemo(
    () => TOOLS.filter((t) => selected.has(t.app) && available(t)),
    [selected, available],
  );

  const configure = async () => {
    if (!savedKey || !models) return;
    if (toConfigure.length === 0) {
      toast.error(tx.nothingSelected);
      return;
    }
    setConfiguring(true);
    const next: Record<string, ToolResult> = {};
    for (const tool of toConfigure) {
      try {
        // 之前一键配置过的同名供应商：导入并切换到新的之后再删，避免删到当前正在用的
        const before = await providersApi.getAll(tool.app).catch(() => ({}));
        const oldIds = Object.values(before)
          .filter((p) => p.name === PROVIDER_NAME)
          .map((p) => p.id);
        const result = await deeplinkApi.importFromDeeplink(
          buildRequest(tool, origin, savedKey, models),
        );
        const newId = result.type === "provider" ? result.id : null;
        for (const id of oldIds) {
          if (id === newId) continue;
          await providersApi.delete(id, tool.app).catch((e) => {
            console.warn(`[codingpass] delete old provider ${id} failed`, e);
          });
        }
        await queryClient.invalidateQueries({
          queryKey: ["providers", tool.app],
        });
        if (appHas(tool.app, "additive")) {
          await refreshAdditiveLiveState(queryClient, tool.app);
        }
        if (tool.app === "opencode") {
          await queryClient.invalidateQueries({
            queryKey: ["opencode", "runtime-models"],
          });
        }
        next[tool.app] = { ok: true };
      } catch (err) {
        next[tool.app] = { ok: false, error: errorText(err, tx) };
      }
      setResults({ ...next });
    }
    try {
      await providersApi.updateTrayMenu();
    } catch {
      // 托盘刷新失败不影响配置结果
    }
    setConfiguring(false);
    const failed = Object.values(next).filter((r) => !r.ok).length;
    if (failed === 0) toast.success(tx.doneAll);
    else toast.error(tx.donePartial);
  };

  const openExternal = (path: string) =>
    void settingsApi.openExternal(`${origin}${path}`);

  const maskedKey = savedKey
    ? showKey
      ? savedKey
      : `${savedKey.slice(0, 12)}••••••${savedKey.slice(-4)}`
    : "";

  return (
    <>
      <AppPageHeader
        icon={<Wand2 className="h-5 w-5" strokeWidth={1.5} />}
        title={tx.title}
        actions={
          savedKey && !editing ? (
            <Button
              variant="outline"
              size="sm"
              disabled={checking}
              onClick={() => void verify(savedKey)}
            >
              <RefreshCw
                className={cn("me-1.5 h-4 w-4", checking && "animate-spin")}
              />
              {tx.refresh}
            </Button>
          ) : undefined
        }
      />
      <div
        id="main-content"
        className="min-h-0 flex-1 overflow-y-auto scroll-stable"
      >
        <div className="mx-auto max-w-3xl space-y-5 px-6 pb-10 pt-4">
          {loading ? (
            <div className="flex items-center gap-2 text-body text-fg-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              {tx.checking}
            </div>
          ) : (
            <>
              {/* Key */}
              <section
                className={cn(
                  "space-y-3 rounded-lg border p-4",
                  editing || !savedKey
                    ? "border-[#FF5A1F]/60 bg-[#FF5A1F]/5 p-5"
                    : "border-border",
                )}
              >
                {editing || !savedKey ? (
                  <>
                    <div>
                      <div className="text-title font-semibold text-fg-1">
                        {tx.keyTitle}
                      </div>
                      <p className="mt-1 text-body text-fg-2">{tx.intro}</p>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        type={showKey ? "text" : "password"}
                        autoFocus
                        spellCheck={false}
                        autoComplete="off"
                        placeholder={tx.keyPlaceholder}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && void save()}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setShowKey((v) => !v)}
                        aria-label="toggle"
                      >
                        {showKey ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        disabled={!draft.trim() || checking}
                        onClick={() => void save()}
                      >
                        {checking && (
                          <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                        )}
                        {checking ? tx.checking : tx.save}
                      </Button>
                    </div>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-caption text-primary hover:underline"
                        onClick={() => openExternal("/app/keys")}
                      >
                        {tx.getKey}
                        <ExternalLink className="h-3 w-3" />
                      </button>
                      {savedKey && (
                        <button
                          type="button"
                          className="text-caption text-fg-3 hover:text-fg-1"
                          onClick={() => {
                            setEditing(false);
                            setDraft("");
                            setError(null);
                            void verify(savedKey);
                          }}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-caption text-fg-3">
                        {tx.keyLabel}
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="selectable truncate text-body text-fg-1">
                          {maskedKey}
                        </code>
                        <button
                          type="button"
                          className="text-fg-3 hover:text-fg-1"
                          onClick={() => setShowKey((v) => !v)}
                          aria-label="toggle"
                        >
                          {showKey ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditing(true)}
                      >
                        {tx.change}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void removeKey()}
                      >
                        <LogOut className="me-1.5 h-4 w-4" />
                        {tx.remove}
                      </Button>
                    </div>
                  </div>
                )}
                {error && (
                  <div className="selectable rounded-lg bg-danger-soft px-3 py-2 text-caption text-danger-text">
                    {error}
                  </div>
                )}
              </section>

              {/* 套餐与额度 */}
              {quota && (
                <section className="space-y-4 rounded-lg border border-border p-4">
                  {quota.plan && quota.quota ? (
                    <>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="text-title font-semibold text-fg-1">
                          {quota.plan.name}
                        </div>
                        {quota.subscription && (
                          <div className="text-caption text-fg-2">
                            {tx.statuses[quota.subscription.status] ??
                              quota.subscription.status}
                            {" · "}
                            {tx.expires}{" "}
                            {fmtTime(quota.subscription.period_end, locale)}
                          </div>
                        )}
                      </div>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <QuotaBar
                          label={tx.window5h}
                          w={quota.quota.window_5h}
                          tx={tx}
                          locale={locale}
                        />
                        <QuotaBar
                          label={tx.week}
                          w={quota.quota.week}
                          tx={tx}
                          locale={locale}
                        />
                        <QuotaBar
                          label={tx.month}
                          w={quota.quota.month}
                          tx={tx}
                          locale={locale}
                        />
                      </div>
                      {quota.member_budget && (
                        <QuotaBar
                          label={tx.memberBudget}
                          w={quota.member_budget}
                          tx={tx}
                          locale={locale}
                        />
                      )}
                      {quota.wallet && (
                        <div className="text-caption text-fg-2">
                          {tx.wallet} {fmtUsd(quota.wallet.balance_usd)}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-body text-fg-2">{tx.noPlan}</span>
                      <Button
                        size="sm"
                        onClick={() => openExternal("/pricing")}
                      >
                        {tx.subscribe}
                      </Button>
                    </div>
                  )}
                </section>
              )}

              {/* 一键配置 */}
              {quota?.plan && models && (
                <section className="space-y-3 rounded-lg border border-border p-4">
                  <div>
                    <div className="text-body font-medium text-fg-1">
                      {tx.toolsTitle}
                    </div>
                    <p className="mt-0.5 text-caption text-fg-3">
                      {tx.toolsHint}
                    </p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {TOOLS.map((tool) => {
                      const ok = available(tool);
                      const result = results[tool.app];
                      return (
                        <label
                          key={tool.app}
                          className={cn(
                            "flex items-center gap-2.5 rounded-lg border border-border px-3 py-2",
                            ok
                              ? "cursor-pointer hover:bg-subtle"
                              : "opacity-50",
                          )}
                        >
                          <Checkbox
                            disabled={!ok || configuring}
                            checked={ok && selected.has(tool.app)}
                            onCheckedChange={(v) =>
                              setSelected((prev) => {
                                const s = new Set(prev);
                                if (v) s.add(tool.app);
                                else s.delete(tool.app);
                                return s;
                              })
                            }
                          />
                          <span className="flex-1 text-body text-fg-1">
                            {tool.label}
                          </span>
                          {!ok && (
                            <span className="text-caption text-fg-3">
                              {tx.unavailable}
                            </span>
                          )}
                          {result?.ok && (
                            <span className="inline-flex items-center gap-1 text-caption text-success-text">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {tx.configured}
                            </span>
                          )}
                          {result && !result.ok && (
                            <span
                              className="inline-flex items-center gap-1 text-caption text-danger-text"
                              title={result.error}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              {tx.failed}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                  {Object.entries(results).some(([, r]) => !r.ok) && (
                    <div className="selectable space-y-1 rounded-lg bg-danger-soft px-3 py-2 text-caption text-danger-text">
                      {Object.entries(results)
                        .filter(([, r]) => !r.ok)
                        .map(([app, r]) => (
                          <div key={app}>
                            {TOOLS.find((t) => t.app === app)?.label}:{" "}
                            {(r as { error: string }).error}
                          </div>
                        ))}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <Button
                      disabled={configuring || toConfigure.length === 0}
                      onClick={() => void configure()}
                    >
                      {configuring && (
                        <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                      )}
                      {configuring ? tx.configuring : tx.configure}
                    </Button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
