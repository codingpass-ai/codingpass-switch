// Codingpass Switch：侧栏账户卡片和 CodingPass 页面共用的数据（保存的 Key、/v1/quota 额度）
import { useQuery } from "@tanstack/react-query";
import { codingpassApi, type CodingPassQuota } from "@/lib/api/codingpass";

export const CODINGPASS_QUERY_KEY = ["codingpass"] as const;
export const codingpassStateKey = [...CODINGPASS_QUERY_KEY, "state"] as const;
export const codingpassQuotaKey = (apiKey: string | null | undefined) =>
  [...CODINGPASS_QUERY_KEY, "quota", apiKey ?? ""] as const;

/** 额度 5 分钟刷新一次；在 CodingPass 页面点「刷新」会立即重查 */
const QUOTA_REFRESH_MS = 5 * 60 * 1000;

export function useCodingPassState() {
  return useQuery({
    queryKey: codingpassStateKey,
    queryFn: () => codingpassApi.getState(),
    staleTime: Infinity,
  });
}

export function useCodingPassQuota(apiKey: string | null | undefined) {
  return useQuery<CodingPassQuota, string>({
    queryKey: codingpassQuotaKey(apiKey),
    queryFn: () => codingpassApi.checkKey(apiKey!),
    enabled: Boolean(apiKey),
    retry: false,
    staleTime: QUOTA_REFRESH_MS,
    refetchInterval: QUOTA_REFRESH_MS,
  });
}
