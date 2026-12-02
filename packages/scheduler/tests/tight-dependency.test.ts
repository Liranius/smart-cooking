import { describe, it, expect, beforeEach } from "vitest";
import { schedule } from "../src/list-scheduler";
import { makeRecipe, makeStep, makeResource, resetIdCounter } from "./helpers";
import type { RecipeId, StepId, ResourceId } from "@smart-cooking/shared-types";

describe("tight dependency constraints", () => {
  beforeEach(() => resetIdCounter());

  it("tight successor starts immediately after predecessor", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipe.id,
      durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: s1.id, tight: true }],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2] }],
      resources: [stove],
      devices: [],
    });

    const s1Entry = result.timeline.find((s) => s.stepId === s1.id)!;
    const s2Entry = result.timeline.find((s) => s.stepId === s2.id)!;
    expect(s2Entry.startSec).toBe(s1Entry.endSec);
  });

  it("tight successor blocks interleaving from other recipe steps", () => {
    const recipeA = makeRecipe({ id: "rA" as RecipeId });
    const recipeB = makeRecipe({ id: "rB" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipeA.id,
      durationSec: 60,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipeA.id,
      durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: s1.id, tight: true }],
    });
    const s3 = makeStep({
      id: "s3" as StepId,
      recipeId: recipeB.id,
      durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [
        { recipe: recipeA, steps: [s1, s2] },
        { recipe: recipeB, steps: [s3] },
      ],
      resources: [stove],
      devices: [],
    });

    const s1Entry = result.timeline.find((s) => s.stepId === s1.id)!;
    const s2Entry = result.timeline.find((s) => s.stepId === s2.id)!;
    // s2 must start immediately after s1 (no interleaving from s3)
    expect(s2Entry.startSec).toBe(s1Entry.endSec);
  });

  it("tight constraint with resource conflict records warning", () => {
    const recipeA = makeRecipe({ id: "rA" as RecipeId });
    const recipeB = makeRecipe({ id: "rB" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });
    const cook = makeResource({ id: "res-cook" as ResourceId, type: "cook", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipeA.id,
      durationSec: 10,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipeA.id,
      durationSec: 10,
      resources: [
        { resourceId: stove.id, count: 1 },
        { resourceId: cook.id, count: 1 },
      ],
      dependsOn: [{ stepId: s1.id, tight: true }],
    });
    // s3 holds the cook resource for a long time, preventing s2 from starting tight
    const s3 = makeStep({
      id: "s3" as StepId,
      recipeId: recipeB.id,
      durationSec: 100,
      resources: [{ resourceId: cook.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [
        { recipe: recipeA, steps: [s1, s2] },
        { recipe: recipeB, steps: [s3] },
      ],
      resources: [stove, cook],
      devices: [],
    });

    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "tightConstraintRelaxed",
          stepId: s2.id,
          dependsOn: s1.id,
        }),
      ]),
    );
    // s2 should still be scheduled (not fail)
    const s2Entry = result.timeline.find((s) => s.stepId === s2.id);
    expect(s2Entry).toBeDefined();
  });

  it("non-tight dependsOn still allows interleaving", () => {
    const recipeA = makeRecipe({ id: "rA" as RecipeId });
    const recipeB = makeRecipe({ id: "rB" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipeA.id,
      durationSec: 10,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipeA.id,
      durationSec: 10,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: s1.id, tight: false }], // non-tight
    });
    // s3 has equal CP priority but is enqueued first; it will be scheduled
    // between s1 and s2 because s2 doesn't have the tight constraint
    const s3 = makeStep({
      id: "s3" as StepId,
      recipeId: recipeB.id,
      durationSec: 10,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });

    const result = schedule({
      recipes: [
        { recipe: recipeA, steps: [s1, s2] },
        { recipe: recipeB, steps: [s3] },
      ],
      resources: [stove],
      devices: [],
    });

    const s1Entry = result.timeline.find((s) => s.stepId === s1.id)!;
    const s2Entry = result.timeline.find((s) => s.stepId === s2.id)!;
    // Dependency is still respected
    expect(s2Entry.startSec).toBeGreaterThanOrEqual(s1Entry.endSec);
    // But something was scheduled between them (not tight)
    expect(s2Entry.startSec).toBeGreaterThan(s1Entry.endSec);
  });

  it("chain of 3 tight steps all execute consecutively", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 10,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipe.id,
      durationSec: 20,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: s1.id, tight: true }],
    });
    const s3 = makeStep({
      id: "s3" as StepId,
      recipeId: recipe.id,
      durationSec: 15,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [{ stepId: s2.id, tight: true }],
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2, s3] }],
      resources: [stove],
      devices: [],
    });

    const s1Entry = result.timeline.find((s) => s.stepId === s1.id)!;
    const s2Entry = result.timeline.find((s) => s.stepId === s2.id)!;
    const s3Entry = result.timeline.find((s) => s.stepId === s3.id)!;

    expect(s2Entry.startSec).toBe(s1Entry.endSec);
    expect(s3Entry.startSec).toBe(s2Entry.endSec);
    expect(result.totalDurationSec).toBe(10 + 20 + 15);
  });

  it("backward compatible: no tight flag works", () => {
    const recipe = makeRecipe({ id: "r1" as RecipeId });
    const stove = makeResource({ id: "res-stove" as ResourceId, type: "stove", amount: 1 });

    const s1 = makeStep({
      id: "s1" as StepId,
      recipeId: recipe.id,
      durationSec: 60,
      resources: [{ resourceId: stove.id, count: 1 }],
      dependsOn: [],
    });
    const s2 = makeStep({
      id: "s2" as StepId,
      recipeId: recipe.id,
      durationSec: 30,
      resources: [{ resourceId: stove.id, count: 1 }],
      // @ts-expect-error Stored recipes created before tight dependencies omit this field.
      dependsOn: [{ stepId: s1.id }], // no tight flag (backward compatible)
    });

    const result = schedule({
      recipes: [{ recipe, steps: [s1, s2] }],
      resources: [stove],
      devices: [],
    });

    expect(result.timeline).toHaveLength(2);
    expect(result.totalDurationSec).toBe(60 + 30);
    const s1Entry = result.timeline.find((s) => s.stepId === s1.id)!;
    const s2Entry = result.timeline.find((s) => s.stepId === s2.id)!;
    expect(s2Entry.startSec).toBeGreaterThanOrEqual(s1Entry.endSec);
  });
});
