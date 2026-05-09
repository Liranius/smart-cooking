import { db } from "../client";

export async function getSetting(key: string): Promise<string | null> {
  const rows = await db.query("SELECT value FROM app_setting WHERE key = ?", [key]);
  if (rows.length === 0) return null;
  return (rows[0] as Record<string, unknown>).value as string;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.exec(
    "INSERT INTO app_setting(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    [key, value],
  );
}

export async function deleteSetting(key: string): Promise<void> {
  await db.exec("DELETE FROM app_setting WHERE key = ?", [key]);
}

// ── Common settings keys ──

const LLM_PROVIDER_KEY = "llm_provider";
const LLM_MODEL_KEY = "llm_model";
const LLM_API_KEY = "llm_api_key";
const LLM_BASE_URL_KEY = "llm_base_url";

export interface LlmSettings {
  provider?: string;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

export async function getLlmSettings(): Promise<LlmSettings> {
  const [provider, model, apiKey, baseUrl] = await Promise.all([
    getSetting(LLM_PROVIDER_KEY),
    getSetting(LLM_MODEL_KEY),
    getSetting(LLM_API_KEY),
    getSetting(LLM_BASE_URL_KEY),
  ]);
  return {
    provider: provider ?? undefined,
    model: model ?? undefined,
    apiKey: apiKey ?? undefined,
    baseUrl: baseUrl ?? undefined,
  };
}

export async function saveLlmSettings(settings: LlmSettings): Promise<void> {
  if (settings.provider) await setSetting(LLM_PROVIDER_KEY, settings.provider);
  if (settings.model) await setSetting(LLM_MODEL_KEY, settings.model);
  if (settings.apiKey) await setSetting(LLM_API_KEY, settings.apiKey);
  if (settings.baseUrl) await setSetting(LLM_BASE_URL_KEY, settings.baseUrl);
}
