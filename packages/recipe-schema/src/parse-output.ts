import { z } from "zod";
import { IngredientDraft, StepDraft } from "./shared.js";

export const ParseRecipeOutput = z
  .object({
    recipeName: z.string().min(1).max(60), // "花菜炒肉（减辣）"
    dishName: z.string().min(1).max(50),
    description: z.string().max(500).optional(),
    servings: z.coerce.number().int().min(1).max(20),
    ingredients: z.array(IngredientDraft).min(1).max(30),
    steps: z.array(StepDraft).min(1).max(20),
  })
  .superRefine((data, ctx) => {
    // tempId 唯一性
    const ids = data.steps.map((s) => s.tempId);
    const seen = new Set<string>();
    for (let i = 0; i < ids.length; i++) {
      if (seen.has(ids[i])) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", i, "tempId"],
          message: `tempId "${ids[i]}" 重复`,
        });
      }
      seen.add(ids[i]);
    }

    // dependsOn 必须引用有效 tempId，且不能依赖自身
    const idSet = new Set(ids);
    data.steps.forEach((s, i) => {
      s.dependsOn.forEach((d) => {
        if (!idSet.has(d.stepId)) {
          ctx.addIssue({
            code: "custom",
            path: ["steps", i, "dependsOn"],
            message: `dependsOn "${d.stepId}" 不存在`,
          });
        }
        if (d.stepId === s.tempId) {
          ctx.addIssue({
            code: "custom",
            path: ["steps", i, "dependsOn"],
            message: `步骤 ${s.tempId} 不能依赖自身`,
          });
        }
      });
    });

    // dependsOn 环检测由 scheduler 包负责
  });

export type ParseRecipeOutput = z.infer<typeof ParseRecipeOutput>;

// A saved plan includes the user's library name and any manual ingredient edits.
export const RecipeSnapshot = ParseRecipeOutput.safeExtend({
  recipeName: z.string().min(1),
  ingredients: IngredientDraft.array(),
});
