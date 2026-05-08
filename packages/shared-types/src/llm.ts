export type LlmProviderName = "deepseek" | "openai" | "claude";

export interface LlmConfig {
  provider: LlmProviderName;
  model?: string;          // 留空用 provider 默认 model
  apiKey?: string;         // 仅非 deepseek 需要 (deepseek 用服务端 key)
  baseUrl?: string;        // 自定义 endpoint
}
