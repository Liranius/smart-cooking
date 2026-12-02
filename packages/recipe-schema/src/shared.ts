import { z } from "zod";

/** LLM 视角的资源 (只暴露 id + name + type，不暴露 amount) */
export const ResourceForLlm = z.object({
  resourceId: z.string().min(1),
  name: z.string(),
  type: z.string(),
});
export type ResourceForLlm = z.infer<typeof ResourceForLlm>;

/** LLM 输出的资源占用 */
export const StepResourceDraft = z.object({
  resourceId: z.string().min(1),
  count: z.coerce.number().int().min(1).max(10),
});
export type StepResourceDraft = z.infer<typeof StepResourceDraft>;

/** LLM 输出的步骤草稿 (用 tempId 而非真实 ID) */
export const StepDraft = z.object({
  tempId: z.string().regex(/^s\d+$/), // s1, s2, ...
  description: z.string().min(1).max(500),
  durationSec: z.coerce.number().int().min(1).max(7200), // 1秒~2小时
  needsAttention: z.boolean(),
  resources: z.array(StepResourceDraft).min(1).max(8),
  dependsOn: z.array(
    z.object({
      stepId: z.string().regex(/^s\d+$/),
      tight: z.boolean().optional().default(false),
    }),
  ),
});
export type StepDraft = z.infer<typeof StepDraft>;

/** LLM 输出的食材 */
export const IngredientDraft = z.object({
  name: z.string().min(1).max(50),
  amount: z.coerce.number().min(0),
  unit: z.string().max(20),
  optional: z.boolean(),
  category: z.enum([
    "vegetable",
    "meat",
    "seafood",
    "grain",
    "seasoning",
    "dairy",
    "fruit",
    "other",
  ]),
});
export type IngredientDraft = z.infer<typeof IngredientDraft>;
