import { describe, it, expect, beforeEach } from "vitest";
import { schedule } from "../src/list-scheduler";
import { makeRecipe, makeStep, makeResource, resetIdCounter } from "./helpers";
import type { RecipeId, StepId, ResourceId } from "@smart-cooking/shared-types";

describe("attention conflict", () => {
  beforeEach(() => resetIdCounter());

  it("two needsAttention steps with one cook resource run serially", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "需要看火菜谱" });
    const cook = makeResource({
      id: "res-cook" as ResourceId,
      type: "cook",
      amount: 1,
      name: "主厨",
    });
    const stove = makeResource({
      id: "res-stove" as ResourceId,
      type: "stove",
      amount: 2,
      name: "灶头",
    });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 120,
      needsAttention: true,
      resources: [
        { resourceId: stove.id, count: 1 },
        { resourceId: cook.id, count: 1 },
      ],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipe.id,
      durationSec: 90,
      needsAttention: true,
      resources: [
        { resourceId: stove.id, count: 1 },
        { resourceId: cook.id, count: 1 },
      ],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2] }],
      resources: [stove, cook],
      devices: [],
    });

    // Two needsAttention steps compete for cook (amount=1) → must serialize
    // Total = 120 + 90 = 210
    expect(result.totalDurationSec).toBe(210);
    expect(result.timeline).toHaveLength(2);

    // Verify no overlap
    const sorted = result.timeline.sort((a, b) => a.startSec - b.startSec);
    expect(sorted[1].startSec).toBeGreaterThanOrEqual(sorted[0].endSec);
  });

  it("steps without needsAttention don't consume cook, can run in parallel with attention steps", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId, name: "混搭菜谱" });
    const cook = makeResource({
      id: "res-cook" as ResourceId,
      type: "cook",
      amount: 1,
      name: "主厨",
    });
    const stove = makeResource({
      id: "res-stove" as ResourceId,
      type: "stove",
      amount: 2,
      name: "灶头",
    });

    // s1: needs attention (uses cook) for 100s
    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 100,
      needsAttention: true,
      resources: [
        { resourceId: stove.id, count: 1 },
        { resourceId: cook.id, count: 1 },
      ],
      dependsOn: [],
    });
    // s2: doesn't need attention (no cook) for 150s — can run in parallel
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipe.id,
      durationSec: 150,
      needsAttention: false,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2] }],
      resources: [stove, cook],
      devices: [],
    });

    // s2 (no cook, 150s) and s1 (cook, 100s) can run in parallel
    // Total = max(100, 150) = 150
    expect(result.totalDurationSec).toBe(150);
    expect(result.timeline).toHaveLength(2);
  });
});
