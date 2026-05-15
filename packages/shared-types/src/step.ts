import type { RecipeId, ResourceId, StepId } from "./common.js";

export interface StepResourceRef {
  resourceId: ResourceId;
  count: number;           // 占用数量, ≥1
}

export interface StepDependency {
  stepId: StepId;
  tight: boolean; // true = 必须在依赖步骤完成后立即开始
}

export interface Step {
  id: StepId;
  recipeId: RecipeId;
  orderIndex: number;      // 仅展示用
  description: string;
  durationSec: number;
  needsAttention: boolean; // 是否需要人盯着
  resources: StepResourceRef[];
  dependsOn: StepDependency[]; // 同 recipe 内的步骤依赖
}
