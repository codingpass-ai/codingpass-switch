//! CodingPass 账户（Codingpass Switch 自有功能，不属于上游 cc-switch）。
//!
//! 「登录」就是粘贴 CodingPass 控制台里的 API Key：
//! - Key 存在 `<app_config_dir>/codingpass.json`（只在本机，Unix 上 0600）
//! - `GET {origin}/v1/quota` 用 Key 查套餐、订阅和 5 小时 / 周 / 月额度（不消耗额度，Key 无效返回 401）
//! - `GET {origin}/api/public/catalog` 公开目录，按套餐取第一个 Anthropic / OpenAI 模型
//!   （和 CodingPass 控制台 `ToolSetup.tsx` 的 `usePlanModels` 同一规则）
//!
//! 请求走 Rust 侧（不受 WebView 的 CORS 限制），并沿用应用的全局代理设置。
//! 服务器地址默认 `https://codingpass.ai`，调试时可用环境变量 `CODINGPASS_ORIGIN` 改成测试服。

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::time::Duration;

const DEFAULT_ORIGIN: &str = "https://codingpass.ai";
const STORE_FILE: &str = "codingpass.json";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(15);

fn origin() -> String {
    std::env::var("CODINGPASS_ORIGIN")
        .ok()
        .map(|s| s.trim().trim_end_matches('/').to_string())
        .filter(|s| s.starts_with("https://") || s.starts_with("http://"))
        .unwrap_or_else(|| DEFAULT_ORIGIN.to_string())
}

fn store_path() -> PathBuf {
    crate::config::get_app_config_dir().join(STORE_FILE)
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Store {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    api_key: Option<String>,
}

fn read_store() -> Store {
    std::fs::read_to_string(store_path())
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn write_store(store: &Store) -> Result<(), String> {
    let path = store_path();
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("创建目录失败: {e}"))?;
    }
    let text = serde_json::to_string_pretty(store).map_err(|e| e.to_string())?;
    std::fs::write(&path, text).map_err(|e| format!("保存失败: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CodingPassState {
    pub origin: String,
    pub api_key: Option<String>,
}

/// 当前服务器地址和保存的 Key
#[tauri::command]
pub fn codingpass_get_state() -> CodingPassState {
    CodingPassState {
        origin: origin(),
        api_key: read_store().api_key.filter(|k| !k.is_empty()),
    }
}

/// 保存（传 None 或空串即清除）Key
#[tauri::command]
pub fn codingpass_set_key(api_key: Option<String>) -> Result<(), String> {
    let api_key = api_key
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty());
    write_store(&Store { api_key })
}

/// 用 Key 查 `/v1/quota`，原样返回响应 JSON。
/// 错误：`invalid_key`（401）、`http_<状态码>: <正文>`、`network: <原因>`。
#[tauri::command]
pub async fn codingpass_check_key(api_key: String) -> Result<Value, String> {
    let api_key = api_key.trim();
    if api_key.is_empty() {
        return Err("invalid_key".to_string());
    }
    let url = format!("{}/v1/quota", origin());
    let response = crate::proxy::http_client::get_for_url(&url)
        .get(&url)
        .bearer_auth(api_key)
        .timeout(REQUEST_TIMEOUT)
        .send()
        .await
        .map_err(|e| format!("network: {e}"))?;
    let status = response.status();
    if status.as_u16() == 401 || status.as_u16() == 403 {
        return Err("invalid_key".to_string());
    }
    let body = response
        .text()
        .await
        .map_err(|e| format!("network: {e}"))?;
    if !status.is_success() {
        let snippet: String = body.chars().take(300).collect();
        return Err(format!("http_{}: {snippet}", status.as_u16()));
    }
    serde_json::from_str(&body).map_err(|e| format!("http_{}: 响应不是 JSON ({e})", status.as_u16()))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanModels {
    /// 套餐里第一个 Anthropic 模型（Claude Code / OpenCode 用）
    pub anthropic: Option<String>,
    /// 套餐里第一个 OpenAI 模型（Codex 等 OpenAI 协议客户端用）
    pub openai: Option<String>,
}

/// 按套餐 code（`/v1/quota` 的 `plan.code`）从公开目录取各厂商第一个模型
#[tauri::command]
pub async fn codingpass_plan_models(plan_code: String) -> Result<PlanModels, String> {
    let url = format!("{}/api/public/catalog", origin());
    let response = crate::proxy::http_client::get_for_url(&url)
        .get(&url)
        .timeout(REQUEST_TIMEOUT)
        .send()
        .await
        .map_err(|e| format!("network: {e}"))?;
    let status = response.status();
    if !status.is_success() {
        return Err(format!("http_{}", status.as_u16()));
    }
    let body: Value = response
        .json()
        .await
        .map_err(|e| format!("network: {e}"))?;
    Ok(pick_plan_models(&body, &plan_code))
}

/// oRPC 响应包了一层 `{"json": …}`
fn pick_plan_models(body: &Value, plan_code: &str) -> PlanModels {
    let catalog = body.get("json").unwrap_or(body);
    let plan_ids: Vec<&str> = catalog
        .get("plans")
        .and_then(Value::as_array)
        .and_then(|plans| {
            plans
                .iter()
                .find(|plan| plan.get("id").and_then(Value::as_str) == Some(plan_code))
        })
        .and_then(|plan| plan.get("models").and_then(Value::as_array))
        .map(|models| {
            models
                .iter()
                .filter_map(|m| m.get("id").and_then(Value::as_str))
                .collect()
        })
        .unwrap_or_default();
    let pick = |vendor: &str| -> Option<String> {
        catalog
            .get("models")
            .and_then(Value::as_array)?
            .iter()
            .find(|m| {
                m.get("vendorKey").and_then(Value::as_str) == Some(vendor)
                    && m.get("id")
                        .and_then(Value::as_str)
                        .is_some_and(|id| plan_ids.contains(&id))
            })
            .and_then(|m| m.get("id").and_then(Value::as_str))
            .map(str::to_string)
    };
    PlanModels {
        anthropic: pick("anthropic"),
        openai: pick("openai"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn picks_first_model_per_vendor_in_plan_order_of_catalog() {
        let body = json!({"json": {
            "plans": [
                {"id": "go", "models": [{"id": "gpt-b"}, {"id": "claude-a"}]},
                {"id": "cl_starter", "models": [{"id": "claude-a"}]}
            ],
            "models": [
                {"id": "claude-x", "vendorKey": "anthropic"},
                {"id": "claude-a", "vendorKey": "anthropic"},
                {"id": "gpt-a", "vendorKey": "openai"},
                {"id": "gpt-b", "vendorKey": "openai"}
            ]
        }});
        let go = pick_plan_models(&body, "go");
        assert_eq!(go.anthropic.as_deref(), Some("claude-a"));
        assert_eq!(go.openai.as_deref(), Some("gpt-b"));
        let cl = pick_plan_models(&body, "cl_starter");
        assert_eq!(cl.anthropic.as_deref(), Some("claude-a"));
        assert_eq!(cl.openai, None);
        let none = pick_plan_models(&body, "missing");
        assert_eq!(none.anthropic, None);
    }
}
