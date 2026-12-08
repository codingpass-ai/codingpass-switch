/**
 * Codingpass Switch：侧栏顶部的 CodingPass 账户卡片（应用列表上面，不随列表滚动）。
 *
 * - 没填 Key：橙色描边 + 「点此填写 API Key」+ 闪烁圆点，一眼能看到从哪里开始
 * - 填了 Key：套餐名和 5 小时窗口剩余额度；Key 失效 / 查询失败时给出提示
 * - 收起侧栏时只剩 logo（没填 Key 时角上带橙点），悬停显示同样的状态
 */
import { useTranslation } from "react-i18next";
import { HoverTip } from "@/components/ui/hover-tip";
import { cn } from "@/lib/utils";
import codingpassLogo from "@/assets/icons/logo.svg";
import { useCodingPassQuota, useCodingPassState } from "./useCodingPass";

const TEXT = {
  zh: {
    title: "CodingPass",
    loading: "正在查询额度…",
    noKey: "点此填写 API Key",
    invalid: "Key 无效，点此更换",
    failed: "额度查询失败",
    noPlan: "没有生效中的套餐",
    left: (plan: string, usd: string) => `${plan} · 5 小时剩余 ${usd}`,
  },
  en: {
    title: "CodingPass",
    loading: "Checking quota…",
    noKey: "Click to add your API key",
    invalid: "Invalid key, click to change",
    failed: "Couldn't load quota",
    noPlan: "No active plan",
    left: (plan: string, usd: string) => `${plan} · ${usd} left (5h)`,
  },
};

type Tone = "action" | "danger" | "muted" | "ok";

export function CodingPassSidebarCard({
  collapsed,
  selected,
  onClick,
}: {
  collapsed: boolean;
  selected: boolean;
  onClick: () => void;
}) {
  const { i18n } = useTranslation();
  const tx = i18n.language?.startsWith("zh") ? TEXT.zh : TEXT.en;
  const state = useCodingPassState();
  const apiKey = state.data?.apiKey ?? null;
  const quota = useCodingPassQuota(apiKey);

  let status: string;
  let tone: Tone;
  if (state.isLoading || (apiKey && quota.isLoading)) {
    status = tx.loading;
    tone = "muted";
  } else if (!apiKey) {
    status = tx.noKey;
    tone = "action";
  } else if (quota.error) {
    const invalid = String(quota.error) === "invalid_key";
    status = invalid ? tx.invalid : tx.failed;
    tone = invalid ? "danger" : "muted";
  } else if (!quota.data?.plan || !quota.data.quota) {
    status = tx.noPlan;
    tone = "danger";
  } else {
    const left = quota.data.quota.window_5h.remaining_usd ?? 0;
    status = tx.left(quota.data.plan.name, `$${left.toFixed(2)}`);
    tone = "ok";
  }
  const needsAction = tone === "action" || tone === "danger";

  const logo = (size: string) => (
    <span aria-hidden="true" className="relative flex shrink-0">
      <img src={codingpassLogo} alt="" className={cn(size, "rounded-md")} />
      {needsAction && (
        <span
          className={cn(
            "absolute -end-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-sidebar",
            tone === "danger" ? "bg-danger" : "bg-[#FF5A1F] animate-pulse",
          )}
        />
      )}
    </span>
  );

  if (collapsed) {
    return (
      <HoverTip
        content={`${tx.title} · ${status}`}
        side="right"
        disableHoverableContent
      >
        <button
          type="button"
          onClick={onClick}
          aria-label={`${tx.title} · ${status}`}
          aria-current={selected ? "page" : undefined}
          className={cn(
            "mx-auto mb-1.5 flex h-9 w-rail-item shrink-0 items-center justify-center rounded-control transition-colors hover:bg-subtle",
            selected && "bg-selected hover:bg-selected",
          )}
        >
          {logo("h-6 w-6")}
        </button>
      </HoverTip>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={selected ? "page" : undefined}
      className={cn(
        "mx-2 mb-2 flex shrink-0 items-center gap-2.5 rounded-lg border px-2.5 py-2 text-start transition-colors",
        tone === "action"
          ? "border-[#FF5A1F]/60 bg-[#FF5A1F]/10 hover:bg-[#FF5A1F]/15"
          : "border-border bg-surface hover:bg-subtle",
        selected &&
          tone !== "action" &&
          "border-selected bg-selected hover:bg-selected",
        selected && tone === "action" && "ring-2 ring-[#FF5A1F]/40",
      )}
    >
      {logo("h-7 w-7")}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body font-semibold text-fg-1">{tx.title}</span>
        <span
          className={cn(
            "truncate text-caption",
            tone === "action" && "font-medium text-[#E8501A]",
            tone === "danger" && "text-danger-text",
            tone === "muted" && "text-fg-3",
            tone === "ok" && "text-fg-2",
          )}
        >
          {status}
        </span>
      </span>
    </button>
  );
}
