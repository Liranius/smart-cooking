import type {
  Recipe,
  Step,
  Resource,
  Device,
  RecipeId,
  StepId,
  ResourceId,
  ScheduledStep,
} from "@smart-cooking/shared-types";

/** 调度算法的输入 */
export interface ScheduleInput {
  /** 当次烹饪所有菜谱 (含 steps) */
  recipes: Array<{
    recipe: Recipe;
    steps: Step[];
  }>;
  /** 厨房资源 (来自 session 的 resourcesSnapshot) */
  resources: Resource[];
  /** 设备 (用于 exclusive 互斥) */
  devices: Device[];
  /** 调度起始时间，默认 0 */
  startSec?: number;
}

/** 调度结果 */
export interface ScheduleOutput {
  /** 总耗时（秒），= max(endSec) */
  totalDurationSec: number;
  /** 时间轴：每个 step 的开始/结束 */
  timeline: ScheduledStep[];
  /** 警告 (不阻塞结果) */
  warnings: ScheduleWarning[];
}

export type ScheduleWarning =
  | { kind: "resourceTight"; resourceId: ResourceId; peakUsage: number; capacity: number }
  | { kind: "criticalPathLong"; recipeId: RecipeId; durationSec: number }
  | { kind: "snapshotMissingResource"; resourceId: ResourceId; usedByStepId: StepId }
  | { kind: "tightConstraintRelaxed"; stepId: StepId; dependsOn: StepId };

export interface StepWithRecipe {
  recipeId: RecipeId;
  step: Step;
}
