import { describe, it, expect, beforeEach } from "vitest";
import { schedule } from "../src/list-scheduler";
import { makeRecipe, makeStep, makeResource, resetIdCounter } from "./helpers";
import type { RecipeId } from "@smart-cooking/shared-types";

describe("single recipe", () => {
  beforeEach(() => resetIdCounter());

  it("linear steps: total duration = sum of durations", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "线性菜谱" });
    const res = makeResource({
      id: "res-stove" as import("@smart-cooking/shared-types").ResourceId,
      type: "stove",
      amount: 2,
      name: "灶头",
    });

    const s1 = makeStep({
      id: "s1" as import("@smart-cooking/shared-types").StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [{ resourceId: res.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as import("@smart-cooking/shared-types").StepId,
      recipeId: recipe.id,
      durationSec: 120,
      resources: [{ resourceId: res.id, count: 1 }],
      dependsOn: [{ stepId: "s1" as import("@smart-cooking/shared-types").StepId, tight: false }],
    });
    const s3 = makeStep({
      id: "s3" as import("@smart-cooking/shared-types").StepId,
      recipeId: recipe.id,
      durationSec: 30,
      resources: [{ resourceId: res.id, count: 1 }],
      dependsOn: [{ stepId: "s2" as import("@smart-cooking/shared-types").StepId, tight: false }],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2, s3] }],
      resources: [res],
      devices: [],
    });

    expect(result.totalDurationSec).toBe(60 + 120 + 30);
    expect(result.timeline).toHaveLength(3);
  });

  it("parallel steps: total duration = critical path", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "并行菜谱" });
    const stove = makeResource({
      id: "res-stove" as import("@smart-cooking/shared-types").ResourceId,
      type: "stove",
      amount: 2,
      name: "灶头",
    });
    const knife = makeResource({
      id: "res-knife" as import("@smart-cooking/shared-types").ResourceId,
      type: "knife",
      amount: 1,
      name: "刀",
    });
    const board = makeResource({
      id: "res-board" as import("@smart-cooking/shared-types").ResourceId,
      type: "cuttingBoard",
      amount: 1,
      name: "砧板",
    });
    const cook = makeResource({
      id: "res-cook" as import("@smart-cooking/shared-types").ResourceId,
      type: "cook",
      amount: 1,
      name: "主厨",
    });

    // Step 1: 切菜 (needs knife+board+cook, 60s)
    const s1 = makeStep({
      id: "s1" as import("@smart-cooking/shared-types").StepId,
      recipeId: recipe.id,
      durationSec: 60,
      needsAttention: true,
      resources: [
        { resourceId: knife.id, count: 1 },
        { resourceId: board.id, count: 1 },
        { resourceId: cook.id, count: 1 },
      ],
      dependsOn: [],
    });
    // Step 2: 烧水 (needs stove, no cook needed, 120s) — can run parallel with s1
    const s2 = makeStep({
      id: "s2" as import("@smart-cooking/shared-types").StepId,
      recipeId: recipe.id,
      durationSec: 120,
      needsAttention: false,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    // Step 3: 炒菜 (needs stove+cook, depends on s1 切完 and s2 水烧开, 30s)
    const s3 = makeStep({
      id: "s3" as import("@smart-cooking/shared-types").StepId,
      recipeId: recipe.id,
      durationSec: 30,
      needsAttention: true,
      resources: [
        { resourceId: stove.id, count: 1 },
        { resourceId: cook.id, count: 1 },
      ],
      dependsOn: [
        { stepId: "s1" as import("@smart-cooking/shared-types").StepId, tight: false },
        { stepId: "s2" as import("@smart-cooking/shared-types").StepId, tight: false },
      ],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2, s3] }],
      resources: [stove, knife, board, cook],
      devices: [],
    });

    // s1 (60s, cook) and s2 (120s, stove) run in parallel
    // s3 (30s, stove+cook) starts after both finish → at t=120, ends at t=150
    // Critical path: s2 → s3 = 120 + 30 = 150
    expect(result.totalDurationSec).toBe(150);
    expect(result.timeline).toHaveLength(3);
  });
});
