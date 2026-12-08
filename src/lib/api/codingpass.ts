// Codingpass Switch：CodingPass 账户（粘贴 API Key）相关调用，后端见 src-tauri/src/codingpass.rs
import { invoke } from "@tauri-apps/api/core";

export interface CodingPassState {
  origin: string;
  apiKey: string | null;
}

export interface QuotaWindow {
  limit_usd: number;
  used_usd: number;
  remaining_usd: number;
  reset_at: string | null;
}

/** `GET /v1/quota` 的响应（字段见 codingpass.ai/docs 额度查询接口） */
export interface CodingPassQuota {
  plan: { id: number; code: string; name: string } | null;
  subscription: {
    status: string;
    billing_period: string;
    period_start: string;
    period_end: string;
  } | null;
  quota: {
    window_5h: QuotaWindow;
    week: QuotaWindow;
    month: QuotaWindow;
  } | null;
  member_budget: QuotaWindow | null;
  wallet: { balance_usd: number; usable_usd: number } | null;
}

export interface PlanModels {
  anthropic: string | null;
  openai: string | null;
}

export const codingpassApi = {
  getState: (): Promise<CodingPassState> => invoke("codingpass_get_state"),
  setKey: (apiKey: string | null): Promise<void> =>
    invoke("codingpass_set_key", { apiKey }),
  /** 失败时抛出字符串：`invalid_key` / `http_<code>: …` / `network: …` */
  checkKey: (apiKey: string): Promise<CodingPassQuota> =>
    invoke("codingpass_check_key", { apiKey }),
  planModels: (planCode: string): Promise<PlanModels> =>
    invoke("codingpass_plan_models", { planCode }),
};
