import { Injectable } from "@nestjs/common";
import OpenAI from "openai";
import type { LlmProvider, LlmGenerateOptions } from "../interfaces/llm-provider.interface";
import type { LlmProviderName } from "@smart-cooking/shared-types";

@Injectable()
export class DeepSeekProvider implements LlmProvider {
  readonly name: LlmProviderName = "deepseek";

  async generate(
    systemPrompt: string,
    userPrompt: string,
    opts: LlmGenerateOptions,
  ): Promise<string> {
    const client = new OpenAI({
      apiKey: opts.apiKey,
      baseURL: opts.baseUrl ?? "https://api.deepseek.com",
    });

    const response = await client.chat.completions.create(
      {
        model: opts.model ?? "deepseek-chat",
        temperature: opts.temperature ?? 0.3,
        max_tokens: opts.maxTokens ?? 4000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      },
      { signal: opts.signal },
    );

    return response.choices[0]?.message?.content ?? "";
  }
}
