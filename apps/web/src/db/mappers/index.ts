import { v4 as uuidv4 } from "uuid";
import type {
  Device,
  Resource,
  Ingredient,
  Recipe,
  RecipeIngredient,
  Step,
  CookingSession,
  ScheduledStep,
  StepDependency,
  RecipeId,
  StepId,
  ResourceId,
  DeviceId,
  IngredientId,
  SessionId,
  Id,
} from "@smart-cooking/shared-types";
import type {
  DeviceRow,
  ResourceRow,
  IngredientRow,
  RecipeRow,
  RecipeIngredientRow,
  StepRow,
  StepResourceRow,
  StepDependencyRow,
  CookingSessionRow,
  ScheduledStepRow,
} from "@smart-cooking/sqlite-schema";

// ── ID generators ──

export function newRecipeId(): RecipeId {
  return uuidv4() as RecipeId;
}
export function newStepId(): StepId {
  return uuidv4() as StepId;
}
export function newResourceId(): ResourceId {
  return uuidv4() as ResourceId;
}
export function newDeviceId(): DeviceId {
  return uuidv4() as DeviceId;
}
export function newIngredientId(): IngredientId {
  return uuidv4() as IngredientId;
}
export function newSessionId(): SessionId {
  return uuidv4() as SessionId;
}
export function newId(): Id {
  return uuidv4();
}

// ── Device ──

export function deviceToRow(d: Device): DeviceRow {
  return { id: d.id, name: d.name, exclusive: d.exclusive ? 1 : 0, created_at: d.createdAt };
}
export function rowToDevice(r: DeviceRow): Device {
  return {
    id: r.id as DeviceId,
    name: r.name,
    exclusive: r.exclusive === 1,
    createdAt: r.created_at,
  };
}

// ── Resource ──

export function resourceToRow(r: Resource): ResourceRow {
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    amount: r.amount,
    device_id: r.deviceId ?? null,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}
export function rowToResource(r: ResourceRow): Resource {
  return {
    id: r.id as ResourceId,
    name: r.name,
    type: r.type as Resource["type"],
    amount: r.amount,
    deviceId: (r.device_id as DeviceId) ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ── Ingredient ──

export function ingredientToRow(i: Ingredient): IngredientRow {
  return {
    id: i.id,
    name: i.name,
    default_unit: i.defaultUnit ?? null,
    category: i.category,
    usage_count: i.usageCount,
    archived: i.archived ? 1 : 0,
    created_at: i.createdAt,
  };
}
export function rowToIngredient(r: IngredientRow): Ingredient {
  return {
    id: r.id as IngredientId,
    name: r.name,
    defaultUnit: r.default_unit ?? undefined,
    category: r.category as Ingredient["category"],
    usageCount: r.usage_count,
    archived: r.archived === 1,
    createdAt: r.created_at,
  };
}

// ── Recipe ──

export function recipeToRow(r: Recipe): RecipeRow {
  return {
    id: r.id,
    name: r.name,
    dish_name: r.dishName,
    description: r.description ?? null,
    servings: r.servings,
    immutable: r.immutable ? 1 : 0,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}
export function rowToRecipe(r: RecipeRow): Recipe {
  return {
    id: r.id as RecipeId,
    name: r.name,
    dishName: r.dish_name,
    description: r.description ?? undefined,
    servings: r.servings,
    immutable: r.immutable === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ── RecipeIngredient ──

export function recipeIngredientToRow(ri: RecipeIngredient): RecipeIngredientRow {
  return {
    recipe_id: ri.recipeId,
    ingredient_id: ri.ingredientId,
    amount: ri.amount,
    unit: ri.unit,
    optional: ri.optional ? 1 : 0,
  };
}
export function rowToRecipeIngredient(r: RecipeIngredientRow): RecipeIngredient {
  return {
    recipeId: r.recipe_id as RecipeId,
    ingredientId: r.ingredient_id as IngredientId,
    amount: r.amount,
    unit: r.unit,
    optional: r.optional === 1,
  };
}

// ── Step ──

export function stepToRow(s: Step): StepRow {
  return {
    id: s.id,
    recipe_id: s.recipeId,
    order_index: s.orderIndex,
    description: s.description,
    duration_sec: s.durationSec,
    needs_attention: s.needsAttention ? 1 : 0,
  };
}
export function rowToStep(r: StepRow): Step {
  return {
    id: r.id as StepId,
    recipeId: r.recipe_id as RecipeId,
    orderIndex: r.order_index,
    description: r.description,
    durationSec: r.duration_sec,
    needsAttention: r.needs_attention === 1,
    resources: [],
    dependsOn: [],
  };
}

// ── StepResource ──

export function stepResourceToRow(
  stepId: StepId,
  resourceId: ResourceId,
  count: number,
): StepResourceRow {
  return { step_id: stepId, resource_id: resourceId, count };
}
export function rowToStepResource(r: StepResourceRow) {
  return { stepId: r.step_id as StepId, resourceId: r.resource_id as ResourceId, count: r.count };
}

// ── StepDependency ──

export function stepDependencyToRow(stepId: StepId, dep: StepDependency): StepDependencyRow {
  return { step_id: stepId, depends_on: dep.stepId, tight: dep.tight ? 1 : 0 };
}

// ── CookingSession ──

export function sessionToRow(s: CookingSession): CookingSessionRow {
  return {
    id: s.id,
    date: s.date,
    status: s.status,
    notes: s.notes ?? null,
    immutable: s.immutable ? 1 : 0,
    resources_snapshot: JSON.stringify(s.resourcesSnapshot),
    total_duration_sec: s.totalDurationSec,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
  };
}
export function rowToSession(r: CookingSessionRow): CookingSession {
  return {
    id: r.id as SessionId,
    date: r.date,
    status: r.status,
    notes: r.notes ?? undefined,
    immutable: r.immutable === 1,
    resourcesSnapshot: JSON.parse(r.resources_snapshot),
    recipeIds: [],
    schedule: [],
    totalDurationSec: r.total_duration_sec,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ── ScheduledStep ──

export function scheduledStepToRow(s: ScheduledStep): ScheduledStepRow {
  return {
    id: s.id,
    session_id: s.sessionId,
    step_id: s.stepId,
    recipe_id: s.recipeId,
    start_sec: s.startSec,
    end_sec: s.endSec,
  };
}
export function rowToScheduledStep(r: ScheduledStepRow): ScheduledStep {
  return {
    id: r.id as Id,
    sessionId: r.session_id as SessionId,
    stepId: r.step_id as StepId,
    recipeId: r.recipe_id as RecipeId,
    startSec: r.start_sec,
    endSec: r.end_sec,
  };
}
