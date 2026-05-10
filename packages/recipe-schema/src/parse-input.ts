import { z } from "zod";
import { ResourceForLlm } from "./shared.js";

export const ParseRecipeInput = z.object({
  dishName: z.string().min(1).max(50),
  preferences: z.string().max(200).optional(), // "减辣" / "少盐"
  servings: z.number().int().min(1).max(20).default(2),
  availableResources: z.array(ResourceForLlm).min(1),
  availableIngredients: z.array(z.string()).optional(), // 用户已有食材
});
export type ParseRecipeInput = z.infer<typeof ParseRecipeInput>;
