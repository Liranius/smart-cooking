import type { RecipeId, Timestamp } from "./common.js";
import type { RecipeIngredient, Ingredient } from "./ingredient.js";
import type { Step } from "./step.js";

export interface Recipe {
  id: RecipeId;
  name: string;            // unique, 如"花菜炒肉（减辣）"
  dishName: string;        // 可重复, 如"花菜炒肉"
  description?: string;
  servings: number;
  immutable: boolean;      // 创建即 true
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// 聚合视图: 用于前端列表展示
export interface RecipeWithDetails extends Recipe {
  ingredients: (RecipeIngredient & { ingredient: Ingredient })[];
  steps: Step[];
}
