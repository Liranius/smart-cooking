import { Injectable } from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";
import type { LlmProvider, LlmGenerateOptions } from "../interfaces/llm-provider.interface";
import type { LlmProviderName } from "@smart-cooking/shared-types";

@Injectable()
export class ClaudeProvider implements LlmProvider {
  readonly name: LlmProviderName = "claude";

  async generate(
    systemPrompt: string,
    userPrompt: string,
    opts: LlmGenerateOptions,
  ): Promise<string> {
    const client = new Anthropic({
      apiKey: opts.apiKey,
      baseURL: opts.baseUrl,
    });

    const response = await client.messages.create(
      {
        model: opts.model ?? "claude-3-5-haiku-latest",
        max_tokens: opts.maxTokens ?? 4000,
        temperature: opts.temperature ?? 0.3,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
        tool_choice: { type: "any" },
        tools: [
          {
            name: "output_recipe_json",
            description: "Output the structured recipe as JSON",
            input_schema: {
              type: "object",
              properties: {
                json: {
                  type: "string",
                  description: "The complete recipe JSON as a string",
                },
              },
              required: ["json"],
            },
          },
        ],
      },
      { signal: opts.signal },
    );

    // Extract JSON from tool use blocks
    for (const block of response.content) {
      if (block.type === "tool_use" && block.name === "output_recipe_json") {
        return (block.input as { json: string }).json;
      }
    }

    // Fallback: try to find a text block
    for (const block of response.content) {
      if (block.type === "text") {
        return block.text;
      }
    }

    return "";
  }
}
