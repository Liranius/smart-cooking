import { z } from "zod";
import { ResourceForLlm, IngredientDraft } from "./shared.js";
import { ParseRecipeOutput } from "./parse-output.js";

export const RefineRecipeInput = z.object({
  originalRecipe: ParseRecipeOutput, // 原菜谱
  adjustedIngredients: z.array(IngredientDraft), // 调整后的食材列表
  preferences: z.string().max(200).optional(),
  availableResources: z.array(ResourceForLlm).min(1),
});
export type RefineRecipeInput = z.infer<typeof RefineRecipeInput>;
