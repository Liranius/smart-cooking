import type { LlmProviderName } from "@smart-cooking/shared-types";

export interface LlmGenerateOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  signal: AbortSignal;
  temperature?: number;
  maxTokens?: number;
}

export interface LlmProvider {
  readonly name: LlmProviderName;
  /** 返回原始 JSON 字符串 */
  generate(
    systemPrompt: string,
    userPrompt: string,
    opts: LlmGenerateOptions,
  ): Promise<string>;
}
