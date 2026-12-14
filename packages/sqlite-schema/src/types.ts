// ============== 资源 ==============
export interface DeviceRow {
  id: string;
  name: string;
  exclusive: number;
  created_at: number;
}

export interface ResourceRow {
  id: string;
  name: string;
  type: string;
  amount: number;
  device_id: string | null;
  created_at: number;
  updated_at: number;
}

// ============== 食材 ==============
export interface IngredientRow {
  id: string;
  name: string;
  default_unit: string | null;
  category: string;
  usage_count: number;
  archived: number;
  created_at: number;
}

// ============== 菜谱 ==============
export interface RecipeRow {
  id: string;
  name: string;
  dish_name: string;
  description: string | null;
  servings: number;
  immutable: number;
  created_at: number;
  updated_at: number;
}

export interface RecipeIngredientRow {
  recipe_id: string;
  ingredient_id: string;
  amount: number;
  unit: string;
  optional: number;
}

// ============== 步骤 ==============
export interface StepRow {
  id: string;
  recipe_id: string;
  order_index: number;
  description: string;
  duration_sec: number;
  needs_attention: number;
}

export interface StepResourceRow {
  step_id: string;
  resource_id: string;
  count: number;
}

export interface StepDependencyRow {
  step_id: string;
  depends_on: string;
  tight: number; // 0 or 1
}

// ============== 烹饪历史 ==============
export interface CookingSessionRow {
  id: string;
  date: string;
  status: "planning" | "cooking" | "done";
  notes: string | null;
  immutable: number;
  resources_snapshot: string;
  total_duration_sec: number;
  created_at: number;
  updated_at: number;
}

export interface CookingSessionRecipeRow {
  session_id: string;
  recipe_id: string;
  source_recipe_id: string | null;
  snapshot: string | null;
}

export interface ScheduledStepRow {
  id: string;
  session_id: string;
  step_id: string;
  recipe_id: string;
  start_sec: number;
  end_sec: number;
}

// ============== 应用偏好 ==============
export interface AppSettingRow {
  key: string;
  value: string;
}
