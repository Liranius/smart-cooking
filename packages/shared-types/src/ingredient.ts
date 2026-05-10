import type { IngredientId, RecipeId, Timestamp } from "./common.js";

export type IngredientCategory =
  | "vegetable" | "meat" | "seafood" | "grain"
  | "seasoning" | "dairy" | "fruit" | "other";

export interface Ingredient {
  id: IngredientId;
  name: string;            // unique
  defaultUnit?: string;    // "g" / "ml" / "个"
  category: IngredientCategory;
  usageCount: number;      // 历史使用次数
  archived: boolean;       // 软删除标记
  createdAt: Timestamp;
}

export interface RecipeIngredient {
  recipeId: RecipeId;
  ingredientId: IngredientId;
  amount: number;
  unit: string;
  optional: boolean;
}
