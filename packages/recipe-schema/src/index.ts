import { z } from "zod";
import type { LlmConfig } from "@smart-cooking/shared-types";

// 共享子结构
export {
  ResourceForLlm,
  StepResourceDraft,
  StepDraft,
  IngredientDraft,
} from "./shared.js";
export type {
  ResourceForLlm as ResourceForLlmType,
  StepResourceDraft as StepResourceDraftType,
  StepDraft as StepDraftType,
  IngredientDraft as IngredientDraftType,
} from "./shared.js";

// Parse: 从菜名生成菜谱 (Zod schema re-exports — value 导出已含 type)
export { ParseRecipeInput } from "./parse-input.js";
export type { ParseRecipeInput as ParseRecipeInputType } from "./parse-input.js";
export { ParseRecipeOutput } from "./parse-output.js";
export type { ParseRecipeOutput as ParseRecipeOutputType } from "./parse-output.js";

// Refine: 食材调整后重生成
export { RefineRecipeInput } from "./refine-input.js";
export type { RefineRecipeInput as RefineRecipeInputType } from "./refine-input.js";
export { RefineRecipeOutput } from "./refine-output.js";
export type { RefineRecipeOutput as RefineRecipeOutputType } from "./refine-output.js";

/** LLM 校验失败时抛出的错误，zodErrors 可直接拼回 prompt 让 LLM 修正 */
export class LlmValidationError extends Error {
  readonly zodErrors: z.ZodIssue[];

  constructor(
    message: string,
    zodErrors: z.ZodIssue[],
  ) {
    super(message);
    this.name = "LlmValidationError";
    this.zodErrors = zodErrors;
  }
}

/**
 * LLM 调用的运行时选项 (调用时传入)。
 * 与 `LlmConfig` (用户偏好持久化) 是两个不同概念：
 * - `LlmConfig`     — 来自 @smart-cooking/shared-types，描述用户的 provider/key 选择
 * - `LlmCallOptions` — 描述本次调用的策略 (重试次数等)
 */
export interface LlmCallOptions {
  maxRetries?: number;       // 默认 1
  temperature?: number;      // 覆盖默认 temperature
}

/** 后端 LlmModule 的统一接口 */
export interface LlmService {
  parseRecipe(
    input: ParseRecipeInputType,
    cfg: LlmConfig,
    opts?: LlmCallOptions,
  ): Promise<ParseRecipeOutputType>;
  refineRecipe(
    input: RefineRecipeInputType,
    cfg: LlmConfig,
    opts?: LlmCallOptions,
  ): Promise<RefineRecipeOutputType>;
}

import type { ParseRecipeInput as ParseRecipeInputType } from "./parse-input.js";
import type { ParseRecipeOutput as ParseRecipeOutputType } from "./parse-output.js";
import type { RefineRecipeInput as RefineRecipeInputType } from "./refine-input.js";
import type { RefineRecipeOutput as RefineRecipeOutputType } from "./refine-output.js";
