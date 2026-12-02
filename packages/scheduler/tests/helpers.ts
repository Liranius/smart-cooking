import type {
  Recipe,
  Step,
  Resource,
  Device,
  RecipeId,
  StepId,
  ResourceId,
  DeviceId,
} from "@smart-cooking/shared-types";

let _idCounter = 0;
function uid(prefix: string): string {
  return `${prefix}-${++_idCounter}`;
}

export function resetIdCounter(): void {
  _idCounter = 0;
}

export function makeRecipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: uid("recipe") as RecipeId,
    name: "测试菜谱",
    dishName: "测试菜",
    servings: 2,
    immutable: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

export function makeStep(overrides: Partial<Step> & { recipeId: RecipeId }): Step {
  return {
    id: uid("step") as StepId,
    orderIndex: 0,
    description: "测试步骤",
    durationSec: 60,
    needsAttention: false,
    resources: [],
    dependsOn: [],
    ...overrides,
  };
}

export function makeResource(overrides: Partial<Resource> = {}): Resource {
  return {
    id: uid("res") as ResourceId,
    name: "测试资源",
    type: "other",
    amount: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

export function makeDevice(overrides: Partial<Device> = {}): Device {
  return {
    id: uid("dev") as DeviceId,
    name: "测试设备",
    exclusive: false,
    createdAt: Date.now(),
    ...overrides,
  };
}
