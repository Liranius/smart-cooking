import { describe, it, expect, beforeEach } from "vitest";
import { schedule } from "../src/list-scheduler";
import { makeRecipe, makeStep, makeResource, resetIdCounter } from "./helpers";
import type { RecipeId, StepId, ResourceId } from "@smart-cooking/shared-types";

describe("multi-recipe parallel", () => {
  beforeEach(() => resetIdCounter());

  it("two recipes with no cross-dependencies run fully parallel", () => {
    const r1 = makeRecipe({ id: "r1" as RecipeId, name: "菜谱A" });
    const r2 = makeRecipe({ id: "r2" as RecipeId, name: "菜谱B" });
    const stove = makeResource({
      id: "res-stove" as ResourceId,
      type: "stove",
      amount: 2,
      name: "灶头",
    });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: r1.id,
      durationSec: 60,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: r2.id,
      durationSec: 45,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [
        { recipe: r1, steps: [s1] },
        { recipe: r2, steps: [s2] },
      ],
      resources: [stove],
      devices: [],
    });

    // Both fit on stove (amount=2), run in parallel → total = max(60, 45) = 60
    expect(result.totalDurationSec).toBe(60);
    expect(result.timeline).toHaveLength(2);
  });

  it("shared stove amount=2: third step waits when both slots occupied", () => {
    const r1 = makeRecipe({ id: "r1" as RecipeId, name: "菜谱A" });
    const r2 = makeRecipe({ id: "r2" as RecipeId, name: "菜谱B" });
    const r3 = makeRecipe({ id: "r3" as RecipeId, name: "菜谱C" });
    const stove = makeResource({
      id: "res-stove" as ResourceId,
      type: "stove",
      amount: 2,
      name: "灶头",
    });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: r1.id,
      durationSec: 100,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: r2.id,
      durationSec: 200,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s3 = makeStep({
      id: "s3" as StepId,
      recipeId: r3.id,
      durationSec: 50,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [
        { recipe: r1, steps: [s1] },
        { recipe: r2, steps: [s2] },
        { recipe: r3, steps: [s3] },
      ],
      resources: [stove],
      devices: [],
    });

    // s1 (100s) and s2 (200s) start at t=0
    // s3 waits for s1 to finish at t=100, then runs for 50s → ends at 150
    // s2 still running until 200
    // Total = 200
    expect(result.totalDurationSec).toBe(200);
    expect(result.timeline).toHaveLength(3);

    const s3Scheduled = result.timeline.find((t) => t.stepId === s3.id)!;
    expect(s3Scheduled.startSec).toBe(100);
    expect(s3Scheduled.endSec).toBe(150);
  });
});
