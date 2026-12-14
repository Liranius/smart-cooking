import type { ParseRecipeOutput } from "@smart-cooking/recipe-schema";
import type { RecipeId } from "@smart-cooking/shared-types";

export type PlannedRecipe = ParseRecipeOutput & {
  snapshotId: RecipeId;
  sourceRecipeId?: RecipeId;
};

export function checkSnapshotSteps(recipe: ParseRecipeOutput, stepIds: string[]) {
  const ids = new Set(stepIds);
  if (
    ids.size !== stepIds.length ||
    ids.size !== recipe.steps.length ||
    recipe.steps.some((step) => !ids.has(step.tempId))
  ) {
    throw new Error("工序与菜谱快照不匹配");
  }
}
