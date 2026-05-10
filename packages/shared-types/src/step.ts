import type { RecipeId, ResourceId, StepId } from "./common.js";

export interface StepResourceRef {
  resourceId: ResourceId;
  count: number;           // 占用数量, ≥1
}

export interface Step {
  id: StepId;
  recipeId: RecipeId;
  orderIndex: number;      // 仅展示用
  description: string;
  durationSec: number;
  needsAttention: boolean; // 是否需要人盯着
  resources: StepResourceRef[];
  dependsOn: StepId[];     // 同 recipe 内的步骤依赖
}
