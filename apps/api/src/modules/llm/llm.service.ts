import * as crypto from "crypto";
import { Injectable, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ZodError } from "zod";
import {
  ParseRecipeInput,
  ParseRecipeOutput,
  RefineRecipeInput,
  RefineRecipeOutput,
  LlmValidationError,
} from "@smart-cooking/recipe-schema";
import type { LlmConfig } from "@smart-cooking/shared-types";
import type { LlmCallOptions } from "@smart-cooking/recipe-schema";
import { PromptService } from "./prompt.service";
import { DeepSeekProvider } from "./providers/deepseek.provider";
import { OpenAIProvider } from "./providers/openai.provider";
import { ClaudeProvider } from "./providers/claude.provider";
import type { LlmProvider } from "./interfaces/llm-provider.interface";

@Injectable()
export class LlmService {
  private readonly providers: Map<string, LlmProvider>;

  constructor(
    private readonly promptService: PromptService,
    private readonly config: ConfigService,
    deepseek: DeepSeekProvider,
    openai: OpenAIProvider,
    claude: ClaudeProvider,
  ) {
    this.providers = new Map();
    this.providers.set(deepseek.name, deepseek);
    this.providers.set(openai.name, openai);
    this.providers.set(claude.name, claude);
  }

  async parseRecipe(
    input: unknown,
    cfg: LlmConfig,
    opts?: LlmCallOptions,
  ): Promise<ReturnType<typeof ParseRecipeOutput.parse>> {
    const parsed = ParseRecipeInput.parse(input);
    const maxRetries = opts?.maxRetries ?? 1;

    const sysPrompt = this.promptService.renderParseSystem();
    const reqId = crypto.randomUUID();
    let userPrompt = `[req: ${reqId}]\n${this.promptService.renderParseUser(parsed)}`;

    const provider = this.selectProvider(cfg);
    const apiKey = this.resolveApiKey(cfg);
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 90_000);

    try {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const raw = await provider.generate(sysPrompt, userPrompt, {
            apiKey,
            model: cfg.model,
            baseUrl: cfg.baseUrl,
            signal: abort.signal,
            temperature: opts?.temperature ?? 0.3,
          });

          const json = JSON.parse(raw);
          return ParseRecipeOutput.parse(json);
        } catch (err) {
          if (err instanceof ZodError) {
            if (attempt < maxRetries) {
              const errorList = this.promptService.formatZodErrors(
                err.issues.map((i) => ({
                  path: i.path.join("."),
                  message: i.message,
                })),
              );
              userPrompt = this.promptService.appendRetryErrors(
                userPrompt,
                errorList,
              );
              continue;
            }
            throw new LlmValidationError(
              "LLM output failed schema validation after retries",
              err.issues,
            );
          }
          throw err;
        }
      }

      // Unreachable, but TypeScript needs it
      throw new LlmValidationError("Max retries exceeded", []);
    } finally {
      clearTimeout(timeout);
    }
  }

  async refineRecipe(
    input: unknown,
    cfg: LlmConfig,
    opts?: LlmCallOptions,
  ): Promise<ReturnType<typeof RefineRecipeOutput.parse>> {
    const parsed = RefineRecipeInput.parse(input);
    const maxRetries = opts?.maxRetries ?? 1;

    const sysPrompt = this.promptService.renderRefineSystem();
    const reqId = crypto.randomUUID();

    // Detect if adjustedIngredients is effectively the same as the original recipe's
    // ingredients; if so, ask the model to produce a variation rather than repeating.
    const origIngredientSet = JSON.stringify(
      (parsed.originalRecipe as Record<string, unknown>).ingredients ?? [],
    );
    const adjIngredientSet = JSON.stringify(parsed.adjustedIngredients);
    const sameIngredients = origIngredientSet === adjIngredientSet;

    let userPrompt = `[req: ${reqId}]\n${this.promptService.renderRefineUser({
      originalRecipeJson: JSON.stringify(parsed.originalRecipe, null, 2),
      adjustedIngredientsJson: JSON.stringify(
        parsed.adjustedIngredients,
        null,
        2,
      ),
      preferences: parsed.preferences,
      availableResources: parsed.availableResources,
    })}`;

    if (sameIngredients) {
      userPrompt =
        "注意：食材与上次相同，请尝试生成不同的步骤安排和烹饪做法，不要重复上次的输出。\n\n" +
        userPrompt;
    }

    const provider = this.selectProvider(cfg);
    const apiKey = this.resolveApiKey(cfg);
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 90_000);

    try {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const raw = await provider.generate(sysPrompt, userPrompt, {
            apiKey,
            model: cfg.model,
            baseUrl: cfg.baseUrl,
            signal: abort.signal,
            temperature: opts?.temperature ?? 0.8,
          });

          const json = JSON.parse(raw);
          return RefineRecipeOutput.parse(json);
        } catch (err) {
          if (err instanceof ZodError) {
            if (attempt < maxRetries) {
              const errorList = this.promptService.formatZodErrors(
                err.issues.map((i) => ({
                  path: i.path.join("."),
                  message: i.message,
                })),
              );
              userPrompt = this.promptService.appendRetryErrors(
                userPrompt,
                errorList,
              );
              continue;
            }
            throw new LlmValidationError(
              "LLM output failed schema validation after retries",
              err.issues,
            );
          }
          throw err;
        }
      }

      throw new LlmValidationError("Max retries exceeded", []);
    } finally {
      clearTimeout(timeout);
    }
  }

  private selectProvider(cfg: LlmConfig): LlmProvider {
    const provider = this.providers.get(cfg.provider);
    if (!provider) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: `Unknown LLM provider: ${cfg.provider}`,
      });
    }
    return provider;
  }

  private resolveApiKey(cfg: LlmConfig): string {
    if (cfg.provider === "deepseek") {
      const envKey = this.config.get<string>("DEEPSEEK_API_KEY");
      if (envKey) return envKey;
    }
    if (!cfg.apiKey) {
      throw new BadRequestException({
        code: "LLM_KEY_MISSING",
        message: `API key required for provider: ${cfg.provider}`,
      });
    }
    return cfg.apiKey;
  }
}
