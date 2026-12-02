import { describe, it, expect, vi, beforeEach } from "vitest";
import { LlmService } from "./llm.service";
import { PromptService } from "./prompt.service";
import { DeepSeekProvider } from "./providers/deepseek.provider";
import { OpenAIProvider } from "./providers/openai.provider";
import { ClaudeProvider } from "./providers/claude.provider";
import { ConfigService } from "@nestjs/config";
import { LlmValidationError } from "@smart-cooking/recipe-schema";

function makeConfig(getImpl: (key: string) => unknown): ConfigService {
  return { get: getImpl } as ConfigService;
}

describe("LlmService", () => {
  let service: LlmService;
  let mockGenerate: ReturnType<typeof vi.fn>;
  let promptService: PromptService;

  beforeEach(() => {
    mockGenerate = vi.fn();
    promptService = {
      renderParseSystem: () => "sys",
      renderParseUser: () => "user",
      renderRefineSystem: () => "refine-sys",
      renderRefineUser: () => "refine-user",
      appendRetryErrors: (u: string, e: string) => u + "\n" + e,
      formatZodErrors: (issues: Array<{ path: string; message: string }>) =>
        issues.map((i) => `- ${i.path}: ${i.message}`).join("\n"),
    } as unknown as PromptService;

    const mockProvider = {
      name: "deepseek" as const,
      generate: mockGenerate,
    };

    const config = makeConfig((key: string) => {
      if (key === "DEEPSEEK_API_KEY") return "sk-test-env";
      return undefined;
    });

    service = new LlmService(
      promptService,
      config,
      mockProvider as DeepSeekProvider,
      { name: "openai", generate: mockGenerate } as OpenAIProvider,
      { name: "claude", generate: mockGenerate } as ClaudeProvider,
    );
  });

  it("throws LLM_KEY_MISSING when no apiKey for non-deepseek provider", async () => {
    const input = {
      dishName: "测试菜",
      servings: 2,
      availableResources: [{ resourceId: "r1", name: "灶头", type: "stove" }],
    };

    await expect(service.parseRecipe(input, { provider: "openai" })).rejects.toThrow(
      "API key required",
    );
  });

  it("uses DEEPSEEK_API_KEY from env for deepseek provider", async () => {
    mockGenerate.mockResolvedValue(
      JSON.stringify({
        recipeName: "测试菜（经典）",
        dishName: "测试菜",
        servings: 2,
        description: "好吃",
        ingredients: [
          { name: "盐", amount: 1, unit: "克", optional: false, category: "seasoning" },
        ],
        steps: [
          {
            tempId: "s1",
            description: "炒",
            durationSec: 60,
            needsAttention: true,
            resources: [{ resourceId: "r1", count: 1 }],
            dependsOn: [],
          },
        ],
      }),
    );

    const result = await service.parseRecipe(
      {
        dishName: "测试菜",
        servings: 2,
        availableResources: [{ resourceId: "r1", name: "灶头", type: "stove" }],
      },
      { provider: "deepseek" },
    );

    expect(result.recipeName).toBe("测试菜（经典）");
    expect(mockGenerate).toHaveBeenCalled();
  });

  it("retries once on Zod validation failure, then throws LlmValidationError", async () => {
    // First call: invalid JSON (missing fields)
    mockGenerate.mockResolvedValueOnce(JSON.stringify({ recipeName: "bad" }));
    // Second call: still invalid
    mockGenerate.mockResolvedValueOnce(JSON.stringify({ recipeName: "also bad" }));

    await expect(
      service.parseRecipe(
        {
          dishName: "测试菜",
          servings: 2,
          availableResources: [{ resourceId: "r1", name: "灶头", type: "stove" }],
        },
        { provider: "deepseek" },
      ),
    ).rejects.toThrow(LlmValidationError);

    // Should have been called twice (original + 1 retry)
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });

  it("succeeds on retry after first attempt passes Zod validation", async () => {
    mockGenerate.mockResolvedValueOnce(JSON.stringify({ recipeName: "bad" }));
    mockGenerate.mockResolvedValueOnce(
      JSON.stringify({
        recipeName: "测试菜（经典）",
        dishName: "测试菜",
        servings: 2,
        ingredients: [
          { name: "盐", amount: 1, unit: "克", optional: false, category: "seasoning" },
        ],
        steps: [
          {
            tempId: "s1",
            description: "炒",
            durationSec: 60,
            needsAttention: true,
            resources: [{ resourceId: "r1", count: 1 }],
            dependsOn: [],
          },
        ],
      }),
    );

    const result = await service.parseRecipe(
      {
        dishName: "测试菜",
        servings: 2,
        availableResources: [{ resourceId: "r1", name: "灶头", type: "stove" }],
      },
      { provider: "deepseek" },
      { maxRetries: 1 },
    );

    expect(result.recipeName).toBe("测试菜（经典）");
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });
});
